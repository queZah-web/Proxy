// Fights on the ground for events: everybody against everybody, nation against
// nation, or three nations. The admin fills a shulker box, and every fighter finds
// a copy of it in front of them; one minute later the fight begins and goes on until
// one side is left. Their own things wait in a safe place (bag.js). One fight at a
// time, and nothing runs while there is none.
import { spared, felled } from "./strike.js";
import { world, system, InputPermissionCategory, StructureSaveMode, ItemStack } from "@minecraft/server";
import { uiManager, ActionFormData } from "@minecraft/server-ui";
import { EVENT, ICON, DUEL_WAIT_SEC, DUEL_TOTEM_SEC, DUEL_PRIZE } from "./config.js";
import { OVERWORLD, byId } from "./geo.js";
import { RINGS, ROOF, MIDDLE, drawInside } from "./event.js";
import { Plan, execute, openArea } from "./blocks.js";
import { meta, saveMeta, rec } from "./store.js";
import { notice, say, no, cash } from "./notice.js";
import { closed, isOff } from "./settings.js";
import { siteSpawn, eventAllowed } from "./sites.js";
import { moveTo, travel } from "./travel.js";
import { MENU_ITEM, inCombat } from "./protect.js";
import { money as addMoney } from "./politics.js";
import { status as trialStatus } from "./trial.js";
import { forgetAuto, syncAuto } from "./shop.js";
import { showLatest } from "./chest.js";
import { invOf } from "./items.js";
import { LIST } from "./look.js";
import { keepBag, returnBag, hasBag, strip } from "./bag.js";

/** nations: how many sides; 0 = everybody alone. most: fighters of one side. */
export const MODES = {
  solo: { name: "قتال فردي", about: "الكل ضد الكل، وآخر واحد يفوز", ring: "small", nations: 0, most: 60 },
  two: { name: "دولة ضد دولة", about: "صفين مرتبين گبال بعض", ring: "small", nations: 2, most: 30 },
  three: { name: "3 دول", about: "بالحلبة الكبيرة، كل دولة بجهة", ring: "big", nations: 3, most: 30 },
};
export const KITS = 3;
const kitName = (i) => `nations:kit_${i}`;
export const setup = () => (meta.duel ??= {});
export const modeOf = () => MODES[setup().mode ?? "solo"] ?? MODES.solo;
/** The nations an admin picked, no more than the kind of fight takes. */
export const picked = () => (setup().nats ?? []).slice(0, modeOf().nations);

/** @typedef {{id: string, name: string, side: string, alive: boolean, kills: number, in?: boolean, spot?: any, box?: any, p: any}} Fighter */
/** @type {{phase: "idle" | "open" | "load" | "wait" | "fight" | "over", mode: any, ring: any, kit: number, nats: string[], list: Map<string, Fighter>, boxes: Map<string, Fighter>, until: number, totem: number, drop?: any, loot: Map<any, number>, run?: number, close?: () => void, second: number}} */
const D = { phase: "idle", mode: MODES.solo, ring: RINGS.small, kit: 0, nats: [], list: new Map(), boxes: new Map(), until: 0, totem: 0, loot: new Map(), second: 0 };
export const duel = () => D;
const busy = () => D.phase === "load" || D.phase === "wait" || D.phase === "fight" || D.phase === "over";
export const anyDuel = busy;
const fighter = (id) => (busy() ? D.list.get(id) : undefined);
/** Taken part and not out yet. */
export const inDuel = (id) => D.phase !== "load" && !!fighter(id)?.alive;
export const inFight = (id) => D.phase === "fight" && inDuel(id);

