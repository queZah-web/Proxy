// The game in the two towers: teams, waves, prizes. A wave is a floor; ten of
// them are fought in one hall, then the team goes a storey up. There is no loop
// while nobody is inside, and one short step a second for all teams while somebody is.
import { spared, weight, felled } from "./strike.js";
import { world, system, MolangVariableMap, GameMode, CommandPermissionLevel, PlayerPermissionLevel } from "@minecraft/server";
import { TOWERS, TOWER_HALF, WAVES, TOWER_HARD_PCT, TOWER_TEAM, TOWER_WAVE_MIN, ANY_MODE, NATIONS, ICON } from "./config.js";
import { OVERWORLD } from "./geo.js";
import { Plan } from "./blocks.js";
import { FLOORS, SPOT, STAND, GATE, LOOKS } from "./tower.js";
import { rec, players, meta, savePlayer } from "./store.js";
import { notice, say, no, cash } from "./notice.js";
import { closed } from "./settings.js";
import { inCombat, engage, BYPASS } from "./protect.js";
import { money as addMoney, title } from "./politics.js";
import { prizeOf } from "./prizes.js";
import { chiefOf, cast } from "./bosses.js";
import { showBar } from "./bossbar.js";
import { Chest, back, close } from "./chest.js";
import { iconOf } from "./prices.js";
import { make, give, giveStack, pretty, coins, roman, invOf } from "./items.js";

const TAG = "nations_trial";
const AR_MOB = { zombie: "زومبي", husk: "زومبي الصحراء", zombie_villager_v2: "قروي زومبي", skeleton: "هيكل", stray: "هيكل الجليد", bogged: "هيكل المستنقع", parched: "هيكل العطش", creeper: "كريبر", vindicator: "حامل الفأس", pillager: "نهاب", witch: "ساحرة", wither_skeleton: "هيكل الويذر", blaze: "بليز", ravager: "المدمر" };
/** What lives on each storey; who waits at its end is in bosses.js. None of them breaks blocks, splits or turns into something else. */
const LIFE = [
  { mobs: ["zombie", "zombie", "zombie_villager_v2"] },
  { mobs: ["zombie", "zombie", "skeleton"] },
  { mobs: ["husk", "husk", "skeleton", "zombie_villager_v2"] },
  { mobs: ["husk", "stray", "zombie"] },
  { mobs: ["husk", "bogged", "creeper"] },
  { mobs: ["vindicator", "stray", "husk", "husk"] },
  { mobs: ["pillager", "creeper", "vindicator", "husk"] },
  { mobs: ["stray", "vindicator", "bogged"] },
  { mobs: ["wither_skeleton", "husk", "blaze"] },
  { mobs: ["wither_skeleton", "wither_skeleton", "vindicator", "pillager", "witch"] },
];
const levelOf = (wave) => Math.floor((wave - 1) / 10);
const hard = () => TOWER_HARD_PCT / 100;
/** Every wave: more of them, tougher, hitting harder. About three and a half times what version 5.1 had. */
export const strength = (wave) => ({ hp: (1.7 + 0.068 * wave) * hard(), hit: (1.2 + 0.048 * wave) * hard(), count: 5 + Math.floor(wave / 7), alive: 5 + Math.floor(wave / 20) });
/** Damage a chief takes in all, how hard it hits, and the seconds between its special blows. */
const bossLife = (wave) => (340 + 17 * wave) * hard(), BOSS_HIT = 1.15, REST = 7;

/**
 * @typedef {{T: any, level: number, k: number, wave: number, state: "wait" | "fight" | "clear", team: Map<string, any>, queue: string[],
 *   mobs: Map<string, any>, until: number, boss?: any, ticks: number, rest?: number, turn?: number, barDue?: boolean}} Session
 */
/** @type {Map<string, Session>} by hall */
const sessions = new Map();
/** @type {Map<string, Session>} by player */
const inside = new Map();
/** @type {Map<string, {s: Session, boss: boolean, hp: number, hit: number, gone?: boolean}>} by mob */
const mobs = new Map();
const hallKey = (T, level, k) => `${T.id}${level}${k}`;
export const isTrialMob = (e) => mobs.has(e.id) || e.hasTag(TAG);
export const anyTrial = () => sessions.size > 0;

