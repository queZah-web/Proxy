// Flying ships. The game itself moves them (entities/ship_*.json: steered like the
// happy ghast, on the pilot's own device), so nothing here runs for the flight.
// This file keeps fuel, health and owner, fires the guns and shows the ship's menu.
// One clock, ten times a second, and only while somebody sits in a ship.
//
// A ship is either under way (steered by the first to sit, everybody in a seat) or at
// rest: held in place with a solid deck to walk on (deck.js). Whoever gets up stands on
// that deck; when the pilot steers again, those on deck are put into the free seats.
//
// The owner's record holds the truth: p.ship = { k kind, f fuel, h health, t token,
// m who may board, b balls in the chest, x y z d where it was, s in the hangar }. The entity only knows
// its owner and token; one whose token is no longer the owner's is an old copy and
// vanishes when it loads. So a ship can be called back from anywhere, never doubled.
import { world, system, ItemStack } from "@minecraft/server";
import { SHIPS, FLAGS } from "./shipspec.js";
import { decks, layDeck, liftDeck, spotNear, onDeck, outward, inward, deckOf, strayPart } from "./deck.js";
import { SHIP_BOOM, SHIP_CRASH, SHIP_BURN_PCT, SHIP_REPAIR, SHIP_TOP, ICON } from "./config.js";
import { rec, players, savePlayer, ready } from "./store.js";
import { zoneAt, inWorld, OVERWORLD } from "./geo.js";
import { denyBuild, inCombat, pvpAllowed, ownerAt } from "./protect.js";
import { fighting, title } from "./politics.js";
import { inDuel } from "./duel.js";
import { closed, isOff } from "./settings.js";
import { Chest, back, close } from "./chest.js";
import { notice, say, no, cash } from "./notice.js";
import { mail } from "./mail.js";
import { invOf, isPlain, coins, num, giveStack } from "./items.js";
import { iconOf } from "./prices.js";
import { charge } from "./shop.js";

const BALL = "nations:cannonball", RELOAD = 3000;
/** Fields of view of a gun's sight, and what they are called. */
const ZOOM = [[70, "x1"], [46, "x1.5"], [30, "x2.5"]]; // the game allows no less than 30
const IDS = Object.values(SHIPS).map((s) => s.id), kindOf = (id) => id.slice(13);
export const isShip = (e) => !!e && e.typeId.startsWith("nations:ship_");

/* ---------- fuel ---------- */
/** How long things burn; one second of flight of the small ship is 1. */
const FUEL = /** @type {[RegExp, number, string][]} */ ([
  [/^nations:ship_fuel$/, 500, "وقود السفن"], [/^minecraft:coal_block$/, 200, "بلوكة فحم"], [/^minecraft:(coal|charcoal)$/, 20, "فحم"], [/^minecraft:blaze_rod$/, 40, "عصا بليز"],
  [/^minecraft:.*_(log|wood|stem|hyphae)$/, 8, "خشب (جذوع)"], [/^minecraft:.*_planks$/, 2, "ألواح خشب"],
]);
const burnOf = (id) => FUEL.find(([re]) => re.test(id))?.[1] ?? 0;

/* ---------- the ships in use ---------- */
/** @typedef {{e: any, o: string, k: string, guns: number[], at: any, n: number, by: any, crew: Set<string>, low: number, order: string[], v: number[][], p: any, busy?: boolean, hop: Map<string, number>}} Ship */
/** entity id -> ship with somebody in it @type {Map<string, Ship>} */
const live = new Map();
/** player id -> ship @type {Map<string, Ship>} */
const aboard = new Map();
/** The shot that bursts right now. The game takes no player as the source of a script's explosion, and spares
 * nearly everybody when the source is a ship (measured); but all its events come within the call. @type {{by: any, s: Ship, crash?: boolean, hit?: Map<string, number>} | undefined} */
let burst;
/** Hurt by a shot: player id -> who fired, and when. */
const struck = new Map();
/** Balls in the air: id -> what they need when they land. */
const balls = new Map();
/** @type {number | undefined} */
let clock;

export const isAboard = (id) => aboard.has(id);
const ownerOf = (e) => players.get(e.getDynamicProperty("o"));
/** The owner's record of this very ship, or undefined for an old copy. */
function recordOf(e) {
  const r = ownerOf(e)?.ship;
  return r && r.t === e.getDynamicProperty("t") && !r.s ? r : undefined;
}
const pct = (a, b) => Math.max(0, Math.min(100, Math.ceil((a / b) * 100)));
const MODES = ["بس آني", "أهل دولتي", "الكل"];
function mayBoard(player, e) {
  const o = e.getDynamicProperty("o"), p = players.get(o), r = p?.ship;
  if (o === player.id) return true;
  return r?.m === 2 || (r?.m === 1 && !!p.nat && p.nat === players.get(player.id)?.nat);
}
const seats = (e) => e.getComponent("minecraft:rideable");

function setFuel(e, r) {
  if (decks.has(e.id)) return; // it stands still; told again when it moves
  e.triggerEvent(r.f > 0 ? "nations:fuel" : "nations:empty");
}
/** Remembers where it is. */
function park(e, r) {
  const l = e.location;
  Object.assign(r, { x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z), d: e.dimension.id.slice(10) });
  savePlayer(e.getDynamicProperty("o"));
}

