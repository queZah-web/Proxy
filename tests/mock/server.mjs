// A small stand-in for Bedrock's script engine: enough world, players and
// events to run the add-on for hours of game time in seconds. It is strict on
// purpose: unknown block ids, oversized fills, unloaded chunks and world edits
// inside before-events throw, as they do in the game.
import { readFileSync } from "node:fs";
const VALID = new Set(JSON.parse(readFileSync(new URL("./ids.json", import.meta.url), "utf8")));
for (const n of ["france", "germany", "russia", "mongolia", "italy", "china", "turkey", "japan", "algeria", "egypt", "iraq", "uae"]) { VALID.add(`nations:flag_${n}`); VALID.add(`nations:panel_${n}`); }
VALID.add("nations:passport");

const STATES = JSON.parse(readFileSync(new URL("./states.json", import.meta.url), "utf8"));

let restricted = 0;
const free = (what) => { if (restricted) throw new Error(`restricted-execution: ${what}`); };
const check = (id) => { if (!VALID.has(id)) throw new Error(`unknown id ${id}`); return id; };
export const stats = { fills: 0, volume: 0, tickVolume: 0, maxTickVolume: 0, props: 0, titles: 0, signs: [], warnings: [] };

class Signal {
  subs = [];
  constructor(before = false) { this.before = before; }
  subscribe(cb, opt) { this.subs.push([cb, opt]); return cb; }
  fire(ev, before = this.before) {
    if (before) restricted++;
    try { for (const [cb] of this.subs) cb(ev); } finally { if (before) restricted--; }
    return ev;
  }
}
const signals = (before) => { const m = {}; return new Proxy(m, { get: (_, k) => (m[k] ??= new Signal(before)) }); };

/* ---------- system ---------- */
let runs = new Map(), nextRun = 1;
export const system = {
  currentTick: 0,
  beforeEvents: signals(true), afterEvents: signals(false),
  run: (f) => system.runTimeout(f, 1),
  runTimeout(f, d = 1) { runs.set(nextRun, { f, at: system.currentTick + Math.max(1, d) }); return nextRun++; },
  runInterval(f, d = 1) { runs.set(nextRun, { f, at: system.currentTick + d, every: d }); return nextRun++; },
  clearRun: (id) => runs.delete(id),
  waitTicks: (n) => new Promise((ok) => system.runTimeout(ok, n)),
};
let clock = 1_800_000_000_000;
Date.now = () => clock;
export const skipTime = (ms) => (clock += ms);
export async function tick(n = 1) {
  for (let i = 0; i < n; i++) {
    system.currentTick++; clock += 50; stats.tickVolume = 0;
    for (const [id, r] of [...runs]) {
      if (r.at > system.currentTick || !runs.has(id)) continue;
      if (r.every) r.at = system.currentTick + r.every; else runs.delete(id);
      r.f();
    }
    stats.maxTickVolume = Math.max(stats.maxTickVolume, stats.tickVolume);
    await null; await new Promise(setImmediate);
  }
}

/* ---------- blocks ---------- */
const MIN = -64, MAX = 320;
const names = ["minecraft:air"], ids = new Map([["minecraft:air", 0]]);
const num = (id) => { let n = ids.get(id); if (n === undefined) { n = names.length; if (n > 65534) throw new Error("palette full"); names.push(id); ids.set(id, n); } return n; };
export const surface = (x, z) => Math.round(66 + 9 * Math.sin(x / 90) + 9 * Math.cos(z / 70) + 4 * Math.sin((x + z) / 23));
const B = ["bedrock", "stone", "grass_block", "water", "oak_log", "oak_leaves"].map((b) => num(`minecraft:${b}`));

