// What an admin may change while the server runs (/opr): numbers, switches and
// single goods of the shop. Saved with the world, put in place at load.
import * as C from "./config.js";
import { meta, saveMeta } from "./store.js";
import { wares } from "./prices.js";
import { no } from "./notice.js";

/** Every switch: [key, name, icon]. A missing key means "on". @type {[string, string, string][]} */
export const SWITCHES = [
  ["shop", "المتجر", "textures/items/emerald"],
  ["sell", "بيع الأغراض", "textures/items/gold_ingot"],
  ["auction", "المزاد", "textures/items/name_tag"],
  ["gear", "العدد المطورة والتطوير", "textures/items/netherite_chestplate"],
  ["pay", "تحويل الفلوس", "textures/items/paper"],
  ["gens", "السبونرات", "textures/smp/spawners/zombie"],
  ["tools", "عدد التعدين", "textures/items/diamond_pickaxe"],
  ["daily", "الجائزة اليومية", "textures/items/gold_nugget"],
  ["kits", "الأطقم المجانية", "textures/items/iron_sword"],
  ["crates", "صناديق الحظ", "textures/smp/blocks/purple_shulker_box"],
  ["bounty", "المطلوبين", "textures/items/diamond_sword"],
  ["homes", "البيوت", "textures/items/bed_red"],
  ["visits", "زيارة اللاعبين", "textures/items/ender_pearl"],
  ["back", "الرجوع لمكان الموت", "textures/items/compass_item"],
  ["wild", "الانتقال العشوائي", "textures/items/ender_eye"],
  ["wars", "إعلان الحروب", "textures/items/netherite_sword"],
  ["claims", "ضم القطاعات", "textures/items/map_filled"],
  ["light", "برج النور", "textures/items/diamond"],
  ["dark", "برج الظلام", "textures/items/netherite_ingot"],
  ["event", "ساحة الفعاليات", "textures/items/nether_star"],
  ["totem", "توتم الفعاليات بالنص", "textures/items/totem"],
  ["strike", "الضرب والدمج مثل Java", "textures/items/iron_sword"],
  ["timing", "وقت كل سلاح مثل Java (إذا طافي: رقم شحن الضربة)", "textures/items/clock_item"],
  ["sweep", "ضربة السيف الواسعة (Sweeping)", "textures/items/diamond_sword"],
  ["numbers", "أرقام الدمج فوگ المضروب", "textures/items/redstone_dust"],
  ["regen", "رجوع الدم مثل Java (حسب الأكل والتشبع)", "textures/items/apple_golden"],
  ["packs", "حقائب الظهر", "textures/nations/items/pack_large"],
  ["ships", "السفن الطائرة", "textures/nations/items/ship_large"],
  ["siege", "مدافع السفن تكسر أرض العدو بالحرب", "textures/nations/items/cannonball"],
  ["crash", "انفجار السفينة إذا اصطدمت بسرعة", "textures/items/fireball"],
  ["flags", "بناء العلم العملاق", "textures/nations/globe"],
  ["end", "بوابة الإيند باللوبي", "textures/items/ender_eye"],
  ["ends", "باقي بوابات الإيند بالعالم", "textures/items/ender_pearl"],
];
/** These stay shut until an admin opens them. */
const SHUT = new Set(["end", "ends", "siege"]);
export const isOff = (key) => !!(meta.off?.[key] ?? SHUT.has(key));
/** Told whenever a switch moved. @type {(() => any)[]} */
const watchers = [];
export const onSwitch = (fn) => watchers.push(fn);
/** First line of whatever a switch covers: true, and the player is told, when it is off. */
export function closed(player, key) {
  if (!isOff(key)) return false;
  no(player, `${SWITCHES.find((s) => s[0] === key)?.[1] ?? "هذا الشي"}: طافي من الإدارة.`);
  return true;
}
export function flip(key) {
  meta.off = { ...meta.off, [key]: isOff(key) ? 0 : 1 };
  saveMeta();
  for (const fn of watchers) fn();
}

