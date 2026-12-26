// /shop and /sell. Nothing here runs until somebody opens a menu; the one
// exception is auto sell, which listens to the inventory only while at least
// one online player has it switched on.
import { world, system } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { rec, nations, savePlayer } from "./store.js";
import { say, no, cash } from "./notice.js";
import * as P from "./politics.js";
import { inCombat } from "./protect.js";
import { Chest, back, close, next, prev, showLatest } from "./chest.js";
import { wares, shelves, fight, generators, ships, packs, iconOf, maxOf } from "./prices.js";
import { invOf, isPlain, count, take, room, give, coins, num, enchantsOf, pretty } from "./items.js";
import { magicSlots } from "./magic.js";
import { fits, preset, fullCost, openForge } from "./gear.js";
import { openAuction } from "./auction.js";
import { closed } from "./settings.js";

export const purse = (player) => ({ icon: "textures/items/gold_nugget", name: "§6فلوسك", lore: [coins(rec(player).money)] });

/** Shops are shut in the middle of a fight. */
export function shut(player) {
  const c = inCombat(player.id);
  if (c) no(player, `انت بقتال! المتجر يفتح بعد ${c} ثانية.`);
  return c > 0;
}
/** Takes the price, or says what is missing. */
export function charge(player, price) {
  if (P.money(player.id, -price)) return true;
  no(player, `فلوسك ما تكفي، تحتاج $${num(price)}`);
  return false;
}
/** Pays for something sold; the nation takes its tax. Returns what the player got. */
export function earn(player, total) {
  const p = rec(player), tax = p.nat ? Math.floor((total * nations[p.nat].tax) / 100) : 0;
  P.money(player.id, total - tax);
  if (tax) P.treasury(p.nat, tax);
  return total - tax;
}
const taxOf = (player) => (rec(player).nat ? nations[rec(player).nat].tax : 0);

export async function ask(player, title, label, max, start = "") {
  const r = await showLatest(player, new ModalFormData().title(title).textField(`${label}\n§7الحد: ${num(max)}`, "0", { defaultValue: String(start) }).submitButton("تأكيد"));
  if (!r || r.canceled) return 0;
  const raw = String(r.formValues?.[0] ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,\s]/g, "");
  const n = /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
  if (n && n <= max) return n;
  no(player, "الرقم غير صحيح.");
  return 0;
}

/* ---------- the shop ---------- */

// where every shelf sits: blocks, nature, gear, the rest
const PLACE = {
  stone: 9, earth: 10, wood: 11, glass: 12, wool: 13, concrete: 14, colors: 15, nether: 16, lighting: 17,
  ores: 19, farming: 20, saplings: 21, plants: 22, ocean: 23, food: 24, mobs: 25,
  weapons: 27, tools: 28, armor: 29, pvp: 31, redstone: 33, transport: 34, utility: 35,
  magic: 37, deco: 38, shulkers: 39, special: 40, collect: 41, eggs: 42, gen: 43, ships: 18, packs: 44,
};
const priceLines = (player, w) => [`§aشراء: ${coins(w.buy)}`, w.sell ? `§cبيع: ${coins(w.sell, "c")}` : "§8ما ينباع للمتجر"];

const bagTrade = (chest, player) => chest.bag(
  (it) => {
    const w = wares.get(it.typeId);
    return w ? [...priceLines(player, w), "§eاضغط للشراء أو البيع"] : ["§8مو بالمتجر"];
  },
  (_, it) => {
    const w = it && wares.get(it.typeId);
    return w ? trade(player, w, () => openShop(player)) : openShop(player);
  },
);

