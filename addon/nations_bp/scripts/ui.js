// All menus. Every handler re-checks the rules after the form closes, because
// ranks, money and wars can change while somebody is reading a menu.
import { openPack } from "./packs.js";
import { anyDuel, openEvents } from "./duel.js";
import { world, system } from "@minecraft/server";
import { ActionFormData, ModalFormData, MessageFormData, FormCancelationReason } from "@minecraft/server-ui";
import * as C from "./config.js";
import { byId, zoneAt } from "./geo.js";
import { rec, players, nations, claims, meta, savePlots, saveNation, saveMeta, savePlayer } from "./store.js";
import * as P from "./politics.js";
import { addPlot, dropPlot, plotsOf, marking, showing } from "./plots.js";
import { travel, arrive } from "./travel.js";
import { give, coins, num } from "./items.js";
import { say, no, cash } from "./notice.js";
import { openShop, openSell, openAuto } from "./shop.js";
import { openAuction, openListings, endListing } from "./auction.js";
import { openHomes, openVisits, openBack } from "./visits.js";
import { openDaily, openKits, openCrates, openBounty, dailyReady } from "./rewards.js";
import { openTools } from "./tools.js";
import { SWEEPS } from "./strike.js";
import { openShip } from "./ships.js";
import { openGear, openHand } from "./gear.js";
import { flagSpot, flagSpotClear, buildFlag, building, SITES, siteName, buildSites } from "./sites.js";
import { denyBuild } from "./protect.js";
import { List, PASS, pad, exact } from "./look.js";
import { draw, columns, order, wealth, count } from "./board.js";
import { closed } from "./settings.js";
import { progress, anyTrial } from "./trial.js";

const { ICON } = C;
const flagIcon = (id) => `textures/nations/flags/${id}`;
const open = new Set();
const oops = (p, msg) => msg && no(p, msg);

/** Shows a form, waiting while chat or another screen is open. */
async function show(form, player) {
  for (let i = 0; i < 20 && player.isValid; i++) {
    let r;
    try {
      r = await form.show(player);
    } catch (e) {
      if (!player.isValid) break; // left while reading
      throw e;
    }
    if (r.cancelationReason !== FormCancelationReason.UserBusy) return r;
    await system.waitTicks(10);
  }
  return { canceled: true };
}

/** buttons: [text, icon, action]; falsy entries are skipped. */
async function menu(player, titleText, body, buttons, back) {
  const list = buttons.filter(Boolean);
  if (back) list.push(["§8رجوع", undefined, back]);
  const f = new List().title(titleText).body(body);
  for (const [t, icon] of list) f.button(t, icon);
  const r = await show(f, player);
  if (r.canceled || r.selection === undefined || !player.isValid) return;
  await list[r.selection][2]?.();
}

async function confirm(player, titleText, body) {
  const r = await show(new MessageFormData().title(titleText).body(body).button1("لا").button2("نعم"), player);
  return !r.canceled && r.selection === 1 && player.isValid;
}

