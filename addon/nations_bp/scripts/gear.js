// Tools, weapons and armour with their enchantments, bought in one go: pick the
// piece, pick plain / middle / full, change single enchantments if you like, pay.
// The same page works on the item in your hand and then charges the difference.
// The five stars are real Efficiency VI-X, as in the owner's SMP add-on.
import { world, ItemStack, EnchantmentTypes } from "@minecraft/server";
import { rec } from "./store.js";
import { Chest, back, close } from "./chest.js";
import { wares, iconOf } from "./prices.js";
import { invOf, pack, pretty, roman, coins, enchantsOf } from "./items.js";
import { purse, shut, charge } from "./shop.js";
import { no, cash } from "./notice.js";
import { all, AR, enchantPrice, starPrice } from "./magic.js";
import { closed } from "./settings.js";

const PANE = "textures/smp/pane_", STAR = "textures/items/nether_star";
/** Only these can carry stars: the pack has their structures. */
const STARRY = /^minecraft:(diamond|netherite)_(pickaxe|axe|shovel|hoe)$/;
/** What "full" takes first; of two that exclude each other the earlier one wins. */
const BEST = ["protection", "sharpness", "density", "efficiency", "power", "impaling", "quick_charge", "mending", "unbreaking", "fortune", "looting", "wind_burst", "feather_falling", "depth_strider", "respiration", "aqua_affinity",
  "swift_sneak", "soul_speed", "fire_aspect", "lunge", "flame", "punch", "multishot", "loyalty", "channeling", "luck_of_the_sea", "lure"];

const short = (id) => id.replace("minecraft:", "");
const levelsOf = (item) => Object.fromEntries(enchantsOf(item).map((e) => [short(e.type.id), e.level]));
const slotOf = (item) => item.getComponent("minecraft:enchantable");
function canAdd(item, e) {
  try {
    return slotOf(item).canAddEnchantment({ type: e.type, level: 1 });
  } catch {
    return false; // the game throws instead of saying no for some pairs
  }
}

/** Everything a new item of this kind can take. @type {Map<string, any[]>} */
const fitCache = new Map();
export function fits(id) {
  let list = fitCache.get(id);
  if (!list) {
    const it = new ItemStack(id, 1);
    list = it.maxAmount === 1 && slotOf(it) && !/book$/.test(id) ? all().filter((e) => canAdd(it, e)) : [];
    fitCache.set(id, list);
  }
  return list;
}
/** Do two enchantments exclude each other on this item? @type {Map<string, boolean>} */
const clashCache = new Map();
function clash(id, a, b) {
  const key = `${id} ${[a.id, b.id].sort().join(" ")}`;
  let v = clashCache.get(key);
  if (v === undefined) {
    const it = new ItemStack(id, 1);
    slotOf(it).addEnchantment({ type: a.type, level: 1 });
    v = !canAdd(it, b);
    clashCache.set(key, v);
  }
  return v;
}
const known = (id, name) => fits(id).find((e) => e.id === name);

/** Ready choices. part 1 = every level, 0.6 = the middle; `have` is what the item holds already. */
export function preset(id, part, have = {}) {
  /** @type {Record<string, number>} */
  const sel = {};
  for (const name of BEST) {
    const e = known(id, name);
    if (!e || (part < 1 && e.type.maxLevel === 1)) continue;
    const level = Math.ceil(e.type.maxLevel * part);
    if (level <= (have[name] ?? 0) || [...Object.keys(have), ...Object.keys(sel)].some((o) => o !== name && known(id, o) && clash(id, known(id, o), e))) continue;
    sel[name] = level;
  }
  return sel;
}
/** Enchantments up to their own top, then the stars on Efficiency V. */
export const levelCost = (name, level) => enchantPrice(name, Math.min(level, name === "efficiency" ? 5 : level)) + (name === "efficiency" ? [1, 2, 3, 4, 5].slice(0, Math.max(0, level - 5)).reduce((s, k) => s + starPrice(k), 0) : 0);
export const costOf = (sel, have = {}) => Object.entries(sel).reduce((s, [k, l]) => s + levelCost(k, l) - (have[k] ? levelCost(k, have[k]) : 0), 0);
export const fullCost = (id) => wares.get(id).buy + costOf(preset(id, 1));

/**
 * Scripts can not go over Efficiency V, but a saved chest can hold such a tool. It
 * stands in the air above the player for a moment, is emptied and taken away.
 */
