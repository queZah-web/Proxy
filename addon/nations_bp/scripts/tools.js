// Digging helpers. Free: whole trees and whole ore veins. For rent by the hour:
// the 3 x 3 hammer, the smelter, and selling a chest by hitting it with an axe.
// They only run for a player who has one switched on, and every extra block
// goes through the same protection rules as a block broken by hand.
import { world, system, GameMode, ItemStack } from "@minecraft/server";
import { rec, players, savePlayer } from "./store.js";
import { notice, say, no, cash } from "./notice.js";
import { denyBuild } from "./protect.js";
import { Chest, back, close } from "./chest.js";
import { wares, iconOf } from "./prices.js";
import { coins, isPlain, num } from "./items.js";
import { charge, shut, purse, earn } from "./shop.js";
import { closed } from "./settings.js";

/** Hours, and how many hourly prices they cost. */
const HOURS = [[1, 1], [3, 2.75], [6, 5], [12, 9]];
/** key: the saved end time; off: the saved switch. @type {Record<string, {off: string, name: string, icon: string, hour: number, how: string[]}>} */
export const RENTALS = {
  hammer: { off: "rest", name: "§c§lالمطرقة 3×3", icon: "minecraft:netherite_pickaxe", hour: 1000, how: ["المعول والمجرفة يحفرون 3×3", "بالجهة اللي تباوع عليها.", "انحني = بلوكة وحدة."] },
  smelter: { off: "noSmelt", name: "§6§lالصهر المباشر", icon: "minecraft:blast_furnace", hour: 1000, how: ["الخام اللي تكسره يطلع مصهور:", "حديد، ذهب، نحاس، نذرايت.", "يشتغل ويه المطرقة والعرق."] },
  box: { off: "noBox", name: "§a§lبيع الصندوق", icon: "minecraft:golden_axe", hour: 750, how: ["اضرب الصندوق أو البرميل بالفأس،", "ينباع كل اللي بيه وما ينكسر.", "انحني = كسر عادي."] },
};
const FREE = {
  noTree: { name: "§e§lالشجرة كاملة", icon: "minecraft:diamond_axe", how: ["انحني واكسر جذع بالفأس:", "تطيح الشجرة كلها."] },
  noVein: { name: "§b§lالعرق كامل", icon: "minecraft:diamond_pickaxe", how: ["انحني واكسر خام بالمعول:", "ينكسر العرق كله."] },
};
const rentCost = (key, times) => Math.round((RENTALS[key].hour * times) / 50) * 50;
const SMELT = Object.fromEntries(["iron", "gold", "copper"].flatMap((m) => [`raw_${m}`, `${m}_ore`, `deepslate_${m}_ore`].map((id) => [`minecraft:${id}`, `minecraft:${m}_ingot`])));
SMELT["minecraft:ancient_debris"] = "minecraft:netherite_scrap";
const BOX = /^minecraft:(chest|trapped_chest|barrel|[a-z_]*copper_chest)$/;
const MOST = 64;
const ORE = /_ore$|^minecraft:ancient_debris$/, LOG = /_(log|stem)$/, LEAF = /_leaves$|wart_block$|shroomlight$|leaves_flowered$/;
const ALIKE = (id) => id.replace("lit_", "").replace("deepslate_", "");
/** Never dug by the hammer, whatever the tool. */
const NEVER = /bedrock|barrier|portal|command|spawner|vault|chest|barrel|shulker|furnace|smoker|hopper|dispenser|dropper|crafter|brewing|beacon|anvil|enchanting|lodestone|respawn_anchor|^nations:/;

const rented = (p, key) => (p.dig?.[key] ?? 0) > Date.now();
/** Is this one paid for and switched on? The end of the time is told once, when it is first missed. */
function ready(player, p, key) {
  const d = p.dig;
  if (!d?.[key] || d[RENTALS[key].off]) return false;
  if (d[key] > Date.now()) return true;
  delete d[key];
  savePlayer(player.id);
  notice(player, `§eخلص وقت ${RENTALS[key].name.replace(/§./g, "")} §8| §f/tools`);
  return false;
}
const has = (item, id) => item.getComponent("minecraft:enchantable")?.getEnchantment(id)?.level ?? 0;