const dimOf = () => world.getDimension(OVERWORLD);
const floor = () => meta.sites.event?.y ?? EVENT.y;
/** From the world to the ring. */
const local = (x, z) => [x - EVENT.x - D.ring.x, z - EVENT.z - D.ring.z];
const isInside = (x, z) => local(x, z).every((v) => Math.abs(v) <= D.ring.half);
const inMiddle = (x, z) => local(x, z).every((v) => Math.abs(v) <= MIDDLE);
const everyone = (text, sec = 4) => { for (const p of world.getAllPlayers()) notice(p, text, sec); };
const fighters = (fn) => { for (const f of D.list.values()) if (f.alive && f.p.isValid) fn(f.p, f); };
const sides = () => new Set([...D.list.values()].filter((f) => f.alive).map((f) => f.side));
const sideName = (side) => (byId[side] ? `${byId[side].glyph} ${byId[side].c}${byId[side].name}` : `§f${D.list.get(side)?.name ?? ""}`);
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const secondsTo = (t) => Math.max(0, Math.ceil((t - Date.now()) / 1000));

/* ---------- the kit ---------- */

/** Saves the shulker box the admin looks at. Returns what went wrong, or "". */
export function saveKit(player, i) {
  let b;
  try {
    b = player.getBlockFromViewDirection({ maxDistance: 8 })?.block;
  } catch {} // looking at something not loaded
  if (!b?.typeId.endsWith("shulker_box")) return "وگف گدام شالكر محطوط بالأرض وباوع عليه، وبعدها اضغط.";
  const from = b.getComponent("minecraft:inventory")?.container, items = [];
  for (let k = 0; from && k < from.size; k++) if (from.getItem(k)) items.push([k, from.getItem(k)]);
  if (!items.length) return "الشالكر فارغ، حط اللوت بيه أول.";
  // a fresh box, so that the copies always open upwards whichever way this one was placed
  const dim = b.dimension;
  let at;
  for (let y = dim.heightRange.max - 2; y > b.y + 1 && !at; y--) {
    const v = dim.getBlock({ x: b.x, y, z: b.z });
    if (v?.typeId === "minecraft:air") at = v;
  }
  if (!at) return "ماكو مكان فارغ فوگ الشالكر.";
  try {
    at.setType(b.typeId);
    const to = at.getComponent("minecraft:inventory").container;
    for (const [k, it] of items) to.setItem(k, it);
    world.structureManager.delete(kitName(i));
    world.structureManager.createFromWorld(kitName(i), dim, at.location, at.location, { includeBlocks: true, includeEntities: false, saveMode: StructureSaveMode.World });
    to.clearAll();
  } catch (e) {
    console.warn(`[nations] kit: ${e}`);
    return "ما انحفظ الشالكر، حاول مرة ثانية.";
  } finally {
    at.setType("minecraft:air");
  }
  const s = setup();
  s.kits = { ...s.kits, [i]: { n: items.length, t: b.typeId } };
  s.kit = i;
  saveMeta();
  return "";
}

/* ---------- joining ---------- */

/** Why this player can not take part, or "". */
function unfit(player) {
  if (hasBag(player)) return "أغراضك القديمة بعدها ترجع، انتظر لحظة.";
  if (trialStatus(player.id)) return "انت جوا البرج، اطلع منه أول.";
  if ((player.getComponent("minecraft:health")?.currentValue ?? 0) <= 0) return "انت ميت هسه.";
  return "";
}
export function join(player, tell = true) {
  const fail = (t) => (tell && no(player, t), false), nat = rec(player).nat;
  if (D.phase !== "open") return fail(D.phase === "idle" ? "ماكو فعالية مفتوحة هسه." : "الفعالية بدت، انتظر الجاية.");
  if (D.list.has(player.id)) return fail("انت مسجل.");
  if (D.nats.length && !D.nats.includes(nat)) return fail("هاي الفعالية مو لدولتك.");
  const side = D.nats.length ? nat : player.id;
  if ([...D.list.values()].filter((f) => !D.nats.length || f.side === side).length >= D.mode.most) return fail("العدد كامل.");
  const why = unfit(player);
  if (why) return fail(why);
  D.list.set(player.id, { id: player.id, name: player.name, side, alive: true, kills: 0, p: player });
  say(player, "§aتسجلت بالفعالية §8| §7أغراضك تنحفظ وترجعلك");
  return true;
}
export function quit(player) {
  const f = D.list.get(player.id);
  if (!f) return;
  if (D.phase === "open") {
    D.list.delete(player.id);
    say(player, "§aانلغى تسجيلك");
  } else if (inDuel(player.id) && D.phase !== "over") out(f, `${f.name} §7انسحب`);
}
/** Returns what is missing, or "". */
export function open() {
  const m = modeOf(), nats = picked();
  if (D.phase !== "idle") return "أكو فعالية مفتوحة هسه.";
  if (!meta.rings || !siteSpawn("event")) return "ساحة الفعاليات بعدها ما انبنت.";
  if (nats.length < m.nations) return `اختار ${m.nations} دول أول.`;
  Object.assign(D, { phase: "open", mode: m, ring: RINGS[m.ring], nats });
  D.list.clear();
  const what = nats.length ? nats.map(sideName).join(" §cضد ") : m.name;
  everyone(`${ICON.sword} §eفعالية: ${what} §8| §fاكتب §a/events`, 6);
  world.sendMessage(`${ICON.sword} §6انفتحت الفعالية:§r ${what}§r §8| §7للدخول اكتب §a/events`);
  return "";
}
export function shut() {
  if (D.phase !== "open") return;
  D.phase = "idle";
  D.list.clear();
  everyone("§7انلغت الفعالية");
}
/** Everybody online who may take part. */
export function joinAll() {
  let n = 0;
  for (const p of world.getAllPlayers()) if (!D.list.has(p.id) && join(p, false)) n++;
  return n;
}