function starTool(player, id, level) {
  const dim = player.dimension, x = Math.floor(player.location.x), z = Math.floor(player.location.z), feet = Math.floor(player.location.y);
  let at;
  for (let y = Math.min(dim.heightRange.max - 2, feet + 40); y > feet + 2 && !at; y--) if (dim.getBlock({ x, y, z })?.isAir) at = { x, y, z };
  if (!at) return undefined;
  let tool;
  try {
    world.structureManager.place(`nations:up_${short(id)}_${level - 5}`, dim, at);
    const box = dim.getBlock(at)?.getComponent("minecraft:inventory")?.container;
    for (let i = 0; box && i < box.size; i++) {
      const it = box.getItem(i);
      if (it?.typeId === id) tool = it;
      if (it) box.setItem(i, undefined); // empty before it goes: nothing can drop
    }
  } finally {
    dim.getBlock(at)?.setType("minecraft:air");
  }
  return tool && levelsOf(tool).efficiency === level ? tool : undefined;
}

/** The item with these enchantments on top, or nothing if the game refuses one. */
export function forge(player, item, sel) {
  let it = item.clone();
  try {
    const star = (sel.efficiency ?? 0) > 5;
    if (star) {
      const t = starTool(player, item.typeId, sel.efficiency);
      if (!t) return undefined;
      for (const e of enchantsOf(item)) if (short(e.type.id) !== "efficiency") slotOf(t).addEnchantment(e);
      if (item.nameTag) t.nameTag = item.nameTag;
      if (item.getLore().length) t.setLore(item.getLore());
      const old = item.getComponent("minecraft:durability"), now = t.getComponent("minecraft:durability");
      if (old && now) now.damage = old.damage;
      it = t;
    }
    const slot = slotOf(it), has = levelsOf(it);
    for (const [name, level] of Object.entries(sel)) {
      if (star && name === "efficiency") continue;
      const type = EnchantmentTypes.get(name);
      if (has[name]) slot.removeEnchantment(type);
      slot.addEnchantment({ type, level });
    }
    return it;
  } catch (e) {
    console.warn(`[nations] forge ${item.typeId} ${JSON.stringify(sel)}: ${e}`);
    return undefined;
  }
}

const lines = (sel) => Object.entries(sel).map(([k, l]) => `§d${pretty(k)} ${roman(l)}${k === "efficiency" && l > 5 ? ` §6${"★".repeat(l - 5)}` : ""}`);

/* ---------- the page of one item ---------- */

/** @typedef {{id: string, slot?: number, was?: string, item: any, have: Record<string, number>, price: number, up: () => any}} Work */

/** A new item from the shop. */
export function openForge(player, id, up, sel = preset(id, 1)) {
  if (closed(player, "gear")) return;
  if (shut(player)) return;
  return page(player, { id, item: new ItemStack(id, 1), have: {}, price: wares.get(id).buy, up }, sel);
}
/** The item in the player's hand. */
export function openHand(player, up = () => {}) {
  if (closed(player, "gear")) return;
  if (shut(player)) return;
  const slot = player.selectedSlotIndex, item = invOf(player).getItem(slot);
  if (!item || item.maxAmount !== 1 || !fits(item.typeId).length) return no(player, "امسك سلاح أو عدة أو درع بإيدك أول."), up();
  return page(player, { id: item.typeId, slot, was: JSON.stringify(pack(item)), item, have: levelsOf(item), price: 0, up }, {});
}