/** Breaks the blocks as this tool would; the drops land in one place. */
function digAll(player, at, blocks, smelt) {
  const inv = player.getComponent("minecraft:inventory").container, slot = player.selectedSlotIndex, tool = inv.getItem(slot);
  if (!tool) return;
  const wear = tool.getComponent("minecraft:durability"), soft = 1 / (has(tool, "unbreaking") + 1), loot = world.getLootTableManager(), drops = new Map();
  let used = 0;
  for (const b of blocks) {
    if (wear && wear.damage + used >= wear.maxDurability - 1) {
      no(player, "عدتك راح تنكسر، صلّحها!");
      break;
    }
    if (denyBuild(player, b.x, b.z)) continue;
    const got = loot.generateLootFromBlock(b, tool);
    if (!got) continue; // the tool is too weak for it
    b.setType("minecraft:air");
    if (Math.random() < soft) used++;
    for (const raw of got) {
      const it = smelt && SMELT[raw.typeId] ? new ItemStack(SMELT[raw.typeId], raw.amount) : raw;
      drops.set(it.typeId, [...(drops.get(it.typeId) ?? []), it]);
    }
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

/** The game has already dropped what the block itself gave: swap it. */
function smeltDrops(dim, spot) {
  system.run(() => {
    if (!dim.isChunkLoaded(spot)) return;
    for (const e of dim.getEntities({ type: "minecraft:item", location: spot, maxDistance: 1.5 })) {
      const it = e.getComponent("minecraft:item")?.itemStack, to = it && SMELT[it.typeId];
      if (!to) continue;
      const at = e.location;
      e.remove();
      dim.spawnItem(new ItemStack(to, it.amount), at);
    }
  });
}

/** Sells everything plain in a chest. */
function sellBox(player, block) {
  const box = block.isValid && block.getComponent("minecraft:inventory")?.container;
  if (!box || shut(player)) return;
  let sum = 0, n = 0;
  for (let i = 0; i < box.size; i++) {
    const it = box.getItem(i), w = it && wares.get(it.typeId);
    if (!w?.sell || !isPlain(it)) continue;
    sum += w.sell * it.amount;
    n += it.amount;
    box.setItem(i, undefined);
  }
  if (n) cash(player, earn(player, sum), `بيع الصندوق §f${num(n)} غرض`);
  else no(player, "ماكو شي ينباع بهالصندوق.");
}

export function installTools() {
  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    const { player, block, itemStack } = ev, p = players.get(player.id);
    if (ev.cancel || !p?.dig?.box || player.isSneaking || !itemStack?.typeId.endsWith("_axe") || !BOX.test(block.typeId) || !rented(p, "box") || p.dig.noBox || denyBuild(player, block.x, block.z)) return;
    ev.cancel = true;
    system.run(() => player.isValid && sellBox(player, block));
  });
  world.afterEvents.playerBreakBlock.subscribe(({ player, block, brokenBlockPermutation, itemStackBeforeBreak }) => {
    const p = players.get(player.id), tool = itemStackBeforeBreak?.typeId;
    if (!p || !tool || !/_(axe|pickaxe|shovel)$/.test(tool)) return;
    const dig = p.dig ?? {}, id = brokenBlockPermutation.type.id, sneak = player.isSneaking;
    const tree = sneak && !dig.noTree && tool.endsWith("_axe") && LOG.test(id) && !id.includes("stripped"), vein = sneak && !dig.noVein && tool.endsWith("_pickaxe") && ORE.test(id);
    const big = !sneak && !tool.endsWith("_axe") && !NEVER.test(id) && ready(player, p, "hammer"), smelt = !tool.endsWith("_axe") && (big || ORE.test(id)) && ready(player, p, "smelter");
    if ((!tree && !vein && !big && !smelt) || player.getGameMode() !== GameMode.Survival) return;
    const dim = block.dimension, at = { x: block.x, y: block.y, z: block.z }, spot = { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 };
    if (smelt && ORE.test(id)) smeltDrops(dim, spot);
    if (!tree && !vein && !big) return;
    if (big) {
      const kind = tool.endsWith("_shovel") ? "minecraft:is_shovel_item_destructible" : "minecraft:is_pickaxe_item_destructible";
      if (brokenBlockPermutation.getTags().includes(kind)) digAll(player, spot, square(dim, at, player.getViewDirection()).filter((b) => !b.isAir && !b.isLiquid && !NEVER.test(b.typeId) && b.getTags().includes(kind)), smelt);
      return;
    }
    const { out, leaf } = connected(dim, at, tree ? (t) => t === id : (t) => ORE.test(t) && ALIKE(t) === ALIKE(id));
    if (!tree || leaf) digAll(player, spot, out, smelt); // no leaves: somebody built that
  });
}