const ground = () => meta.sites.hub?.y ?? 0;
const dimOf = () => world.getDimension(OVERWORLD);
const hallPlan = (T, level, k) => new Plan(T.x, ground() + FLOORS[level], T.z, k);
/** A place in a hall, in the world. */
function spot(s, x, y, z) {
  const p = hallPlan(s.T, s.level, s.k), [X, Z] = p.xz(x, z);
  return { x: X + 0.5, y: p.o[1] + y, z: Z + 0.5 };
}
/** Tower, storey and quarter of a location, if it is in a hall. */
export function hallAt(l) {
  const T = TOWERS.find((t) => Math.abs(l.x - t.x - 0.5) < 22 && Math.abs(l.z - t.z - 0.5) < 22);
  if (!T) return undefined;
  const y = l.y - ground(), level = FLOORS.findIndex((f) => y >= f - 0.5 && y < f + 12.5);
  if (level < 0) return undefined;
  const x = l.x >= T.x + 0.5, z = l.z >= T.z + 0.5;
  return { T, level, k: x ? (z ? 0 : 3) : z ? 1 : 2 };
}
const inHall = (s, l) => { const h = hallAt(l); return !!h && h.T === s.T && h.level === s.level && h.k === s.k; };

/* ---------- game mode ---------- */
const anyMode = (player) => ANY_MODE.some((n) => n.toLowerCase() === player.name.toLowerCase());
/** Between the walls of a tower, from the first hall to the roof of the last. */
function inTower(player) {
  if (inside.has(player.id)) return true;
  const l = player.location, y = l.y - ground();
  return player.dimension.id === OVERWORLD && y > FLOORS[0] - 2 && y < FLOORS[FLOORS.length - 1] + 14 && TOWERS.some((t) => Math.abs(l.x - t.x - 0.5) < 22 && Math.abs(l.z - t.z - 0.5) < 22);
}
/** Once a second for each player (main.js), and at once when somebody goes in or changes their mode. */
export function towerMode(player) {
  if (!inTower(player) || player.getGameMode() === GameMode.Survival || anyMode(player)) return;
  player.setGameMode(GameMode.Survival);
  no(player, "الأبراج بالسرفايفل بس، للكل.");
}
export const isStaff = (player) => player.hasTag(BYPASS) || player.commandPermissionLevel >= CommandPermissionLevel.GameDirectors || player.playerPermissionLevel === PlayerPermissionLevel.Operator;
/** Everybody online but the admins. Returns how many were changed. */
export function allSurvival() {
  let n = 0;
  for (const p of world.getAllPlayers()) if (p.getGameMode() !== GameMode.Survival && !isStaff(p) && !anyMode(p)) {
    p.setGameMode(GameMode.Survival);
    notice(p, "§aتحولت إلى Survival");
    n++;
  }
  return n;
}

/* ---------- progress ---------- */
/** What a player reached: the highest cleared wave of each tower, and prizes not taken yet. */
export const progress = (p) => (p.tower ??= { light: 0, dark: 0, due: [] });
export const waveOf = (p, id) => p.tower?.[id] ?? 0;
/** Best wave of a nation's people in a tower, and whose it is. */
export function nationBest(nat, id) {
  let best = 0, name = "";
  for (const p of players.values()) if (p.nat === nat && waveOf(p, id) > best) (best = waveOf(p, id)), (name = p.name);
  return { best, name };
}

/* ---------- going in and out ---------- */
export const towerReady = () => !!meta.sites.towers?.done;
const gate = (T) => ({ x: T.x + GATE.x + 0.5, y: ground() + 1, z: T.z + GATE.z + 0.5 });
export function toGate(player, T) {
  player.teleport(gate(T), { dimension: dimOf(), rotation: { x: 0, y: 180 } });
}
/** Out of the team; the hall is free again when nobody is left. */
function drop(id) {
  const s = inside.get(id);
  if (!s) return;
  inside.delete(id);
  const p = s.team.get(id);
  if (p?.isValid) showBar(p);
  s.team.delete(id);
  if (!s.team.size) end(s);
}
function end(s) {
  for (const e of s.mobs.values()) {
    mobs.delete(e.id);
    if (e.isValid) e.remove();
  }
  s.mobs.clear();
  sessions.delete(hallKey(s.T, s.level, s.k));
  if (!sessions.size && clock !== undefined) {
    system.clearRun(clock);
    clock = undefined;
  }
}
/** @type {number | undefined} */
let clock;
function freeHall(T, level) {
  for (let k = 0; k < 4; k++) if (!sessions.has(hallKey(T, level, k))) return k;
  return -1;
}
function settleIn(s, player) {
  const [x, z] = SPOT.arrive, at = spot(s, x, 1, z);
  player.teleport(at, { dimension: dimOf(), rotation: { x: 0, y: [0, 90, 180, -90][s.k] } });
}