export function openShop(player) {
  if (closed(player, "shop")) return;
  if (shut(player)) return;
  const again = () => openShop(player), c = new Chest("§0§lالمتجر");
  c.set(4, purse(player));
  for (const s of [...shelves, fight, generators, ships, packs])
    c.set(PLACE[s.id], { icon: s.icon, name: s.name, lore: [`${s.list.length} غرض`, "§eاضغط للفتح"], green: s.id === "pvp", run: () => shelf(player, s, 0, again) });
  for (const [i, slot] of magicSlots(player, again)) c.set(i, slot);
  c.set(45, { icon: iconOf("minecraft:hopper"), name: "§d§lالبيع التلقائي", lore: ["أغراض تختارها تنباع", "وحدها أول ما تاخذها"], run: () => openAuto(player) });
  c.set(47, { icon: iconOf("minecraft:gold_ingot"), name: "§6§lبيع أغراضي", lore: ["§eاضغط للفتح"], run: () => openSell(player) });
  c.set(49, { icon: "textures/items/spyglass", name: "§e§lبحث", lore: ["بالعربي أو الإنجليزي"], run: () => search(player) });
  c.set(51, { icon: "textures/items/emerald", name: "§b§lالمزاد", lore: ["بيع وشراء بين اللاعبين"], run: () => openAuction(player) });
  c.set(53, close);
  return bagTrade(c.glass(), player).show(player);
}

// people type hamza and taa marbuta in different ways
const plainText = (s) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[\s_]+/g, " ").trim();
export const find = (words) => {
  const q = plainText(words).split(" ");
  return [...wares.values()].filter((w) => {
    const text = plainText(`${w.name} ${w.id.replace(/^[^:]*:/, "")} ${w.ar}`);
    return q.every((k) => text.includes(k));
  });
};
async function search(player) {
  const r = await showLatest(player, new ModalFormData().title("بحث بالمتجر").textField("اسم الغرض", "ألماس / diamond").submitButton("بحث"));
  const q = String((r && !r.canceled && r.formValues?.[0]) || "").slice(0, 40);
  if (!plainText(q)) return openShop(player);
  return shelf(player, { name: `§0بحث: ${q}`, list: find(q) }, 0, () => openShop(player));
}

const PER = 45;
function shelf(player, s, page, up) {
  const pages = Math.max(1, Math.ceil(s.list.length / PER)), c = new Chest(`§0§l${s.name.replace(/§./g, "")} §r§8${page + 1}/${pages}`);
  s.list.slice(page * PER, (page + 1) * PER).forEach((w, i) =>
    c.set(i, { icon: w.icon, name: `§f${w.name}`, lore: [...(w.ar ? [`§b${w.ar}`] : []), ...priceLines(player, w), "§eاضغط للشراء أو البيع"], run: () => trade(player, w, () => shelf(player, s, page, up)) }));
  if (!s.list.length) c.set(22, { icon: "textures/blocks/barrier", name: "§cماكو نتائج" });
  c.set(45, back(up)).set(47, prev(() => shelf(player, s, page - 1, up), page, pages)).set(49, purse(player)).set(51, next(() => shelf(player, s, page + 1, up), page, pages)).set(53, close);
  return bagTrade(c, player).show(player);
}

