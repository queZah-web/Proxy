// The magic shelves of the shop: enchantment prices, books and potions.
import { EnchantmentTypes, Potions } from "@minecraft/server";
import { STAR_COST, UPGRADE_PCT } from "./config.js";
import { Chest, back, close } from "./chest.js";
import { iconOf } from "./prices.js";
import { invOf, make, pretty, roman, coins } from "./items.js";
import { purse, shut, charge } from "./shop.js";
import { no, cash } from "./notice.js";
import { openGear, openHand } from "./gear.js";

/** Potions cost this many times their listed base. */
const TIMES = 3;
/**
 * Price of the highest level; the ones below are cheaper. Together with the plain
 * piece a fully upgraded one costs 18-25 thousand in diamond and 30-40 in
 * netherite, the stars of the tools included (tests/run.mjs checks every piece).
 */
const TOP = {
  protection: 4000, fire_protection: 2000, blast_protection: 2000, projectile_protection: 2000, thorns: 1500, respiration: 1000, aqua_affinity: 1000,
  feather_falling: 1200, depth_strider: 1200, frost_walker: 1200, soul_speed: 1200, swift_sneak: 1500,
  sharpness: 3500, smite: 2500, bane_of_arthropods: 1500, knockback: 800, fire_aspect: 1500, looting: 2500, density: 3000, breach: 3000, wind_burst: 2500, lunge: 1500,
  efficiency: 3000, fortune: 3000, silk_touch: 2500, power: 3500, punch: 1000, flame: 1500, infinity: 3000, multishot: 1500, piercing: 1200, quick_charge: 1500,
  impaling: 2500, riptide: 1500, loyalty: 1500, channeling: 2000, luck_of_the_sea: 1200, lure: 1000, unbreaking: 2000, mending: 3000,
};
export const AR = {
  protection: "حماية", fire_protection: "حماية من النار", blast_protection: "حماية من الانفجار", projectile_protection: "حماية من السهام", thorns: "أشواك", respiration: "تنفس", aqua_affinity: "تآلف مائي",
  feather_falling: "سقوط خفيف", depth_strider: "سابح الأعماق", frost_walker: "ماشي الجليد", soul_speed: "سرعة الأرواح", swift_sneak: "تسلل سريع",
  sharpness: "حدة", smite: "ضد الموتى", bane_of_arthropods: "ضد الحشرات", knockback: "دفع", fire_aspect: "لهب", looting: "نهب", density: "كثافة", breach: "اختراق الدرع", wind_burst: "عصفة ريح", lunge: "اندفاع",
  efficiency: "كفاءة", fortune: "حظ", silk_touch: "لمسة حرير", power: "قوة", punch: "لكمة", flame: "سهم ناري", infinity: "لانهاية", multishot: "ثلاث سهام", piercing: "اختراق", quick_charge: "شحن سريع",
  impaling: "طعن", riptide: "تيار", loyalty: "وفاء", channeling: "صاعقة", luck_of_the_sea: "حظ البحر", lure: "طُعم", unbreaking: "متانة", mending: "إصلاح",
};
const tops = new Map();
const topLevel = (id) => {
  if (!tops.has(id)) tops.set(id, EnchantmentTypes.get(id)?.maxLevel ?? 1);
  return tops.get(id);
};
/** At this share of the list price (/opr), to the next fifty. */
const share = (v) => Math.max(50, Math.round((v * UPGRADE_PCT) / 5000) * 50);
export function enchantPrice(id, level) {
  const name = id.replace("minecraft:", "");
  return share((TOP[name] ?? 0) * (level / topLevel(name)) ** 1.25);
}
/** Star k (1-5) of a tool, on top of the one before. */
export const starPrice = (k) => share(STAR_COST[k - 1]);
/** What this version of the game has. @type {{id: string, type: any}[] | undefined} */
let known;
export const all = () => (known ??= Object.keys(TOP).map((id) => ({ id, type: EnchantmentTypes.get(id) })).filter((e) => e.type));

export function magicSlots(player, up) {
  return /** @type {[number, any][]} */ ([
    [26, { icon: "textures/smp/potions/pot_d_strength", name: "§d§lالجرعات", lore: ["§eاضغط للفتح"], run: () => potions(player, 0, up) }],
    [30, { icon: "textures/items/book_enchanted", name: "§d§lكتب السحر", lore: ["§eاضغط للفتح"], run: () => books(player, up) }],
    [32, { icon: iconOf("minecraft:enchanting_table"), name: "§5§lطوّر اللي بإيدي", lore: ["يضيف أو يرقّي سحر", "على الغرض اللي ماسكه"], run: () => openHand(player, up) }],
    [36, { icon: "textures/items/netherite_chestplate", name: "§b§lالعُدد والدروع المطورة", green: true, lore: ["تختار القطعة وتطويراتها", "وتشتريها جاهزة", "§eاضغط للفتح"], run: () => openGear(player, up) }],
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
  cash(player, -price, `شراء §f${name}`);
  return true;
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
