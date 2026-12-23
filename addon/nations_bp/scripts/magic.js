// The magic shelves of the shop: enchantments, potions and full armour sets.
import { EnchantmentTypes, Potions } from "@minecraft/server";
import { rec } from "./store.js";
import { Chest, back, close } from "./chest.js";
import { wares, iconOf } from "./prices.js";
import { invOf, make, pretty, roman, coins, enchantsOf } from "./items.js";
import { purse, say, no, shut, charge } from "./shop.js";

/** Everything on these shelves costs three times its listed base. */
const TIMES = 3;
/** Base of level I; higher levels cost level^1.5 times that. */
const BASE = {
  protection: 2500, fire_protection: 1100, blast_protection: 1250, projectile_protection: 1100, thorns: 2300, respiration: 1750, aqua_affinity: 4000,
  feather_falling: 1250, depth_strider: 1900, frost_walker: 2850, soul_speed: 2300, swift_sneak: 2900,
  sharpness: 1950, smite: 1050, bane_of_arthropods: 700, knockback: 1750, fire_aspect: 3550, looting: 3850, density: 1350, breach: 2250, wind_burst: 3850, lunge: 1900,
  efficiency: 1800, fortune: 4250, silk_touch: 15000, power: 1800, punch: 2100, flame: 10000, infinity: 15000, multishot: 10000, piercing: 1250, quick_charge: 1900,
  impaling: 1350, riptide: 2300, loyalty: 1900, channeling: 15000, luck_of_the_sea: 2300, lure: 1900, unbreaking: 2900, mending: 20000,
};
const AR = {
  protection: "حماية", fire_protection: "حماية من النار", blast_protection: "حماية من الانفجار", projectile_protection: "حماية من السهام", thorns: "أشواك", respiration: "تنفس", aqua_affinity: "تآلف مائي",
  feather_falling: "سقوط خفيف", depth_strider: "سابح الأعماق", frost_walker: "ماشي الجليد", soul_speed: "سرعة الأرواح", swift_sneak: "تسلل سريع",
  sharpness: "حدة", smite: "ضد الموتى", bane_of_arthropods: "ضد الحشرات", knockback: "دفع", fire_aspect: "لهب", looting: "نهب", density: "كثافة", breach: "اختراق الدرع", wind_burst: "عصفة ريح", lunge: "اندفاع",
  efficiency: "كفاءة", fortune: "حظ", silk_touch: "لمسة حرير", power: "قوة", punch: "لكمة", flame: "سهم ناري", infinity: "لانهاية", multishot: "ثلاث سهام", piercing: "اختراق", quick_charge: "شحن سريع",
  impaling: "طعن", riptide: "تيار", loyalty: "وفاء", channeling: "صاعقة", luck_of_the_sea: "حظ البحر", lure: "طُعم", unbreaking: "متانة", mending: "إصلاح",
};
export function enchantPrice(id, level) {
  const v = (BASE[id.replace("minecraft:", "")] ?? 0) * level ** 1.5, step = v < 1000 ? 10 : v < 10000 ? 50 : 100;
  return Math.round(v / step) * step * TIMES;
}
/** What this version of the game has. @type {{id: string, type: any}[] | undefined} */
let known;
const all = () => (known ??= Object.keys(BASE).map((id) => ({ id, type: EnchantmentTypes.get(id) })).filter((e) => e.type));

export function magicSlots(player, up) {
  return /** @type {[number, any][]} */ ([
    [26, { icon: "textures/smp/potions/pot_d_strength", name: "§d§lالجرعات", lore: ["§eاضغط للفتح"], run: () => potions(player, 0, up) }],
    [30, { icon: "textures/items/book_enchanted", name: "§d§lكتب السحر", lore: ["§eاضغط للفتح"], run: () => books(player, up) }],
    [32, { icon: iconOf("minecraft:enchanting_table"), name: "§5§lسحر اللي بإيدي", lore: ["يضيف أو يرقّي سحر", "على الغرض اللي ماسكه"], run: () => onHand(player, up) }],
    [36, { icon: "textures/items/netherite_chestplate", name: "§b§lأطقم الدروع", lore: ["دروع ألماس ونذرايت", "بأقوى سحر"], run: () => sets(player, up) }],
  ]);
}

/* ---------- books ---------- */