/** Told by the entity itself when somebody sits down or gets up. */
function riders(e) {
  if (!e.isValid) return;
  const r = recordOf(e);
  if (!r) return void e.remove();
  let s = live.get(e.id);
  if (s?.busy) return;
  const on = seats(e).getRiders();
  for (const p of on) if (!aboard.has(p.id)) {
    if (!mayBoard(p, e) || inDuel(p.id) || isOff("ships")) {
      seats(e).ejectRider(p);
      no(p, isOff("ships") ? "السفن: طافية من الإدارة." : "هاي السفينة مقفولة من صاحبها.");
      continue;
    }
    if (!s) {
      s = { e, o: e.getDynamicProperty("o"), k: r.k, guns: SHIPS[r.k].guns.map(() => 0), at: { ...e.location }, n: 0, by: undefined, crew: new Set(), low: 100, order: [], v: [], p: { ...e.location }, hop: new Map() };
      live.set(e.id, s);
      clock ??= system.runInterval(beat, 2);
      setFuel(e, r);
      dress(e, ownerOf(e)); // the owner may have joined another nation
    }
    aboard.set(p.id, s);
    s.crew.add(p.id);
    if (!aims.has(p.id)) notice(p, on[0]?.id === p.id ? "§bانت القبطان: §fامشي وباوع وين تريد §8| §fالقفز يصعد" : "§bصعدت للسفينة §8| §fاضغط على المدفع حتى تضرب", 4);
  }
  if (!s) return;
  const left = new Set(on.map((p) => p.id));
  const gone = [...s.crew].filter((id) => !left.has(id));
  for (const id of gone) out(s, id);
  if (gone.length) standUp(s, r, gone);
  s.order = on.filter((p) => aboard.has(p.id)).map((p) => p.id);
  if (!s.crew.size) rest(s);
}
/** Speed over ground in blocks a second, from the last beats. */
const paceOf = (s) => (s.v.length ? Math.hypot(...s.v[s.v.length - 1]) : 0);
/** Somebody left the seat: onto the deck if the ship stands or has lost its pilot, else back into the seat, or off when asked twice. */
function standUp(s, r, gone) {
  const { e } = s, spec = SHIPS[s.k];
  if (!e.isValid || r.s) return;
  // teleported away, dead or gone: not ours any more
  const here = gone.map((id) => ({ id, p: /** @type {any} */ (world.getEntity(id)) })).filter(({ p }) => p?.isValid && p.dimension.id === e.dimension.id && Math.hypot(p.location.x - e.location.x, p.location.z - e.location.z) < 14 && Math.abs(p.location.y - e.location.y) < 12 && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0);
  const pilot = gone.includes(s.order[0]);
  if (!decks.has(e.id) && (pilot || paceOf(s) < 3)) hold(e, s.k);
  const d = decks.get(e.id);
  for (const { id, p } of here) {
    if (d) {
      const seat = aimed.get(id), at = seat !== undefined ? spec.mounts[seat] : (spec.seatAt[s.order.indexOf(id)] ?? spec.helm), side = seat !== undefined ? inboard(spec, seat) : [at[0], at[2] - 0.6];
      const spot = spotNear(d, side[0], side[1], at[1]);
      if (spot) p.teleport(spot);
      continue;
    }
    if (system.currentTick - (s.hop.get(id) ?? -99) < 60) {
      s.hop.delete(id);
      continue; // asked twice: off
    }
    s.hop.set(id, system.currentTick);
    system.run(() => {
      if (e.isValid && p.isValid && !decks.has(e.id)) seats(e).addRider(p);
    });
    notice(p, "§eالسفينة تمشي §8| §fدوس نزول مرة ثانية حتى تقفز", 3);
  }
}
/** Behind a gun: a step from its carriage against the way it points. */
function inboard(spec, i) {
  const [l, , f] = spec.mounts[i], [ml, , mf] = spec.guns[i], n = Math.hypot(ml - l, mf - f) || 1;
  return [l - ((ml - l) / n) * 1.5, f - ((mf - f) / n) * 1.5];
}

/* ---------- at rest and under way ---------- */
/** Stops the ship where it is and lays its deck. */
function hold(e, k) {
  if (!e.isValid || decks.has(e.id) || e.dimension.id !== OVERWORLD) return;
  const yaw = e.getRotation().y;
  e.triggerEvent("nations:hold");
  e.clearVelocity();
  e.setRotation({ x: 0, y: yaw });
  layDeck(e, k, yaw);
}
/** Under way again; whoever stands on deck takes a seat. */
export function release(e) {
  const d = decks.get(e.id), s = live.get(e.id), r = recordOf(e);
  if (!d) return;
  const standing = d.dim.getPlayers({ location: d.at, maxDistance: 20 }).filter((p) => !aboard.has(p.id) && onDeck(d, p.location));
  liftDeck(e.id);
  if (!e.isValid) return;
  e.triggerEvent("nations:free");
  if (r) setFuel(e, r);
  if (s) (s.v = []), (s.p = { ...e.location });
  for (const p of standing) {
    if (mayBoard(p, e) && !inDuel(p.id) && seats(e).addRider(p)) continue;
    p.addEffect("slow_falling", 400, { showParticles: false });
  }
}
/** Takes the helm. The first seat steers, so a gunner who sits there makes room. */
function takeHelm(player, e) {
  if (!boardable(player, e)) return;
  const seat = seats(e), on = seat.getRiders(), s = live.get(e.id);
  if (on[0] && on[0].id !== player.id && !aims.has(on[0].id)) {
    if (!aboard.has(player.id)) seat.addRider(player);
    return notice(player, `§eالقبطان هسه: §f${on[0].name}`, 3);
  }
  sightOff(player);
  if (on[0]?.id === player.id) return release(e), notice(player, "§bانت القبطان: §fامشي وباوع وين تريد", 3);
  if (!on.length) return void seat.addRider(player);
  if (!on.some((p) => p.id === player.id) && on.length >= SHIPS[kindOf(e.typeId)].seats) return no(player, "السفينة ممتلئة.");
  if (s) s.busy = true;
  seat.ejectRiders();
  system.run(() => {
    if (!e.isValid) return;
    for (const p of [player, ...on.filter((q) => q.id !== player.id)]) if (p.isValid) seat.addRider(p);
    if (s) s.busy = false;
    riders(e);
  });
}
/** May this one use the ship now? Says why not. */
function boardable(player, e) {
  const r = ready && e.isValid ? recordOf(e) : undefined;
  if (!r || closed(player, "ships")) return false;
  if (!mayBoard(player, e)) return no(player, `هاي سفينة §f${ownerOf(e)?.name}§c، ومقفولة.`), false;
  if (inDuel(player.id) || inCombatOnly(player)) return no(player, "ما تكدر تصعد من هنا."), false;
  return true;
}
function out(s, id) {
  s.crew.delete(id);
  aboard.delete(id);
  const p = /** @type {any} */ (world.getEntity(id));
  sightOff(p, id);
  // nobody dies of stepping out up there; the game still calls them "on the ground" for a moment
  if (p?.isValid && !p.dimension.getBlockBelow(p.location, { maxDistance: 4 })) p.addEffect("slow_falling", 400, { showParticles: false });
}
/** The last one has left. */
function rest(s) {
  live.delete(s.e.id);
  if (!live.size && clock !== undefined) {
    system.clearRun(clock);
    clock = undefined;
  }
  if (!s.e.isValid) return;
  const r = recordOf(s.e);
  if (!r) return;
  hold(s.e, s.k);
  park(s.e, r);
  const { x, z } = s.e.location, kind = zoneAt(Math.floor(x), Math.floor(z), s.e.dimension.id).kind;
  if (kind !== "hub" && kind !== "arena" && kind !== "capital") return;
  // public places stay clear: after a minute it goes to its owner's hangar
  const t = r.t;
  system.runTimeout(() => {
    if (r.t !== t || r.s || live.has(s.e.id)) return;
    hangar(s.o, s.e.isValid ? s.e : undefined);
    mail(s.o, `${ICON.star} §eسفينتك چانت واگفة بمكان عام، ورجعت للمخزن. §f/ship`);
  }, 1200);
}
/** Off the map and into the owner's hangar. */
function hangar(o, e) {
  const p = players.get(o), r = p?.ship;
  if (!r) return;
  r.s = 1;
  r.t = 0;
  savePlayer(o);
  const s = e && live.get(e.id);
  if (e) liftDeck(e.id);
  if (e?.isValid) {
    seats(e).ejectRiders();
    if (s) for (const id of [...s.crew]) out(s, id);
    e.remove();
  }
  if (s) {
    live.delete(s.e.id);
    if (!live.size && clock !== undefined) {
      system.clearRun(clock);
      clock = undefined;
    }
  }
}