/* ---------- places ---------- */

/** n places on a circle, looking at the middle. */
const circle = (n, r) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI + Math.PI / 2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, dx: -Math.cos(a), dz: -Math.sin(a) };
});
/** Straight rows of ten that look at the middle from the side of angle a. */
function rows(n, a, near, wide) {
  const c = Math.cos(a), s = Math.sin(a), out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 10), k = Math.min(10, n - row * 10), m = ((i % 10) - (k - 1) / 2) * wide, r = near + [0, 5, -5][row];
    out.push({ x: c * r - s * m, z: s * r + c * m, dx: -c, dz: -s });
  }
  return out;
}
/** Where everybody stands: side -> places. @param {string[]} order @param {(side: string) => number} count */
export function places(m, order, count) {
  if (!m.nations) {
    const n = order.length, far = n <= 24 ? n : Math.ceil(n * 0.6), list = [...circle(far, n <= 24 ? 26 : 34), ...circle(n - far, 23)];
    return new Map(order.map((s, i) => [s, [list[i]]]));
  }
  const three = m.nations === 3;
  return new Map(order.map((s, i) => [s, rows(count(s), Math.PI / 2 + (i * 2 * Math.PI) / m.nations, three ? 40 : 27, three ? 5 : 6)]));
}

/* ---------- start ---------- */