/** @param {any} player @param {Work} w @param {Record<string, number>} sel */
function page(player, w, sel) {
  const again = (s) => page(player, w, s), held = w.slot !== undefined, total = w.price + costOf(sel, w.have), money = rec(player).money;
  const name = wares.get(w.id)?.ar || pretty(w.id), c = new Chest(`§0§l${held ? "تطوير" : "شراء"} ${pretty(w.id)}`);
  const kept = Object.fromEntries(Object.entries(w.have).filter(([k]) => !sel[k])), result = [...lines(kept), ...lines(sel).map((l) => (held ? `${l} §a+` : l))];
  c.set(4, { icon: iconOf(w.id), name: `§f§l${name}`, green: true, lore: [...(result.length ? result : ["§8بدون تطوير"]), `§fالمجموع: ${coins(total)}`] });
  // ready choices
  const same = (s) => JSON.stringify(Object.entries(s).sort()) === JSON.stringify(Object.entries(sel).sort());
  /** @type {[string, string, any][]} */
  const ready = [[held ? "§7بدون إضافة" : "§7عادي", "gray", {}], ["§eتطوير وسط", "yellow", preset(w.id, 0.6, w.have)], ["§a§lتطوير كامل", "lime", preset(w.id, 1, w.have)]];
  ready.forEach(([t, colour, s], i) => c.set(11 + i * 2, { icon: `${PANE}${colour}`, name: t, green: same(s), lore: [...lines(s), coins(w.price + costOf(s, w.have)), same(s) ? "§aمختار" : "§eاضغط للاختيار"], run: () => again(s) }));
  // every enchantment: a press goes one level up, and after the top back to the start
  const locked = Object.keys(w.have).map((k) => known(w.id, k)).filter(Boolean);
  const list = fits(w.id).filter((e) => w.have[e.id] || !locked.some((o) => clash(w.id, o, e))).slice(0, 18), rows = Math.ceil(list.length / 9);
  list.forEach((e, i) => {
    const row = Math.floor(i / 9), n = row < rows - 1 ? 9 : list.length - row * 9, min = w.have[e.id] ?? 0, cur = sel[e.id] ?? min, top = e.type.maxLevel, to = cur >= top ? min : cur + 1;
    const rival = Object.keys(sel).map((k) => known(w.id, k)).filter((o) => o && o.id !== e.id && clash(w.id, o, e));
    c.set(18 + row * 9 + Math.floor((9 - n) / 2) + (i % 9), {
      icon: "textures/items/book_enchanted", amount: cur, green: cur > min, name: `${cur ? "§a" : "§d"}${pretty(e.id)}${cur ? ` ${roman(cur)}` : ""}`,
      lore: [`§b${AR[e.id]}`, ...Array.from({ length: top }, (_, k) => k + 1).filter((l) => l > min && l <= top).map((l) => `${roman(l)}: ${coins(levelCost(e.id, l) - (min ? levelCost(e.id, min) : 0))}`),
        ...(rival.length && !cur ? [`§6يبدّل ${rival.map((o) => AR[o.id]).join(" و")}`] : []), min >= top ? "§8كامل" : cur >= top ? "§cاضغط للإزالة" : `§eاضغط للمستوى ${roman(to)}`],
      run: () => {
        if (min >= top) return again(sel);
        const s = { ...sel };
        if (to <= min) delete s[e.id];
        else {
          s[e.id] = to;
          for (const o of rival) delete s[o.id];
        }
        return again(s);
      },
    });
  });
  if (STARRY.test(w.id)) {
    const base = Math.max(0, (w.have.efficiency ?? 0) - 5), now = Math.max(base, (sel.efficiency ?? 0) - 5);
    for (let k = 1; k <= 5; k++) c.set(37 + k, {
      icon: k <= now ? STAR : `${PANE}gray`, green: k > base && k <= now, name: `§6§l${"★".repeat(k)}§8${"★".repeat(5 - k)}`,
      lore: [`سرعة الحفر: §bEfficiency ${roman(5 + k)}`, k <= base ? "§aموجودة" : `السعر: ${coins(starPrice(k))}`, ...(k > base ? [k === now ? "§cاضغط للإزالة" : "§eاضغط للاختيار"] : [])],
      run: () => {
        if (k <= base) return again(sel);
        const s = { ...sel };
        if (k !== now) s.efficiency = 5 + k;
        else if ((w.have.efficiency ?? 0) >= 5) delete s.efficiency;
        else s.efficiency = 5;
        return again(s);
      },
    });
  }
  const idle = held && !Object.keys(sel).length;
  c.set(45, back(w.up)).set(47, purse(player)).set(53, close);
  c.set(49, { icon: `${PANE}${idle ? "gray" : money >= total ? "lime" : "red"}`, name: idle ? "§7اختار تطوير أول" : held ? "§a§lطوّر" : "§a§lشراء", lore: [coins(total), ...(idle ? [] : [money >= total ? "§eاضغط للتأكيد" : `§cناقصك ${coins(total - money, "c")}`])], run: () => {
    if (!idle && pay(player, w, sel, total, name)) return w.up();
    return again(sel);
  } });
  if (!held) c.set(51, { icon: iconOf("minecraft:anvil"), name: "§b§lطوّر اللي بإيدي", lore: ["تدفع الفرق بس"], run: () => openHand(player, () => again(sel)) });
  return c.show(player);
}

/** Makes the item first, so a failure never costs money. */
function pay(player, w, sel, total, name) {
  if (shut(player)) return false;
  const inv = invOf(player), held = w.slot !== undefined, now = held ? inv.getItem(w.slot) : undefined;
  if (held && (!now || JSON.stringify(pack(now)) !== w.was)) return no(player, "الغرض تغيّر مكانه."), false;
  if (!held && !inv.emptySlotsCount) return no(player, "حقيبتك ممتلئة."), false;
  if (rec(player).money < total) return charge(player, total);
  const made = forge(player, now ?? w.item, sel);
  if (!made) return no(player, "ما اكتمل التطوير، وفلوسك مثل ما هي."), false;
  if (!charge(player, total)) return false;
  if (held) inv.setItem(w.slot, made);
  else inv.addItem(made);
  cash(player, -total, `${held ? "تطوير" : "شراء"} §f${name}`);
  player.playSound("random.anvil_use", { volume: 0.5 });
  if (sel.efficiency === 10) world.sendMessage(`§6★ §f${player.name} §7صارت عنده عدة §6★★★★★`);
  return true;
}