/** First steps into the tower: a team of one, others of the nation can follow. */
export function enter(player, T) {
  if (!towerReady() || closed(player, T.id)) return;
  if (inside.has(player.id)) return;
  const c = inCombat(player.id), p = rec(player), wave = waveOf(p, T.id) + 1;
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (wave > WAVES) return say(player, "§aخلصت كل موجات هالبرج! تكدر تنضم لفريق من دولتك.");
  const level = levelOf(wave), k = freeHall(T, level);
  if (k < 0) return no(player, "كل قاعات هالطابق مشغولة، جرب بعد شوية.");
  /** @type {Session} */
  const s = { T, level, k, wave, state: "wait", team: new Map(), queue: [], mobs: new Map(), until: 0, ticks: 0 };
  sessions.set(hallKey(T, level, k), s);
  add(s, player);
  clock ??= system.runInterval(step, 20);
  prepare(s);
}
function add(s, player) {
  s.team.set(player.id, player);
  inside.set(player.id, s);
  towerMode(player);
  deliver(player, false);
  settleIn(s, player);
  player.playSound("mob.endermen.portal");
}
export function joinTeam(player, s) {
  if (closed(player, s.T.id) || inside.has(player.id)) return;
  const c = inCombat(player.id);
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (!sessions.has(hallKey(s.T, s.level, s.k)) || !s.team.size) return no(player, "هالفريق طلع من البرج.");
  if (s.team.size >= TOWER_TEAM) return no(player, `الفريق كامل (${TOWER_TEAM}).`);
  add(s, player);
  if (waveOf(rec(player), s.T.id) + 1 !== s.wave) player.sendMessage("§eهاي مو موجتك الجاية: تساعد فريقك، بس الجائزة والتقدم للي وصلوا لهالموجة.");
}
/** Teams of the player's nation in this tower. */
export const teamsFor = (player, T) => {
  const nat = rec(player).nat;
  return nat ? [...sessions.values()].filter((s) => s.T === T && [...s.team.keys()].some((id) => players.get(id)?.nat === nat)) : [];
};