export function start() {
  const s = setup(), kit = s.kit ?? 0;
  if (D.phase !== "open") return "افتح التسجيل أول.";
  if (!world.structureManager.get(kitName(kit))) return "احفظ شالكر العدة أول.";
  if (isOff("event")) return "ساحة الفعاليات طافية من «تشغيل وإطفاء».";
  for (const f of [...D.list.values()]) if (!f.p.isValid) D.list.delete(f.id);
  if (sides().size < Math.max(2, D.mode.nations)) return D.mode.nations ? "كل دولة لازم بيها لاعب واحد على الأقل." : "لازم لاعبين اثنين على الأقل.";
  D.phase = "load";
  D.kit = kit;
  prepare().catch((e) => {
    console.warn(`[nations] event: ${e}\n${e?.stack ?? ""}`);
    finish("");
    everyone("§cما بدت الفعالية، حاول مرة ثانية");
  });
  return "";
}
/** Boxes, dropped things, crystals, boats: whatever lies in the ring. */
function sweep() {
  const r = D.ring, y = floor(), mid = { x: EVENT.x + r.x, y, z: EVENT.z + r.z };
  for (const e of dimOf().getEntities({ location: mid, maxDistance: r.half * 1.5 + 6 })) {
    const l = e.location;
    if (e.typeId !== "minecraft:player" && e.typeId !== "nations:hologram" && local(l.x, l.z).every((v) => Math.abs(v) <= r.half + 4) && l.y >= y) e.remove();
  }
}
/** The ring as new: no blocks, boxes or things of the last fight. */
async function clean(colour = (_p) => {}) {
  sweep(); // before the building too: afterwards the things of a chunk may be asleep
  const r = D.ring, p = new Plan(EVENT.x + r.x, floor(), EVENT.z + r.z);
  drawInside(p, r.half);
  colour(p);
  await execute(p);
  sweep();
}
async function prepare() {
  const r = D.ring, X = EVENT.x + r.x, Z = EVENT.z + r.z, y = floor(), dim = dimOf();
  setup().live = D.mode.ring;
  saveMeta();
  fighters((p) => notice(p, `${ICON.sword} §eالفعالية تبدي هسه، راح تنتقل للحلبة`, 4));
  D.close = await openArea(dim, X - r.half - 2, Z - r.half - 2, X + r.half + 2, Z + r.half + 2);
  // the places are given out only now: somebody may have left in the meantime
  for (const f of [...D.list.values()]) {
    const why = !f.p.isValid ? "gone" : unfit(f.p) || (inCombat(f.id) ? "انت بقتال، فطلعت من الفعالية." : "");
    if (!why) continue;
    D.list.delete(f.id);
    if (f.p.isValid) no(f.p, why);
  }
  if (sides().size < Math.max(2, D.mode.nations)) {
    everyone("§cانلغت الفعالية: اللاعبين ما يكفون");
    return finish("");
  }
  const order = D.nats.length ? D.nats : [...D.list.keys()].sort(() => Math.random() - 0.5), of = (s) => [...D.list.values()].filter((f) => f.side === s);
  const spots = places(D.mode, order, (s) => of(s).length);
  for (const s of order) of(s).forEach((f, i) => {
    const v = /** @type {any} */ (spots.get(s))[i], x = Math.round(v.x), z = Math.round(v.z);
    f.spot = { x: X + x + 0.5, y: y + 1, z: Z + z + 0.5, yaw: (Math.atan2(-v.dx, v.dz) * 180) / Math.PI };
    f.box = { x: X + x + Math.round(v.dx * 2), y: y + 1, z: Z + z + Math.round(v.dz * 2) };
  });
  await clean((p) => {
    for (const f of D.list.values()) {
      const n = byId[f.side], a = n?.color[0] ?? "purple_concrete", b = n?.color[1] ?? "yellow_concrete", x = Math.floor(f.spot.x) - X, z = Math.floor(f.spot.z) - Z;
      p.box(x - 1, 0, z - 1, x + 1, 0, z + 1, a).set(x, 0, z, b).set(f.box.x - X, 0, f.box.z - Z, b);
    }
  });
  let n = 0;
  for (const f of [...D.list.values()]) {
    enter(f);
    if (++n % 3 === 0) await system.waitTicks(1); // a full server does not move in one tick
  }
  D.phase = "wait";
  D.until = Date.now() + DUEL_WAIT_SEC * 1000;
  D.second = 0;
  D.run = system.runInterval(second, 20);
  for (const f of D.list.values()) if (!f.p.isValid) f.alive = false; // left while the others came in
  world.sendMessage(`${ICON.sword} §6الفعالية تبدي بعد ${DUEL_WAIT_SEC} ثانية §8| §7${D.nats.length ? D.nats.map((s) => `${sideName(s)} §f${of(s).length}`).join(" §cضد ") : `§f${D.list.size} لاعب`}`);
  ended();
}
/** One fighter to their place: own things away, the box in front, feet held. */
function enter(f) {
  const p = f.p;
  if (!p.isValid || p.getComponent("minecraft:health")?.currentValue <= 0) return void D.list.delete(f.id);
  uiManager.closeAllForms(p);
  forgetAuto(f.id); // or the things of the box would be sold
  moveTo(p, f.spot, { dimension: dimOf(), rotation: { x: 15, y: f.spot.yaw } });
  if (!keepBag(p)) {
    D.list.delete(f.id);
    home(p);
    syncAuto(p);
    return no(p, "أغراضك ما انحفظت، فما دخلت الفعالية. حاول بالجاية.");
  }
  f.in = true;
  world.structureManager.place(kitName(D.kit), dimOf(), f.box);
  D.boxes.set(`${f.box.x},${f.box.z}`, f);
  fresh(p);
  hold(p, true);
  notice(p, `${ICON.star} §fشالكر العدة گدامك: افتحه والبس §8| §7أغراضك محفوظة`, 6);
}
const hold = (p, on) => p.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, !on);
/** Full health and food, no effects. */
function fresh(p) {
  for (const e of p.getEffects()) p.removeEffect(e.typeId);
  p.extinguishFire(false);
  p.getComponent("minecraft:health")?.resetToMaxValue();
  p.getComponent("minecraft:player.hunger")?.resetToMaxValue();
  p.getComponent("minecraft:player.saturation")?.resetToDefaultValue();
}
function home(p) {
  const to = siteSpawn("event") ?? siteSpawn("hub");
  if (to) p.teleport({ x: to.x + Math.floor(Math.random() * 9) - 4, y: to.y, z: to.z + Math.floor(Math.random() * 5) - 2 }, { dimension: dimOf(), rotation: { x: 0, y: to.yaw } });
}
/** Out of the fight: feet free, own things back, on the square. */
function release(p, tries = 0) {
  if (!p.isValid) return;
  if (!tries) {
    hold(p, false);
    if (!hasBag(p)) return home(p); // nothing is ever taken that was not kept
    if (p.getComponent("minecraft:health")?.currentValue <= 0) return; // playerSpawn goes on from here
    strip(p);
    fresh(p);
  }
  const done = returnBag(p);
  if (!tries) home(p);
  if (done) {
    system.runTimeout(() => p.isValid && !inDuel(p.id) && syncAuto(p), 40);
    if (tries) say(p, "§aرجعت أغراضك");
  } else if (tries < 60) system.runTimeout(() => release(p, tries + 1), 20);
  else no(p, "أغراضك محفوظة بس ما رجعت هسه. اطلع وارجع للسيرفر.");
}

