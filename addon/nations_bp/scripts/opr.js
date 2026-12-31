// /opr: everything an admin may switch off or change, on one chest. The values
// themselves and where they are kept: settings.js.
import { world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import * as C from "./config.js";
import { meta, saveMeta, nations, saveNation, players } from "./store.js";
import { SWITCHES, NUMBERS, isOff, flip, setNumber, defaultOf, setGoods, listPrice, resetAll } from "./settings.js";
import { Chest, back, close, next, prev, showLatest } from "./chest.js";
import { say, no } from "./notice.js";
import { coins, num } from "./items.js";
import { wares } from "./prices.js";
import { find } from "./shop.js";
import { SITES, siteReady, building, siteName } from "./sites.js";
import { adminSites, adminPlayers, adminAuction, endWars } from "./ui.js";
import { openDuels, duelLine } from "./dueladmin.js";
import { allSurvival } from "./trial.js";
import { BYPASS } from "./protect.js";
import { buildsInArena, toggleBuilder, setWipe, clearArenas, WIPES } from "./arenacare.js";
import { byId } from "./geo.js";

const LIME = "textures/smp/pane_lime", RED = "textures/smp/pane_red";
const digits = (v) => String(v ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,\s$%]/g, "");
/** A whole number between two bounds, or undefined after telling the player. */
function read(player, raw, low, high) {
  const s = digits(raw), n = /^\d{1,12}$/.test(s) ? Number(s) : NaN;
  if (n >= low && n <= high) return n;
  no(player, `الرقم لازم بين ${num(low)} و ${num(high)}.`);
  return undefined;
}
const unit = (v, u) => (u === "$" ? `$${num(v)}` : `${num(v)}${u === "%" ? "%" : u ? ` ${u}` : ""}`);

export function openOpr(player) {
  const again = () => openOpr(player), off = SWITCHES.filter(([k]) => isOff(k)).length, by = player.hasTag(BYPASS), c = new Chest("§0§lلوحة تحكم المود");
  c.set(4, { icon: "textures/nations/globe", name: `§6§lZyther Kingdoms`, lore: [`المواقع المبنية: §f${SITES.filter(siteReady).length}/${SITES.length}${building ? ` §e(${siteName(building)})` : ""}`, `اللاعبين: §f${world.getAllPlayers().length}`] });
  c.set(19, { icon: LIME, green: true, name: "§a§lتشغيل وإطفاء", lore: [`${SWITCHES.length} ميزة`, off ? `§cمطفي منها: ${off}` : "§aكلها شغالة", "§eاضغط للفتح"], run: () => switches(player) });
  c.set(11, { icon: "textures/items/iron_sword", green: buildsInArena(player.id), name: "§f§lالحلبتين", lore: ["البناء والتكسير، ومسح البلوكات", `المسح: ${wipeName(meta.arenaWipe || 0)}`, "§eاضغط للفتح"], run: () => rings(player) });
  c.set(12, { icon: "textures/items/diamond_sword", green: true, name: "§d§lالفعاليات", lore: ["قتال فردي، دولة ضد دولة، 3 دول", duelLine(), "§eاضغط للفتح"], run: () => openDuels(player) });
  c.set(14, { icon: NUMBERS[5][1], name: "§3§lالسفن الطائرة", lore: ["قوة القذيفة، الوقود، التصليح", "§8التشغيل والإطفاء من «تشغيل وإطفاء»", "§eاضغط للتعديل"], run: () => numbers(player, 5) });
  c.set(15, { icon: "textures/items/iron_pickaxe", name: "§a§lالكل إلى Survival", lore: ["يحول كل اللاعبين المتصلين", "ما عدا الأدمنية", "§eاضغط للتحويل"], run: () => {
    const n = allSurvival();
    say(player, n ? `§aتحولوا ${n} لاعب إلى Survival` : "§aكل اللاعبين أصلاً بالسرفايفل");
    return again();
  } });
  NUMBERS.slice(0, 4).forEach(([name, icon, list], i) => c.set(20 + i, { icon, name: `${name.slice(0, 2)}§l${name.slice(2)}`, lore: [`${list.length} رقم`, "§eاضغط للتعديل"], run: () => numbers(player, i) }));
  c.set(24, { icon: "textures/items/emerald", name: "§e§lأغراض المتجر", lore: ["غير سعر أي غرض", "أو أوقفه من المتجر", "§eاضغط للفتح"], run: () => goods(player) });
  c.set(25, { icon: "textures/items/spyglass", name: "§d§lشكل العالم والشاشة", lore: ["الحدود، اللوحة، الفلوس فوگ الراس", "§eاضغط للفتح"], run: () => looks(player) });
  c.set(29, { icon: "textures/nations/passport", name: "§b§lاللاعبين", lore: ["الدولة، الرئاسة، الفلوس، الموجات"], run: () => adminPlayers(player, again) });
  c.set(30, { icon: "textures/items/map_filled", name: "§6§lالدول", lore: ["الخزينة والضريبة"], run: () => states(player) });
  c.set(31, { icon: "textures/items/name_tag", name: "§b§lعروض المزاد", lore: ["أنه أي عرض، ويرجع لصاحبه"], run: () => adminAuction(player, again) });
  c.set(32, { icon: "textures/items/iron_pickaxe", name: "§e§lإعادة بناء موقع", lore: ["اللوبي، البرجين، ساحة الفعاليات،", "أو سبون دولة"], run: () => adminSites(player, again) });
  c.set(33, { icon: "textures/items/netherite_sword", name: "§c§lإنهاء كل الحروب", lore: [meta.wars.length ? `§e${meta.wars.length} حرب شغالة` : "§8ماكو حروب هسه"], run: () => (endWars(), again()) });
  c.set(39, { icon: by ? LIME : RED, green: by, name: by ? "§a§lتجاوز الحماية: شغال" : "§c§lتجاوز الحماية: مطفي", lore: ["إلك وحدك: تبني وتكسر بأي مكان", "ما عدا الحلبتين، إلهن خيار وحدهن"], run: () => {
    if (by) player.removeTag(BYPASS);
    else player.addTag(BYPASS);
    return again();
  } });
  const ways = [["end", "بوابة اللوبي"], ["ends", "باقي البوابات"]];
  c.set(40, { icon: "textures/items/ender_eye", green: ways.some(([k]) => !isOff(k)), name: "§5§lبوابات الإيند", lore: [...ways.map(([k, t]) => `${t}: ${isOff(k) ? "§cمغلقة" : "§aمفتوحة"}`), "§eاضغط للفتح أو الإغلاق"], run: () => ends(player) });
  c.set(41, { icon: "textures/blocks/tnt_side", name: "§4§lرجع كل شي مثل الأصل", lore: ["الأرقام والأسعار والمفاتيح بس.", "اللاعبين وفلوسهم ما تتأثر."], run: () =>
    new Chest("§0§lمتأكد؟").set(20, { icon: LIME, name: "§a§lإي، رجع الأصل", run: () => (resetAll(), say(player, "§aرجعت كل الإعدادات مثل الأصل"), again()) }).set(24, { icon: RED, name: "§c§lلا", run: again }).glass().show(player) });
  return c.set(49, close).glass().show(player);
}