/* ---------- a wave ---------- */
function prepare(s) {
  s.state = "wait";
  s.ticks = 0;
  // whatever a stopped server left behind
  const c = spot(s, 10, 5, 10);
  if (dimOf().isChunkLoaded(c)) for (const e of dimOf().getEntities({ tags: [TAG], location: c, maxDistance: 20 })) if (!mobs.has(e.id) && inHall(s, e.location)) e.remove();
  for (const p of s.team.values()) notice(p, `${s.T.c}الموجة ${s.wave} §8| §fاستعد...`, 2.5);
}
function begin(s) {
  const life = LIFE[s.level], { count } = strength(s.wave), boss = s.wave % 10 === 0;
  const n = Math.min(40, Math.round((boss ? count / 2 : count) * (1 + 0.4 * (s.team.size - 1))));
  s.queue = Array.from({ length: n }, () => life.mobs[Math.floor(Math.random() * life.mobs.length)]);
  if (boss) s.queue.unshift("!");
  s.boss = undefined;
  s.state = "fight";
  s.until = Date.now() + TOWER_WAVE_MIN * 60000;
  for (const p of s.team.values()) if (p.isValid) p.playSound(boss ? "mob.enderdragon.growl" : "mob.pillager.celebrate", { volume: 0.6 });
}
const CORNERS = [[4, 9], [16, 9], [5, 13], [15, 13], [10, 13], [7, 15], [13, 15], [12, 10]];
function spawn(s) {
  const kind = s.queue[0], boss = kind[0] === "!", chief = chiefOf(s.T, s.level), id = boss ? chief.id : `minecraft:${kind}`, [x, z] = boss ? [10, 13] : CORNERS[Math.floor(Math.random() * CORNERS.length)];
  const at = spot(s, x, 1.1, z);
  if (!dimOf().isChunkLoaded(at)) return false;
  s.queue.shift();
  const e = dimOf().spawnEntity(/** @type {any} */ (id), at), f = strength(s.wave);
  e.addTag(TAG);
  e.nameTag = boss ? `${s.T.c}§l${ICON.crown} ${chief.name}` : `§c${AR_MOB[kind]}`; // named ones never vanish by themselves
  if (!boss && kind !== "blaze" && kind !== "creeper") e.addEffect("fire_resistance", 1200000, { showParticles: false });
  if (s.wave > 50 || boss) e.addEffect("speed", 1200000, { amplifier: 0, showParticles: false });
  s.mobs.set(e.id, e);
  mobs.set(e.id, { s, boss, hp: boss ? (bossLife(s.wave) * (1 + 0.5 * (s.team.size - 1))) / (e.getComponent("minecraft:health")?.effectiveMax ?? 20) : f.hp, hit: f.hit * (boss ? BOSS_HIT : 1) });
  if (boss) {
    s.boss = e;
    s.rest = REST;
    bar(s);
  }
  return true;
}
/** The team sees the chief's health at the top; sent when it changes, twice a second at most. */
function bar(s) {
  const hp = s.boss?.isValid && s.boss.getComponent("minecraft:health"), letter = hp && chiefOf(s.T, s.level).letter;
  for (const p of s.team.values()) if (p.isValid) letter ? showBar(p, letter, hp.currentValue / hp.effectiveMax) : showBar(p);
}
function barSoon(s) {
  if (s.barDue) return;
  s.barDue = true;
  system.runTimeout(() => {
    s.barDue = false;
    if (s.state === "fight") bar(s);
  }, 8);
}
/** The last blow: gone at once, without a body, without things on the floor. */
function vanish(e, by) {
  const m = mobs.get(e.id);
  if (!m) return;
  const l = { ...e.location }, dim = e.dimension;
  mobs.delete(e.id);
  m.s.mobs.delete(e.id);
  if (m.boss) m.s.boss = undefined;
  e.remove();
  try {
    dim.spawnParticle("nations:gone", l, PUFF());
  } catch {} // nobody has the place loaded
  if (m.boss) bar(m.s);
  if (by?.isValid && by.typeId === "minecraft:player") {
    by.addExperience(m.boss ? 60 : 5);
    by.playSound("random.pop", { volume: 0.5 });
  }
  if (m.boss) for (const p of m.s.team.values()) if (p.isValid) p.playSound("mob.wither.death", { volume: 0.5 });
}
let puff;
function PUFF() {
  if (!puff) {
    puff = new MolangVariableMap();
    puff.setColorRGB("variable.color", { red: 0.9, green: 0.9, blue: 0.95 });
  }
  return puff;
}
/** A special blow every few seconds, faster when the chief is nearly beaten. */
function chiefTurn(s) {
  if (!s.boss?.isValid || --s.rest > 0) return;
  const hp = s.boss.getComponent("minecraft:health"), { moves } = chiefOf(s.T, s.level), team = [...s.team.values()].filter((p) => p.isValid);
  s.rest = hp.currentValue < hp.effectiveMax * 0.35 ? REST - 3 : REST;
  s.turn = (s.turn ?? 0) + 1;
  cast(s.boss, s.T, moves[s.turn % moves.length], team, { alive: () => s.state === "fight" && s.team.size > 0, call: () => {
    const life = LIFE[s.level].mobs;
    for (let i = 0; i < 2 && s.queue.length + s.mobs.size < 24; i++) s.queue.push(life[Math.floor(Math.random() * life.length)]);
  } });
}
function cleared(s) {
  s.state = "clear";
  s.until = Date.now() + 180000;
  s.boss = undefined;
  bar(s);
  const tens = s.wave % 10 === 0;
  for (const p of s.team.values()) {
    const r = rec(p), t = progress(r);
    p.playSound("random.levelup");
    p.addEffect("regeneration", 100, { amplifier: 1, showParticles: false });
    if (t[s.T.id] + 1 !== s.wave) {
      notice(p, `§a✔ خلصت الموجة ${s.wave}`, 3);
      continue;
    }
    t[s.T.id] = s.wave;
    t.due.push(`${s.T.id[0]}${s.wave}`);
    savePlayer(p.id);
    notice(p, `§a✔ خلصت الموجة ${s.wave} §8| §eجائزتك بالصندوق`, 4);
    if (tens) world.sendMessage(`${ICON.star} ${title(r.nat)} §f${p.name} §7خلص §e${s.wave} §7موجة ب${s.T.c}${s.T.name}`);
  }
}