/* ---------- all gear on one page ---------- */

const ARMOUR = ["helmet", "chestplate", "leggings", "boots"], ARMS = ["sword", "axe", "spear"], DIG = ["pickaxe", "shovel", "hoe"], ONE = ["bow", "crossbow", "trident", "mace", "elytra", "fishing_rod"];
/** @type {[string, string][]} */
const KINDS = [["iron", "§fحديد"], ["diamond", "§bألماس"], ["netherite", "§8نذرايت"]];

export function openGear(player, up, kind = "diamond") {
  if (closed(player, "gear")) return;
  if (shut(player)) return;
  const again = (k = kind) => openGear(player, up, k), c = new Chest("§0§lالعُدد والدروع المطورة"), word = KINDS.find(([k]) => k === kind)?.[1] ?? "";
  KINDS.forEach(([k, name], i) => c.set(3 + i, { icon: iconOf(`minecraft:${k}_chestplate`), name: `§l${name}`, green: k === kind, lore: [k === kind ? "§aمختار" : "§eاضغط للعرض"], run: () => again(k) }));
  const put = (at, id) => {
    const w = wares.get(id);
    if (w) c.set(at, { icon: w.icon, name: `§f${w.name}`, lore: [...(w.ar ? [`§b${w.ar}`] : []), `§7عادي: ${coins(w.buy)}`, `§7مطور كامل: ${coins(fullCost(id))}`, "§eاضغط للاختيار والشراء"], run: () => openForge(player, id, again) });
  };
  ARMOUR.forEach((p, i) => put(10 + i, `minecraft:${kind}_${p}`));
  ARMS.forEach((p, i) => put(19 + i, `minecraft:${kind}_${p}`));
  DIG.forEach((p, i) => put(23 + i, `minecraft:${kind}_${p}`));
  ONE.forEach((p, i) => put(28 + i + (i > 2 ? 1 : 0), `minecraft:${p}`));
  const parts = ARMOUR.map((p) => `minecraft:${kind}_${p}`), total = parts.reduce((s, id) => s + fullCost(id), 0);
  c.set(16, { icon: iconOf(parts[1]), amount: 4, green: true, name: `§a§lطقم كامل مطور - ${word}`, lore: ["الأربع قطع بأقوى تطوير", coins(total), rec(player).money >= total ? "§eاضغط للشراء" : "§cفلوسك ما تكفي"], run: () => sure(player, parts, total, word, again) });
  c.set(40, { icon: iconOf("minecraft:anvil"), name: "§b§lطوّر اللي بإيدي", lore: ["يضيف أو يرقّي التطويرات", "على الغرض اللي ماسكه،", "وتدفع الفرق بس."], run: () => openHand(player, again) });
  if (up) c.set(45, back(up));
  return c.set(49, purse(player)).set(53, close).show(player);
}

function sure(player, parts, total, word, up) {
  return new Chest("§0§lتأكيد الشراء").set(4, purse(player))
    .set(13, { icon: iconOf(parts[1]), amount: 4, name: `§lطقم كامل مطور - ${word}`, lore: [...parts.map((id) => `§f${wares.get(id).ar || pretty(id)}: ${coins(fullCost(id))}`), `§fالمجموع: ${coins(total)}`] })
    .set(29, { icon: `${PANE}lime`, name: "§a§lشراء", lore: [coins(total)], run: () => (buySet(player, parts, total, word), up()) })
    .set(33, { icon: `${PANE}red`, name: "§c§lإلغاء", run: up }).glass().show(player);
}
export function buySet(player, parts, total, word) {
  if (closed(player, "gear")) return;
  if (shut(player)) return;
  if (invOf(player).emptySlotsCount < parts.length) return no(player, `تحتاج ${parts.length} أماكن فارغة.`);
  const made = parts.map((id) => forge(player, new ItemStack(id, 1), preset(id, 1)));
  if (made.some((m) => !m)) return no(player, "ما اكتمل الطقم، وفلوسك مثل ما هي.");
  if (!charge(player, total)) return;
  for (const m of made) invOf(player).addItem(m);
  cash(player, -total, `شراء §fطقم ${word}`);
}