let beats = 0;
function beat() {
  const whole = ++beats % 10 === 0;
  for (const s of [...live.values()]) {
    try {
      steer(s);
      if (whole && live.has(s.e.id)) flight(s);
    } catch (e) {
      console.warn(`[nations] ship: ${e}\n${e?.stack ?? ""}`);
    }
  }
}
/** Ten times a second: does the pilot of a held ship steer, or has a moving one hit something? */
function steer(s) {
  const { e } = s;
  if (!e.isValid || s.busy) return;
  if (decks.has(e.id)) {
    const pilot = /** @type {any} */ (s.order[0] && !aims.has(s.order[0]) ? world.getEntity(s.order[0]) : undefined);
    if (!pilot?.isValid) return;
    const m = pilot.inputInfo.getMovementVector();
    if (Math.abs(m.x) + Math.abs(m.y) > 0.2 || pilot.inputInfo.getButtonState("Jump") === "Pressed") release(e);
    return;
  }
  const l = { ...e.location }, v = [l.x - s.p.x, l.y - s.p.y, l.z - s.p.z].map((d) => d * 10);
  s.p = l;
  // braking takes a second; losing more than half the speed within three beats, with something solid there, is a crash
  const need = SHIPS[s.k].pace * 0.55;
  for (const was of s.v) for (let i = 0; i < 3; i++) if (Math.abs(was[i]) >= need && Math.abs(was[i]) < 60 && Math.abs(was[i]) - v[i] * Math.sign(was[i]) >= need && solidAt(s, l, i, Math.sign(was[i]))) return crash(s);
  s.v.push(v);
  if (s.v.length > 3) s.v.shift();
}
function solidAt(s, l, axis, sign) {
  const [w, h] = SHIPS[s.k].box, dim = s.e.dimension, a = w / 2 - 0.3;
  const dir = { x: axis === 0 ? sign : 0, y: axis === 1 ? sign : 0, z: axis === 2 ? sign : 0 }, look = { maxDistance: (axis === 1 ? h / 2 : w / 2) + 1.3 };
  for (const p of axis === 1 ? [[0, 0], [a, a], [-a, a], [a, -a], [-a, -a]] : [[0, 0.3], [a, 0.3], [-a, 0.3], [0, h - 0.2], [a, h - 0.2], [-a, h - 0.2], [0, h / 2]]) {
    const from = axis === 1 ? { x: l.x + p[0], y: l.y + h / 2, z: l.z + p[1] } : { x: l.x + (axis === 2 ? p[0] : 0), y: l.y + p[1], z: l.z + (axis === 0 ? p[0] : 0) };
    const b = dim.isChunkLoaded(from) && dim.getBlockFromRay(from, dir, look)?.block;
    if (b && b.typeId !== "minecraft:barrier") return true; // the wall at the end of the world only stops it
  }
  return false;
}
/** Into the ground at full speed: a great explosion, and the wreck goes to the hangar. */
function crash(s) {
  const { e } = s, r = recordOf(e), at = { ...e.location }, dim = e.dimension, zone = zoneAt(Math.floor(at.x), Math.floor(at.z), dim.id);
  s.v = [];
  if (!r || isOff("crash") || zone.kind === "hub" || zone.kind === "arena" || zone.kind === "capital") return;
  const pilot = /** @type {any} */ (world.getEntity(s.order[0] ?? "")), name = SHIPS[s.k].name, all = crewOf(s);
  if (!pilot?.isValid) return;
  r.h = 0;
  if (dim.isChunkLoaded(at)) blow({ by: pilot, s, dim, crash: true }, { x: at.x, y: at.y + 1, z: at.z }, SHIP_CRASH + SHIPS[s.k].guns.length);
  dim.playSound("random.explode", at, { volume: 4, pitch: 0.5 });
  try {
    for (const d of [-4, 0, 4]) dim.spawnParticle("minecraft:huge_explosion_emitter", outward(at, e.getRotation().y, [0, 2, d]));
  } catch {} // only for the eye
  hangar(s.o, e);
  for (const p of all) if (p.isValid) notice(p, `§c✘ ${name} انفجرت! §7السرعة القوية باتجاه الأرض تفجرها`, 4);
  mail(s.o, "§cسفينتك اصطدمت وانفجرت، ورجعت للمخزن. §7صلحها من §f/ship");
}
function flight(s) {
  const { e } = s;
  if (!e.isValid) {
    for (const id of [...s.crew]) out(s, id);
    return rest(s);
  }
  const r = recordOf(e), spec = SHIPS[s.k];
  if (!r) return riders(e);
  if (seats(e).getRiders().length !== s.crew.size) riders(e);
  if (!live.has(e.id)) return;
  const l = { ...e.location }, dim = e.dimension.id, dx = l.x - s.at.x, dy = l.y - s.at.y, dz = l.z - s.at.z;
  const moved = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.6;
  s.at = l;
  if (moved && r.f > 0) {
    r.f = Math.max(0, r.f - (spec.burn * SHIP_BURN_PCT) / 100);
    if (!r.f) {
      setFuel(e, r);
      tellCrew(s, "§cخلص الوقود! السفينة تمشي ببطء، انزل وعبيها.");
    }
  }
  const left = pct(r.f, spec.tank);
  if (r.f && left <= 15 && s.low > 15) tellCrew(s, `§eالوقود قليل: §c${left}%`);
  s.low = left;
  // the end of the world and the sky: turned round before the wall, never past it
  if (dim === OVERWORLD) {
    if (!inWorld(Math.floor(l.x), Math.floor(l.z), dim)) e.teleport({ x: l.x - Math.sign(l.x) * 12, y: l.y, z: l.z - Math.sign(l.z) * 12 });
    else if (!inWorld(Math.floor(l.x + dx * 1.5 + Math.sign(dx) * 4), Math.floor(l.z + dz * 1.5 + Math.sign(dz) * 4), dim)) {
      e.clearVelocity();
      e.applyImpulse({ x: -Math.sign(dx) * (Math.abs(dx) > 1 ? 1 : 0), y: 0, z: -Math.sign(dz) * (Math.abs(dz) > 1 ? 1 : 0) });
      tellCrew(s, "§cنهاية العالم، لف السفينة!");
    }
  }
  if (l.y > SHIP_TOP) {
    e.teleport({ x: l.x, y: SHIP_TOP - 6, z: l.z });
    tellCrew(s, "§cهذا أعلى ارتفاع للسفن.");
  }
  if (++s.n % 15 === 0) park(e, r);
}
const crewOf = (s) => [...s.crew].map((id) => /** @type {any} */ (world.getEntity(id))).filter((p) => p?.isValid);
const tellCrew = (s, text) => crewOf(s).forEach((p) => notice(p, text, 3));