function trade(player, w, up) {
  const again = () => trade(player, w, up), money = rec(player).money, max = maxOf(w), have = w.sell ? count(player, w.id) : 0;
  const c = new Chest(`§0§l${w.name}`).set(4, purse(player));
  c.set(13, { icon: w.icon, name: `§f§l${w.name}`, lore: [...(w.ar ? [`§b${w.ar}`] : []), ...priceLines(player, w), ...(w.sell ? [`عندك: §f${have}`] : [])] });
  c.set(19, { icon: "textures/smp/pane_lime", name: "§a§lشراء" });
  (max === 1 ? [1] : max === 16 ? [1, 4, 8, 16] : [1, 8, 16, 32, 64]).forEach((n, i) =>
    c.set(20 + i, { icon: w.icon, amount: n, name: `§aشراء x${n}`, lore: [coins(w.buy * n), money >= w.buy * n ? "§eاضغط للشراء" : "§cفلوسك ما تكفي"], run: () => (buy(player, w, n), again()) }));
  if (max === 1 && fits(w.id).length) {
    c.set(22, { icon: "textures/items/book_enchanted", name: "§d§lشراء مطور", lore: ["تختار التطويرات بنفسك", "§eاضغط للفتح"], run: () => openForge(player, w.id, again, preset(w.id, 0.6)) });
    c.set(23, { icon: w.icon, green: true, name: "§a§lمطور كامل", lore: [coins(fullCost(w.id)), "§eاضغط للعرض والشراء"], run: () => openForge(player, w.id, again) });
  } else c.set(25, { icon: "textures/items/name_tag", name: "§aكمية ثانية", run: async () => {
    const most = Math.min(Math.floor(rec(player).money / w.buy), room(player, w.id));
    if (most < 1) no(player, rec(player).money < w.buy ? "فلوسك ما تكفي." : "حقيبتك ممتلئة.");
    else {
      const n = await ask(player, `شراء ${w.name}`, "كم تريد؟", most);
      if (n) buy(player, w, n);
    }
    return again();
  } });
  if (w.sell) {
    c.set(28, { icon: "textures/smp/pane_orange", name: "§6§lبيع", lore: taxOf(player) ? [`ضريبة دولتك: §e${taxOf(player)}%`] : [] });
    (max === 1 ? [1] : [1, 8, 16, 32, 64]).forEach((n, i) =>
      c.set(29 + i, { icon: w.icon, amount: n, name: `§6بيع x${n}`, lore: [coins(w.sell * n), have >= n ? "§eاضغط للبيع" : "§cما عندك هالكمية"], run: () => (sell(player, w, n), again()) }));
    c.set(34, { icon: "textures/items/gold_ingot", name: "§6§lبيع الكل", lore: [`${have} = ${coins(w.sell * have)}`], run: () => (sell(player, w, count(player, w.id)), again()) });
  }
  return bagTrade(c.set(45, back(up)).set(53, close), player).show(player);
}

export function buy(player, w, n) {
  if (closed(player, "shop")) return;
  if (w.off) return no(player, "هذا الغرض موقوف من الإدارة.");
  if (shut(player)) return;
  if (room(player, w.id) < n) return no(player, "حقيبتك ما تكفي لهالكمية.");
  if (!charge(player, w.buy * n)) return;
  give(player, w.id, n);
  cash(player, -w.buy * n, `شراء §f${w.cat === "ships" || w.cat === "packs" ? w.name : w.ar || w.name} x${n}`);
}
export function sell(player, w, n) {
  if (closed(player, "sell")) return;
  if (w.off) return no(player, "هذا الغرض موقوف من الإدارة.");
  if (shut(player)) return;
  if (n < 1 || count(player, w.id) < n) return no(player, "ما عندك هالكمية.");
  const got = earn(player, take(player, w.id, n) * w.sell);
  cash(player, got, `بيع §f${w.ar || w.name} x${n}`);
}

/* ---------- /sell ---------- */

/** One walk over the inventory; from slot 9 the hotbar is left alone. */
function sellable(player, from = 0) {
  const inv = invOf(player), found = new Map();
  for (let i = from; i < inv.size; i++) {
    const it = inv.getItem(i), w = it && wares.get(it.typeId);
    if (!w?.sell || !isPlain(it)) continue;
    const f = found.get(w) ?? { w, n: 0, slots: [] };
    f.n += it.amount;
    f.slots.push(i);
    found.set(w, f);
  }
  return [...found.values()].sort((a, b) => b.n * b.w.sell - a.n * a.w.sell);
}
const worth = (list) => list.reduce((s, f) => s + f.n * f.w.sell, 0);

/** /sell all: everything plain, but never the hotbar. */
export function sellAll(player) {
  if (closed(player, "sell")) return;
  if (shut(player)) return;
  const list = sellable(player, 9);
  if (!list.length) return no(player, "ماكو شي ينباع بحقيبتك (الشريط السفلي ما نبيعه).");
  sellFound(player, list);
}
function sellFound(player, list) {
  const inv = invOf(player), total = worth(list), n = list.reduce((s, f) => s + f.n, 0);
  for (const f of list) for (const i of f.slots) inv.setItem(i, undefined);
  cash(player, earn(player, total), `بيع §f${list.length === 1 ? list[0].w.ar || list[0].w.name : "أغراض"} x${n}`);
}