/** Checks every state name and value against the vanilla block list. */
export class BlockPermutation {
  static resolve(id, states = {}) {
    check(id);
    for (const [k, v] of Object.entries(states)) {
      const values = id.startsWith("nations:") ? { "nations:col": [0, 1, 2, 3, 4, 5], "nations:row": [0, 1, 2, 3], "minecraft:cardinal_direction": ["north", "south", "east", "west"] }[k] : STATES.blocks[id]?.includes(k) && STATES.values[k];
      if (!values || !values.includes(v)) throw new Error(`bad state ${id} ${k}=${v}`);
    }
    const p = new BlockPermutation(); p.id = id; p.states = states; return p;
  }
}
export class BlockVolume { constructor(from, to) { this.from = from; this.to = to; } }
export class Dimension {
  chunks = new Map();
  constructor(id, min, max) { this.id = id; this.heightRange = { min, max }; }
  isChunkLoaded({ x, z }) {
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    for (const a of areas.values()) if (a.dimension === this && cx >= a.c[0] && cx <= a.c[2] && cz >= a.c[1] && cz <= a.c[3]) return true;
    return players.some((p) => p.dimension === this && Math.max(Math.abs(Math.floor(p.location.x / 16) - cx), Math.abs(Math.floor(p.location.z / 16) - cz)) <= 4); // scripts only see ticking chunks
  }
  chunk(cx, cz) {
    const k = `${cx},${cz}`; let c = this.chunks.get(k);
    if (!c) {
      const H = this.heightRange.max - this.heightRange.min; c = new Uint16Array(256 * H);
      for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
        const s = surface(cx * 16 + x, cz * 16 + z), o = (y) => ((y - this.heightRange.min) << 8) | (x << 4) | z;
        for (let y = this.heightRange.min; y <= s; y++) c[o(y)] = y === this.heightRange.min ? B[0] : y === s ? B[2] : B[1];
        for (let y = s + 1; y <= 62; y++) c[o(y)] = B[3];
        if (s > 62 && x === 7 && z === 7 && (cx + cz) % 3 === 0) { for (let y = 1; y < 6; y++) c[o(s + y)] = B[4]; c[o(s + 6)] = B[5]; }
      }
      this.chunks.set(k, c);
    }
    return c;
  }
  raw(x, y, z) { return this.chunk(Math.floor(x / 16), Math.floor(z / 16))[((y - this.heightRange.min) << 8) | ((x & 15) << 4) | (z & 15)]; }
  id_(x, y, z) { return names[this.raw(x, y, z)]; }
  getBlock({ x, y, z }) {
    [x, y, z] = [x, y, z].map(Math.floor);
    if (y < this.heightRange.min || y >= this.heightRange.max || !this.isChunkLoaded({ x, z })) return undefined;
    const d = this;
    return { x, y, z, location: { x, y, z }, dimension: d, get typeId() { return d.id_(x, y, z); }, get isAir() { return d.raw(x, y, z) === 0; }, below: () => d.getBlock({ x, y: y - 1, z }), above: () => d.getBlock({ x, y: y + 1, z }), getComponent: (c) => (c === "minecraft:sign" && d.id_(x, y, z).endsWith("wall_sign") ? { setText: (t) => stats.signs.push(t) } : undefined), setType: (t) => d.setBlockType({ x, y, z }, t) };
  }
  getTopmostBlock({ x, z }) {
    if (!this.isChunkLoaded({ x, z })) throw new Error("LocationInUnloadedChunkError");
    for (let y = this.heightRange.max - 1; y >= this.heightRange.min; y--) if (this.raw(x, y, z)) return this.getBlock({ x, y, z });
    return undefined;
  }
  each(v, fn) {
    const { from: a, to: b } = v;
    for (const p of [a, b]) for (const k of "xyz") if (!Number.isInteger(p[k])) throw new Error(`non-integer ${JSON.stringify(v)}`);
    const lo = {}, hi = {}; for (const k of "xyz") { lo[k] = Math.min(a[k], b[k]); hi[k] = Math.max(a[k], b[k]); }
    if (lo.y < this.heightRange.min || hi.y >= this.heightRange.max) throw new Error(`LocationOutOfWorldBoundaries y ${lo.y}..${hi.y}`);
    const vol = (hi.x - lo.x + 1) * (hi.y - lo.y + 1) * (hi.z - lo.z + 1);
    for (let cx = lo.x >> 4; cx <= hi.x >> 4; cx++) for (let cz = lo.z >> 4; cz <= hi.z >> 4; cz++) {
      if (!this.isChunkLoaded({ x: cx * 16, z: cz * 16 })) throw new Error(`UnloadedChunksError ${cx},${cz}`);
      const c = this.chunk(cx, cz);
      for (let x = Math.max(lo.x, cx * 16); x <= Math.min(hi.x, cx * 16 + 15); x++) for (let z = Math.max(lo.z, cz * 16); z <= Math.min(hi.z, cz * 16 + 15); z++)
        for (let y = lo.y; y <= hi.y; y++) if (fn(c, ((y - this.heightRange.min) << 8) | ((x & 15) << 4) | (z & 15)) === false) return vol;
    }
    return vol;
  }
  fillBlocks(v, t, opt) {
    free("fillBlocks"); if (t instanceof BlockPermutation) t = t.id; check(t);
    const n = num(t), only = opt?.blockFilter?.includeTypes?.map((i) => ids.get(check(i)));
    const size = "xyz".split("").reduce((s, k) => s * (Math.abs(v.to[k] - v.from[k]) + 1), 1);
    if (size > 32768) throw new Error(`fill too large ${size}`);
    this.each(v, (c, i) => { if (!only || only.includes(c[i])) c[i] = n; });
    stats.fills++; stats.volume += size; stats.tickVolume += size;
  }
  containsBlock(v, f) { const no = f.excludeTypes.map((i) => ids.get(i)); let hit = false; this.each(v, (c, i) => { if (!no.includes(c[i])) { hit = true; return false; } }); return hit; }
  setBlockType(l, t) { free("setBlockType"); check(t); this.each({ from: l, to: l }, (c, i) => { c[i] = num(t); }); }
  spawnItem() { free("spawnItem"); }
  entities = [];
  spawnEntity(typeId, l) { free("spawnEntity"); if (typeId !== "nations:hologram" || !this.isChunkLoaded(l)) throw new Error(`spawn ${typeId}`); const e = { typeId, location: { ...l }, nameTag: "", isValid: true, teleport(t) { this.location = { ...t }; }, remove: () => { this.entities = this.entities.filter((v) => v !== e); } }; this.entities.push(e); return e; }
  getEntities({ type }) { return this.entities.filter((e) => e.typeId === type); }
}
const dims = { "minecraft:overworld": new Dimension("minecraft:overworld", MIN, MAX), "minecraft:nether": new Dimension("minecraft:nether", 0, 128), "minecraft:the_end": new Dimension("minecraft:the_end", 0, 256) };