/** The line over the hearts while aboard; hud.js shows it. */
export function shipStatus(id) {
  const s = aboard.get(id), r = s && players.get(s.o)?.ship;
  if (!r) return "";
  const spec = SHIPS[s.k], fuel = pct(r.f, spec.tank), life = pct(r.h, spec.health), now = Date.now(), a = aims.get(id);
  if (a) {
    const wait = Math.ceil((s.guns[a.i] - now) / 1000);
    return `§c⌖ §fمدفع ${a.i + 1} §8| §7زوم §e${ZOOM[a.z][1]} §8| §7القذائف ${r.b ? "§f" : "§c"}${r.b ?? 0} §8| ${wait > 0 ? `§e${wait}s` : "§aجاهز"}`;
  }
  return `§f${spec.name} §8| §7الوقود ${fuel > 15 ? "§a" : "§c"}${fuel}% §8| §7الهيكل ${life > 35 ? "§a" : "§c"}${life}% §8| §7القذائف §e${r.b ?? 0}`;
}

/* ---------- putting it down, picking it up ---------- */
const freeItem = (it) => {
  try {
    return JSON.parse(String(it.getDynamicProperty("ship") ?? "{}"));
  } catch {
    return {};
  }
};
/** Is there room for the body of the ship? */
function roomFor(dim, at, box) {
  const [w, h] = box;
  const a = w / 2 - 0.01;
  for (let x = Math.floor(at.x - a); x <= Math.floor(at.x + a); x++) for (let z = Math.floor(at.z - a); z <= Math.floor(at.z + a); z++) for (let y = Math.floor(at.y); y <= Math.floor(at.y + h); y++) {
    const b = dim.getBlock({ x, y, z });
    if (!b || !(b.isAir || b.isLiquid || /short_grass|tall_grass|fern|snow_layer|flower|carpet/.test(b.typeId))) return false;
  }
  return true;
}
function deploy(player) {
  if (closed(player, "ships")) return;
  const inv = invOf(player), slot = player.selectedSlotIndex, item = inv.getItem(slot), k = item && kindOf(item.typeId), spec = SHIPS[k];
  if (!spec || aboard.has(player.id) || inDuel(player.id)) return;
  const p = rec(player), c = inCombat(player.id);
  if (p.ship) return no(player, "عندك سفينة طالعة. رجعها أول من §f/ship");
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (player.dimension.id !== OVERWORLD) return no(player, "السفن تطير بالعالم العادي بس.");
  // in front, clear of the player: on the block looked at, else level with the feet
  const b = player.getBlockFromViewDirection({ maxDistance: 9, includeLiquidBlocks: true })?.block.location, v = player.getViewDirection(), me = player.location, yaw = (player.getRotation().y * Math.PI) / 180;
  const far = Math.max(spec.box[0] / 2 + 1.5, b ? Math.hypot(b.x + 0.5 - me.x, b.z + 0.5 - me.z) : 0), at = { x: me.x - Math.sin(yaw) * far, y: (b && v.y < 0 ? b.y + 1 : Math.floor(me.y + 0.3)) + 0.1, z: me.z + Math.cos(yaw) * far };
  const why = denyBuild(player, Math.floor(at.x), Math.floor(at.z));
  if (why) return notice(player, why.replace("ما تكدر تبني أو تكسر بيه", "طلع السفينة برّه"));
  const up = [0, 1, 2, 3].find((d) => roomFor(player.dimension, { ...at, y: at.y + d }, spec.box));
  if (up === undefined) return no(player, `المكان ضيق، تحتاج ${Math.ceil(spec.box[0])}×${Math.ceil(spec.box[0])} فارغة.`);
  at.y += up;
  const d = freeItem(item), r = { k, f: d.f ?? spec.tank / 4, h: d.h ?? spec.health, b: d.b ?? 0, m: 1, t: 0, x: 0, y: 0, z: 0, d: "overworld" };
  p.ship = r;
  if (!launch(player, r, at)) {
    delete p.ship;
    return no(player, "ما صار، جرب مكان ثاني.");
  }
  inv.setItem(slot, undefined);
  say(player, "§aسفينتك جاهزة §8| §fاضغط عليها حتى تصعد");
}
function launch(player, r, at) {
  const e = player.dimension.spawnEntity(SHIPS[r.k].id, at, { initialRotation: player.getRotation().y });
  if (!e?.isValid) return false;
  r.t = Date.now();
  delete r.s;
  e.setDynamicProperty("o", player.id);
  e.setDynamicProperty("t", r.t);
  e.nameTag = "";
  dress(e, rec(player));
  setFuel(e, r);
  park(e, r);
  system.runTimeout(() => e.isValid && recordOf(e) === r && !live.has(e.id) && hold(e, r.k), 3);
  player.playSound("random.anvil_use", { volume: 0.5, pitch: 0.7 });
  return true;
}
/** The flag at the stern is the owner's nation. */
function dress(e, p) {
  e.setProperty("nations:nat", FLAGS.indexOf(p.nat) + 1);
}
/** The ship as an item again, with what is left in it. */
function pack(player) {
  const p = rec(player), r = p.ship;
  if (!r) return;
  if (r.h <= 0) return no(player, "السفينة محطمة، صلحها أول.");
  if (!invOf(player).emptySlotsCount) return no(player, "حقيبتك ممتلئة.");
  const s = [...live.values()].find((v) => v.o === player.id), c = inCombat(player.id);
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (s && [...s.crew].some((id) => inCombat(id))) return no(player, "ركابها بقتال، انتظر شوية.");
  hangar(player.id, r.s ? undefined : nearShip(r));
  const spec = SHIPS[r.k], item = new ItemStack(spec.id, 1);
  item.setDynamicProperty("ship", JSON.stringify({ f: Math.floor(r.f), h: r.h, b: r.b ?? 0 }));
  item.setLore([`§r§7الوقود: §f${pct(r.f, spec.tank)}%`, `§r§7الهيكل: §f${pct(r.h, spec.health)}%`, `§r§7القذائف: §f${r.b ?? 0}`]);
  delete p.ship;
  savePlayer(player.id);
  giveStack(player, item);
  say(player, `§aرجعت ${spec.name} لحقيبتك`);
}
/** The entity of a record, if it is loaded. */
function nearShip(r) {
  for (const s of live.values()) if (s.e.isValid && s.e.getDynamicProperty("t") === r.t) return s.e;
  const dim = world.getDimension(OVERWORLD), at = { x: r.x, y: r.y, z: r.z };
  if (!dim.isChunkLoaded(at)) return undefined; // removed by its token when it loads
  return dim.getEntities({ type: SHIPS[r.k].id, location: at, maxDistance: 24 }).find((e) => e.getDynamicProperty("t") === r.t);
}