/**
 * Used tools and gear: less for wear. Enchantments add nothing: an enchanting
 * table or a librarian makes them for next to nothing, so paying for them was a
 * way to print money. Players sell those to each other at the auction.
 */
export function gearWorth(item) {
  const w = wares.get(item.typeId);
  if (!w?.sell || item.maxAmount !== 1 || item.lockMode !== "none" || item.keepOnDeath || item.getLore().length || item.getComponent("minecraft:inventory")) return 0;
  const d = item.getComponent("minecraft:durability");
  return Math.floor(w.sell * (d ? Math.max(0.1, 1 - d.damage / d.maxDurability) : 1));
}

export function sellSlot(player, slot, item, up = () => {}) {
  if (closed(player, "sell")) return;
  if (shut(player)) return;
  if (!item) return no(player, "الغرض تغير مكانه."), up();
  const w = wares.get(item.typeId);
  if (w?.sell && isPlain(item)) {
    invOf(player).setItem(slot, undefined);
    cash(player, earn(player, item.amount * w.sell), `بيع §f${w.ar || w.name} x${item.amount}`);
    return up();
  }
  const value = gearWorth(item);
  if (!value) return no(player, item.typeId === "minecraft:enchanted_book" ? "المتجر ما يشتري كتب السحر، بيعها بالمزاد." : "هذا الغرض ما ينباع للمتجر."), up();
  // a tool with a history: ask first, and sell only that very item
  const name = item.nameTag ?? pretty(item.typeId);
  return new Chest("§0§lتبيع هذا الغرض؟")
    .set(13, { icon: iconOf(item.typeId), name: `§f${name}`, lore: [coins(value), ...(enchantsOf(item).length ? ["§eالسحر ما ينحسب، بالمزاد تبيعه أغلى"] : [])] })
    .set(29, { icon: "textures/smp/pane_lime", name: "§a§lنعم، بيعه", run: () => {
      const now = invOf(player).getItem(slot);
      if (!now || now.typeId !== item.typeId || now.nameTag !== item.nameTag || gearWorth(now) !== value) no(player, "الغرض تغير مكانه.");
      else if (!shut(player)) {
        invOf(player).setItem(slot, undefined);
        cash(player, earn(player, value), `بيع §f${name}`);
      }
      return up();
    } })
    .set(33, { icon: "textures/smp/pane_red", name: "§c§lلا", run: up })
    .show(player);
}
export const sellHand = (player) => sellSlot(player, player.selectedSlotIndex, invOf(player).getItem(player.selectedSlotIndex));

export function openSell(player) {
  if (closed(player, "sell")) return;
  if (shut(player)) return;
  const again = () => openSell(player), list = sellable(player), bagOnly = sellable(player, 9), tax = taxOf(player), c = new Chest("§0§lبيع الأغراض");
  list.slice(0, 45).forEach(({ w, n }, i) =>
    c.set(i, { icon: w.icon, amount: n, name: `§f${w.name}`, lore: [...(w.ar ? [`§b${w.ar}`] : []), `عندك: §f${n}`, `المجموع: ${coins(n * w.sell)}`, "§eاضغط لاختيار الكمية"], run: () => trade(player, w, again) }));
  if (!list.length) c.set(22, { icon: "textures/blocks/barrier", name: "§cماكو شي ينباع", lore: ["الأسعار بالمتجر"] });
  c.set(45, back(() => openShop(player)));
  c.set(46, purse(player));
  c.set(48, { icon: "textures/items/book_normal", name: "§eشلون تبيع؟", lore: ["اضغط غرض من حقيبتك جوه", "حتى ينباع كله مرة وحدة.", ...(tax ? [`ضريبة دولتك: §e${tax}%`] : [])] });
  c.set(49, { icon: "textures/items/emerald", name: "§a§lبيع كل الحقيبة", lore: [coins(worth(bagOnly)), "الشريط السفلي ما ينباع"], green: bagOnly.length > 0, run: () => (sellAll(player), again()) });
  c.set(51, { icon: iconOf("minecraft:hopper"), name: "§d§lالبيع التلقائي", run: () => openAuto(player) });
  c.set(53, close);
  return c.bag(
    (it) => {
      const w = wares.get(it.typeId);
      if (w?.sell && isPlain(it)) return [`${coins(w.sell * it.amount)}`, "§eاضغط للبيع"];
      const v = gearWorth(it);
      return v ? [coins(v), "§eاضغط للبيع (يسألك أول)"] : ["§8ما ينباع"];
    },
    (slot, it) => sellSlot(player, slot, it, again),
  ).show(player);
}

