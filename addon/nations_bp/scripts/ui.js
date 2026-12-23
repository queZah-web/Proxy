// All menus. Every handler re-checks the rules after the form closes, because
// ranks, money and wars can change while somebody is reading a menu.
import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData, ModalFormData, MessageFormData, FormCancelationReason } from "@minecraft/server-ui";
import * as C from "./config.js";
import { byId, zoneAt } from "./geo.js";
import { rec, players, nations, claims, meta, saveNation, saveMeta, savePlayer } from "./store.js";
import * as P from "./politics.js";
import { travel, arrive } from "./travel.js";
import { SELL, BUY } from "./market.js";
import { flagSpot, flagSpotClear, buildFlag, building, SITES, siteReady, buildSites } from "./sites.js";
import { denyBuild, BYPASS } from "./protect.js";
import { carveAll, carveState } from "./edge.js";
import { ranking } from "./hud.js";

const { ICON } = C;
const flagIcon = (id) => `textures/nations/flags/${id}`;
const open = new Set();
const oops = (p, msg) => msg && p.sendMessage(`§c${msg}`);

/** Shows a form, waiting while chat or another screen is open. */
async function show(form, player) {
  for (let i = 0; i < 20 && player.isValid; i++) {
    const r = await form.show(player);
    if (r.cancelationReason !== FormCancelationReason.UserBusy) return r;
    await system.waitTicks(10);
  }
  return { canceled: true };
}

/** buttons: [text, icon, action]; falsy entries are skipped. */
async function menu(player, titleText, body, buttons, back) {
  const list = buttons.filter(Boolean);
  if (back) list.push(["§8رجوع", undefined, back]);
  const f = new ActionFormData().title(titleText).body(body);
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
  const r = await show(new ModalFormData().title(titleText).textField(`${label}\n§7الحد: ${max}`, "0").submitButton("تأكيد"), player);
  if (r.canceled) return 0;
  // accept Arabic-Indic digits too
  const raw = String(r.formValues?.[0] ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  const n = /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
  if (!n || n > max) {
    player.sendMessage("§cالمبلغ غير صحيح.");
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
  const back = () => main(player), w = P.warOf(n.id);
  await menu(
    player,
    `${n.glyph} ${n.name}`,
    `§7الرتبة: §e${P.RANKS[p.role]}\n§7فلوسك: §e${p.money} ${ICON.coin}\n§7الخزينة: §e${nations[n.id].treasury} ${ICON.coin}\n§7القتلى/الوفيات: §f${p.kills}/${p.deaths}${nations[n.id].note ? `\n\n§6إعلان الدولة: §f${nations[n.id].note}` : ""}`,
    [
      ["§1الانتقال", "textures/items/ender_pearl", () => travelMenu(player, back)],
      ["§1دولتي", flagIcon(n.id), () => nationMenu(player, back)],
      ["§1السوق", "textures/items/emerald", () => market(player, back)],
      ["§1الأعلام", "textures/nations/passport", () => flags(player, back)],
      [w ? "§4الحرب الحالية" : "§1الحرب والدبلوماسية", "textures/items/diamond_sword", () => diplomacy(player, back)],
      ["§1كل الدول", "textures/items/map_filled", () => allNations(player, back)],
      ["§1تحويل فلوس للاعب", "textures/items/gold_ingot", () => transfer(player)],
    ],
  );
}

/* ---------- choosing a nation ---------- */

export async function pickNation(player) {
  const cap = P.capacity();
  await menu(
    player,
    "اختار دولتك",
    "§7كل دولة إلها أرض وعاصمة وعلم. أول واحد ينضم يصير §6الرئيس§7.",
    C.NATIONS.map((n) => {
      const c = P.active(n.id).length;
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
        ranking();
        if (!arrive(player, n.id)) player.sendMessage("§eعاصمتك قيد البناء، راح تكدر تنتقل إلها من الجواز بعد شوية.");
      }];
    }),
  );
}

/** Gives items; whatever does not fit is dropped at the player's feet. */
export function give(player, type, amount) {
  const inv = player.getComponent("minecraft:inventory").container;
  const max = new ItemStack(type, 1).maxAmount;
  for (let left = amount; left > 0; left -= max) {
    const rest = inv.addItem(new ItemStack(type, Math.min(max, left)));
    if (rest) player.dimension.spawnItem(rest, player.location);
  }
}