/* ---------- fuel, repair and the menu ---------- */
function fill(player, r, test, spec = SHIPS[r.k]) {
  const inv = invOf(player);
  let used = 0;
  for (let i = 0; i < inv.size && r.f < spec.tank - 1; i++) {
    const it = inv.getItem(i), b = it && test(it.typeId) && isPlain(it) ? burnOf(it.typeId) : 0;
    if (!b) continue;
    const n = Math.min(it.amount, Math.ceil((spec.tank - r.f) / b));
    r.f = Math.min(spec.tank, r.f + n * b);
    used += n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return used;
}
function refuel(player, e, r, test) {
  const spec = SHIPS[r.k];
  if (r.f >= spec.tank - 1) return no(player, "الخزان ممتلئ.");
  const n = fill(player, r, test);
  if (!n) return no(player, "ما عندك وقود: فحم، خشب، عصا بليز، أو وقود السفن.");
  if (e?.isValid) {
    setFuel(e, r);
    savePlayer(e.getDynamicProperty("o"));
  } else savePlayer(player.id);
  notice(player, `§a✔ الوقود §f${pct(r.f, spec.tank)}% §8| §7استهلكت ${n}`, 3);
  player.playSound("block.furnace.lit", { volume: 0.8 });
}
/** All balls in the bag go into the ship's chest. */
function stow(player, e, r) {
  const inv = invOf(player), room = SHIPS[r.k].hold - (r.b ?? 0);
  if (room <= 0) return no(player, "صندوق القذائف ممتلئ.");
  let n = 0;
  for (let i = 0; i < inv.size && n < room; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== BALL) continue;
    const take = Math.min(it.amount, room - n);
    n += take;
    if (take === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= take;
      inv.setItem(i, it);
    }
  }
  if (!n) return no(player, "ما عندك قذائف. تلگاها بالمتجر أو تصنعها.");
  r.b = (r.b ?? 0) + n;
  savePlayer(e?.isValid ? e.getDynamicProperty("o") : player.id);
  notice(player, `§a✔ حطيت §f${n} §aقذيفة §8| §7بالصندوق §f${r.b}`, 3);
  player.playSound("random.chestclosed", { volume: 0.8 });
}
function unstow(player, e, r) {
  const n = Math.min(64, r.b ?? 0);
  if (!n || !invOf(player).emptySlotsCount) return no(player, n ? "حقيبتك ممتلئة." : "الصندوق فارغ.");
  r.b -= n;
  savePlayer(e?.isValid ? e.getDynamicProperty("o") : player.id);
  giveStack(player, new ItemStack(BALL, n));
}
/** A wreck costs a tenth of the ship: SHIP_REPAIR is for the largest. */
const SHARE = { small: 0.25, medium: 0.5, large: 1 };
const repairCost = (r) => Math.ceil(((1 - r.h / SHIPS[r.k].health) * SHIP_REPAIR * SHARE[r.k]) / 100) * 100;

/** The menu of the ship the player sits in or looks at, else of their own. */
export function openShip(player, e = aboard.get(player.id)?.e) {
  const mine = !e?.isValid || e.getDynamicProperty("o") === player.id, p = mine ? rec(player) : ownerOf(e), r = p?.ship, c = new Chest("§0§lالسفينة"), again = () => openShip(player, e?.isValid ? e : undefined);
  if (!r) return about(player);
  const spec = SHIPS[r.k], inv = invOf(player), here = e?.isValid || r.s, sit = aboard.has(player.id);
  const have = FUEL.map(([re, , name]) => {
    let n = 0, id = "";
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (it && re.test(it.typeId) && isPlain(it)) (n += it.amount), (id ||= it.typeId);
    }
    return { re, name, n, id };
  });
  c.set(4, { icon: iconOf(spec.id), green: true, name: `§6§l${spec.name}`, lore: [`المقاعد: §f${spec.seats}`, `المدافع: §f${spec.guns.length}`, `السرعة: §f${spec.pace} بلوكة بالثانية`, r.s ? (r.h > 0 ? "§eبالمخزن" : "§cمحطمة، بالمخزن") : `المكان: §f${r.x} ${r.y} ${r.z}`] });
  c.set(20, { icon: "textures/items/coal", name: "§e§lالوقود", lore: [`§f${pct(r.f, spec.tank)}%`, `يكفي §f${Math.floor(r.f / ((spec.burn * SHIP_BURN_PCT) / 100) / 60)} دقيقة طيران`, "§8ينصرف بس من تتحرك"] });
  if (here) {
    c.set(21, { icon: "textures/smp/pane_lime", name: "§a§lعبي من حقيبتك", lore: ["كل أنواع الوقود اللي عندك", "§eاضغط للتعبئة"], run: () => (still(player, e, r) && refuel(player, e, r, (id) => burnOf(id) > 0), again()) });
    have.forEach((f, i) => c.set(29 + i, { icon: iconOf(f.id || ["nations:ship_fuel", "minecraft:coal_block", "minecraft:coal", "minecraft:blaze_rod", "minecraft:oak_log", "minecraft:oak_planks"][i]), amount: Math.max(1, f.n), name: `§f${f.name}`, lore: [`عندك: §f${f.n}`, `الوحدة: §f${FUEL[i][1]} §7من §f${num(spec.tank)}`, f.n ? "§eاضغط للتعبئة منه" : "§8ما عندك"], run: () => (still(player, e, r) && refuel(player, e, r, (id) => f.re.test(id)), again()) }));
  }
  const cost = repairCost(r);
  c.set(24, { icon: iconOf("minecraft:anvil"), name: "§b§lالهيكل", lore: [`§f${pct(r.h, spec.health)}%`, ...(cost ? [`التصليح: ${coins(cost)}`, "§eاضغط للتصليح"] : ["§aما بيها ضرر"])], run: () => {
    const c2 = inCombat(player.id);
    if (!cost || !still(player, e, r)) return again();
    if (c2) no(player, `انت بقتال! انتظر ${c2} ثانية.`);
    else if (charge(player, cost)) {
      r.h = spec.health;
      savePlayer(mine ? player.id : e.getDynamicProperty("o"));
      cash(player, -cost, "تصليح السفينة");
    }
    return again();
  } });
  c.set(23, { icon: iconOf(BALL), amount: Math.max(1, Math.min(64, r.b ?? 0)), name: "§c§lصندوق القذائف", lore: [`بيه: §f${r.b ?? 0} §7من §f${spec.hold}`, "المدافع تضرب منه مباشرة.", ...(here ? ["§eاضغط: حط كل قذائفك"] : [])], run: () => (here && still(player, e, r) && stow(player, e, r), again()) });
  if (here && r.b) c.set(14, { icon: iconOf(BALL), name: "§fطلع قذائف", lore: ["64 لحقيبتك", "§eاضغط"], run: () => (still(player, e, r) && unstow(player, e, r), again()) });
  if (mine) {
    c.set(40, { icon: "textures/items/name_tag", name: "§d§lمنو يصعد؟", lore: [`هسه: §f${MODES[r.m]}`, "§eاضغط للتغيير"], run: () => {
      r.m = (r.m + 1) % 3;
      savePlayer(player.id);
      return again();
    } });
    if (r.h > 0) c.set(42, { icon: "textures/items/ender_pearl", name: "§a§lرجعها للحقيبة", lore: ["من أي مكان، بوقودها ودمها", "§eاضغط"], run: () => pack(player) });
  }
  if (sit) c.set(49, { icon: "textures/nations/passport", name: "§6§lالجواز", run: () => passport(player) });
  return c.set(53, close).glass().show(player);
}
/** The menu may be older than the ship. */
const still = (player, e, r) => (e ? e.isValid && recordOf(e) === r : rec(player).ship === r) || (no(player, "السفينة مو موجودة."), false);
/** main.js gives the way back to the passport. */
let passport = (/** @type {any} */ _p) => {};
export const onPassport = (fn) => (passport = fn);