/* ---------- the fight ---------- */

function second() {
  try {
    D.second++;
    if (D.phase === "wait") wait();
    else if (D.phase === "fight") fight();
  } catch (e) {
    console.warn(`[nations] event: ${e}\n${e?.stack ?? ""}`);
  }
}
function wait() {
  const left = secondsTo(D.until);
  if (left <= 0) {
    D.phase = "fight";
    D.totem = Date.now() + DUEL_TOTEM_SEC * 1000;
    fighters((p) => {
      hold(p, false);
      p.playSound("mob.enderdragon.growl", { volume: 0.5 });
      notice(p, `${ICON.sword} §c§lابدوا القتال!`, 3);
    });
    return;
  }
  fighters((p, f) => {
    const l = p.location;
    if (Math.hypot(l.x - f.spot.x, l.z - f.spot.z) > 1.2 || Math.abs(l.y - f.spot.y) > 2) p.teleport(f.spot, { dimension: dimOf() });
    if (left <= 5) {
      p.playSound("random.click");
      notice(p, `§e§l${left}`, 1);
    }
  });
}
function fight() {
  const dim = dimOf(), y = floor(), h = D.ring.half;
  fighters((p) => {
    const l = p.location, [x, z] = local(l.x - 0.5, l.z - 0.5);
    if (p.dimension.id === OVERWORLD && Math.abs(x) <= h + 0.6 && Math.abs(z) <= h + 0.6 && l.y > y - 1 && l.y < y + ROOF) return;
    const near = (v) => Math.max(-h + 2, Math.min(h - 2, v));
    p.teleport({ x: EVENT.x + D.ring.x + near(x) + 0.5, y: y + 1, z: EVENT.z + D.ring.z + near(z) + 0.5 }, { dimension: dim });
    no(p, "ما تكدر تطلع من الحلبة!");
  });
  if (D.second % 2) for (const [k, f] of D.boxes) {
    const b = dim.getBlock(f.box), c = b?.typeId.endsWith("shulker_box") && b.getComponent("minecraft:inventory")?.container;
    if (b && (!c || c.emptySlotsCount === c.size)) {
      if (c) b.setType("minecraft:air"); // an empty box is only in the way
      D.boxes.delete(k);
    }
  }
  for (const [e, until] of D.loot) if (Date.now() > until || !e.isValid) {
    if (e.isValid) e.remove();
    D.loot.delete(e);
  }
  totem();
}
function totem() {
  if (isOff("totem")) {
    D.totem = Date.now() + DUEL_TOTEM_SEC * 1000;
    return;
  }
  const left = secondsTo(D.totem);
  if (left === 10) return fighters((p) => notice(p, `${ICON.star} §eتوتم ينزل بالمنتصف بعد 10 ثواني`, 3));
  if (left > 0) return;
  D.totem = Date.now() + DUEL_TOTEM_SEC * 1000;
  if (D.drop?.isValid) return fighters((p) => notice(p, `${ICON.star} §eالتوتم بعده بالمنتصف، محد أخذه!`, 3)); // never two
  const at = { x: EVENT.x + D.ring.x + 0.5, y: floor() + 2.2, z: EVENT.z + D.ring.z + 0.5 }, dim = dimOf();
  D.drop = dim.spawnItem(new ItemStack("minecraft:totem_of_undying", 1), at);
  D.drop?.clearVelocity();
  try {
    dim.spawnParticle("minecraft:totem_particle", { ...at, y: at.y + 1 });
  } catch {} // only for the eye
  fighters((p) => {
    p.playSound("random.levelup");
    notice(p, `${ICON.star} §6§lنزل توتم بالمنتصف!`, 3);
  });
}
export function duelStatus(id) {
  const f = fighter(id);
  if (!f?.alive || D.phase === "load") return "";
  if (D.phase === "wait") return `${ICON.sword} §eالقتال بعد ${clock(secondsTo(D.until))} §8| §fجهز نفسك من الشالكر`;
  if (D.phase === "over") return `${ICON.crown} §6انتهت الفعالية`;
  const alive = [...D.list.values()].filter((v) => v.alive);
  const score = D.nats.length ? D.nats.map((n) => `${byId[n].glyph} §f${alive.filter((v) => v.side === n).length}`).join(" §8- ") : `§fباقي §c${alive.length}`;
  return `${ICON.sword} ${score} §8| §fقتلك §a${f.kills}${isOff("totem") ? "" : ` §8| §fالتوتم §e${clock(secondsTo(D.totem))}`}`;
}
/** For the floating text on the square. */
export function duelText() {
  const what = D.nats.length ? D.nats.map(sideName).join(" §cضد ") : D.mode.name;
  return D.phase === "idle" ? "§fماكو فعالية هسه، انتظر الإشعار" : D.phase === "open" ? `§aالتسجيل مفتوح: §f${what}\n§eاكتب /events للدخول §8(${D.list.size})` : `§cقتال شغال: §f${what}\n§7باوع من ورا السياج`;
}

