// Digging helpers: whole trees, whole ore veins, and the rented 3 x 3 hammer.
// They only run for a player who has one switched on, and every extra block
// goes through the same protection rules as a block broken by hand.
import { world, GameMode } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { rec, players, savePlayer, notice } from "./store.js";
import { denyBuild } from "./protect.js";
import { showLatest } from "./chest.js";
import { num } from "./items.js";
import { charge, shut, say } from "./shop.js";

const RENT = [[1, 1000], [3, 2750], [6, 5000], [12, 9000]];
const MOST = 64;
const ORE = /_ore$|^minecraft:ancient_debris$/, LOG = /_(log|stem)$/, LEAF = /_leaves$|wart_block$|shroomlight$|leaves_flowered$/;
const ALIKE = (id) => id.replace("lit_", "").replace("deepslate_", "");
/** Never dug by the hammer, whatever the tool. */
const NEVER = /bedrock|barrier|portal|command|spawner|vault|chest|barrel|shulker|furnace|smoker|hopper|dispenser|dropper|crafter|brewing|beacon|anvil|enchanting|lodestone|respawn_anchor|^nations:/;

const hammerOn = (p) => p.dig?.hammer > Date.now() && !p.dig.rest;
const has = (item, id) => item.getComponent("minecraft:enchantable")?.getEnchantment(id)?.level ?? 0;

/** Breaks the blocks as this tool would; the drops land in one place. */
function digAll(player, at, blocks) {
  const inv = player.getComponent("minecraft:inventory").container, slot = player.selectedSlotIndex, tool = inv.getItem(slot);
  if (!tool) return;
  const wear = tool.getComponent("minecraft:durability"), soft = 1 / (has(tool, "unbreaking") + 1), loot = world.getLootTableManager(), drops = new Map();
  let used = 0;
  for (const b of blocks) {
    if (wear && wear.damage + used >= wear.maxDurability - 1) {
      notice(player, "§cعدتك راح تنكسر، صلّحها!", 2);
      break;
    }
    if (denyBuild(player, b.x, b.z)) continue;
    const got = loot.generateLootFromBlock(b, tool);
    if (!got) continue; // the tool is too weak for it
    b.setType("minecraft:air");
    if (Math.random() < soft) used++;
    for (const it of got) drops.set(it.typeId, [...(drops.get(it.typeId) ?? []), it]);
  }
  for (const list of drops.values()) {
    // one pile instead of sixty: far fewer things lying about
    let pile;
    for (const it of list) {
      if (pile && pile.isStackableWith(it) && pile.amount + it.amount <= pile.maxAmount) pile.amount += it.amount;
      else {
        if (pile) player.dimension.spawnItem(pile, at);
        pile = it;
      }
    }
    if (pile) player.dimension.spawnItem(pile, at);
  }
  if (wear && used) {
    wear.damage += used;
    inv.setItem(slot, tool);
  }
}

/** Everything of the same kind that touches, diagonals too. */
function connected(dim, start, same) {
  const seen = new Set([`${start.x},${start.y},${start.z}`]), queue = [start], out = [];
  let leaf = false;
  for (let i = 0; i < queue.length && out.length < MOST; i++)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const p = { x: queue[i].x + dx, y: queue[i].y + dy, z: queue[i].z + dz }, k = `${p.x},${p.y},${p.z}`;
      if (seen.has(k) || out.length >= MOST) continue;
      seen.add(k);
      if (p.y < dim.heightRange.min || p.y >= dim.heightRange.max) continue;
      const b = dim.getBlock(p);
      if (!b) continue;
      leaf ||= LEAF.test(b.typeId);
      if (!same(b.typeId)) continue;
      out.push(b);
      queue.push(p);
    }
  return { out, leaf };
}