/** Without a ship: what there is, and how to get one. */
function about(player) {
  const c = new Chest("§0§lالسفن الطائرة");
  Object.values(SHIPS).forEach((s, i) => c.set(20 + i * 2, { icon: iconOf(s.id), name: `§6§l${s.name}`, lore: [`المقاعد: §f${s.seats}`, `المدافع: §f${s.guns.length}`, `السرعة: §f${s.pace} بلوكة بالثانية`, `الهيكل: §f${s.health}`, "§8من المتجر (قسم السفن) أو تنصنع"] }));
  c.set(40, { icon: "textures/items/book_normal", name: "§eشلون تشتغل؟", lore: ["امسك السفينة واستعملها على الأرض.", "اضغط عليها حتى تصعد لسطحها، وامشي بيه.", "اضغط على الدفة حتى تقودها، وباوع وين تريد.", "حط القذائف بالصندوق، واضغط على المدفع.", "بالمدفع: غيّر خانة الشريط حتى تكبّر الزوم.", "§cلا تضربها بالأرض بسرعة، تنفجر!"] });
  return c.set(53, close).glass().show(player);
}

/* ---------- guns ---------- */
/** player id -> the gun they hold: number, zoom, since when @type {Map<string, {e: any, i: number, z: number, t: number}>} */
const aims = new Map();
/** Where those stood who let go of a gun this very tick, for the way back onto the deck. */
const aimed = new Map();