/** Once a second, only while somebody is inside. */
function step() {
  let alive = mobs.size;
  for (const s of [...sessions.values()]) {
    try {
      s.ticks++;
      for (const [id, p] of s.team) {
        if (!p.isValid) drop(id);
        else if (!inHall(s, p.location) || p.dimension.id !== OVERWORLD) {
          if (s.T.soft || s.state !== "fight") {
            drop(id);
            notice(p, "§eطلعت من البرج", 2.5);
          } else settleIn(s, p); // no slipping out of a fight in the dark tower
        } else if (!s.T.soft && s.state === "fight") engage(id);
      }
      if (!s.team.size) continue;
      if (s.state === "wait") {
        if (s.ticks >= 3) begin(s);
        continue;
      }
      if (s.state === "clear") {
        if (Date.now() > s.until) for (const p of [...s.team.values()]) leave(p);
        continue;
      }
      for (const [id, e] of s.mobs) {
        if (!e.isValid) (s.mobs.delete(id), mobs.delete(id));
        else if (s.ticks % 5 === 0 && !inHall(s, e.location)) e.teleport(spot(s, 10, 1.1, 10));
      }
      chiefTurn(s);
      // a crowded tower keeps fewer of them on their feet at once; the wave stays as long
      const most = alive >= 70 ? 2 : alive >= 45 ? 3 : strength(s.wave).alive + (s.team.size - 1) * 2;
      for (let i = 0; i < 2 && s.queue.length && s.mobs.size < most && spawn(s); i++) alive++;
      if (!s.queue.length && !s.mobs.size) cleared(s);
      else if (Date.now() > s.until) fail(s);
    } catch (e) {
      console.warn(`[nations] tower: ${e}\n${e?.stack ?? ""}`);
    }
  }
}
function fail(s) {
  for (const p of [...s.team.values()]) {
    drop(p.id);
    toGate(p, s.T);
    no(p, `خلص وقت الموجة ${s.wave}. حاول مرة ثانية!`);
  }
}
/** The line over the hearts while in the tower; hud.js shows it. */
export function status(id) {
  const s = inside.get(id);
  if (!s) return "";
  const head = `${s.T.c}${s.T.name} §8| §fالموجة ${s.wave}/${WAVES}`;
  if (s.state === "wait") return `${head} §8| §eاستعد`;
  if (s.state === "clear") return `${head} §8| §aخلصت`;
  const left = Math.max(0, Math.ceil((s.until - Date.now()) / 1000));
  return `${head} §8| ${s.boss?.isValid ? "§cالزعيم §8| " : ""}§cباقي ${s.queue.length + s.mobs.size} §8| §7${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/* ---------- hits ---------- */
const saved = new Set();
const TOTEM = "minecraft:totem_of_undying";
/** The hand that holds a totem, else the slot of the bag with one, else undefined. Looked for only when a blow would kill. */
function findTotem(p) {
  const e = p.getComponent("minecraft:equippable"), hand = e && ["Offhand", "Mainhand"].find((v) => e.getEquipment(/** @type {any} */ (v))?.typeId === TOTEM);
  if (hand) return hand;
  const inv = invOf(p);
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === TOTEM) return i;
  return undefined;
}
function totemsLeft(p) {
  const inv = invOf(p);
  let n = p.getComponent("minecraft:equippable")?.getEquipment("Offhand")?.typeId === TOTEM ? 1 : 0;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === TOTEM) n++;
  return n;
}
/**
 * A totem does here what it does everywhere, and works from the bag too, one after the other. The game itself can not be left to it: when a script has
 * changed the damage of the blow, it uses the totem up and lets the player die all the same (measured).
 */
function useTotem(p) {
  const at = findTotem(p); // looked up again: things may have moved since the blow
  if (typeof at === "number") invOf(p).setItem(at, undefined);
  else if (at) p.getComponent("minecraft:equippable").setEquipment(at, undefined);
  p.getComponent("minecraft:health").setCurrentValue(1);
  for (const e of ["poison", "wither", "slowness", "weakness"]) p.removeEffect(e);
  p.addEffect("regeneration", 900, { amplifier: 1 });
  p.addEffect("absorption", 100, { amplifier: 1 });
  p.addEffect("fire_resistance", 800);
  p.playSound("random.totem");
  try {
    p.dimension.spawnParticle("minecraft:totem_particle", { x: p.location.x, y: p.location.y + 1, z: p.location.z });
  } catch {} // only for the eye
  const left = totemsLeft(p);
  notice(p, `§eالتوتم أنقذك! §8| ${left ? `§fباقي §a${left}` : "§cهذا چان آخر توتم"}`, 2.5);
}
/** Before-event of every hit. True: it belongs to the tower and nothing else has to look at it. */
export function trialHurt(ev) {
  if (!inside.size && !mobs.size && !saved.size) return false;
  const b = ev.hurtEntity, a = ev.damageSource.damagingEntity, m = mobs.get(b.id);
  if (m) {
    if (m.gone || (a && (mobs.has(a.id) || (a.typeId === "minecraft:player" && inside.get(a.id) !== m.s)))) {
      ev.cancel = true;
      return true;
    }
    const hp = b.getComponent("minecraft:health"), old = ev.damage;
    ev.damage = (old / m.hp) * weight();
    if (m.boss) {
      ev.damage = Math.min(ev.damage, (hp?.effectiveMax ?? 20) * 0.12 * weight()); // no chief falls in one blow of a mace
      barSoon(m.s);
    }
    // measured on a real server: in this event the health already has the old damage taken off
    if (hp && hp.currentValue + spared() + old - ev.damage < 0.5) {
      ev.cancel = m.gone = true;
      felled();
      system.run(() => b.isValid && vanish(b, a));
    }
    return true;
  }
  if (saved.has(b.id)) {
    ev.cancel = true;
    return true;
  }
  const s = inside.get(b.id);
  if (!s || a?.typeId === "minecraft:player" && a.id !== b.id) return false;
  const by = a && mobs.get(a.id), before = ev.damage;
  if (by) ev.damage = before * by.hit;
  const left = (b.getComponent("minecraft:health")?.currentValue ?? 20) + before - ev.damage;
  if (left >= 0.5) return true;
  if (findTotem(b) !== undefined) {
    ev.cancel = true;
    saved.add(b.id);
    system.run(() => /** @type {any} */ (b).isValid && useTotem(b));
    system.runTimeout(() => saved.delete(b.id), 10); // as long as after any other blow
    return true;
  }
  if (!s.T.soft) return true; // in the dark tower death is death
  ev.cancel = true;
  saved.add(b.id);
  system.run(() => {
    const p = /** @type {any} */ (b), wave = s.wave;
    drop(p.id);
    if (p.isValid) {
      p.getComponent("minecraft:health")?.resetToMaxValue();
      p.extinguishFire(false);
      for (const e of ["poison", "wither", "slowness", "weakness"]) p.removeEffect(e);
      toGate(p, s.T);
      p.playSound("random.totem", { volume: 0.5 });
      notice(p, `§eخسرت بالموجة ${wave} §8| §aأغراضك كلها وياك`, 3.5);
    }
    system.runTimeout(() => saved.delete(p.id), 20);
  });
  return true;
}

/* ---------- buttons and the chest ---------- */
export function leave(player) {
  const s = inside.get(player.id), h = s ?? hallAt(player.location);
  if (!h) return;
  if (s && !s.T.soft && s.state === "fight") return no(player, "ماكو طلعة من برج الظلام بنص القتال!");
  deliver(player, true);
  drop(player.id);
  toGate(player, h.T);
}
function nextWave(player) {
  const s = inside.get(player.id);
  if (!s) return leave(player);
  if (s.state !== "clear") return no(player, "صفي الطابق أول، وبعدها تعبر.");
  if (s.wave >= WAVES) {
    say(player, "§aوصلت لقمة البرج! مبروك");
    return leave(player);
  }
  const up = levelOf(s.wave + 1);
  if (up !== s.level) {
    const k = freeHall(s.T, up);
    if (k < 0) return no(player, "كل قاعات الطابق الجاي مشغولة، انتظر شوية.");
    sessions.delete(hallKey(s.T, s.level, s.k));
    s.level = up;
    s.k = k;
    sessions.set(hallKey(s.T, up, k), s);
    for (const p of s.team.values()) {
      deliver(p, true);
      settleIn(s, p);
      p.playSound("mob.endermen.portal");
      p.sendMessage(`${s.T.c}${s.T.name}§7: §f${LOOKS[up]} §8(${up * 10 + 1}-${up * 10 + 10})`);
    }
  } else for (const p of s.team.values()) deliver(p, true);
  s.wave++;
  prepare(s);
}
/** Hands over every prize that was won and not taken. */
export function deliver(player, tell) {
  const p = rec(player), t = p.tower;
  if (!t?.due?.length) return;
  let sum = 0;
  for (const d of t.due.splice(0)) {
    const T = TOWERS.find((v) => v.id[0] === d[0]), prize = prizeOf(T, Number(d.slice(1)));
    sum += prize.money;
    for (const [id, n, e] of prize.items) e ? giveStack(player, make(`minecraft:${id}`, n, e)) : give(player, `minecraft:${id}`, n);
  }
  savePlayer(player.id);
  if (sum) {
    addMoney(player.id, sum);
    cash(player, sum, "جائزة البرج");
  } else if (tell) say(player, "§aاستلمت جوائزك");
}
const slotOf = (/** @type {import("./prizes.js").Prize} */ [id, n, e]) => ({ icon: iconOf(`minecraft:${id}`), amount: n, green: !!e, name: `§f${pretty(id)}`, lore: Object.entries(e ?? {}).map(([k, l]) => `§d${pretty(k)} ${roman(l)}`) });
/** The chest of a hall: shut until the wave is cleared. */
function openLoot(player) {
  const s = inside.get(player.id);
  if (!s) return no(player, "هالصندوق للي يتحدون البرج.");
  if (s.state !== "clear") return no(player, `الصندوق مقفول: باقي ${s.queue.length + s.mobs.size || "كل"} الوحوش.`);
  const due = rec(player).tower?.due ?? [], prizes = due.map((d) => prizeOf(TOWERS.find((v) => v.id[0] === d[0]), Number(d.slice(1))));
  if (!prizes.length) return no(player, "ماكو جائزة إلك بهالموجة.");
  const c = new Chest(`§0§lجوائز الموجة ${s.wave}`), items = prizes.flatMap((v) => v.items), take = () => deliver(player, true);
  items.slice(0, 7).forEach((it, i) => c.set(22 - Math.floor((Math.min(7, items.length) - 1) / 2) + i, { ...slotOf(it), run: take }));
  c.set(4, { icon: "textures/items/gold_ingot", name: coins(prizes.reduce((v, x) => v + x.money, 0)), run: take });
  return c.set(40, { icon: "textures/smp/pane_lime", name: "§a§lاستلم الكل", lore: [invOf(player).emptySlotsCount < items.length ? "§eحقيبتك ممتلئة: الزايد ينزل يمك" : "§eاضغط للاستلام"], run: take }).glass().show(player);
}

/* ---------- the menu at the foot of the tower ---------- */
export function openTower(player, T) {
  if (closed(player, T.id)) return;
  if (!towerReady()) return no(player, "البرج بعده ينبني.");
  const again = () => openTower(player, T), p = rec(player), at = waveOf(p, T.id), done = at >= WAVES, teams = teamsFor(player, T), c = new Chest(`§0§l${T.name}`);
  c.set(4, { icon: iconOf(T.soft ? "minecraft:diamond" : "minecraft:netherite_ingot"), green: true, name: `${T.c}§l${T.name}`, lore: [`وصلت: §e${at}/${WAVES}`, T.soft ? "§aكيب انفنتوري: ترجع للزر بأغراضك" : "§cبدون كيب: تموت = تطيح أغراضك", ...(T.soft ? [] : ["§6أغراض الجوائز ضعف برج النور"])] });
  c.set(20, { icon: "textures/items/diamond_sword", green: !done, name: done ? "§a§lخلصت البرج كله" : `§a§lابدأ الموجة ${at + 1}`, lore: done ? ["تكدر تساعد فريق من دولتك"] : [`§f${LOOKS[levelOf(at + 1)]}`, "تبدي من وين ما وصلت.", "أهل دولتك يكدرون ينضمون لك.", "§eاضغط للدخول"], run: () => (done ? again() : T.soft ? enter(player, T) : sure(player, T, again)) });
  c.set(22, { icon: "textures/items/book_normal", name: "§e§lشلون يشتغل؟", lore: ["كل طابق موجة، وكل موجة أصعب.", "صفي الوحوش حتى ينفتح الصندوق", "وتشتغل «الموجة التالية».", "كل 10 موجات زعيم وقاعة جديدة.", "ضربة الزعيم الخاصة تنرسم بالأرض: ابتعد!", "التوتم يشتغل عادي بالبرجين.", "إذا خسرت ترجع لنفس الموجة."] });
  c.set(24, { icon: "textures/items/ender_pearl", amount: teams.length, green: teams.length > 0, name: "§b§lانضم لفريق دولتك", lore: [teams.length ? `${teams.length} فريق جوا` : "§8ماكو فريق جوا هسه"], run: () => (teams.length ? pickTeam(player, T, again) : again()) });
  c.set(30, { icon: "textures/items/gold_ingot", name: "§6§lالجوائز", lore: ["كل موجة وجائزتها", "§eاضغط للعرض"], run: () => prizes(player, T, Math.min(1, Math.floor(at / 50)), again) });
  c.set(32, { icon: "textures/nations/globe", name: "§d§lترتيب الدول", lore: ranking(T).map(({ n, best, name }, i) => `§e#${i + 1} ${n.glyph} ${n.c}${n.name} §f${best}${name ? ` §8${name}` : ""}`), run: again });
  return c.set(49, close).glass().show(player);
}
export const ranking = (T) => NATIONS.map((n) => ({ n, ...nationBest(n.id, T.id) })).sort((a, b) => b.best - a.best);
function sure(player, T, up) {
  return new Chest("§0§lمتأكد؟").set(13, { icon: "textures/items/netherite_sword", name: "§c§lبرج الظلام بدون كيب", lore: ["إذا متت تطيح كل أغراضك جوا", "وما تكدر تطلع بنص الموجة."] })
    .set(29, { icon: "textures/smp/pane_lime", name: "§a§lادخل", run: () => enter(player, T) }).set(33, { icon: "textures/smp/pane_red", name: "§c§lرجوع", run: up }).glass().show(player);
}
function pickTeam(player, T, up) {
  const c = new Chest("§0§lفرق دولتك");
  teamsFor(player, T).slice(0, 27).forEach((s, i) => c.set(9 + i, { icon: "textures/items/iron_sword", amount: s.team.size, name: `§fالموجة ${s.wave}`, lore: [...[...s.team.values()].map((v) => `§7${v.isValid ? v.name : ""}`), `${s.team.size}/${TOWER_TEAM}`, "§eاضغط للانضمام"], run: () => joinTeam(player, s) }));
  return c.set(45, back(up)).set(53, close).show(player);
}
function prizes(player, T, page, up) {
  const c = new Chest(`§0§lجوائز ${T.name}`), at = waveOf(rec(player), T.id);
  for (let i = 0; i < 50; i++) {
    const w = page * 50 + i + 1, v = prizeOf(T, w), first = slotOf(v.items[0]);
    c.set(i < 45 ? i : i + 1, { ...first, green: w % 10 === 0, name: `${w <= at ? "§a✔ " : "§e"}الموجة ${w}${w % 10 ? "" : " §c(زعيم)"}`, lore: [coins(v.money), ...v.items.flatMap((it) => { const s = slotOf(it); return [`${s.name} x${it[1]}`, ...s.lore]; })] });
  }
  return c.set(45, back(up)).set(53, { icon: "textures/items/arrow", name: page ? "§eالموجات 1-50" : "§eالموجات 51-100", run: () => prizes(player, T, page ? 0 : 1, up) }).show(player);
}