function books(player, up) {
  const again = () => books(player, up), c = new Chest("§0§lكتب السحر");
  all().slice(0, 45).forEach((e, i) => c.set(i, { icon: "textures/items/book_enchanted", name: `§d${pretty(e.id)}`, lore: [`§b${AR[e.id]}`, `المستويات: §f1 - ${e.type.maxLevel}`, `من ${coins(enchantPrice(e.id, 1))}`], run: () => levels(player, e, again) }));
  return c.set(45, back(up)).set(49, purse(player)).set(53, close).show(player);
}
function levels(player, e, up) {
  const c = new Chest(`§0§l${pretty(e.id)}`);
  for (let l = 1; l <= e.type.maxLevel; l++) c.set(19 + l, { icon: "textures/items/book_enchanted", amount: l, name: `§d${pretty(e.id)} ${roman(l)}`, lore: [`§b${AR[e.id]}`, coins(enchantPrice(e.id, l)), "§eاضغط للشراء"], run: () => {
    sellOne(player, () => make("minecraft:enchanted_book", 1, { [e.id]: l }), enchantPrice(e.id, l), `كتاب ${AR[e.id]} ${roman(l)}`);
    return levels(player, e, up);
  } });
  return c.set(45, back(up)).set(49, purse(player)).set(53, close).show(player);
}
/** Makes the item first, so a failure never costs money. */
function sellOne(player, build, price, name) {
  if (shut(player)) return false;
  if (!invOf(player).emptySlotsCount) return no(player, "حقيبتك ممتلئة."), false;
  const item = build();
  if (!charge(player, price)) return false;
  invOf(player).addItem(item);
  say(player, `§aاشتريت §f${name}`);
  return true;
}

/* ---------- the item in hand ---------- */

/** The next level of every enchantment that fits: [enchantment, level, price]. */
export function fitting(item) {
  const has = Object.fromEntries(enchantsOf(item).map((e) => [e.type.id.replace("minecraft:", ""), e.level])), out = [];
  if (item.maxAmount !== 1 || !item.getComponent("minecraft:enchantable")) return out;
  for (const e of all()) {
    const cur = has[e.id] ?? 0;
    if (cur >= e.type.maxLevel) continue;
    const trial = item.clone(), slot = trial.getComponent("minecraft:enchantable");
    if (cur) slot.removeEnchantment(e.type);
    let fits = false;
    try {
      fits = slot.canAddEnchantment({ type: e.type, level: cur + 1 });
    } catch {
      // the game throws instead of saying no for some pairs, such as Smite on Sharpness
    }
    if (fits) out.push([e, cur + 1, enchantPrice(e.id, cur + 1) - enchantPrice(e.id, cur)]);
  }
  return out;
}
function onHand(player, up) {
  const at = player.selectedSlotIndex, item = invOf(player).getItem(at), again = () => onHand(player, up), list = item ? fitting(item) : [];
  const c = new Chest("§0§lسحر اللي بإيدي");
  if (!list.length) c.set(22, { icon: "textures/blocks/barrier", name: item ? "§cماكو سحر يركب عليه" : "§cامسك سلاح أو عدة بإيدك" });
  list.slice(0, 36).forEach(([e, level, price], i) => c.set(9 + i, { icon: "textures/items/book_enchanted", amount: level, name: `§d${pretty(e.id)} ${roman(level)}`, lore: [`§b${AR[e.id]}`, coins(price), "§eاضغط للإضافة"], run: () => {
    if (shut(player)) return;
    const inv = invOf(player), now = inv.getItem(at);
    // the same item, with the same step still to take?
    if (!now || now.typeId !== item.typeId || !fitting(now).some(([f, l]) => f.id === e.id && l === level)) return no(player, "الغرض تغيّر مكانه."), again();
    const slot = now.getComponent("minecraft:enchantable");
    if (level > 1) slot.removeEnchantment(e.type);
    slot.addEnchantment({ type: e.type, level });
    if (charge(player, price)) {
      inv.setItem(at, now);
      say(player, `§aانضاف §d${AR[e.id]} ${roman(level)}`);
    }
    return again();
  } }));
  if (item) c.set(4, { icon: iconOf(item.typeId), name: `§f${pretty(item.typeId)}`, lore: enchantsOf(item).map((e) => `§d${pretty(e.type.id)} ${roman(e.level)}`) });
  return c.set(45, back(up)).set(49, purse(player)).set(53, close).show(player);
}

/* ---------- potions ---------- */