/** Somebody is out. by: who did it. */
function out(f, text, by) {
  if (!f.alive) return;
  f.alive = false;
  const p = f.p;
  if (by?.alive && by !== f) by.kills++;
  if (p.isValid) {
    if (by && p.getComponent("minecraft:health")?.currentValue > 0) spill(p);
    release(p);
    notice(p, `§eطلعت من الفعالية §8| §fقتلك §a${f.kills}`, 4);
  }
  const left = [...D.list.values()].filter((v) => v.alive).length;
  for (const v of D.list.values()) if (v.p.isValid) v.p.sendMessage(`§c☠ §f${text} §8(${left})`);
  ended();
}
/** What the fallen carried is there for half a minute. */
function spill(p) {
  const inv = invOf(p), worn = p.getComponent("minecraft:equippable"), at = { ...p.location, y: p.location.y + 0.5 };
  const list = Array.from({ length: inv.size }, (_, i) => inv.getItem(i)).concat(["Head", "Chest", "Legs", "Feet", "Offhand"].map((s) => worn?.getEquipment(s)));
  for (const it of list) if (it && it.typeId !== MENU_ITEM) {
    const e = p.dimension.spawnItem(it, at);
    if (e) D.loot.set(e, Date.now() + 30000);
  }
}
/** One side left? */
function ended() {
  if (D.phase !== "wait" && D.phase !== "fight") return;
  const s = sides();
  if (s.size > 1) return;
  const side = [...s][0];
  D.phase = "over";
  if (!side) return finish("");
  const won = [...D.list.values()].filter((f) => f.side === side), best = [...D.list.values()].sort((a, b) => b.kills - a.kills)[0];
  everyone(`${ICON.crown} §6فاز بالفعالية: ${sideName(side)}`, 6);
  world.sendMessage(`${ICON.crown} §6فاز بالفعالية:§r ${sideName(side)}${best.kills ? ` §8| §7أكثر قتل: §f${best.name} §c${best.kills}` : ""}`);
  fighters((p) => {
    hold(p, false);
    p.playSound("ui.toast.challenge_complete");
  });
  system.runTimeout(() => finish(side, won), 100);
}
/** Everybody home, prizes, and the ring as new. side "" = nobody won. */
function finish(side, won = /** @type {Fighter[]} */ ([])) {
  if (D.phase === "idle") return;
  const was = [...D.list.values()];
  if (D.run !== undefined) system.clearRun(D.run);
  D.run = undefined;
  D.phase = "load"; // nothing new until the ring is clean
  D.list = new Map();
  D.boxes.clear();
  D.loot.clear();
  D.drop = undefined;
  for (const f of was) if (f.alive && f.p.isValid && f.in) release(f.p);
  if (side && DUEL_PRIZE > 0) for (const f of won) {
    addMoney(f.id, DUEL_PRIZE);
    if (f.p.isValid) cash(f.p, DUEL_PRIZE, "جائزة الفعالية");
  }
  clean().catch((e) => console.warn(`[nations] event ring: ${e}`)).then(() => {
    D.close?.();
    D.close = undefined;
    D.phase = "idle";
    delete setup().live;
    saveMeta();
  });
}
/** By an admin: everybody goes home, nobody wins. */
export function stop() {
  if (D.phase === "open") return shut();
  if (D.phase !== "wait" && D.phase !== "fight") return;
  everyone("§7الإدارة أنهت الفعالية");
  finish("");
}