/* ---------- wiring ---------- */
/** Which button or chest is this block? Looked up, never searched. @type {Map<string, any> | undefined} */
let places;
let placesY = NaN;
function placeAt(b) {
  if (Math.abs(b.x) > 40 + TOWER_HALF || b.z > -110 || !towerReady()) return undefined;
  if (!places || placesY !== ground()) {
    places = new Map();
    placesY = ground();
    const put = (x, y, z, v) => places?.set(`${x},${y},${z}`, v);
    for (const T of TOWERS) {
      for (const [a, c] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) put(T.x + STAND.x + a, ground() + 2, T.z + STAND.z + c, { what: "stand", T });
      for (let l = 0; l < FLOORS.length; l++) for (let k = 0; k < 4; k++) {
        const p = hallPlan(T, l, k);
        for (const what of ["chest", "next", "leave"]) {
          const [x, y, z] = SPOT[what], [X, Z] = p.xz(x, z);
          put(X, p.o[1] + y, Z, { what, T });
        }
      }
    }
  }
  return places.get(`${b.x},${b.y},${b.z}`);
}
/** Before-event of a click: true when it was the chest of a hall. */
export function trialChest(ev) {
  if (!/chest$/.test(ev.block.typeId) || placeAt(ev.block)?.what !== "chest") return false;
  ev.cancel = true;
  if (ev.isFirstEvent) system.run(() => openLoot(ev.player));
  return true;
}
/** Somebody in a hall without a team: the server stopped, or they left the game there. */
export function strayGuest(player) {
  const h = !inside.has(player.id) && player.dimension.id === OVERWORLD && hallAt(player.location);
  if (h) toGate(player, h.T);
}
export const forgetTrial = (id) => {
  drop(id);
  saved.delete(id);
};

