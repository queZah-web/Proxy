// Small helpers for items: names, giving, taking and saving them as text.
import { ItemStack, EnchantmentTypes } from "@minecraft/server";

const FIX = {
  hardened_clay: "Terracotta", brick_block: "Bricks", magma: "Magma Block", slime: "Slime Block", web: "Cobweb", noteblock: "Note Block",
  waterlily: "Lily Pad", deadbush: "Dead Bush", trapdoor: "Oak Trapdoor", wooden_door: "Oak Door", wooden_button: "Oak Button",
  wooden_pressure_plate: "Oak Pressure Plate", fence_gate: "Oak Fence Gate", melon_block: "Melon", undyed_shulker_box: "Shulker Box", snow: "Snow Block",
  hay_block: "Hay Bale", silver_glazed_terracotta: "Light Gray Glazed Terracotta", nether_brick: "Nether Bricks", red_nether_brick: "Red Nether Bricks",
  end_bricks: "End Stone Bricks", quartz_ore: "Nether Quartz Ore", lit_pumpkin: "Jack o'Lantern", tnt: "TNT", stone_stairs: "Cobblestone Stairs",
  stonebrick: "Stone Bricks", azalea_leaves_flowered: "Flowering Azalea Leaves", experience_bottle: "Bottle o' Enchanting", small_dripleaf_block: "Small Dripleaf",
  grass_path: "Dirt Path", golden_rail: "Powered Rail", glow_frame: "Glow Item Frame", frame: "Item Frame", iron_chain: "Chain",
};
export const pretty = (id) => {
  const n = id.replace(/^[^:]*:/, "");
  return FIX[n] ?? n.split("_").map((w) => (/^(of|the|on|a|and)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
};
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
export const roman = (n) => ROMAN[n] ?? String(n);
export const num = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, ",");
/** Money as people read it: $1,234,567. */
export const coins = (n, colour = "a") => `§${colour}$${num(n)}§r`;

export const invOf = (player) => player.getComponent("minecraft:inventory").container;
export const enchantsOf = (item) => item.getComponent("minecraft:enchantable")?.getEnchantments() ?? [];
export const wearOf = (item) => item.getComponent("minecraft:durability")?.damage ?? 0;
const holds = (item) => {
  const c = item.getComponent("minecraft:inventory")?.container;
  return !!c && c.emptySlotsCount < c.size;
};

/** New, unnamed, unenchanted and empty: the only kind that is sold by the stack. */
export function isPlain(item) {
  if (item.nameTag || item.lockMode !== "none" || item.keepOnDeath || item.getLore().length) return false;
  return item.maxAmount > 1 || (!wearOf(item) && !enchantsOf(item).length && !holds(item));
}
export function count(player, id) {
  const inv = invOf(player);
  let n = 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === id && isPlain(it)) n += it.amount;
  }
  return n;
}
/** Takes plain items away and says how many it got. */
export function take(player, id, amount) {
  const inv = invOf(player);
  let left = amount;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== id || !isPlain(it)) continue;
    const n = Math.min(left, it.amount);
    left -= n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return amount - left;
}
/** How many more of this item fit. */
export function room(player, id) {
  const inv = invOf(player), one = new ItemStack(id, 1), max = one.maxAmount;
  let n = inv.emptySlotsCount * max;
  if (max > 1)
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (it?.typeId === id && it.amount < max && it.isStackableWith(one)) n += max - it.amount;
    }
  return n;
}
/** One stack into the inventory; what does not fit lands at the player's feet. */
export function giveStack(player, stack) {
  const rest = invOf(player).addItem(stack);
  if (rest) player.dimension.spawnItem(rest, player.location);
}
export function give(player, id, amount) {
  const max = new ItemStack(id, 1).maxAmount;
  for (let left = amount; left > 0; left -= max) giveStack(player, new ItemStack(id, Math.min(max, left)));
}
/** @param {Record<string, number>} [ench] @param {string} [name] */
export function make(id, amount = 1, ench, name) {
  const it = new ItemStack(id, amount);
  if (ench) {
    const e = it.getComponent("minecraft:enchantable");
    for (const k in ench) e.addEnchantment({ type: EnchantmentTypes.get(k), level: ench[k] });
  }
  if (name) it.nameTag = name;
  return it;
}

/* ---------- items as text, for the auction house ---------- */

/** These carry data that a script can neither read nor write back. */
const LOSSY = /potion|written_book|writable_book|filled_map|firework|banner$|goat_horn|suspicious_stew|ominous_bottle|bundle|crossbow|lodestone_compass|decorated_pot|(^|:)bed$|(cod|salmon|fish|axolotl|tadpole|pufferfish)_bucket$|bee_nest|beehive|painting/;

export function pack(item) {
  /** @type {any} */
  const d = { i: item.typeId, n: item.amount };
  if (item.nameTag) d.t = item.nameTag;
  const lore = item.getLore(), e = enchantsOf(item), wear = wearOf(item), dye = item.getComponent("minecraft:dyeable")?.color;
  if (lore.length) d.l = lore;
  if (e.length) d.e = e.map((x) => [x.type.id, x.level]);
  if (wear) d.w = wear;
  if (dye) d.c = [dye.red, dye.green, dye.blue].map((v) => Math.round(v * 1000) / 1000);
  return d;
}
export function unpack(d) {
  const it = new ItemStack(d.i, d.n);
  if (d.t) it.nameTag = d.t;
  if (d.l) it.setLore(d.l);
  if (d.e) it.getComponent("minecraft:enchantable").addEnchantments(d.e.map(([id, level]) => ({ type: EnchantmentTypes.get(id), level })));
  if (d.c) it.getComponent("minecraft:dyeable").color = { red: d.c[0], green: d.c[1], blue: d.c[2] };
  if (d.w) it.getComponent("minecraft:durability").damage = d.w;
  return it;
}
/** "" when the item comes back exactly as it was, else why it can not be listed. */
export function cannotPack(item) {
  if (item.lockMode !== "none" || item.keepOnDeath) return "هذا الغرض خاص بيك.";
  if (item.typeId.startsWith("nations:")) return "أغراض الدول ما تنعرض بالمزاد.";
  if (LOSSY.test(item.typeId)) return "هذا النوع ما ينعرض بالمزاد.";
  if (holds(item)) return "فرّغ الصندوق أول.";
  try {
    const d = pack(item), back = unpack(d);
    if (JSON.stringify(pack(back)) !== JSON.stringify(d) || (item.maxAmount > 1 && !back.isStackableWith(item))) return "هذا الغرض ما ينحفظ كامل، فما نعرضه.";
    return JSON.stringify(d).length > 4000 ? "الوصف على الغرض طويل كلش." : "";
  } catch {
    return "هذا الغرض ما ينحفظ كامل، فما نعرضه.";
  }
}