/* ---------- blocks and hits: asked first by protect.js; true = settled ---------- */

export function duelUse(ev) {
  if (!busy()) return false;
  const { player, block, itemStack } = ev, own = D.boxes.get(`${block.x},${block.z}`), f = D.list.get(player.id);
  if (own && block.y === own.box.y && block.typeId.endsWith("shulker_box")) {
    const may = f?.alive && (own === f || (D.phase === "fight" && !own.alive));
    if (!may) {
      ev.cancel = true;
      if (f && ev.isFirstEvent) system.run(() => no(player, "هذا شالكر غيرك."));
    }
    return true;
  }
  if (!inDuel(player.id)) return false;
  if (D.phase !== "fight" || (itemStack && inMiddle(block.x, block.z))) ev.cancel = true;
  return true;
}
export function duelBreak(ev) {
  if (!inDuel(ev.player.id)) return false;
  const { x, y, z } = ev.block;
  if (D.phase !== "fight" || !isInside(x, z) || y <= floor() || inMiddle(x, z) || D.boxes.get(`${x},${z}`)?.box.y === y) ev.cancel = true;
  return true;
}
/** Whatever is built is gone with the next clean ring. */
export function duelPlaced(player, block) {
  if (!inDuel(player.id)) return false;
  if (!isInside(block.x, block.z) || inMiddle(block.x, block.z)) block.setType("minecraft:air");
  return true;
}
const down = new Set();
export function duelHurt(ev) {
  if (!busy() && !down.size) return false;
  const b = ev.hurtEntity, a = ev.damageSource.damagingEntity, fb = inDuel(b.id) ? D.list.get(b.id) : undefined, fa = a && inDuel(a.id) ? D.list.get(a.id) : undefined;
  if (down.has(b.id)) return (ev.cancel = true);
  if (!fb) {
    if (!fa) return false;
    if (b.typeId === "minecraft:player") ev.cancel = true;
    return true; // crystals, boats and the like in the ring
  }
  if (D.phase !== "fight" || (a?.typeId === "minecraft:player" && a.id !== b.id && (!fa || fa.side === fb.side))) return (ev.cancel = true);
  // in this event the health already has the damage taken off (measured)
  if ((b.getComponent("minecraft:health")?.currentValue ?? 20) + spared() >= 0.5) return true;
  const worn = b.getComponent("minecraft:equippable");
  if (["Mainhand", "Offhand"].some((s) => worn?.getEquipment(/** @type {any} */ (s))?.typeId === "minecraft:totem_of_undying")) return true; // the game uses it
  ev.cancel = true;
  felled();
  down.add(b.id);
  system.run(() => {
    try {
      out(fb, fa && fa !== fb ? `§a${fa.name} §7قضى على §f${fb.name}` : `${fb.name} §7مات`, fa ?? fb);
    } finally {
      system.runTimeout(() => down.delete(b.id), 20);
    }
  });
  return true;
}