/** Takes a gun: into a seat of the ship, the hull hidden from this player alone, the sight in front of the eye. */
function takeGun(player, e, i) {
  if (!boardable(player, e)) return;
  const was = aims.get(player.id);
  if (was?.e.id === e.id && was.i === i) return shoot(player);
  for (const [id, a] of aims) if (id !== player.id && a.e.id === e.id && a.i === i) return no(player, "هذا المدفع بيد غيرك.");
  if (!aboard.has(player.id)) {
    aims.set(player.id, { e, i, z: 1, t: system.currentTick });
    if (!seats(e).addRider(player)) {
      aims.delete(player.id);
      return no(player, "السفينة ممتلئة.");
    }
  } else aims.set(player.id, { e, i, z: 1, t: system.currentTick });
  // a pilot who leaves the helm for a gun stops the ship
  const s = live.get(e.id);
  if (!decks.has(e.id) && (!s || s.order[0] === player.id || !s.order.length)) hold(e, kindOf(e.typeId));
  system.runTimeout(() => {
    if (!player.isValid || !e.isValid || aims.get(player.id)?.e !== e) return;
    player.setPropertyOverrideForEntity(e, "nations:ghost", 1);
    player.camera.setCamera("minecraft:first_person");
    sight(player);
    notice(player, "§fاضرب: §eزر الهجوم §8| §fالزوم: §eغيّر خانة الشريط §8| §fاطلع: §eانحناء", 5);
  }, 3);
}
function sight(player) {
  const a = aims.get(player.id);
  if (a) player.camera.setFov({ fov: ZOOM[a.z][0], easeOptions: { easeTime: 0.15 } });
}
function sightOff(player, id = player?.id) {
  const a = aims.get(id);
  if (!a) return;
  aims.delete(id);
  aimed.set(id, a.i);
  system.runTimeout(() => aimed.delete(id), 2);
  if (!player?.isValid) return;
  if (a.e.isValid) player.clearPropertyOverridesForEntity(a.e);
  player.camera.setFov();
  player.camera.clear();
}
/** One shot from the gun in hand, out of the ship's chest, exactly to where the sight points. */
function shoot(player) {
  const a = aims.get(player.id), s = aboard.get(player.id);
  if (!a || !s?.e.isValid || closed(player, "ships")) return;
  if (system.currentTick - a.t < 8) return; // the click that took the gun
  const now = Date.now(), r = recordOf(s.e), l = s.e.location, dim = s.e.dimension, zone = zoneAt(Math.floor(l.x), Math.floor(l.z), dim.id), spec = SHIPS[s.k];
  if (!r || s.guns[a.i] > now) return;
  if (zone.kind === "hub" || zone.kind === "arena" || zone.kind === "capital") return no(player, "المدافع مقفولة فوگ الأماكن المحمية.");
  if (!r.b) return no(player, "الصندوق فارغ، حط بيه قذائف.");
  // along the line of sight, from where it leaves the own hull
  const eye = player.getHeadLocation(), v = player.getViewDirection(), yaw = s.e.getRotation().y, half = Math.max(...spec.hull.map((h) => h[2])) + 1.2, long = spec.hull[0][1] + 2.5;
  let t = 1;
  const along = (d) => ({ x: eye.x + v.x * d, y: eye.y + v.y * d, z: eye.z + v.z * d });
  for (; t < 24; t += 0.5) {
    const [q, u, f] = inward(l, yaw, along(t));
    if (Math.abs(q) > half || Math.abs(f) > long || u < -0.8 || u > spec.floor + 6) break;
  }
  const near = dim.isChunkLoaded(eye) && dim.getBlockFromRay(eye, v, { maxDistance: t + 0.5, excludeTypes: ["nations:deck"] })?.block, start = along(t);
  if (!near && !dim.isChunkLoaded(start)) return;
  s.guns[a.i] = now + RELOAD;
  r.b--;
  if (r.b % 8 === 0) savePlayer(s.o);
  const shot = { s, by: player, dim }, mouth = outward(l, yaw, spec.guns[a.i]);
  if (near) burstAt(shot, { x: near.x + 0.5, y: near.y + 0.5, z: near.z + 0.5 }); // the ship lies on it
  else {
    const ball = dim.spawnEntity(BALL, start), fly = ball.getComponent("minecraft:projectile"), id = ball.id;
    fly.owner = player;
    fly.shoot({ x: v.x * 4, y: v.y * 4, z: v.z * 4 });
    balls.set(id, shot);
    system.runTimeout(() => {
      balls.delete(id);
      if (ball.isValid) ball.remove();
    }, 60);
  }
  s.e.playAnimation(`animation.nations.ship_${s.k}.fire${a.i + 1}`);
  dim.playSound("random.explode", mouth, { volume: 1.5, pitch: 1.5 });
  try {
    dim.spawnParticle("minecraft:large_explosion", mouth);
  } catch {} // only for the eye
}
/** The part of the ship on the line of sight: ["gun", 0], ["chest"], ["helm"] or nothing. */
function pointed(player, e, reach) {
  const spec = SHIPS[kindOf(e.typeId)], eye = player.getHeadLocation(), v = player.getViewDirection(), yaw = e.getRotation().y;
  let best, least = 0.95;
  const look = (what, place, up) => {
    const p = outward(e.location, yaw, [place[0], place[1] + up, place[2]]), d = [p.x - eye.x, p.y - eye.y, p.z - eye.z], t = d[0] * v.x + d[1] * v.y + d[2] * v.z;
    if (t < 0 || t > reach) return;
    const off = Math.hypot(d[0] - v.x * t, d[1] - v.y * t, d[2] - v.z * t);
    if (off < least) (least = off), (best = what);
  };
  spec.mounts.forEach((m, i) => look(["gun", i], m, 0.7));
  look(["chest", 0], spec.chest, 0.4);
  look(["helm", 0], spec.helm, 0.8);
  return best;
}
/** @param {any} part */
function usePart(player, e, part) {
  const [what, i] = part;
  if (!e.isValid) return;
  if (what === "gun") return takeGun(player, e, i);
  if (what === "helm") return takeHelm(player, e);
  const id = invOf(player).getItem(player.selectedSlotIndex)?.typeId ?? "", r = recordOf(e);
  if (!boardable(player, e) || !r) return;
  if (id === BALL) return stow(player, e, r);
  if (burnOf(id)) return refuel(player, e, r, (v) => v === id);
  openShip(player, e);
}
/** A swing of the arm (a tap on a touch screen): fires the gun in hand, or uses the part in front. */
function swing({ player, swingSource }) {
  if (!ready || swingSource === "DropItem" || swingSource === "Event" || swingSource === "None") return;
  if (aims.has(player.id)) return shoot(player);
  const s = aboard.get(player.id);
  if (!s && !decks.size) return;
  const e = s?.e ?? [...decks.values()].find((d) => d.e.isValid && d.dim.id === player.dimension.id && onDeck(d, player.location))?.e;
  if (!e?.isValid || system.currentTick - (lastUse.get(player.id) ?? -9) < 6) return;
  const what = pointed(player, e, s ? 9 : 4.5);
  if (!what) return;
  lastUse.set(player.id, system.currentTick);
  usePart(player, e, what);
}
const lastUse = new Map();

function land(ev) {
  const b = balls.get(ev.projectile?.id);
  if (!b) return;
  balls.delete(ev.projectile.id);
  if (ev.projectile.isValid) ev.projectile.remove();
  burstAt(b, ev.location);
}
function burstAt(b, at) {
  if (!b.dim.isChunkLoaded(at) || ["hub", "arena"].includes(zoneAt(Math.floor(at.x), Math.floor(at.z), b.dim.id).kind)) return; // nothing bursts at the lobby, the towers and the rings
  blow(b, at, SHIP_BOOM);
}
function blow(b, at, power) {
  b.hit = new Map();
  burst = b;
  try {
    b.dim.createExplosion(at, power, { breaksBlocks: true, causesFire: false, allowUnderwater: true });
    // the unseen deck shields a ship at rest from the blast: its due is worked out here
    for (const d of decks.values()) {
      if (!d.e.isValid || d.dim.id !== b.dim.id) continue;
      const [l, u, f] = inward(d.at, d.yaw, at), spec = SHIPS[d.k], far = Math.hypot(Math.max(0, Math.abs(l) - spec.hull.reduce((m, h) => Math.max(m, h[2]), 0)), Math.max(0, Math.abs(f) - spec.hull[0][1]), Math.max(0, -u, u - spec.floor - 3));
      const due = 45 * (power / 4) * (1 - far / (power * 1.5)) - (b.hit.get(d.id) ?? 0);
      if (due > 0) damage(d.e, b.by, due, fightOf);
    }
  } finally {
    burst = undefined;
  }
}
/** The player who sank somebody with a shot a moment ago. */
export function shotBy(id) {
  const h = struck.get(id);
  return h && system.currentTick - h.t < 3 ? h.by : undefined;
}
/** May the shot that bursts now break the block of this zone? Only in a war, and only if the admin allows it. */
export function siege(zone) {
  if (!burst || isOff("siege") || (zone.kind !== "nation" && zone.kind !== "sector")) return false;
  const nat = players.get(burst.by.id)?.nat;
  return !!nat && fighting(nat, ownerAt(zone));
}