export function installTrial() {
  world.afterEvents.playerGameModeChange.subscribe(({ player, toGameMode }) => {
    if (toGameMode !== GameMode.Survival) towerMode(player);
  });
  world.afterEvents.buttonPush.subscribe(({ block, source, dimension }) => {
    if (source?.typeId !== "minecraft:player" || dimension.id !== OVERWORLD) return;
    const v = placeAt(block), player = /** @type {any} */ (source);
    if (v?.what === "stand") openTower(player, v.T);
    else if (v?.what === "next") nextWave(player);
    else if (v?.what === "leave") leave(player);
  });
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    const s = inside.get(deadEntity.id);
    if (s) {
      const r = players.get(deadEntity.id);
      world.sendMessage(`${ICON.sword} ${title(r?.nat)} §f${r?.name} §7سقط بالموجة §c${s.wave} §7ب${s.T.c}${s.T.name}`);
      drop(deadEntity.id);
    }
  }, { entityTypes: ["minecraft:player"] });
  // whatever still died by itself (a trap, a command) leaves no body either
  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    if (mobs.has(deadEntity.id) && deadEntity.isValid) vanish(deadEntity, damageSource.damagingEntity);
  }, { entityTypes: [...new Set(LIFE.flatMap((l) => l.mobs))].map((m) => `minecraft:${m}`) });
  // left over in the world from before a stop: nobody fights them any more
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (entity.isValid && !mobs.has(entity.id) && entity.hasTag(TAG)) entity.remove();
  });
}
