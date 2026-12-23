// /ah: players sell to players. Every listing is saved under its own key, so
// adding or buying one writes a few hundred bytes and not the whole market.
// Nothing runs on a timer: a listing simply counts as over once its time is up.
import { world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { listings, saveListing, rec, players } from "./store.js";
import { MAX_LISTINGS, LISTING_HOURS } from "./config.js";
import * as P from "./politics.js";
import { Chest, back, close, next, prev, showLatest } from "./chest.js";
import { wares, iconOf } from "./prices.js";
import { invOf, pack, unpack, cannotPack, coins, num, pretty, roman } from "./items.js";
import { purse, shut, charge, ask, openShop } from "./shop.js";
import { say, no, cash } from "./notice.js";
import { mail } from "./mail.js";
import { closed } from "./settings.js";

/** @typedef {{s: string, p: number, t: number, e: number, i: any}} Listing s seller, p price, t listed, e ends, i item */
const over = (l) => l.e <= Date.now();
const nameOf = (d) => (d.t ? `§o${d.t}` : pretty(d.i));
const label = (l) => `${pretty(l.i.i)} x${l.i.n}`;
const seller = (l) => players.get(l.s)?.name ?? "؟";
const mineOf = (id) => [...listings].filter(([, l]) => l.s === id);
const left = (l) => {
  const m = Math.max(0, Math.floor((l.e - Date.now()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} ساعة` : `${m} دقيقة`;
};
/** Price against the shop's, for a new plain item. */
const rate = (l) => {
  const w = wares.get(l.i.i);
  return w && !l.i.e && !l.i.w ? l.p / (w.buy * l.i.n) : undefined;
};

function face(l, last) {
  const lore = (l.i.e ?? []).map(([e, v]) => `§d${pretty(e)} ${roman(v)}`), ar = wares.get(l.i.i)?.ar, r = rate(l);
  if (l.i.w) lore.push("§8مستعمل");
  if (ar) lore.unshift(`§b${ar}`);
  lore.push(`السعر: ${coins(l.p)}`);
  if (l.i.n > 1) lore.push(`§8الوحدة: ${num(l.p / l.i.n)}`);
  if (r !== undefined && r < 0.97) lore.push(`§aأرخص من المتجر بـ ${Math.round((1 - r) * 100)}%`);
  lore.push(`البائع: §f${seller(l)}`, over(l) ? "§cخلص وقته" : `الباقي: §f${left(l)}`, last);
  return { icon: iconOf(l.i.i), amount: l.i.n, name: `§f${nameOf(l.i)}`, lore, green: r !== undefined && r < 0.97 };
}

const GEAR = new Set(["weapons", "tools", "armor"]), BLOCKS = new Set(["stone", "earth", "wood", "glass", "wool", "concrete", "colors", "nether", "lighting", "deco"]);
const catOf = (l) => wares.get(l.i.i)?.cat ?? "";
/** @type {[string, string, (l: any) => boolean][]} */
const TABS = [
  ["§fالكل", "textures/smp/blocks/chest", () => true],
  ["§bالمعادن", "textures/items/diamond", (l) => catOf(l) === "ores"],
  ["§cالأسلحة والعُدد", "textures/items/diamond_sword", (l) => GEAR.has(catOf(l))],
  ["§dالمسحور", "textures/items/book_enchanted", (l) => !!l.i.e],
  ["§eالأكل والزراعة", "textures/items/beef_cooked", (l) => ["food", "farming"].includes(catOf(l))],
  ["§6البلوكات", "textures/smp/blocks/stone_bricks", (l) => BLOCKS.has(catOf(l))],
];
/** @type {[string, (a: any, b: any) => number][]} */
const SORTS = [["الأرخص", (a, b) => a.p - b.p], ["الأغلى", (a, b) => b.p - a.p], ["الأجدد", (a, b) => b.t - a.t], ["أفضل صفقة", (a, b) => (rate(a) ?? 9) - (rate(b) ?? 9)]];
const PER = 36;

/** @param {{page?: number, tab?: number, sort?: number, q?: string}} [o] */
export function openAuction(player, o = {}) {
  if (closed(player, "auction")) return;
  if (shut(player)) return;
  const { tab = 0, sort = 0, q = "" } = o, go = (v = {}) => openAuction(player, { page: 0, tab, sort, q, ...v });
  const list = [...listings].filter(([, l]) => !over(l) && TABS[tab][2](l) && (!q || `${pretty(l.i.i)} ${l.i.t ?? ""} ${wares.get(l.i.i)?.ar ?? ""} ${(l.i.e ?? []).map((e) => e[0]).join(" ")}`.toLowerCase().includes(q)));
  list.sort((a, b) => SORTS[sort][1](a[1], b[1]));
  const pages = Math.max(1, Math.ceil(list.length / PER)), page = Math.min(o.page ?? 0, pages - 1), c = new Chest(`§0§lالمزاد §r§8${page + 1}/${pages}`);
  TABS.forEach(([name, icon], i) => c.set(i, { icon, name, green: i === tab, lore: i === tab ? [`${list.length} معروض`] : ["§eاضغط للعرض"], run: () => go({ tab: i }) }));
  c.set(8, { icon: "textures/items/book_normal", name: "§eشلون يشتغل؟", lore: ["للشراء: اضغط أي عرض.", "للبيع: اضغط غرض من حقيبتك جوه.", `العرض يبقى ${LISTING_HOURS} ساعة، واللي`, "ما ينباع يرجعلك من «عروضي»."] });
  list.slice(page * PER, (page + 1) * PER).forEach(([id, l], i) => c.set(9 + i, { ...face(l, l.s === player.id ? "§cعرضك" : "§eاضغط للشراء"), run: () => (l.s === player.id ? mine(player) : confirm(player, id, () => go({ page })))}));
  if (!list.length) c.set(22, { icon: "textures/blocks/barrier", name: "§7ماكو عروض هنا", lore: ["كن أول واحد يعرض!"] });
  const own = mineOf(player.id), done = own.filter(([, l]) => over(l)).length;
  c.set(45, { icon: "textures/smp/blocks/ender_chest", name: "§a§lعروضي", lore: [`${own.length}/${MAX_LISTINGS}`, ...(done ? [`§e${done} غرض ينتظر ترجعه`] : [])], green: done > 0, run: () => mine(player) });
  c.set(46, { icon: iconOf("minecraft:hopper"), name: `§eالترتيب: §f${SORTS[sort][0]}`, run: () => go({ sort: (sort + 1) % SORTS.length }) });
  c.set(47, prev(() => go({ page: page - 1 }), page, pages));
  c.set(49, { icon: "textures/items/spyglass", name: q ? `§eبحث: §f${q}` : "§eبحث", run: async () => {
    const r = await showLatest(player, new ModalFormData().title("بحث بالمزاد").textField("اسم الغرض أو السحر (فارغ = الكل)", "diamond", { defaultValue: q }).submitButton("بحث"));
    return go({ q: r && !r.canceled ? String(r.formValues?.[0] ?? "").trim().toLowerCase().slice(0, 40) : q });
  } });
  c.set(50, purse(player));
  c.set(51, next(() => go({ page: page + 1 }), page, pages));
  c.set(52, back(() => openShop(player))).set(53, close);
  return c.bag((it) => {
    const why = cannotPack(it);
    return [why ? `§c${why}` : "§eاضغط لعرضه بالمزاد"];
  }, (slot, it) => offer(player, slot, it, go)).show(player);
}

function confirm(player, id, up) {
  const l = listings.get(id);
  if (!l || over(l)) return no(player, "هذا العرض راح."), up();
  return new Chest("§0§lتأكيد الشراء").set(4, purse(player)).set(13, face(l, ""))
    .set(29, { icon: "textures/smp/pane_lime", name: "§a§lشراء", lore: [coins(l.p)], run: () => (take(player, id, l.p), up()) })
    .set(33, { icon: "textures/smp/pane_red", name: "§c§lإلغاء", run: up }).glass().show(player);
}

/** The listing goes first, then the item is handed over: it can never be bought twice. */
export function take(player, id, price) {
  if (closed(player, "auction")) return;
  const l = listings.get(id);
  if (!l || over(l) || l.p !== price) return no(player, "سبقك واحد، العرض راح.");
  if (l.s === player.id) return no(player, "هذا عرضك.");
  if (shut(player)) return;
  if (!invOf(player).emptySlotsCount) return no(player, "حقيبتك ممتلئة.");
  const item = unpack(l.i);
  if (!charge(player, l.p)) return;
  listings.delete(id);
  saveListing(id);
  invOf(player).addItem(item);
  P.money(l.s, l.p);
  mail(l.s, `§6[المزاد] §f${player.name} §7اشترى §f${label(l)} §7بـ ${coins(l.p)}`);
  cash(player, -l.p, `شراء §f${label(l)}`);
}

/** @type {[number, string][]} */
const STEPS = [[0.5, "§aبيع سريع"], [0.75, "§2سعر زين"], [1, "§eسعر المتجر"], [1.25, "§6سعر عالي"]];
function offer(player, slot, item, up) {
  const why = item ? cannotPack(item) : "الغرض تغيّر مكانه.";
  if (why) return no(player, why), up();
  const w = wares.get(item.typeId), full = w ? w.buy * item.amount : 0, was = JSON.stringify(pack(item));
  const c = new Chest("§0§lعرض بالمزاد").set(13, { icon: iconOf(item.typeId), amount: item.amount, name: `§f${pretty(item.typeId)}`, lore: [...(full ? [`سعر المتجر: ${coins(full)}`] : []), "§8زخرفة الدروع والتروس ما تنحفظ"] });
  const put = (price) => {
    const now = invOf(player).getItem(slot);
    if (!now || JSON.stringify(pack(now)) !== was) no(player, "الغرض تغيّر مكانه.");
    else list(player, slot, now, price);
    return up();
  };
  if (full) STEPS.forEach(([k, name], i) => {
    const price = Math.max(1, Math.round(full * k));
    c.set([28, 30, 32, 34][i], { icon: `textures/smp/pane_${["lime", "cyan", "yellow", "orange"][i]}`, name, lore: [coins(price)], run: () => put(price) });
  });
  c.set(40, { icon: "textures/items/name_tag", name: "§b§lسعر من عندك", run: async () => {
    const v = await ask(player, "السعر", `سعر ${pretty(item.typeId)} x${item.amount} كله`, 1e9, String(full || ""));
    return v ? put(v) : up();
  } });
  return c.set(45, back(up)).glass().show(player);
}

const told = new Map();
export function list(player, slot, item, price) {
  if (closed(player, "auction")) return;
  if (shut(player)) return;
  if (mineOf(player.id).length >= MAX_LISTINGS) return no(player, `الحد ${MAX_LISTINGS} عروض. رجّع واحد من «عروضي».`);
  const why = cannotPack(item);
  if (why) return no(player, why);
  const now = Date.now(), id = now.toString(36) + Math.floor(Math.random() * 46656).toString(36), l = { s: player.id, p: price, t: now, e: now + LISTING_HOURS * 3600000, i: pack(item) };
  invOf(player).setItem(slot, undefined);
  listings.set(id, l);
  saveListing(id);
  say(player, `§aانعرض §f${label(l)} §7بـ ${coins(price)}`);
  // one line in the chat a minute from each seller, so a full market stays quiet
  if (now - (told.get(player.id) ?? 0) < 60000) return;
  told.set(player.id, now);
  world.sendMessage(`§6[المزاد] §f${player.name} §7يعرض §f${label(l)} §7بـ ${coins(price)} §8(/ah)`);
}
export function listHand(player, price) {
  const slot = player.selectedSlotIndex, it = invOf(player).getItem(slot);
  if (!it) return no(player, "امسك الغرض بإيدك أول.");
  return price > 0 && price <= 1e9 ? list(player, slot, it, price) : offer(player, slot, it, () => openAuction(player));
}
export const forgetAuction = (id) => told.delete(id);

function mine(player) {
  const c = new Chest("§0§lعروضي"), again = () => mine(player);
  mineOf(player.id).slice(0, 45).forEach(([id, l], i) => c.set(i, { ...face(l, "§eاضغط حتى يرجع لحقيبتك"), run: () => {
    if (!listings.has(id)) no(player, "انباع قبل لحظات!");
    else if (!invOf(player).emptySlotsCount) no(player, "حقيبتك ممتلئة.");
    else {
      const item = unpack(l.i);
      listings.delete(id);
      saveListing(id);
      invOf(player).addItem(item);
      say(player, `§aرجعلك §f${label(l)}`);
    }
    return again();
  } }));
  return c.set(45, back(() => openAuction(player))).set(49, purse(player)).set(53, close).show(player);
}

/** For the admin menu: ends a listing; the item waits for its seller. */
export function endListing(id) {
  const l = listings.get(id);
  if (!l) return;
  l.e = 0;
  saveListing(id);
  mail(l.s, `§6[المزاد] §cالإدارة أنهت عرضك §f${label(l)}§c. رجّعه من «عروضي».`);
}
export const openListings = () => [...listings].filter(([, l]) => !over(l)).map(([id, l]) => ({ id, text: `${label(l)}\n§8${seller(l)} - ${num(l.p)}`, icon: iconOf(l.i.i) }));