/* ---------- travel ---------- */

async function travelMenu(player, back) {
  const nat = rec(player).nat;
  await menu(player, "الانتقال", "§7لا تتحرك خلال العد.", [
    ["§1عاصمتي", flagIcon(nat), () => travel(player, nat)],
    ["§1المدينة المحايدة", "textures/nations/globe", () => travel(player, "hub")],
    ...nations[nat].allies.map((a) => [`§2الحليف: ${byId[a].name}`, flagIcon(a), () => travel(player, P.allied(rec(player).nat, a) ? a : "hub")]),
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
    `§7المواطنين (${list.length}):`,
    ...list.slice(0, 25).map(([pid, m]) => `${on.has(pid) ? "§a●" : "§8○"} §f${m.name} §8- §e${P.RANKS[m.role]}`),
  ].join("\n");
  const boss = p.role === 2;
  await menu(player, `${byId[id].glyph} ${byId[id].name}`, body, [
    ["§1تبرع للخزينة", "textures/items/gold_ingot", async () => {
      const v = await askNumber(player, "تبرع", "كم تتبرع؟", rec(player).money);
      if (v && rec(player).nat === id && P.money(player.id, -v)) {
        P.treasury(id, v);
        P.tellNation(id, `${ICON.coin} §f${player.name} §7تبرع بـ §e${v}`);
      }
    }],
    p.role >= 1 && [`§1ضم القطاع اللي آني بيه (${C.SECTOR_COST})`, "textures/items/map_filled", () => {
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
    !boss && P.presidentAway(id) && ["§6تولّي الرئاسة", "textures/nations/passport", () => {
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
  await menu(player, "المواطنين", list.length ? "" : "§7ماكو غيرك حالياً.", list.map(([pid, m]) => [`§0${m.name}\n§8${P.RANKS[m.role]}`, undefined, () =>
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
  await menu(player, "الخزينة", `§7الرصيد: §e${n.treasury} ${ICON.coin}\n§7الضريبة على البيع: §e${n.tax}%`, [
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
        P.tellNation(id, `${ICON.coin} §7الرئيس سحب §e${v} §7من الخزينة.`);
      }
    }],
  ], back);
}

/* ---------- market ---------- */

const invOf = (player) => player.getComponent("minecraft:inventory").container;
function countItem(inv, type) {
  let c = 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === type) c += it.amount;
  }
  return c;
}

async function market(player, back) {
  await menu(player, "السوق", `§7فلوسك: §e${rec(player).money} ${ICON.coin}`, [
    ["§2بيع", "textures/items/gold_ingot", () => sell(player, () => market(player, back))],
    ["§1شراء", "textures/items/emerald", () => buy(player, () => market(player, back))],
  ], back);
}

async function sell(player, back) {
  const inv = invOf(player), have = SELL.map((s) => /** @type {[string, string, number, number]} */ ([...s, countItem(inv, `minecraft:${s[0]}`)])).filter((s) => s[3] > 0);
  await menu(player, "بيع", have.length ? "§7يبيع كل الكمية اللي عندك من الغرض." : `§7ما عندك شي ينباع. السوق يشتري:\n§f${SELL.map((s) => `${s[1]} §e${s[2]}§f`).join("، ")}`,
    have.map(([type, label, price, c]) => [`§0${label} x${c}\n§2+${price * c}`, undefined, () => {
      let sold = 0;
      for (let i = 0; i < inv.size; i++) {
        const it = inv.getItem(i);
        if (it?.typeId !== `minecraft:${type}`) continue;
        sold += it.amount;
        inv.setItem(i, undefined);
      }
      const total = sold * price, p = rec(player), tax = p.nat ? Math.floor((total * nations[p.nat].tax) / 100) : 0;
      P.money(player.id, total - tax);
      if (tax) P.treasury(p.nat, tax);
      player.sendMessage(`${ICON.coin} §aبعت ${label} x${sold} بـ ${total - tax}${tax ? ` §7(ضريبة ${tax})` : ""}`);
      player.playSound("random.orb");
      return sell(player, back);
    }]), back);
}

async function buy(player, back) {
  await menu(player, "شراء", `§7فلوسك: §e${rec(player).money} ${ICON.coin}`, BUY.map(([type, label, amount, price]) => [`§0${label} x${amount}\n§4${price}`, undefined, () => {
    if (P.money(player.id, -price)) {
      give(player, `minecraft:${type}`, amount);
      player.playSound("random.orb");
    } else player.sendMessage("§cفلوسك ما تكفي.");
    return buy(player, back);
  }]), back);
}

async function transfer(player) {
  const others = world.getAllPlayers().filter((o) => o.id !== player.id);
  if (!others.length) return oops(player, "ماكو لاعبين غيرك متصلين.");
  await menu(player, "تحويل", "§7اختار اللاعب", others.map((o) => [`§0${o.name}`, undefined, async () => {
    const v = await askNumber(player, "تحويل", `كم تحوّل إلى ${o.name}؟`, rec(player).money);
    if (!v || !o.isValid || !P.money(player.id, -v)) return;
    P.money(o.id, v);
    player.sendMessage(`${ICON.coin} §7حوّلت §e${v} §7إلى §f${o.name}`);
    o.sendMessage(`${ICON.coin} §7وصلك §e${v} §7من §f${player.name}`);
  }]));
}

/* ---------- flags ---------- */

const flagJobs = new Set();
async function flags(player, back) {
  const id = rec(player).nat;
  await menu(player, "الأعلام", "§7علم صغير تحطه بأي مكان، أو علم عملاق من البلوكات (48×32) ينبني گدامك.", [
    [`§1${byId[id].name} - علم صغير x4 (100)`, flagIcon(id), () => {
      if (P.money(player.id, -100)) give(player, `nations:flag_${id}`, 4);
      else player.sendMessage("§cفلوسك ما تكفي.");
    }],
    [`§1بناء علم عملاق (${C.BIG_FLAG_COST})`, "textures/nations/globe", async () => {
      const s = flagSpot(player), dim = player.dimension;
      const corners = [[s.from.x, s.from.z], [s.to.x, s.to.z], [s.from.x, s.to.z], [s.to.x, s.from.z]];
      if (dim.id !== "minecraft:overworld") return oops(player, "العلم ينبني بالعالم العادي فقط.");
      const deny = corners.map(([x, z]) => denyBuild(player, x, z)).find(Boolean);
      if (deny) return player.sendMessage(deny);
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
      player.sendMessage("§aبدأ بناء العلم!");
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
    return menu(player, "الحرب", `${P.title(w.a)} §f${w.sa} - ${w.sb} ${P.title(w.b)}\n\n§7الحالة: ${w.phase === "on" ? "§cقتال" : "§eتحضير"}\n§7اقتل العدو: §e+${C.SCORE_KILL}\n§7احتل قطاع: §e+${C.SCORE_SECTOR}\n§7وقف ${C.CORE_CAPTURE_SEC} ثانية يم منارة عاصمتهم: §e+${C.SCORE_CORE}${w.peace === foe ? "\n\n§aالعدو يعرض السلام!" : ""}`, [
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
    !ally && [`§4إعلان الحرب (${C.WAR_COST} من الخزينة)`, undefined, async () => {
      if (await confirm(player, "إعلان الحرب", `§cتعلن الحرب على ${byId[other].name}؟\n§7تبدي بعد ${C.WAR_PREP_MIN} دقائق وتستمر ${C.WAR_MIN} دقيقة. الفائز يأخذ ${C.WAR_LOOT * 100}% من خزينة الخاسر.`)) run(P.declareWar)();
    }],
  ], back);
}

async function allNations(player, back) {
  const list = [...C.NATIONS].sort((a, b) => P.power(b.id) - P.power(a.id));
  await menu(player, "كل الدول", "§7مرتبة حسب القوة", list.map((n, i) => [`§0${i + 1}. ${n.name}\n§8قوة ${P.power(n.id)} - ${P.members(n.id).length} مواطن`, flagIcon(n.id), () => {
    const s = nations[n.id];
    return menu(player, `${n.glyph} ${n.name}`, [
      `§7الرئيس: §f${players.get(s.president)?.name ?? "-"}`,
      `§7المواطنين: §f${P.members(n.id).length}   §7متصل: §a${P.online(n.id).length}`,
      `§7القطاعات: §f${P.sectorsOf(n.id).length}   §7الانتصارات: §a${s.wins}§7/§c${s.losses}`,
      `§7الحلفاء: ${s.allies.map(P.title).join(" ") || "-"}`,
      `§7العاصمة: §f${n.x}, ${n.z}`,
    ].join("\n"), [], () => allNations(player, back));
  }]), back);
}

/* ---------- administration ---------- */

export function openAdmin(player) {
  admin(player).catch((e) => console.warn(`[nations] admin: ${e}`));
}

async function admin(player) {
  const again = () => admin(player), by = player.hasTag(BYPASS);
  const online = world.getAllPlayers();
  await menu(player, "لوحة الإدارة", `§7المباني: §f${SITES.filter(siteReady).length}/${SITES.length}${building ? ` §e(${building})` : ""}\n§7تجهيز الحافة: §f${Math.floor(carveState() * 100)}%`, [
    [by ? "§4إيقاف تجاوز الحماية" : "§1تجاوز الحماية (إلي)", undefined, () => {
      if (by) player.removeTag(BYPASS);
      else player.addTag(BYPASS);
      return again();
    }],
    ["§1تجهيز حافة العالم كلها مسبقاً", undefined, async () => {
      if (!(await confirm(player, "الحافة", "§7يمسح كل شي حول العالم بالخلفية (ياخذ ساعات). بدونه المسح يصير تلقائي لما يقترب أي لاعب."))) return;
      carveAll((f) => player.isValid && player.sendMessage(`§7الحافة: ${Math.floor(f * 100)}%`)).then(
        () => player.isValid && player.sendMessage("§aاكتملت الحافة."),
        (e) => console.warn(`[nations] edge: ${e}`),
      );
    }],
    [meta.borders ? "§4إخفاء توهج الحدود" : "§1إظهار توهج الحدود", undefined, () => {
      meta.borders = !meta.borders;
      saveMeta();
      return again();
    }],
    ["§1إعادة بناء موقع", undefined, () =>
      menu(player, "إعادة بناء", "§cيمسح كل شي داخل المنطقة ويبنيها من جديد.", SITES.map((id) => [`§0${id === "hub" ? "المدينة المحايدة" : byId[id].name}`, id === "hub" ? "textures/nations/globe" : flagIcon(id), async () => {
        if (building) return oops(player, "أكو بناء شغال، انتظر.");
        if (!(await confirm(player, "تأكيد", "§cمتأكد؟")) || !meta.sites[id]) return;
        meta.sites[id].done = 0;
        saveMeta();
        await buildSites();
        player.sendMessage("§aتم.");
      }]), again)],
    ["§1لاعب: نقل دولة / رئاسة / فلوس", undefined, () =>
      menu(player, "اللاعبين", "", online.map((o) => [`§0${o.name}\n§8${byId[rec(o).nat]?.name ?? "بلا دولة"}`, undefined, async () => {
        const names = ["بلا دولة", ...C.NATIONS.map((n) => n.name)], cur = C.NATIONS.findIndex((n) => n.id === rec(o).nat) + 1;
        const r = await show(new ModalFormData().title(o.name).dropdown("الدولة", names, { defaultValueIndex: cur }).toggle("رئيس الدولة", { defaultValue: rec(o).role === 2 }).textField("الفلوس", "0", { defaultValue: String(rec(o).money) }).submitButton("حفظ"), player);
        if (r.canceled || !o.isValid) return;
        const [ni, boss, cash] = r.formValues ?? [], want = C.NATIONS[Number(ni) - 1]?.id ?? "";
        const p = rec(o);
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
        savePlayer(o.id);
        P.tag(o);
        P.setHome(o);
        player.sendMessage("§aتم الحفظ.");
      }]), again)],
    meta.wars.length > 0 && ["§4إنهاء كل الحروب", undefined, () => {
      for (const w of [...meta.wars]) P.endWar(w, null, "§7(قرار الإدارة)");
    }],
  ]);
}