async function askNumber(player, titleText, label, max) {
  const r = await show(new ModalFormData().title(titleText).textField(`${label}\n§7الحد: ${num(max)}`, "0").submitButton("تأكيد"), player);
  if (r.canceled) return 0;
  // accept Arabic-Indic digits too
  const raw = String(r.formValues?.[0] ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const n = /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
  if (!n || n > max) {
    no(player, "المبلغ غير صحيح.");
    return 0;
  }
  return n;
}

export function openMenu(player) {
  if (open.has(player.id)) return;
  open.add(player.id);
  main(player)
    .catch((e) => console.warn(`[nations] menu: ${e}\n${e?.stack ?? ""}`))
    .finally(() => open.delete(player.id));
}

async function main(player) {
  const p = rec(player), n = byId[p.nat];
  if (!n) return pickNation(player);
  const back = () => main(player), w = P.warOf(n.id), note = nations[n.id].note;
  // the pack draws this one as an open passport: the page of the holder, and
  // three tiles a row, so each row is written from right to left
  /** @type {[string, string, () => any][]} */
  const rows = [
    ["§fالانتقال", "textures/items/ender_pearl", () => travelMenu(player, back)],
    ["§fدولتي", flagIcon(n.id), () => nationMenu(player, back)],
    ["§fحماية بنائي", "textures/nations/shield", () => plotMenu(player, back)],
    ["§fالمتجر", "textures/items/emerald", () => openShop(player)],
    ["§fبيع أغراضي", "textures/items/gold_ingot", () => openSell(player)],
    ["§fالمزاد", "textures/items/name_tag", () => openAuction(player)],
    [dailyReady(player) ? "§fالخدمات\n§aجائزتك جاهزة" : "§fالخدمات", "textures/items/nether_star", () => services(player, back)],
    ["§fالأعلام", "textures/nations/passport", () => flags(player, back)],
    [w ? "§cالحرب الحالية" : "§fالحرب والحلف", "textures/items/diamond_sword", () => diplomacy(player, back)],
    ["§fكل الدول", "textures/nations/globe", () => allNations(player, back)],
    ["§fتحويل فلوس", "textures/items/paper", () => transfer(player)],
    ["§fالإعدادات", "textures/items/map_filled", () => openSettings(player, back)],
  ];
  const list = [0, 3, 6, 9].flatMap((i) => rows.slice(i, i + 3).reverse());
  const f = new ActionFormData().title(PASS + columns(p) + pad(`${P.members(n.id).length}/${C.MAX_MEMBERS}`, 6) + p.name)
    .body(note ? `§6إعلان الدولة: §f${[...note].slice(0, 60).join("")}` : "§7اضغط على اللي تريده");
  for (const [t, icon] of list) f.button(t, icon);
  const r = await show(f, player);
  if (r.canceled || r.selection === undefined || !player.isValid) return;
  await list[r.selection][2]();
}

/** /settings: what everybody chooses for themselves. */
export async function openSettings(player, back) {
  const p = rec(player), again = () => openSettings(player, back);
  await menu(player, "الإعدادات", "§7هاي اختياراتك إلك وحدك.", [
    [`§1لون ضربة السيف: ${SWEEPS[p.sw ?? 0]?.[0] ?? SWEEPS[0][0]}`, "textures/items/diamond_sword", () => sweepColour(player, again)],
    [p.noNum ? "§4أرقام الدمج: مطفية" : "§2أرقام الدمج: شغالة", "textures/items/redstone_dust", () => {
      p.noNum = p.noNum ? 0 : 1;
      savePlayer(player.id);
      return again();
    }],
    [p.noSat ? "§4إطار التشبع على الأكل: مطفي" : "§2إطار التشبع على الأكل: شغال", "textures/items/beef_cooked", () => {
      p.noSat = p.noSat ? 0 : 1;
      savePlayer(player.id);
      draw(player);
      return again();
    }],
    ["§1لوحات الشاشة", "textures/items/map_filled", () => boards(player, again)],
  ], back);
}
/** The colour of the sweep: seen by everybody near. */
async function sweepColour(player, back) {
  const p = rec(player);
  await menu(player, "لون ضربة السيف", "§7يشوفه كل اللي يمك. الأبيض هو العادي مثل Java.", SWEEPS.map(([name], i) => [`${(p.sw ?? 0) === i ? "§2✔ " : ""}${name}`, i ? "textures/items/diamond_sword" : "textures/items/iron_sword", () => {
    p.sw = i;
    savePlayer(player.id);
    say(player, `§aلون الضربة صار: ${name.replace(/^§./, "§f")}`);
    return back();
  }]), back);
}

/** Which dashboards a player wants on screen. */
async function boards(player, back) {
  const p = rec(player), again = () => boards(player, back);
  const flip = (k) => () => {
    p[k] = p[k] ? 0 : 1;
    savePlayer(player.id);
    draw(player);
    return again();
  };
  await menu(player, "لوحات الشاشة", "§7إذا وحدة تغطي على أزرارك أو تريد شاشة فاضية، طفيها من هنا. الاختيار إلك وحدك.", [
    [p.noRight ? "§4لوحتك اليمين: مطفية" : "§2لوحتك اليمين: شغالة", "textures/nations/passport", flip("noRight")],
    [p.aside ? "§1مكان لوحتك اليمين: يم أزرار الموبايل" : "§1مكان لوحتك اليمين: على الحافة", "textures/items/compass_item", flip("aside")],
  ], back);
}

export async function services(player, back) {
  await menu(player, "الخدمات والجوائز", "", [
    ["§1بيع أغراضي  §8/sell", "textures/items/gold_ingot", () => openSell(player)],
    ["§1البيع التلقائي  §8/autosell", "textures/items/hopper", () => openAuto(player)],
    ["§1العدد والدروع المطورة  §8/gear", "textures/items/netherite_chestplate", () => openGear(player)],
    ["§1طور اللي بإيدي  §8/upgrade", "textures/items/nether_star", () => openHand(player)],
    ["§1الأبراج: 100 موجة وجوائز  §8/tower", "textures/items/diamond_sword", () => travel(player, "towers")],
    ["§1الفعاليات  §8/events", "textures/items/nether_star", () => openEvents(player)],
    ["§1الجائزة اليومية  §8/daily", "textures/items/gold_nugget", () => openDaily(player)],
    ["§1الأطقم المجانية  §8/kit", "textures/items/iron_sword", () => openKits(player)],
    ["§1صناديق الحظ  §8/crates", "textures/smp/blocks/purple_shulker_box", () => openCrates(player)],
    ["§1بيوتي  §8/home", "textures/items/bed_red", () => openHomes(player)],
    ["§1زيارة لاعب  §8/tpa", "textures/items/ender_pearl", () => openVisits(player)],
    ["§1الرجوع لمكان موتي  §8/back", "textures/items/compass_item", () => openBack(player)],
    ["§1عدد التعدين  §8/tools", "textures/items/diamond_pickaxe", () => openTools(player)],
    ["§1السفن الطائرة  §8/ship", "textures/nations/items/ship_large", () => openShip(player)],
    ["§1حقيبة الظهر  §8/backpack", "textures/nations/items/pack_large", () => openPack(player)],
    ["§1المطلوبين  §8/bounty", "textures/items/diamond_sword", () => openBounty(player)],
    ["§1أغنى اللاعبين  §8/baltop", "textures/items/emerald", () => richest(player)],
  ], back);
}
export async function richest(player) {
  const list = [...players.values()].sort((a, b) => b.money - a.money).slice(0, 10);
  await menu(player, "أغنى اللاعبين", list.map((p, i) => `§6${i + 1}. §f${p.name} §8- ${coins(p.money)}`).join("\n"), [["§8إغلاق", undefined, () => {}]]);
}

/* ---------- choosing a nation ---------- */

export async function pickNation(player) {
  const cap = C.MAX_MEMBERS, l = player.location, zone = zoneAt(Math.floor(l.x), Math.floor(l.z), player.dimension.id), out = zone.kind !== "hub" || zone.key === "event";
  await menu(
    player,
    "اختار دولتك",
    "§7كل دولة إلها أرض وسبون وعلم. أول واحد ينضم يصير §6الرئيس§7، وبعده 9 مواطنين.\n\nتريد تجمع موارد أول؟ سد القائمة واضغط زر الانتقال العشوائي بنص اللوبي.",
    [out && ["§1الرجوع للوبي", "textures/nations/globe", () => travel(player, "hub")], ...C.NATIONS.map((n) => {
      const c = P.members(n.id).length;
      return [`§l§0${n.name}§r\n${c >= cap ? "§4ممتلئة" : "§8المواطنين"} ${c}/${cap}${nations[n.id].president ? "" : " §2بدون رئيس"}`, flagIcon(n.id), async () => {
        const pres = players.get(nations[n.id].president);
        const yes = await confirm(player, `${n.glyph} ${n.name}`, `§7الرئيس: §f${pres?.name ?? "ماكو، تصير انت!"}\n§7القوة: §e${P.power(n.id)}\n§7القطاعات: §e${P.sectorsOf(n.id).length}\n\n§fتنضم إلى ${n.name}؟`);
        if (!yes) return pickNation(player);
        const err = P.join(player, n.id);
        if (err) return oops(player, err);
        const p = rec(player);
        if (p.fresh) {
          p.fresh = 0;
          savePlayer(player.id);
          give(player, `nations:flag_${n.id}`, 4);
          give(player, "minecraft:bread", 16);
          give(player, "minecraft:stone_pickaxe", 1);
          give(player, "minecraft:stone_axe", 1);
          give(player, "minecraft:stone_sword", 1);
        }
        count();
        if (!arrive(player, n.id)) say(player, "§eسبون دولتك قيد البناء، راح تكدر تنتقل إلها من الجواز بعد شوية.");
      }];
    })],
  );
}

/* ---------- travel ---------- */

async function travelMenu(player, back) {
  const nat = rec(player).nat;
  await menu(player, "الانتقال", "§7لا تتحرك خلال العد.", [
    ["§1سبون دولتي", flagIcon(nat), () => travel(player, nat)],
    ["§1اللوبي", "textures/nations/globe", () => travel(player, "hub")],
    ...nations[nat].allies.map((a) => [`§2الحليف: ${byId[a].name}`, flagIcon(a), () => travel(player, P.allied(rec(player).nat, a) ? a : "hub")]),
  ], back);
}

/* ---------- private plots ---------- */

async function plotMenu(player, back) {
  const id = rec(player).nat, again = () => plotMenu(player, back), from = marking.get(player.id);
  if (!id) return;
  const mine = plotsOf(id, player.id);
  const made = (err) => {
    if (err) return oops(player, err);
    marking.delete(player.id);
    showing.set(player.id, Date.now() + 20000);
    say(player, "§aانحمت المنطقة! §7محد غيرك يكسر أو يبني بيها");
    player.playSound("random.levelup", { volume: 0.5 });
  };
  await menu(player, "حماية بنائي", `§7اقفل منطقة بيها بناءك، وحتى مواطنين دولتك ما يكدرون يخربوها. الحماية من القاع للسما.\n\n§7مناطقك: §e${mine.length}/${C.MAX_PLOTS}§7   أكبر حجم: §e${C.PLOT_SIDE}×${C.PLOT_SIDE}${from ? `\n§eالزاوية الأولى: ${from.x}, ${from.z}` : ""}`, [
    from && ["§2هنا الزاوية الثانية (احم المنطقة)", undefined, () => {
      const l = player.location;
      made(addPlot(player, from.x, from.z, Math.floor(l.x), Math.floor(l.z)));
    }],
    from && ["§4إلغاء التحديد", undefined, () => {
      marking.delete(player.id);
      return again();
    }],
    !from && ["§1مربع حولي\n§8أسهل طريقة", undefined, async () => {
      const max = Math.floor((C.PLOT_SIDE - 1) / 2);
      const r = await show(new ModalFormData().title("مربع حولي").slider("كم بلوكة من مكانك لكل جهة؟", 1, max, { defaultValue: 10, valueStep: 1 }).submitButton("احم المنطقة"), player);
      if (r.canceled) return;
      const v = Number(r.formValues?.[0]), x = Math.floor(player.location.x), z = Math.floor(player.location.z);
      made(addPlot(player, x - v, z - v, x + v, z + v));
    }],
    !from && ["§1تحديد زاويتين\n§8اوگف بالزاوية الأولى واضغط", undefined, () => {
      marking.set(player.id, { x: Math.floor(player.location.x), z: Math.floor(player.location.z) });
      player.sendMessage(`${ICON.shield} §eتحددت الزاوية الأولى. §7روح للزاوية المقابلة وافتح نفس القائمة. الخط الأصفر يوضح المنطقة.`);
    }],
    ...mine.map((p, i) => [`§0منطقة ${i + 1}: ${p.c - p.a + 1}×${p.d - p.b + 1}\n${p.on ? "§2مقفلة" : "§4مفتوحة"} §8(${p.a}, ${p.b})`, undefined, () => plotEdit(player, id, p, again)]),
    ["§1إظهار حدود المناطق (30 ثانية)", undefined, () => {
      showing.set(player.id, Date.now() + 30000);
      say(player, "§aالأخضر مناطقك§7، و§cالأحمر مناطق غيرك§7.");
    }],
  ], back);
}

async function plotEdit(player, id, plot, back) {
  const still = () => rec(player).nat === id && plotsOf(id, player.id).includes(plot);
  if (!still()) return;
  const friends = plot.ok.map((v) => players.get(v)?.name).filter(Boolean);
  await menu(player, "المنطقة", `§7الحجم: §e${plot.c - plot.a + 1}×${plot.d - plot.b + 1}\n§7الحالة: ${plot.on ? "§aمقفلة: محد غيرك يعدل بيها" : "§cمفتوحة لكل المواطنين"}\n§7المسموح إلهم: §f${friends.join("، ") || "-"}`, [
    [plot.on ? "§4فتح للمواطنين" : "§2قفل على المواطنين", undefined, () => {
      if (!still()) return;
      plot.on = !plot.on;
      savePlots(id);
      return plotEdit(player, id, plot, back);
    }],
    ["§1السماح لأصدقائي", undefined, async () => {
      const others = P.members(id).filter(([pid]) => pid !== player.id);
      if (!others.length) return oops(player, "ماكو مواطنين غيرك حاليا.");
      const f = new ModalFormData().title("المسموح إلهم");
      for (const [pid, m] of others) f.toggle(m.name, { defaultValue: plot.ok.includes(pid) });
      const r = await show(f.submitButton("حفظ"), player);
      if (r.canceled || !still()) return;
      plot.ok = others.filter(([pid], i) => r.formValues?.[i] && players.get(pid)?.nat === id).map(([pid]) => pid);
      savePlots(id);
      say(player, "§aتم الحفظ.");
    }],
    ["§4حذف الحماية", undefined, async () => {
      if ((await confirm(player, "حذف الحماية", "§cبناءك يبقى، بس كل المواطنين يكدرون يعدلون بيه. متأكد؟")) && still()) dropPlot(id, plot);
    }],
  ], back);
}

/* ---------- my nation ---------- */

async function nationMenu(player, back) {
  const p = rec(player), id = p.nat, n = nations[id], again = () => nationMenu(player, back);
  if (!id) return;
  const list = P.members(id).sort(([, a], [, b]) => b.role - a.role);
  const on = new Set(P.online(id).map((o) => o.id));
  const body = [
    `§7القوة: §e${P.power(id)}   §7القطاعات: §e${P.sectorsOf(id).length}/${P.maxSectors(id)}`,
    `§7الضريبة: §e${n.tax}%   §7الانتصارات: §a${n.wins}§7/§c${n.losses}`,
    `§7اللاعبين (${list.length}/${C.MAX_MEMBERS}):`,
    ...list.slice(0, 25).map(([pid, m]) => `${on.has(pid) ? "§a●" : "§8○"} §f${m.name} §8- §e${P.RANKS[m.role]}`),
  ].join("\n");
  const boss = p.role === 2;
  await menu(player, `${byId[id].glyph} ${byId[id].name}`, body, [
    ["§1تبرع للخزينة", "textures/items/gold_ingot", async () => {
      const v = await askNumber(player, "تبرع", "كم تتبرع؟", rec(player).money);
      if (v && rec(player).nat === id && P.money(player.id, -v)) {
        P.treasury(id, v);
        P.tellNation(id, `§6[الخزينة] §f${player.name} §7تبرع بـ ${coins(v)}`);
      }
    }],
    p.role >= 1 && [`§1ضم القطاع اللي آني بيه ($${num(C.SECTOR_COST)})`, "textures/items/map_filled", () => {
      if (rec(player).role >= 1) oops(player, P.claimHere(player));
    }],
    p.role >= 1 && ["§1إعلان للدولة", "textures/items/book_writable", async () => {
      const r = await show(new ModalFormData().title("إعلان الدولة").textField("النص (يظهر لكل المواطنين)", "", { defaultValue: n.note }).submitButton("نشر"), player);
      if (r.canceled || rec(player).nat !== id || rec(player).role < 1) return;
      n.note = String(r.formValues?.[0] ?? "").slice(0, 200);
      saveNation(id);
      if (n.note) P.tellNation(id, `§6[إعلان] §f${n.note}`);
    }],
    boss && ["§1إدارة المواطنين", "textures/ui/op", () => pickMember(player, id, again)],
    boss && ["§1الضريبة والخزينة", "textures/items/emerald", () => finance(player, id, again)],
    !boss && P.presidentAway(id) && ["§6تولي الرئاسة", "textures/nations/passport", () => {
      if (rec(player).nat === id && P.presidentAway(id)) oops(player, P.setRole(id, player.id, 2));
    }],
    ["§4ترك الدولة", "textures/ui/cancel", async () => {
      if (await confirm(player, "ترك الدولة", `§cمتأكد؟ لازم تنتظر ${C.SWITCH_HOURS} ساعة قبل ما تنضم لدولة ثانية.`)) oops(player, P.leave(player.id));
    }],
  ], back);
}

const bossOf = (player, id) => rec(player).nat === id && rec(player).role === 2;

async function pickMember(player, id, back) {
  const list = P.members(id).filter(([pid]) => pid !== player.id).slice(0, 60);
  await menu(player, "المواطنين", list.length ? "" : "§7ماكو غيرك حاليا.", list.map(([pid, m]) => [`§0${m.name}\n§8${P.RANKS[m.role]}`, undefined, () =>
    menu(player, m.name, `§7الرتبة: §e${P.RANKS[m.role]}`, [
      m.role === 0
        ? ["§1ترقية إلى وزير", undefined, () => bossOf(player, id) && oops(player, P.setRole(id, pid, 1))]
        : ["§1تنزيل إلى مواطن", undefined, () => bossOf(player, id) && oops(player, P.setRole(id, pid, 0))],
      ["§6نقل الرئاسة إله", undefined, async () => {
        if ((await confirm(player, "نقل الرئاسة", `§cتصير وزير و${m.name} يصير الرئيس. متأكد؟`)) && bossOf(player, id)) oops(player, P.setRole(id, pid, 2));
      }],
      ["§4طرد", undefined, async () => {
        if ((await confirm(player, "طرد", `§cتطرد ${m.name}؟`)) && bossOf(player, id) && players.get(pid)?.nat === id) oops(player, P.leave(pid, true));
      }],
    ], () => pickMember(player, id, back))]), back);
}

async function finance(player, id, back) {
  const n = nations[id];
  await menu(player, "الخزينة", `§7الرصيد: ${coins(n.treasury)}\n§7الضريبة على البيع: §e${n.tax}%`, [
    ["§1تغيير الضريبة", undefined, async () => {
      const r = await show(new ModalFormData().title("الضريبة").slider("النسبة %", 0, C.MAX_TAX, { defaultValue: n.tax, valueStep: 1 }).submitButton("حفظ"), player);
      if (r.canceled || !bossOf(player, id)) return;
      n.tax = Number(r.formValues?.[0]);
      saveNation(id);
      P.tellNation(id, `§7الضريبة صارت §e${n.tax}%`);
    }],
    ["§1سحب من الخزينة", undefined, async () => {
      const v = await askNumber(player, "سحب", "كم تسحب؟", n.treasury);
      if (v && bossOf(player, id) && P.treasury(id, -v)) {
        P.money(player.id, v);
        P.tellNation(id, `§6[الخزينة] §7الرئيس سحب ${coins(v)}`);
      }
    }],
  ], back);
}

/* ---------- money ---------- */

export async function transfer(player) {
  if (closed(player, "pay")) return;
  const others = world.getAllPlayers().filter((o) => o.id !== player.id);
  if (!others.length) return oops(player, "ماكو لاعبين غيرك متصلين.");
  await menu(player, "تحويل", "§7اختار اللاعب", others.map((o) => [`§0${o.name}`, undefined, async () => {
    const v = await askNumber(player, "تحويل", `كم تحول إلى ${o.name}؟`, rec(player).money);
    if (v) pay(player, o, v);
  }]));
}
export function pay(player, to, sum) {
  if (closed(player, "pay")) return;
  if (!to?.isValid || to.id === player.id) return oops(player, "ما لگيت هذا اللاعب متصل.");
  if (!(sum > 0) || !P.money(player.id, -sum)) return oops(player, "فلوسك ما تكفي.");
  P.money(to.id, sum);
  cash(player, -sum, `تحويل إلى §f${to.name}`);
  cash(to, sum, `تحويل من §f${player.name}`);
  to.sendMessage(`§a+${coins(sum)} §7وصلك من §f${player.name}`);
}

/* ---------- flags ---------- */

const flagJobs = new Set();
async function flags(player, back) {
  const id = rec(player).nat;
  await menu(player, "الأعلام", "§7علم صغير تحطه بأي مكان، أو علم عملاق من البلوكات (48×32) ينبني گدامك.", [
    [`§1${byId[id].name} - علم صغير x4 ($100)`, flagIcon(id), () => {
      if (P.money(player.id, -100)) give(player, `nations:flag_${id}`, 4);
      else no(player, "فلوسك ما تكفي.");
    }],
    [`§1بناء علم عملاق ($${num(C.BIG_FLAG_COST)})`, "textures/nations/globe", async () => {
      if (closed(player, "flags")) return;
      const s = flagSpot(player), dim = player.dimension;
      const corners = [[s.from.x, s.from.z], [s.to.x, s.to.z], [s.from.x, s.to.z], [s.to.x, s.from.z]];
      if (dim.id !== "minecraft:overworld") return oops(player, "العلم ينبني بالعالم العادي فقط.");
      const deny = corners.map(([x, z]) => denyBuild(player, x, z)).find(Boolean);
      if (deny) return oops(player, deny);
      // free land is not enough: a giant flag needs ground you own
      const own = corners.every(([x, z]) => {
        const zone = zoneAt(x, z);
        return zone.nation?.id === id || claims[zone.sector ?? ""] === id;
      });
      if (!own) return oops(player, "لازم المكان كله يكون بأرض دولتك.");
      if (flagJobs.has(id)) return oops(player, "أكو علم ثاني قيد البناء، انتظر.");
      let clear = false;
      try {
        clear = flagSpotClear(dim, s);
      } catch {
        // part of the area is not loaded
      }
      if (!clear) return oops(player, "المكان مو فارغ، تحتاج مساحة 50×40 مفتوحة گدامك.");
      if (!P.money(player.id, -C.BIG_FLAG_COST)) return oops(player, "فلوسك ما تكفي.");
      flagJobs.add(id);
      say(player, "§aبدأ بناء العلم!");
      try {
        await buildFlag(id, s);
        P.tellNation(id, `§f${player.name} §7رفع ${P.title(id)} §7علم عملاق!`);
      } catch (e) {
        console.warn(`[nations] flag: ${e}`);
        P.money(player.id, C.BIG_FLAG_COST);
        oops(player, "ما اكتمل العلم، رجعت فلوسك.");
      } finally {
        flagJobs.delete(id);
      }
    }],
  ], back);
}

/* ---------- diplomacy and war ---------- */

async function diplomacy(player, back) {
  const p = rec(player), id = p.nat, w = P.warOf(id), again = () => diplomacy(player, back);
  if (!id) return;
  const boss = p.role === 2;
  if (w) {
    const foe = w.a === id ? w.b : w.a;
    return menu(player, "الحرب", `${P.title(w.a)} §f${w.sa} - ${w.sb} ${P.title(w.b)}\n\n§7الحالة: ${w.phase === "on" ? "§cقتال" : "§eتحضير"}\n§7اقتل العدو: §e+${C.SCORE_KILL}\n§7احتل قطاع: §e+${C.SCORE_SECTOR}\n§7وقف ${C.CORE_CAPTURE_SEC} ثانية بسبون دولتهم: §e+${C.SCORE_CORE}${w.peace === foe ? "\n\n§aالعدو يعرض السلام!" : ""}`, [
      boss && [w.peace === foe ? "§2قبول السلام" : "§1عرض السلام", undefined, () => bossOf(player, id) && oops(player, P.offerPeace(id))],
      boss && ["§4استسلام", undefined, async () => {
        if ((await confirm(player, "استسلام", "§cتخسرون الحرب وجزء من الخزينة. متأكد؟")) && bossOf(player, id)) oops(player, P.surrender(id));
      }],
    ], back);
  }
  await menu(player, "الحرب والدبلوماسية", boss ? "§7اختار دولة." : "§7الرئيس فقط يكدر يعلن الحرب أو يسوي حلف.", C.NATIONS.filter((n) => n.id !== id).map((n) => {
    const s = P.allied(id, n.id) ? "§2حليف" : nations[id].asks.includes(n.id) ? "§6يطلب حلف!" : P.warOf(n.id) ? "§4بحرب" : "§8محايد";
    return [`§0${n.name} §8(${P.online(n.id).length} متصل)\n${s}`, flagIcon(n.id), () => (boss ? relation(player, id, n.id, again) : again())];
  }), back);
}

async function relation(player, id, other, back) {
  const run = (fn) => () => bossOf(player, id) && oops(player, fn(id, other));
  const ally = P.allied(id, other);
  await menu(player, `${byId[other].glyph} ${byId[other].name}`, `§7القوة: §e${P.power(other)}`, [
    ally
      ? ["§4إنهاء الحلف", undefined, run(P.breakAlly)]
      : [nations[id].asks.includes(other) ? "§2قبول الحلف" : "§1طلب حلف", undefined, run(P.askAlly)],
    !ally && [`§4إعلان الحرب ($${num(C.WAR_COST)} من الخزينة)`, undefined, async () => {
      if (await confirm(player, "إعلان الحرب", `§cتعلن الحرب على ${byId[other].name}؟\n§7تبدي بعد ${C.WAR_PREP_MIN} دقائق وتستمر ${C.WAR_MIN} دقيقة. الفائز يأخذ ${C.WAR_LOOT * 100}% من خزينة الخاسر.`)) run(P.declareWar)();
    }],
  ], back);
}

async function allNations(player, back) {
  const list = order.map((id) => byId[id]), worth = (id) => exact(wealth.get(id) ?? 0);
  await menu(player, "كل الدول", "§7مرتبة حسب الثروة: الخزينة وفلوس كل مواطنيها.", list.map((n, i) => [`§0${i + 1}. ${n.name}\n§6${worth(n.id)} §8- ${P.members(n.id).length} مواطن`, flagIcon(n.id), () => {
    const s = nations[n.id];
    return menu(player, `${n.glyph} ${n.name}`, [
      `§7الثروة: §e${worth(n.id)}   §7القوة: §e${P.power(n.id)}`,
      `§7الرئيس: §f${players.get(s.president)?.name ?? "-"}`,
      `§7المواطنين: §f${P.members(n.id).length}   §7متصل: §a${P.online(n.id).length}`,
      `§7القطاعات: §f${P.sectorsOf(n.id).length}   §7الانتصارات: §a${s.wins}§7/§c${s.losses}`,
      `§7الحلفاء: ${s.allies.map(P.title).join(" ") || "-"}`,
      `§7السبون: §f${n.x}, ${n.z}`,
    ].join("\n"), [], () => allNations(player, back));
  }]), back);
}

/* ---------- administration ---------- */

/* The pages of /opr that work with forms; the rest of it: opr.js. */
export const adminAuction = (player, up) =>
  menu(player, "عروض المزاد", "§7اضغط عرض حتى تنهيه، والغرض يرجع لصاحبه.", openListings().slice(0, 100).map((l) => [`§0${l.text}`, l.icon, () => {
    endListing(l.id);
    return adminAuction(player, up);
  }]), up);
export function endWars() {
  for (const w of [...meta.wars]) P.endWar(w, null, "§7(قرار الإدارة)");
}
export const adminSites = (player, up) =>
  menu(player, "إعادة بناء", "§cيمسح كل شي داخل المنطقة ويبنيها من جديد.", SITES.map((id) => [`§0${siteName(id)}`, byId[id] ? flagIcon(id) : "textures/nations/globe", async () => {
    if (building) return oops(player, "أكو بناء شغال، انتظر.");
    if (id === "towers" && anyTrial()) return oops(player, "أكو لاعبين جوا البرج هسه.");
    if (id === "event" && anyDuel()) return oops(player, "أكو فعالية شغالة هسه.");
    const first = id === "event" && !meta.sites[id];
    if (!(await confirm(player, "تأكيد", first ? "§cراح ينمسح كل شي بمساحة 400×400 شمال روسيا (0, -1500)، حتى بيوت اللاعبين اللي بيها. متأكد؟" : "§cمتأكد؟")) || (!first && !meta.sites[id])) return;
    if (first) meta.wantEvent = true;
    else meta.sites[id].done = 0;
    saveMeta();
    await buildSites();
    if (player.isValid) say(player, "§aتم.");
  }]), up);
export const adminPlayers = (player, up) =>
  menu(player, "اللاعبين", "", world.getAllPlayers().map((o) => [`§0${o.name}\n§8${byId[rec(o).nat]?.name ?? "بلا دولة"}`, undefined, async () => {
    const names = ["بلا دولة", ...C.NATIONS.map((n) => n.name)], cur = C.NATIONS.findIndex((n) => n.id === rec(o).nat) + 1, t = rec(o).tower;
    const r = await show(new ModalFormData().title(o.name).dropdown("الدولة", names, { defaultValueIndex: cur }).toggle("رئيس الدولة", { defaultValue: rec(o).role === 2 }).textField("الفلوس", "0", { defaultValue: String(rec(o).money) })
      .textField(`موجة ${C.TOWERS[0].name}`, "0", { defaultValue: String(t?.light ?? 0) }).textField(`موجة ${C.TOWERS[1].name}`, "0", { defaultValue: String(t?.dark ?? 0) }).submitButton("حفظ"), player);
    if (r.canceled || !o.isValid) return;
    const [ni, boss, cash, light, dark] = r.formValues ?? [], want = C.NATIONS[Number(ni) - 1]?.id ?? "";
    const p = rec(o);
    if (p.nat !== want && want && P.isFull(want)) return oops(player, "الدولة ممتلئة.");
    if (p.nat !== want) {
      if (p.nat) P.leave(o.id, true);
      p.left = 0;
      if (want) {
        p.nat = want;
        p.role = 0;
        if (!players.has(nations[want].president)) P.setRole(want, o.id, 2);
      }
    }
    if (want && boss && p.role !== 2) P.setRole(want, o.id, 2);
    if (/^\d{1,12}$/.test(String(cash))) p.money = Number(cash);
    for (const [k, v] of [["light", light], ["dark", dark]]) if (/^\d{1,3}$/.test(String(v)) && Number(v) <= C.WAVES) progress(p)[k] = Number(v);
    savePlayer(o.id);
    P.tag(o);
    P.setHome(o);
    say(player, "§aتم الحفظ.");
  }]), up);