/* ---------- blows ---------- */
/** Before-event of every hit. True: it was about a ship and nothing else has to look at it. */
let fightOf = (/** @type {any} */ _a, /** @type {any} */ _b) => {};
export function shipHurt(ev, fight) {
  const b = ev.hurtEntity, by = burst?.by;
  fightOf = fight;
  if (b.typeId.startsWith("nations:part_")) return (ev.cancel = true);
  if (isShip(b)) {
    ev.cancel = true; // its health is ours to keep
    const man = by ?? ev.damageSource.damagingEntity;
    if (man?.typeId === "minecraft:player" && man.isValid) {
      burst?.hit?.set(b.id, ev.damage);
      damage(b, man, ev.damage, fight);
    }
    return true;
  }
  if (!burst) return false;
  if (!b.isValid) return true; // something the same shot has already broken
  if (!by.isValid || inDuel(b.id)) ev.cancel = true;
  else if (b.typeId === "minecraft:player") {
    if (burst.crash && aboard.get(b.id) === burst.s) ev.damage = Math.min(ev.damage, 15); // hard, but one can live through it
    else if (aboard.get(b.id) === burst.s || (b.id !== by.id && !pvpAllowed(by, b))) ev.cancel = true;
    else if (b.id !== by.id) {
      if (aboard.has(b.id)) ev.damage /= 4; // the hull takes the worst of it
      struck.set(b.id, { by, t: system.currentTick });
      fight(by, b);
    }
  } else if (!b.matches({ families: ["monster"] }) && denyBuild(by, Math.floor(b.location.x), Math.floor(b.location.z))) ev.cancel = true;
  return true;
}
function damage(e, by, amount, fight) {
  const r = recordOf(e), o = e.getDynamicProperty("o");
  if (!r || o === by.id || aboard.get(by.id)?.e.id === e.id || !pvpAllowed(by, e, players.get(o)?.nat)) return;
  r.h = Math.max(0, r.h - amount);
  const s = live.get(e.id);
  system.run(() => {
    if (!e.isValid) return;
    for (const p of s ? crewOf(s) : []) fight(by, p);
    e.dimension.playSound("mob.irongolem.hit", e.location, { volume: 1, pitch: 0.7 });
    if (r.h > 0 || recordOf(e) !== r) return;
    const at = e.location, name = players.get(o)?.name, nat = players.get(o)?.nat;
    e.dimension.playSound("random.explode", at, { volume: 2, pitch: 0.7 });
    try {
      e.dimension.spawnParticle("minecraft:huge_explosion_emitter", at);
    } catch {} // only for the eye
    hangar(o, e);
    if (by.isValid) world.sendMessage(`${ICON.sword} ${title(players.get(by.id)?.nat)} §f${by.name} §7أسقط ${SHIPS[r.k].name} مال ${title(nat)} §f${name}`);
    mail(o, "§cسفينتك تحطمت ورجعت للمخزن. §7صلحها من §f/ship");
  });
}

/* ---------- clicks ---------- */
const lastPut = new Map();
/** An item of ours in use, in the air or on a block. True: it was one. */
export function shipItem(player, id) {
  if (!id?.startsWith("nations:ship_") && id !== BALL && !(aboard.has(player.id) && burnOf(id ?? ""))) return false;
  if (system.currentTick - (lastPut.get(player.id) ?? -9) < 4) return true; // a click on a block may tell it twice
  lastPut.set(player.id, system.currentTick);
  if (id === BALL) {
    if (aims.has(player.id)) shoot(player);
    else no(player, "حط القذائف بصندوق السفينة، واضغط على المدفع.");
  }
  else if (IDS.includes(id)) deploy(player);
  else if (burnOf(id)) {
    const s = aboard.get(player.id), r = s && recordOf(s.e);
    if (r) refuel(player, s.e, r, (v) => v === id);
    else no(player, "اضغط بيه على سفينتك، أو استعمله وانت جواها.");
  }
  return true;
}
/** Before-event of a click on an entity. True: it was a ship or a part of one. */
export function shipClick(ev) {
  const { player, target } = ev, part = target.typeId.startsWith("nations:part_");
  if (!part && !isShip(target)) return false;
  ev.cancel = true;
  const id = ev.itemStack?.typeId ?? "", what = part ? [target.typeId.slice(13), target.getDynamicProperty("i")] : undefined;
  system.run(() => {
    if (!player.isValid || !target.isValid || !ready) return;
    lastUse.set(player.id, system.currentTick);
    if (aims.has(player.id)) return shoot(player);
    const e = part ? deckOf(target)?.e : target;
    if (!e) return strayPart(target);
    if (!recordOf(e)) return e.remove();
    if (!boardable(player, e)) return;
    const d = decks.get(e.id), out = d && !aboard.has(player.id) && !onDeck(d, player.location), hit = what ?? (out ? undefined : pointed(player, e, 6));
    if (hit) return usePart(player, e, hit);
    if (player.isSneaking) return void openShip(player, e);
    if (id === BALL) return stow(player, e, recordOf(e));
    if (burnOf(id)) return refuel(player, e, recordOf(e), (v) => v === id);
    if (aboard.has(player.id)) return;
    // from outside up onto the deck, by the helm; on deck into a seat
    const spot = d && out && spotNear(d, SHIPS[d.k].helm[0], SHIPS[d.k].helm[2] - 1, SHIPS[d.k].helm[1]);
    if (spot) {
      player.teleport(spot);
      notice(player, "§bانت على السفينة §8| §fاضغط على الدفة حتى تقودها §8| §fأو على المدفع حتى تضرب", 4);
    } else if (!seats(e).addRider(player)) no(player, "السفينة ممتلئة.");
  });
  return true;
}
/** The ring where nobody may run from a fight is no place to take off from. */
const inCombatOnly = (player) => {
  const l = player.location;
  return zoneAt(Math.floor(l.x), Math.floor(l.z), player.dimension.id).kind === "arena" && inCombat(player.id) > 0;
};

export function forgetShip(id) {
  const s = aboard.get(id);
  lastPut.delete(id);
  lastUse.delete(id);
  aims.delete(id);
  struck.delete(id);
  if (!s) return;
  s.crew.delete(id);
  aboard.delete(id);
  if (s.order[0] === id) hold(s.e, s.k); // the pilot lost the connection
  s.order = s.order.filter((v) => v !== id);
  if (!s.crew.size) rest(s);
}
/** The next hotbar place is the next zoom, the one before goes back. */
function wheel({ player, newSlotSelected: to, previousSlotSelected: from }) {
  const a = aims.get(player.id);
  if (!a) return;
  a.z = to === (from + 8) % 9 ? Math.max(0, a.z - 1) : (a.z + 1) % ZOOM.length;
  sight(player);
}
export function installShips() {
  world.afterEvents.playerSwingStart.subscribe(swing);
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(wheel);
  world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity }) => ready && riders(entity), { entityTypes: IDS, eventTypes: ["nations:board", "nations:leave"] });
  world.afterEvents.projectileHitBlock.subscribe(land);
  world.afterEvents.projectileHitEntity.subscribe(land);
  // an old copy of a ship that was called back in the meantime
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (entity.typeId.startsWith("nations:part_")) return void system.runTimeout(() => strayPart(entity), 40);
    if (!isShip(entity)) return;
    const look = () => {
      if (!entity.isValid) return;
      if (!ready) return void system.runTimeout(look, 20);
      const r = recordOf(entity);
      if (!r) entity.remove();
      else {
        dress(entity, ownerOf(entity));
        riders(entity);
        if (!live.has(entity.id)) {
          liftDeck(entity.id); // laid anew: its blocks may have gone in the meantime
          hold(entity, r.k);
        }
      }
    };
    look();
  });
}
