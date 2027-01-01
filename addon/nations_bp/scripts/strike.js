// Striking as in Java Edition: after a blow the arm needs a moment to gather its full
// strength, each weapon its own (a sword 0.8 seconds, an axe a whole one; blows.js). A
// blow before that does less: 20% to 50%, by how much of the time has gone by (shareOf in blows.js). Swinging at the
// air or taking another thing in hand starts it anew. Java's small sword under the
// crosshair fills up meanwhile, and once it is full a green cross stands there while
// somebody is within reach. A full blow of a sword, standing or walking, sweeps those
// beside the one it struck; and every blow shows its damage above whom it struck.
//
// Nothing runs for those who do not fight: a blow brings its own timer, which ends with the fight.
// Swing and hurt come in any order: a player on the server itself hurts first and swings
// in the same tick, a real client tells of its swing first and the blow may arrive ticks
// later. Both are one blow (TOGETHER), or every blow would find the arm already spent.
// Measured on a real server: and the health in that event has the damage taken off as it was
// before anybody changed it.
import { world, system, MolangVariableMap } from "@minecraft/server";
import { SWING_MS } from "./config.js";
import { isOff } from "./settings.js";
import { isAboard } from "./ships.js";
import { rec } from "./store.js";
import { byId } from "./geo.js";
import { invOf } from "./items.js";
import { weaponOf, isSpear, javaBlow, sweepOf, haste } from "./blows.js";

const MELEE = new Set(["entityAttack", "maceSmash"]);
/** A click lands a tick or so early or late over the network. */
const SLACK = 1.5;
/** The sword's pictures (ui.py): so many tenths of it, and the full one with the cross. */
const FILL = "abcdefghij", STRIKE = "p";
/** So long after the last blow it still counts as a fight. */
const FIGHT = 200, REACH = 3;
/** Swing and blow so few ticks apart belong together. */
const TOGETHER = 4;
const held = (player) => invOf(player).getItem(player.selectedSlotIndex);
/** Ticks until the arm is ready again with this in hand. */
function spanOf(player, item = held(player)) {
  if (isSpear(item?.typeId)) return 1;
  return Math.max(1, isOff("timing") ? SWING_MS / 50 : 20 / (weaponOf(item?.typeId).r * haste(player)));
}

/** player id -> the tick of the last blow @type {Map<string, number>} */
const last = new Map();
/** player id -> the picture shown now, and whose turn it is to change it @type {Map<string, {f: string}>} */
const shown = new Map();
export const chargeOf = (id) => shown.get(id)?.f ?? "-";
let paint = (/** @type {any} */ _player) => {};
/** board.js gives the function that sends the title. */
export const onCharge = (fn) => (paint = fn);

/** 0..1: how much of the arm's strength is back. */
const charge = (player, span) => Math.min(1, (system.currentTick - (last.get(player.id) ?? -1e6) + SLACK) / span);

/** Somebody alive in front of the eye, near enough to be struck? */
const facing = (player) => player.getEntitiesFromViewDirection({ maxDistance: REACH }).some(({ entity: e }) => e.typeId === "minecraft:player" || e.matches({ families: ["mob"] }));

function show(player) {
  const s = { f: FILL[0] }, id = player.id, from = system.currentTick, span = spanOf(player);
  if (span < 3) return;
  shown.set(id, s);
  paint(player);
  const turn = () => {
    if (shown.get(id) !== s) return; // a newer blow took over
    const gone = system.currentTick - from, full = gone >= span;
    if (!player.isValid || gone > FIGHT || isOff("strike")) shown.delete(id);
    else {
      const f = full ? (facing(player) ? STRIKE : "-") : FILL[Math.floor((gone / span) * FILL.length)];
      system.runTimeout(turn, full ? 4 : 2);
      if (f === s.f) return;
      s.f = f;
    }
    if (player.isValid) paint(player);
  };
  system.runTimeout(turn, 2);
}
/** player id -> a swing whose blow has not come: when, and how strong the arm was @type {Map<string, {at: number, t: number}>} */
const swung = new Map();
/** Something other than a blow that came through: a swing, or another thing in hand. */
function swing(player) {
  const now = system.currentTick, b = blows.get(player.id);
  if (b && now - b.at <= TOGETHER && !b.swung) return void (b.swung = true); // the swing of a blow already counted
  swung.set(player.id, { at: now, t: charge(player, spanOf(player)) });
  spend(player);
}
function spend(player) {
  if (last.get(player.id) === system.currentTick) return;
  last.set(player.id, system.currentTick);
  system.run(() => player.isValid && show(player));
}