const leftOf = (d, key) => {
  const m = Math.max(0, Math.ceil(((d[key] ?? 0) - Date.now()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} ساعة${m % 60 ? ` و${m % 60} دقيقة` : ""}` : `${m} دقيقة`;
};

/** As in the owner's add-on: the tool, and right under it a pane that says and switches its state. */
export function openTools(player) {
  if (closed(player, "tools")) return;
  const p = rec(player), d = (p.dig ??= {}), again = () => openTools(player), c = new Chest("§0§lعُدد التعدين");
  const flip = (key, name) => () => {
    if (d[key]) delete d[key];
    else d[key] = true;
    savePlayer(player.id);
    say(player, `${name.replace("§l", "")} §7| ${d[key] ? "§cمطفي" : "§aشغال"}`);
    return again();
  };
  Object.entries(RENTALS).forEach(([key, t], i) => {
    const on = rented(p, key), rest = d[t.off], rent = () => openRent(player, key);
    c.set(11 + i * 2, { icon: iconOf(t.icon), name: t.name, green: on && !rest, lore: [...t.how, on ? `الباقي: §f${leftOf(d, key)}` : `من ${coins(rentCost(key, 1))} بالساعة`, on ? "§eاضغط لزيادة الوقت" : "§eاضغط للاستئجار"], run: rent });
    c.set(20 + i * 2, on
      ? { icon: `textures/smp/pane_${rest ? "red" : "lime"}`, name: rest ? "§c§lمطفي" : "§a§lشغال", lore: [`الباقي: §f${leftOf(d, key)}`, "§8الوقت يمشي حتى لو مطفي", "§eاضغط للتبديل"], run: flip(t.off, t.name) }
      : { icon: "textures/smp/pane_yellow", name: "§e§lإيجار", lore: ["§eاضغط للاستئجار"], run: rent });
  });
  Object.entries(FREE).forEach(([key, t], i) => {
    const on = !d[key], run = flip(key, t.name);
    c.set(30 + i * 2, { icon: iconOf(t.icon), name: `${t.name} §r§8(مجاني)`, green: on, lore: [...t.how, "§eاضغط للتبديل"], run });
    c.set(39 + i * 2, { icon: `textures/smp/pane_${on ? "lime" : "red"}`, name: on ? "§a§lشغال" : "§c§lمطفي", lore: ["§eاضغط للتبديل"], run });
  });
  c.set(4, { icon: "textures/items/book_normal", name: "§eشلون تشتغل؟", lore: ["استأجر العدة ساعة أو أكثر.", "الشجرة والعرق مجانيات.", "§8ما تنكسر عدتك بسببهن"] });
  return c.set(45, purse(player)).set(53, close).show(player);
}

function openRent(player, key) {
  const t = RENTALS[key], d = rec(player).dig, c = new Chest(`§0§l${t.name.replace(/§./g, "")}`), on = rented(rec(player), key);
  c.set(13, { icon: iconOf(t.icon), name: t.name, green: on, lore: [...t.how, on ? `الباقي: §f${leftOf(d, key)}` : "§8مو مستأجرة"] });
  HOURS.forEach(([h, times], i) => {
    const cost = rentCost(key, times);
    c.set(28 + i * 2, { icon: "textures/items/clock_item", amount: h, name: `§e§l${h} ساعة`, lore: [coins(cost), ...(h > 1 ? [`الساعة بـ ${coins(cost / h)}`] : []), ...(on ? ["§8ينضاف على وقتك"] : []), rec(player).money >= cost ? "§eاضغط للاستئجار" : "§cفلوسك ما تكفي"], run: () => {
      if (!shut(player) && charge(player, cost)) {
        d[key] = Math.max(Date.now(), d[key] ?? 0) + h * 3600000;
        delete d[t.off];
        savePlayer(player.id);
        cash(player, -cost, `${t.name.replace(/§./g, "")} §f${h} ساعة`);
      }
      return openRent(player, key);
    } });
  });
  return c.set(45, back(() => openTools(player))).set(49, purse(player)).set(53, close).show(player);
}