const spell = (sec) => (sec === 60 ? "دقيقة" : sec === 10 ? "10 ثواني" : `${sec} ثانية`);
const wipeName = (sec) => (sec ? `§aبعد ${spell(sec)}` : "§cمطفي");
/** The two arenas: who builds there, and how long it stands. */
function rings(player) {
  const c = new Chest("§0§lالحلبتين"), again = () => rings(player), on = buildsInArena(player.id), now = meta.arenaWipe || 0;
  c.set(13, { icon: on ? LIME : RED, green: on, name: `${on ? "§a" : "§c"}§lالبناء والتكسير بالحلبات: ${on ? "شغال" : "مطفي"}`, lore: ["إلك وحدك، باقي الأدمنية ما يتأثرون", "ينطفي وحده إذا طلعت من السيرفر", on ? "§eاضغط للإطفاء" : "§eاضغط للتشغيل"], run: () => (toggleBuilder(player.id), again()) });
  WIPES.forEach((sec, i) => c.set([28, 30, 32, 34][i], { icon: sec === now ? LIME : sec ? "textures/items/clock_item" : RED, green: sec === now, name: sec ? `§e§lامسح بعد ${spell(sec)}` : "§c§lبدون مسح", lore: [sec ? "كل بلوكة تنحط بالحلبة تختفي وحدها" : "البلوكات تبقى بمكانها", sec === now ? "§aهذا المختار هسه" : "§eاضغط للاختيار"], run: () => (setWipe(sec), again()) }));
  c.set(40, { icon: "textures/blocks/tnt_side", name: "§6§lنظف الحلبتين هسه", lore: ["يمسح كل شي منحط جوا الحلبتين،", "حتى اللي انحط والمسح مطفي"], run: () =>
    new Chest("§0§lمتأكد؟").set(20, { icon: LIME, name: "§a§lإي، نظفهن", run: async () => {
      await clearArenas();
      say(player, "§aنظفت الحلبتين");
      return again();
    } }).set(24, { icon: RED, name: "§c§lلا", run: again }).glass().show(player) });
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}