let cut = 0, heavy = 1;
/** What this hurt event's damage was lowered by (raised, if below zero): the health read inside the event does not know of it yet. */
export const spared = () => cut;
/** Tower monsters were measured against Bedrock's two blows a second: this makes up for Java's fewer and lighter ones. */
export const weight = () => heavy;

/** The blow of this event, for the number above and the sweep. @type {{a: any, b: any, d: number, kind: string, sweep: boolean, t: number, item: any, felled: boolean} | undefined} */
let blow;
/** Set while the sweep hands out its damage. @type {number | undefined} */
let sweeping;
export const isSweep = () => sweeping !== undefined;
/** The event was called off because the blow brought the other one down: it counted all the same. */
export const felled = () => blow && (blow.felled = true);
/** player id -> the last blow @type {Map<string, {at: number, t: number, swung: boolean}>} */
const blows = new Map();

/** First of all in the hurt event, for every one of them. */
export function strike(ev) {
  cut = 0;
  heavy = 1;
  blow = undefined;
  const { damagingEntity: a, cause } = ev.damageSource, b = ev.hurtEntity;
  if (a?.typeId !== "minecraft:player" || a.id === b.id) return;
  if (sweeping !== undefined) return void (blow = { a, b, d: ev.damage, kind: "sweep", sweep: false, t: 1, item: undefined, felled: false });
  blow = { a, b, d: ev.damage, kind: "full", sweep: false, t: 1, item: undefined, felled: false };
  if (!MELEE.has(cause) || isOff("strike")) return;
  const item = held(a);
  if (isSpear(item?.typeId)) return;
  const tick = system.currentTick, now = blows.get(a.id), span = spanOf(a, item), was = ev.damage;
  let t = now?.t ?? 0;
  if (now?.at !== tick) { // one blow may hurt several
    const s = swung.get(a.id), one = s && tick - s.at <= TOGETHER;
    t = one ? s.t : charge(a, span);
    swung.delete(a.id);
    blows.set(a.id, { at: tick, t, swung: !!one });
    if (!one) spend(a);
  }
  const j = javaBlow(was, a, b, item, t);
  ev.damage = j.d;
  cut = was - j.d;
  heavy = Math.max(1, Math.min(4, ((was / Math.max(0.1, j.full)) * span) / 10));
  Object.assign(blow, { d: j.d, kind: j.crit ? "crit" : t < 0.9 ? "weak" : "full", sweep: j.sweep, t, item });
}
/** Last of all: what came through shows its number, and a sword sweeps. */
export function struck(ev) {
  const w = blow;
  blow = undefined;
  if (!w || !w.b.isValid || (ev.cancel && !w.felled)) return;
  const { a, b, d, kind } = w, box = b.getAABB(), top = { x: box.center.x, y: box.center.y + box.extent.y, z: box.center.z }, dim = b.dimension;
  const wide = w.sweep && !isOff("sweep") ? { who: beside(a, b, box) } : undefined, told = d >= 0.05 && !isOff("numbers") && !rec(a).noNum;
  if (!wide && !told) return;
  system.run(() => {
    if (!a.isValid || a.dimension.id !== dim.id) return;
    if (told) number(a, top, box.extent.y, d, kind);
    if (wide) sweep(a, wide.who, w.item, w.t);
  });
}

/* ---------- the number ---------- */
const TINT = { weak: [0.72, 0.72, 0.72, 0.85], full: [1, 0.36, 0.3, 1], crit: [1, 0.8, 0.15, 1.3], sweep: [0.65, 0.88, 1, 0.9] };
/** Its place in the picture of all numbers (tools/strike.py). */
export const cellOf = (d) => (d < 29.95 ? Math.round(d * 10) : d < 400.5 ? 270 + Math.round(d) : 671);
/** A block between the eye and there? */
function hidden(dim, eye, at) {
  const d = { x: at.x - eye.x, y: at.y - eye.y, z: at.z - eye.z }, far = Math.hypot(d.x, d.y, d.z);
  return far > 0.3 && far < 12 && !!dim.getBlockFromRay(eye, { x: d.x / far, y: d.y / far, z: d.z / far }, { maxDistance: far, includePassableBlocks: false });
}
/** Only the one who struck gets it: one particle, a little to a side so that quick blows do not cover each other. */
function number(a, top, tall, d, kind) {
  const [red, green, blue, size] = TINT[kind], m = new MolangVariableMap(), l = a.location, away = Math.hypot(l.x - top.x, l.z - top.z) || 1, toX = (l.x - top.x) / away, toZ = (l.z - top.z) / away, side = Math.random() * 0.8 - 0.4;
  m.setColorRGB("variable.color", { red, green, blue });
  m.setFloat("variable.number", cellOf(d));
  m.setFloat("variable.size", size);
  const at = { x: top.x + toX * 0.45 - toZ * side, y: top.y + 0.15, z: top.z + toZ * 0.45 + toX * side };
  // above the head, but where the one who struck can see it: not over the edge of the screen, nor behind a roof
  const eye = a.getHeadLocation(), v = a.getViewDirection(), flat = Math.hypot(at.x - eye.x, at.z - eye.z), low = top.y - tall;
  const line = eye.y + flat * Math.tan(Math.min(1.4, Math.asin(Math.max(-1, Math.min(1, v.y))) + 0.35));
  at.y = Math.max(low, Math.min(at.y, line));
  if (hidden(a.dimension, eye, at)) at.y = Math.max(low, Math.min(at.y, eye.y + flat * (v.y / Math.max(0.2, Math.hypot(v.x, v.z))) + 0.1));
  if (a.dimension.isChunkLoaded(at)) a.spawnParticle("nations:damage", at, m);
}