/* ---------- ticking areas ---------- */
const areas = new Map();
const chunksOf = (o) => { const c = [Math.floor(Math.min(o.from.x, o.to.x) / 16), Math.floor(Math.min(o.from.z, o.to.z) / 16), Math.floor(Math.max(o.from.x, o.to.x) / 16), Math.floor(Math.max(o.from.z, o.to.z) / 16)]; return { c, n: (c[2] - c[0] + 1) * (c[3] - c[1] + 1) }; };
const tickingAreaManager = {
  maxChunkCount: 300,
  get chunkCount() { return [...areas.values()].reduce((s, a) => s + a.n, 0); },
  hasCapacity(o) { return this.chunkCount + chunksOf(o).n <= this.maxChunkCount; },
  hasTickingArea: (id) => areas.has(id), getAllTickingAreas: () => [...areas.keys()].map((identifier) => ({ identifier })),
  removeTickingArea(a) { areas.delete(a.identifier ?? a); },
  async createTickingArea(id, o) { free("ticking"); if (areas.has(id) || !this.hasCapacity(o)) throw new Error("TickingAreaError"); await system.waitTicks(10); areas.set(id, { ...o, ...chunksOf(o) }); },
};

/* ---------- items and players ---------- */
export class ItemStack { constructor(t, n = 1) { this.typeId = check(t); this.amount = n; this.maxAmount = /pickaxe|_axe|sword|passport|elytra|totem|shulker/.test(t) ? 1 : /pearl/.test(t) ? 16 : 64; if (n > this.maxAmount) throw new Error(`stack ${t} x${n}`); } }
class Container {
  size = 36; s = Array(36);
  getItem(i) { return this.s[i]; } setItem(i, v) { free("setItem"); this.s[i] = v; }
  addItem(v) { free("addItem"); const i = [...this.s].findIndex((e) => !e); if (i < 0) return v; this.s[i] = v; }
}
let seq = 1;
export class Player {
  typeId = "minecraft:player"; isValid = true; isSneaking = false; tags = new Set(); log = []; bar = ""; titles = []; particles = 0; forms = []; hp = 20; yaw = 180;
  constructor(name, at = { x: 0.5, y: 80, z: 0.5 }) {
    this.name = name; this.nameTag_ = name; this.id = `-${4294967296 * seq++}`; this.location = at; this.dimension = dims["minecraft:overworld"]; this.inv = new Container();
    this.onScreenDisplay = { setActionBar: (t) => { free("bar"); this.bar = t; }, setTitle: (t, o) => { free("title"); stats.titles++; if (o && !("fadeInDuration" in o && "stayDuration" in o && "fadeOutDuration" in o)) throw new Error("title opts"); this.titles.push(t); } };
  }
  set nameTag(v) { free("nameTag"); this.nameTag_ = v; } get nameTag() { return this.nameTag_; }
  sendMessage(m) { if (typeof m !== "string" || /undefined|NaN|null/.test(m)) throw new Error(`bad message ${m}`); this.log.push(m); }
  teleport(l, o) { free("teleport"); this.location = { x: l.x, y: l.y, z: l.z }; if (o?.dimension) this.dimension = o.dimension; }
  getComponent(c) { return c.endsWith("inventory") ? { container: this.inv } : c.endsWith("health") ? { currentValue: this.hp, resetToMaxValue: () => { free("heal"); this.hp = 20; } } : undefined; }
  hasTag(t) { return this.tags.has(t); } addEffect() { free("effect"); } addTag(t) { this.tags.add(t); } removeTag(t) { this.tags.delete(t); }
  setSpawnPoint(s) { free("spawn"); this.spawn = s; } playSound() {} extinguishFire() { free("fire"); return true; } getRotation() { return { x: 0, y: this.yaw }; }
  spawnParticle(id, l, m) { if (!/^nations:border_[xz]$/.test(id)) throw new Error(id); if (!this.dimension.isChunkLoaded(l)) throw new Error("LocationInUnloadedChunkError"); this.particles++; }
}
const players = [];
export function connect(name, at) { const p = new Player(name, at); players.push(p); world.afterEvents.playerSpawn.fire({ player: p, initialSpawn: true }); return p; }
export function disconnect(p) { players.splice(players.indexOf(p), 1); p.isValid = false; world.afterEvents.playerLeave.fire({ playerId: p.id, playerName: p.name }); }