/** The two ways into the End. */
function ends(player) {
  const c = new Chest("§0§lبوابات الإيند"), again = () => ends(player);
  [["end", "بوابة اللوبي", "القاعة اللي جوا اللوبي"], ["ends", "باقي بوابات العالم", "بوابات القلاع، وحط العيون بيها"]].forEach(([key, name, about], i) => {
    const off = isOff(key);
    c.set(20 + i * 4, { icon: off ? RED : LIME, green: !off, name: `${off ? "§c" : "§a"}§l${name}`, lore: [about, off ? "§cمغلقة، محد يدخل" : "§aمفتوحة للكل", off ? "§eاضغط للفتح" : "§eاضغط للإغلاق"], run: () => (flip(key), again()) });
  });
  c.set(31, { icon: "textures/items/book_normal", name: "§eانتبه", lore: ["الإليترا بالإيند مجانية،", "وتنباع بالمتجر بـ $120,000.", "إذا أغلقتها، اللي دخلوا منها", "يرجعون للوبي بعد 5 ثواني."] });
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}

function switches(player) {
  const c = new Chest("§0§lتشغيل وإطفاء"), again = () => switches(player);
  SWITCHES.forEach(([key, name, icon], i) => {
    const off = isOff(key);
    c.set(9 + i + 2 * Math.floor(i / 7) + 1, { icon: off ? RED : icon, green: !off, name: `${off ? "§c" : "§a"}§l${name}`, lore: [off ? "§cمطفي عن الكل" : "§aشغال", "§eاضغط للتبديل"], run: () => (flip(key), again()) });
  });
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}

export function numbers(player, page, up = () => openOpr(player)) {
  const [title, icon, list] = NUMBERS[page], c = new Chest(`§0§l${title.slice(2)}`), again = () => numbers(player, page, up);
  list.forEach(([key, name, low, high, u], i) => {
    const now = C[key], was = defaultOf(key);
    c.set(9 + i + 2 * Math.floor(i / 7) + 1, { icon: now === was ? icon : "textures/items/emerald", green: now !== was, name: `§e§l${name}`, lore: [`هسه: §f${unit(now, u)}`, `الأصل: §f${unit(was, u)}`, "§eاضغط للتغيير"], run: async () => {
      const r = await showLatest(player, new ModalFormData().title(name).textField(`§7من ${num(low)} إلى ${num(high)}${u ? ` (${u})` : ""}\nالأصل: ${num(was)}`, String(was), { defaultValue: String(now) }).submitButton("حفظ"));
      if (!r || r.canceled) return again();
      const v = read(player, r.formValues?.[0], low, high);
      if (v !== undefined) {
        setNumber(key, v);
        say(player, `§a${name}: ${unit(v, u)}`);
      }
      return again();
    } });
  });
  return c.set(45, back(up)).set(53, close).glass().show(player);
}