/** The numbers, by page: [key, name, lowest, highest, unit]. @type {[string, string, [string, string, number, number, string][]][]} */
export const NUMBERS = [
  ["§6الفلوس", "textures/items/gold_ingot", [
    ["BUY_PCT", "أسعار الشراء بالمتجر", 100, 1000, "%"], ["SELL_PCT", "أسعار البيع للمتجر", 10, 100, "%"], ["UPGRADE_PCT", "أسعار التطويرات والسحر", 10, 1000, "%"],
    ["START_MONEY", "فلوس اللاعب الجديد", 0, 1000000, "$"], ["PAY_CITIZEN", "راتب المواطن", 0, 100000, "$"], ["PAY_EVERY_MIN", "كل كم دقيقة ينزل الراتب", 1, 240, "دقيقة"],
    ["PAY_SECTOR", "دخل القطاع للخزينة", 0, 100000, "$"], ["BOUNTY_MIN", "أقل مكافأة على مطلوب", 100, 1000000, "$"], ["MAX_TAX", "أعلى ضريبة", 0, 90, "%"],
  ]],
  ["§bالدول والحرب", "textures/items/netherite_sword", [
    ["MAX_MEMBERS", "لاعبين الدولة الوحدة", 1, 50, ""], ["SWITCH_HOURS", "الانتظار بعد ترك دولة", 0, 720, "ساعة"], ["INACTIVE_DAYS", "أيام غياب الرئيس قبل استبداله", 1, 90, "يوم"],
    ["SECTOR_COST", "سعر ضم القطاع", 0, 1000000, "$"], ["SECTOR_BASE", "قطاعات الدولة (وفوگها عدد الأعضاء)", 0, 100, ""], ["WAR_COST", "سعر إعلان الحرب", 0, 1000000, "$"],
    ["WAR_PREP_MIN", "التجهيز قبل الحرب", 0, 60, "دقيقة"], ["WAR_MIN", "مدة الحرب", 5, 240, "دقيقة"], ["WAR_COOLDOWN_MIN", "الراحة بين حربين", 0, 1440, "دقيقة"],
    ["WAR_LOOT_MAX", "أعلى غنيمة", 0, 10000000, "$"], ["BIG_FLAG_COST", "سعر العلم العملاق", 0, 1000000, "$"],
  ]],
  ["§aاللاعب", "textures/items/diamond_boots", [
    ["TELEPORT_SEC", "الانتظار قبل الانتقال", 0, 60, "ثانية"], ["COMBAT_SEC", "وقت القتال", 5, 120, "ثانية"], ["SWING_MS", "شحن الضربة إذا «وقت كل سلاح» طافي", 300, 3000, "ملي ثانية"], ["WILD_COOLDOWN_SEC", "بين انتقالين عشوائيين", 0, 3600, "ثانية"],
    ["MAX_HOMES", "عدد البيوت", 0, 20, ""], ["MAX_PLOTS", "مناطق حماية البناء", 0, 20, ""], ["PLOT_SIDE", "أطول ضلع للمنطقة", 8, 200, "بلوكة"],
    ["MAX_LISTINGS", "عروض اللاعب بالمزاد", 1, 50, ""], ["LISTING_HOURS", "مدة العرض", 1, 240, "ساعة"], ["ASK_SEC", "وقت الرد على الزيارة", 10, 600, "ثانية"],
    ["GEN_EACH", "سبونرات اللاعب", 0, 100, ""], ["GEN_HOURS", "شغل السبونر بغياب صاحبه", 1, 168, "ساعة"],
  ]],
  ["§cالأبراج", "textures/items/nether_star", [
    ["TOWER_HARD_PCT", "صعوبة الوحوش", 25, 400, "%"], ["TOWER_LOOT_PCT", "فلوس الجوائز", 0, 1000, "%"], ["TOWER_TEAM", "أكثر لاعبين بالفريق", 1, 10, ""], ["TOWER_WAVE_MIN", "وقت الموجة", 2, 60, "دقيقة"],
  ]],
  ["§dالفعاليات", "textures/items/diamond_sword", [
    ["DUEL_WAIT_SEC", "التجهيز قبل القتال", 10, 300, "ثانية"], ["DUEL_TOTEM_SEC", "كل كم ثانية ينزل توتم", 20, 600, "ثانية"], ["DUEL_PRIZE", "جائزة كل فائز", 0, 10000000, "$"],
  ]],
  ["§3السفن الطائرة", "textures/nations/items/ship_large", [
    ["SHIP_BOOM", "قوة القذيفة", 1, 8, ""], ["SHIP_CRASH", "قوة انفجار الاصطدام", 1, 12, ""], ["SHIP_BURN_PCT", "صرف الوقود", 10, 500, "%"], ["SHIP_REPAIR", "تصليح أكبر سفينة محطمة", 0, 10000000, "$"],
  ]],
];
const DEFAULT = Object.fromEntries(NUMBERS.flatMap((g) => g[2].map(([k]) => [k, C[k]])));
export const defaultOf = (key) => DEFAULT[key];
export function setNumber(key, value) {
  C.tune(key, value);
  meta.tune = { ...meta.tune, [key]: value };
  if (value === DEFAULT[key]) delete meta.tune[key];
  if (/_PCT$/.test(key)) reprice();
  saveMeta();
}

/* ---------- single goods ---------- */

/** Prices as the catalogue has them. @type {Map<string, [number, number]>} */
const LIST = new Map([...wares].map(([id, w]) => [id, [w.buy, w.sell]]));
/** Puts every price in place; what an admin set by hand is taken as it is. */
export function reprice() {
  for (const [id, w] of wares) {
    const [buy, sell] = LIST.get(id) ?? [w.buy, w.sell], own = meta.goods?.[id];
    w.buy = own?.b ?? Math.round((buy * C.BUY_PCT) / 100);
    w.sell = own?.s ?? Math.floor((sell * C.SELL_PCT) / 100);
    w.off = !!own?.off;
  }
}
/** Change one thing of the shop: {b: buy, s: sell, off}. undefined puts the list price back. */
export function setGoods(id, own) {
  meta.goods = { ...meta.goods };
  if (own) meta.goods[id] = own;
  else delete meta.goods[id];
  reprice();
  saveMeta();
}
export const listPrice = (id) => LIST.get(id);

/** Once, right after the world's data is there. */
export function applySettings() {
  for (const [k, v] of Object.entries(meta.tune ?? {})) if (k in DEFAULT) C.tune(k, v);
  reprice();
}
export function resetAll() {
  for (const k of Object.keys(DEFAULT)) C.tune(k, DEFAULT[k]);
  meta.tune = {};
  meta.goods = {};
  meta.off = {};
  reprice();
  saveMeta();
  for (const fn of watchers) fn();
}