/* ---------- world ---------- */
export const props = new Map();
const objectives = new Map();
export const world = {
  beforeEvents: signals(true), afterEvents: signals(false), tickingAreaManager,
  getAllPlayers: () => [...players], getDimension: (id) => dims[id],
  sendMessage: (m) => players.forEach((p) => p.sendMessage(m)), setDefaultSpawnLocation: (l) => { world.spawn = l; },
  getDynamicProperty: (k) => props.get(k), getDynamicPropertyIds: () => [...props.keys()],
  setDynamicProperty(k, v) { free("prop"); if (typeof v === "string" && Buffer.byteLength(v) > 32767) throw new Error(`property ${k} too long`); stats.props++; v === undefined ? props.delete(k) : props.set(k, v); },
  scoreboard: { getObjective: (i) => objectives.get(i), addObjective: (i) => { const o = { id: i, scores: {}, setScore: (n, v) => { if (!Number.isInteger(v)) throw new Error("score"); o.scores[n] = v; } }; objectives.set(i, o); return o; }, slot: undefined, setObjectiveAtDisplaySlot(s, o) { this.slot = o; }, getObjectiveAtDisplaySlot() { return this.slot; }, clearObjectiveAtDisplaySlot() { this.slot = undefined; } },
};
export class MolangVariableMap { setColorRGB(n, c) { if (![c.red, c.green, c.blue].every(Number.isFinite)) throw new Error("rgb"); } }
export const DisplaySlotId = { Sidebar: "Sidebar" }, ObjectiveSortOrder = { Descending: 1 }, ItemLockMode = { inventory: "inventory" };
export const CommandPermissionLevel = { Any: 0, Admin: 2 }, CustomCommandParamType = { String: "String" }, CustomCommandStatus = { Success: 0, Failure: 1 };
const warn = console.warn;
console.warn = (m) => { stats.warnings.push(m); warn(m); };