/* ---------- goods of the shop ---------- */
function goods(player, list = Object.keys(meta.goods ?? {}).map((id) => wares.get(id)).filter(Boolean), page = 0, title = "أغراض عدلتها") {
  const c = new Chest(`§0§l${title}`), pages = Math.max(1, Math.ceil(list.length / 45)), again = () => goods(player, list, page, title);
  list.slice(page * 45, (page + 1) * 45).forEach((w, i) => c.set(i, { icon: w.icon, green: !!meta.goods?.[w.id], name: `§f${w.name}`, lore: [...(w.ar ? [`§b${w.ar}`] : []), `§aشراء: ${coins(w.buy)}`, w.sell ? `§cبيع: ${coins(w.sell, "c")}` : "§8ما ينباع", ...(w.off ? ["§4موقوف من المتجر"] : []), "§eاضغط للتعديل"], run: () => good(player, w, again) }));
  if (!list.length) c.set(22, { icon: "textures/items/book_normal", name: "§eما عدلت أي غرض بعد", lore: ["دور غرض من البحث،", "أو اضغط غرض من حقيبتك."] });
  c.set(45, back(() => openOpr(player))).set(47, prev(() => goods(player, list, page - 1, title), page, pages)).set(51, next(() => goods(player, list, page + 1, title), page, pages)).set(53, close);
  c.set(49, { icon: "textures/items/spyglass", name: "§e§lبحث", lore: ["بالعربي أو الإنجليزي"], run: async () => {
    const r = await showLatest(player, new ModalFormData().title("بحث بالمتجر").textField("اسم الغرض", "ألماس / diamond").submitButton("بحث")), q = String((r && !r.canceled && r.formValues?.[0]) || "").trim().slice(0, 40);
    return q ? goods(player, find(q), 0, `بحث: ${q}`) : again();
  } });
  return c.bag((it) => (wares.has(it.typeId) ? ["§eاضغط لتعديل سعره"] : ["§8مو بالمتجر"]), (_, it) => {
    const w = it && wares.get(it.typeId);
    return w ? good(player, w, again) : again();
  }).show(player);
}
async function good(player, w, up) {
  const [buy, sell] = listPrice(w.id) ?? [w.buy, w.sell], own = meta.goods?.[w.id];
  const f = new ModalFormData().title(w.name).textField(`سعر الشراء §7(الأصل $${num(buy)})`, String(buy), { defaultValue: String(w.buy) }).textField(`سعر البيع §7(الأصل $${num(sell)}، و0 يعني ما ينباع)`, String(sell), { defaultValue: String(w.sell || 0) })
    .toggle("موقوف من المتجر", { defaultValue: !!w.off }).toggle("رجعه مثل الأصل", { defaultValue: false }).submitButton("حفظ");
  const r = await showLatest(player, f);
  if (!r || r.canceled) return up();
  const [b0, s0, off, reset] = r.formValues ?? [];
  if (reset) {
    setGoods(w.id, undefined);
    say(player, "§aرجع مثل الأصل");
    return up();
  }
  const b = read(player, b0, 1, 1e10), s = b === undefined ? undefined : read(player, s0, 0, 1e10);
  if (b === undefined || s === undefined) return up();
  // more for selling than for buying would print money
  if (s >= b) return no(player, "سعر البيع لازم أقل من الشراء، وإلا يصير ربح بلا نهاية."), up();
  // only what was really changed is pinned, so the percentages still reach the rest
  const next = { ...(b !== w.buy || own?.b !== undefined ? { b } : {}), ...(s !== (w.sell || 0) || own?.s !== undefined ? { s } : {}), ...(off ? { off: 1 } : {}) };
  setGoods(w.id, Object.keys(next).length ? next : undefined);
  say(player, "§aتم الحفظ");
  return up();
}

/* ---------- the rest ---------- */
function looks(player) {
  const c = new Chest("§0§lشكل العالم والشاشة"), again = () => looks(player);
  /** @type {[string, boolean, string, string, () => void][]} */
  const rows = [
    ["توهج الحدود", meta.borders, "textures/items/ender_eye", "يظهر للقريب من حدود محمية", () => (meta.borders = !meta.borders)],
    ["لوحة اللاعب اليمين", !meta.noRight, "textures/items/map_filled", "عن كل اللاعبين مرة وحدة", () => (meta.noRight = !meta.noRight)],
    ["الفلوس فوگ رؤوس اللاعبين", !meta.noPurse, "textures/items/gold_nugget", "تظهر جوا الاسم", () => (meta.noPurse = !meta.noPurse)],
    ["النذرايت يطير بالويند چارج", !meta.noWind, "textures/items/wind_charge", "مثل الدايموند", () => (meta.noWind = !meta.noWind)],
  ];
  rows.forEach(([name, on, icon, about, turn], i) => c.set(19 + i * 2, { icon: on ? icon : RED, green: on, name: `${on ? "§a" : "§c"}§l${name}`, lore: [on ? "§aشغال" : "§cمطفي", about, "§eاضغط للتبديل"], run: () => (turn(), saveMeta(), again()) }));
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}
function states(player) {
  const c = new Chest("§0§lالدول");
  C.NATIONS.forEach((n, i) => {
    const s = nations[n.id];
    c.set(19 + i + 5 * Math.floor(i / 4), { icon: `textures/nations/flags/${n.id}`, name: `${n.glyph} ${n.c}§l${n.name}`, lore: [`الخزينة: ${coins(s.treasury)}`, `الضريبة: §e${s.tax}%`, `الرئيس: §f${players.get(s.president)?.name ?? "-"}`, "§eاضغط للتعديل"], run: async () => {
      const r = await showLatest(player, new ModalFormData().title(byId[n.id].name).textField("الخزينة ($)", "0", { defaultValue: String(Math.floor(s.treasury)) }).textField("الضريبة (%)", "0", { defaultValue: String(s.tax) }).submitButton("حفظ"));
      if (!r || r.canceled) return states(player);
      const m = read(player, r.formValues?.[0], 0, 1e12), t = m === undefined ? undefined : read(player, r.formValues?.[1], 0, C.MAX_TAX);
      if (m !== undefined && t !== undefined) {
        s.treasury = m;
        s.tax = t;
        saveNation(n.id);
        say(player, "§aتم الحفظ");
      }
      return states(player);
    } });
  });
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}