/** @type {[string, string, string, number][]} */
const FORMS = [["d", "Consume", "للشرب", 1], ["s", "ThrownSplash", "للرمي", 1.2], ["l", "ThrownLingering", "سحابة", 1.5]];
/** [icon, Arabic name, [game's effect id, what is special, price][]] @type {[string, string, [string, string, number][]][]} */
const POTIONS = [
  ["strength", "قوة", [["strength", "I", 4000], ["long_strength", "I طويلة", 6000], ["strong_strength", "II", 7500]]],
  ["regeneration", "تجديد", [["regeneration", "I", 2500], ["long_regeneration", "I طويلة", 3500], ["strong_regeneration", "II", 4500]]],
  ["turtle_master", "سيد السلاحف", [["turtle_master", "I", 3000], ["long_turtle_master", "I طويلة", 4000], ["strong_turtle_master", "II", 5000]]],
  ["healing", "شفاء", [["healing", "I", 1200], ["strong_healing", "II", 2400]]],
  ["fire_resistance", "مقاومة النار", [["fire_resistance", "I", 1500], ["long_fire_resistance", "I طويلة", 2200]]],
  ["invisibility", "اختفاء", [["invisibility", "I", 1500], ["long_invisibility", "I طويلة", 2200]]],
  ["swiftness", "سرعة", [["swiftness", "I", 1000], ["long_swiftness", "I طويلة", 1500], ["strong_swiftness", "II", 2000]]],
  ["slow_falling", "سقوط بطيء", [["slow_falling", "I", 900], ["long_slow_falling", "I طويلة", 1300]]],
  ["leaping", "قفز", [["leaping", "I", 600], ["long_leaping", "I طويلة", 900], ["strong_leaping", "II", 1200]]],
  ["water_breathing", "تنفس بالماي", [["water_breathing", "I", 600], ["long_water_breathing", "I طويلة", 900]]],
  ["night_vision", "رؤية ليلية", [["nightvision", "I", 600], ["long_nightvision", "I طويلة", 900]]],
  ["poison", "سم", [["poison", "I", 3000], ["long_poison", "I طويلة", 4000], ["strong_poison", "II", 7500]]],
  ["decay", "ذبول", [["wither", "II", 3500]]],
  ["harming", "ضرر", [["harming", "I", 1500], ["strong_harming", "II", 3000]]],
  ["slowness", "بطء", [["slowness", "I", 900], ["long_slowness", "I طويلة", 1300], ["strong_slowness", "IV", 1800]]],
  ["weakness", "ضعف", [["weakness", "I", 900], ["long_weakness", "I طويلة", 1300]]],
];
export const potionList = () => POTIONS.flatMap(([, , v]) => v.map(([id]) => id));
export const brew = (id, form) => Potions.resolve(`minecraft:${id}`, FORMS[form][1]);

function potions(player, form, up) {
  const [key, , word, mul] = FORMS[form], c = new Chest(`§0§lالجرعات - ${word}`), again = (f = form) => potions(player, f, up);
  FORMS.forEach(([k, , w], i) => c.set(3 + i, { icon: `textures/smp/potions/pot_${k}_healing`, name: `§f${w}`, green: i === form, run: () => again(i) }));
  let at = 9;
  for (const [icon, name, kinds] of POTIONS) for (const [id, what, base] of kinds) {
    const price = Math.round((base * mul) / 50) * 50 * TIMES;
    c.set(at++, { icon: `textures/smp/potions/pot_${key}_${icon}`, name: `§d${name} ${what}`, lore: [coins(price), "§eاضغط للشراء"], run: () => (sellOne(player, () => brew(id, form), price, `جرعة ${name}`), again()) });
  }
  return c.set(45, back(up)).set(49, purse(player)).set(53, close).show(player);
}

/* ---------- armour sets ---------- */

const COMMON = { protection: 4, unbreaking: 3, mending: 1 };
const PIECES = [["helmet", { ...COMMON, respiration: 3, aqua_affinity: 1 }], ["chestplate", COMMON], ["leggings", { ...COMMON, swift_sneak: 3 }], ["boots", { ...COMMON, feather_falling: 4, depth_strider: 3 }]];
export const pieceCost = (id, ench) => wares.get(id).buy + Object.entries(ench).reduce((s, [e, l]) => s + enchantPrice(e, l), 0);
function sets(player, up) {
  const c = new Chest("§0§lأطقم الدروع"), again = () => sets(player, up);
  [["diamond", "§bألماس"], ["netherite", "§8نذرايت"]].forEach(([m, name], row) => {
    const parts = PIECES.map(([p, e]) => /** @type {[string, any]} */ ([`minecraft:${m}_${p}`, e])), total = parts.reduce((s, [id, e]) => s + pieceCost(id, e), 0);
    parts.forEach(([id, e], i) => c.set(19 + row * 9 + i, { icon: iconOf(id), name: `§f${pretty(id)}`, lore: [...Object.entries(e).map(([k, l]) => `§d${pretty(k)} ${roman(l)}`), coins(pieceCost(id, e))], run: () => (sellOne(player, () => make(id, 1, e), pieceCost(id, e), pretty(id)), again()) }));
    c.set(24 + row * 9, { icon: iconOf(parts[1][0]), amount: 4, green: true, name: `§lالطقم كامل - ${name}`, lore: [coins(total), rec(player).money >= total ? "§eاضغط للشراء" : "§cفلوسك ما تكفي"], run: () => {
      if (!shut(player)) {
        if (invOf(player).emptySlotsCount < 4) no(player, "تحتاج 4 أماكن فارغة.");
        else {
          const items = parts.map(([id, e]) => make(id, 1, e));
          if (charge(player, total)) {
            for (const it of items) invOf(player).addItem(it);
            say(player, "§aاشتريت الطقم كامل!");
          }
        }
      }
      return again();
    } });
  });
  return c.set(4, purse(player)).set(45, back(up)).set(53, close).show(player);
}