/* ---------- the sweep ---------- */
/** Its colours, chosen in /settings: [name, red, green, blue]. The first is Java's own. @type {[string, number, number, number][]} */
export const SWEEPS = [["§8أبيض (العادي)", 0.95, 0.95, 0.95], ["§4أحمر", 1, 0.2, 0.18], ["§6ذهبي", 1, 0.76, 0.12], ["§2أخضر", 0.3, 1, 0.35], ["§3سماوي", 0.3, 0.95, 1], ["§1أزرق", 0.3, 0.45, 1], ["§5بنفسجي", 0.72, 0.35, 1], ["§dوردي", 1, 0.5, 0.8], ["§0أسود", 0.12, 0.12, 0.14], ["§1لون دولتي", 0, 0, 0], ["§5قوس قزح", 0, 0, 0]];
const NATION = 9, RAINBOW = 10;
const alive = (e) => e.typeId === "minecraft:player" || e.matches({ families: ["mob"] });
/** Java's rule: whose body touches the struck one's, widened by a block (a quarter up and down), within three blocks of the sword. */
function beside(a, b, box) {
  const l = a.location;
  return b.dimension.getEntities({ location: b.location, maxDistance: 6, excludeFamilies: ["inanimate"] }).filter((e) => {
    if (e.id === a.id || e.id === b.id || !alive(e) || e.getComponent("minecraft:is_tamed")) return false;
    const o = e.getAABB(), n = (k, more) => Math.abs(o.center[k] - box.center[k]) < o.extent[k] + box.extent[k] + more;
    return n("x", 1) && n("y", 0.25) && n("z", 1) && Math.hypot(e.location.x - l.x, e.location.y - l.y, e.location.z - l.z) < 3;
  });
}
function sweep(a, who, item, t) {
  const yaw = (a.getRotation().y * Math.PI) / 180, l = a.location, at = { x: l.x - Math.sin(yaw), y: l.y + 0.95, z: l.z + Math.cos(yaw) }, dim = a.dimension, p = rec(a), k = p.sw ?? 0;
  if (dim.isChunkLoaded(at)) {
    if (k === RAINBOW) dim.spawnParticle("nations:sweep_rainbow", at);
    else {
      const [red, green, blue] = (k === NATION && byId[p.nat]?.rgb) || /** @type {number[]} */ ((SWEEPS[k === NATION ? 0 : k] ?? SWEEPS[0]).slice(1)), m = new MolangVariableMap();
      m.setColorRGB("variable.color", { red, green, blue });
      dim.spawnParticle("nations:sweep", at, m);
    }
    dim.playSound("nations.sweep", l, { volume: 0.7, pitch: 0.95 + Math.random() * 0.1 });
  }
  try {
    for (const e of who) {
      if (!e.isValid) continue;
      sweeping = sweepOf(item, e, t);
      e.applyDamage(sweeping, { cause: /** @type {any} */ ("entityAttack"), damagingEntity: a });
    }
  } finally {
    sweeping = undefined;
  }
}

export function forgetStrike(id) {
  last.delete(id);
  blows.delete(id);
  swung.delete(id);
  shown.delete(id);
}
export function installStrike() {
  world.afterEvents.playerSwingStart.subscribe(({ player, swingSource }) => {
    if (swingSource === "Attack" && !isOff("strike") && !isAboard(player.id)) swing(player);
  });
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player }) => {
    // only within a fight: who builds or trades does not need the sword
    if (!isOff("strike") && !isAboard(player.id) && system.currentTick - (last.get(player.id) ?? -1e6) < FIGHT) {
      swung.delete(player.id);
      spend(player);
    }
  });
}