/** Three by three, flat against the way the player looks. */
function square(dim, at, view) {
  const flat = Math.abs(view.y) > 0.7, alongX = Math.abs(view.x) > Math.abs(view.z), out = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!a && !b) continue;
    const p = flat ? { x: at.x + a, y: at.y, z: at.z + b } : alongX ? { x: at.x, y: at.y + b, z: at.z + a } : { x: at.x + a, y: at.y + b, z: at.z };
    if (p.y >= dim.heightRange.min && p.y < dim.heightRange.max) out.push(dim.getBlock(p));
  }
  return out.filter(Boolean);
}

export function installTools() {
  world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation, itemStackBeforeBreak }) => {
    const p = players.get(player.id), tool = itemStackBeforeBreak?.typeId;
    if (!p || !tool || !/_(axe|pickaxe|shovel)$/.test(tool)) return;
    const dig = p.dig ?? {}, id = brokenBlockPermutation.type.id, sneak = player.isSneaking;
    const tree = sneak && !dig.noTree && tool.endsWith("_axe") && LOG.test(id) && !id.includes("stripped"), vein = sneak && !dig.noVein && tool.endsWith("_pickaxe") && ORE.test(id);
    const big = !sneak && hammerOn(p) && !tool.endsWith("_axe") && !NEVER.test(id);
    if ((!tree && !vein && !big) || player.getGameMode() !== GameMode.Survival) return;
    const dim = block.dimension, at = { x: block.x, y: block.y, z: block.z }, spot = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 };
    if (big) {
      const kind = tool.endsWith("_shovel") ? "minecraft:is_shovel_item_destructible" : "minecraft:is_pickaxe_item_destructible";
      if (brokenBlockPermutation.getTags().includes(kind)) digAll(player, spot, square(dim, at, player.getViewDirection()).filter((b) => !b.isAir && !b.isLiquid && !NEVER.test(b.typeId) && b.getTags().includes(kind)));
      return;
    }
    const { out, leaf } = connected(dim, at, tree ? (t) => t === id : (t) => ORE.test(t) && ALIKE(t) === ALIKE(id));
    if (!tree || leaf) digAll(player, spot, out); // no leaves: somebody built that
  });
}

export async function openTools(player) {
  const p = rec(player), d = (p.dig ??= {}), left = Math.max(0, (d.hammer ?? 0) - Date.now()), mins = Math.ceil(left / 60000);
  const f = new ActionFormData().title("العُدد").body("§7أوگف منحني (Sneak) واكسر جذع بالفأس: §fتطيح الشجرة كلها§7.\nمنحني واكسر خام بالمعول: §fينكسر العرق كله§7.\nالمطرقة تحفر §f3×3§7 بالمعول أو المجرفة، بدون انحناء.");
  f.button(d.noTree ? "§4الشجرة كاملة: مطفية" : "§2الشجرة كاملة: شغالة", "textures/items/diamond_axe");
  f.button(d.noVein ? "§4العرق كامل: مطفي" : "§2العرق كامل: شغال", "textures/items/diamond_pickaxe");
  if (left) f.button(`${d.rest ? "§4المطرقة: مطفية" : "§2المطرقة: شغالة"}\n§8الباقي ${mins >= 60 ? `${Math.floor(mins / 60)} ساعة` : `${mins} دقيقة`}`, "textures/items/netherite_pickaxe");
  for (const [h, price] of RENT) f.button(`§1استئجار المطرقة ${h} ساعة\n§8${num(price)}`, "textures/items/netherite_pickaxe");
  const r = await showLatest(player, f);
  if (!r || r.selection === undefined) return;
  const first = left ? 3 : 2;
  if (r.selection === 0) d.noTree = !d.noTree;
  else if (r.selection === 1) d.noVein = !d.noVein;
  else if (r.selection < first) d.rest = !d.rest;
  else {
    const [h, price] = RENT[r.selection - first];
    if (shut(player) || !charge(player, price)) return;
    d.hammer = Math.max(Date.now(), d.hammer ?? 0) + h * 3600000;
    d.rest = false;
    say(player, `§aالمطرقة إلك ${h} ساعة`);
  }
  savePlayer(player.id);
  return openTools(player);
}