/* ---------- people come and go ---------- */

/** Joined the server: whoever left in a fight gets their own things back. */
export function duelWelcome(player) {
  hold(player, false);
  if (!hasBag(player)) return;
  forgetAuto(player.id);
  release(player);
}
export function installDuel() {
  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    const f = D.list.get(playerId);
    if (!f) return;
    if (D.phase === "open") D.list.delete(playerId);
    else if (D.phase !== "load") out(f, `${f.name} §7طلع من السيرفر`);
  });
  // a death the hit did not announce, such as /kill
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    const f = inDuel(deadEntity.id) && D.list.get(deadEntity.id);
    if (f) out(f, `${f.name} §7مات`);
  }, { entityTypes: ["minecraft:player"] });
  world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
    if (!initialSpawn && !inDuel(player.id) && hasBag(player)) release(player);
  });
  // nothing is thrown before the start
  world.beforeEvents.itemUse.subscribe((ev) => {
    if (D.phase === "wait" && inDuel(ev.source.id) && /pearl|wind_charge|splash|lingering|trident|firework|bow$|chorus|snowball|egg$|goat_horn/.test(ev.itemStack.typeId)) ev.cancel = true;
  });
  world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => {
    const r = RINGS[setup().live ?? ""];
    if (!r || D.phase !== "idle") return;
    // the server stopped in the middle of a fight
    D.ring = r;
    D.phase = "over";
    finish("");
  }, 100));
}

/** /events, the passport and the menu. */
export async function openEvents(player) {
  if (D.phase === "idle" && (closed(player, "event") || !siteSpawn("event") || !eventAllowed())) return travel(player, "event");
  const in_ = D.list.has(player.id), playing = inDuel(player.id);
  if (!playing && D.phase === "idle") return travel(player, "event");
  const what = D.nats.length ? D.nats.map(sideName).join(" §cضد ") : D.mode.name, f = new ActionFormData().title(`${LIST}الفعاليات`).body(`§f${what}\n§7المسجلين: §f${D.list.size}\n§7أغراضك تنحفظ قبل القتال، وترجعلك كاملة.`);
  /** @type {[string, () => any][]} */
  const list = [];
  if (playing) list.push(["§4أطلع من القتال", () => quit(player)]);
  else {
    if (D.phase === "open") list.push(in_ ? ["§4ألغي تسجيلي", () => quit(player)] : ["§2أدخل الفعالية", () => join(player)]);
    list.push(["§1أروح للساحة وأتفرج", () => travel(player, "event")]);
  }
  list.push(["§8إغلاق", () => {}]);
  for (const [t] of list) f.button(t);
  const r = await showLatest(player, f);
  if (r && !r.canceled && r.selection !== undefined) await list[r.selection][1]();
}