/* ---------- auto sell ---------- */

const MOST = 27;
/** Online players with auto sell on. @type {Map<string, Set<string>>} */
const auto = new Map();
const due = new Set();
let listener;

/** Reads the saved choice of a player who joined or changed it. */
export function syncAuto(player) {
  const a = rec(player).auto;
  if (a?.on && a.ids.length) auto.set(player.id, new Set(a.ids));
  else auto.delete(player.id);
  listen();
}
export function forgetAuto(id) {
  auto.delete(id);
  due.delete(id);
  listen();
}
function listen() {
  const signal = world.afterEvents.playerInventoryItemChange;
  if (auto.size && !listener) listener = signal.subscribe(({ player, itemStack }) => {
    if (!itemStack || !auto.get(player.id)?.has(itemStack.typeId) || due.has(player.id)) return;
    // everything picked up within a second is sold in one go
    due.add(player.id);
    system.runTimeout(() => {
      due.delete(player.id);
      const ids = auto.get(player.id);
      if (!ids || !player.isValid || inCombat(player.id)) return;
      const list = sellable(player).filter((f) => ids.has(f.w.id));
      if (list.length) sellFound(player, list);
    }, 20);
  });
  else if (!auto.size && listener) {
    signal.unsubscribe(listener);
    listener = undefined;
  }
}

export function openAuto(player) {
  if (closed(player, "sell")) return;
  const p = rec(player), a = (p.auto ??= { on: false, ids: [] }), again = () => openAuto(player);
  const save = () => (savePlayer(player.id), syncAuto(player), again());
  const c = new Chest("§0§lالبيع التلقائي");
  a.ids.forEach((id, i) => c.set(i, { icon: iconOf(id), name: `§f${pretty(id)}`, lore: [`كل وحدة: ${coins(wares.get(id)?.sell ?? 0)}`, "§cاضغط للإزالة"], run: () => {
    a.ids = a.ids.filter((v) => v !== id);
    return save();
  } }));
  if (!a.ids.length) c.set(13, { icon: "textures/items/book_normal", name: "§eالقائمة فارغة", lore: ["اضغط غرض من حقيبتك جوه", "حتى يصير ينباع وحده."] });
  c.set(40, { icon: a.on ? "textures/smp/pane_lime" : "textures/smp/pane_red", name: a.on ? "§a§lشغال" : "§c§lمطفي", lore: ["§eاضغط للتبديل"], run: () => {
    a.on = !a.on;
    return save();
  } });
  c.set(45, back(() => openSell(player))).set(53, close);
  return c.bag((it) => (wares.get(it.typeId)?.sell ? [a.ids.includes(it.typeId) ? "§aبالقائمة" : "§eاضغط للإضافة"] : ["§8ما ينباع"]), (_, it) => {
    if (it && wares.get(it.typeId)?.sell && !a.ids.includes(it.typeId)) {
      if (a.ids.length >= MOST) no(player, `الحد ${MOST} غرض.`);
      else {
        a.ids.push(it.typeId);
        a.on = true;
      }
    }
    return save();
  }).show(player);
}
