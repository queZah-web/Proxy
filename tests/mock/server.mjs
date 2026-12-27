// A small stand-in for Bedrock's script engine: enough world, players and
// events to run the add-on for hours of game time in seconds. It is strict on
// purpose: unknown block ids, oversized fills, unloaded chunks and world edits
// inside before-events throw, as they do in the game.
import { readFileSync, readdirSync, existsSync } from "node:fs";
const VALID = new Set(JSON.parse(readFileSync(new URL("./ids.json", import.meta.url), "utf8")));
for (const n of ["france", "germany", "russia", "mongolia", "italy", "china", "turkey", "japan", "algeria", "egypt", "iraq", "uae"]) { VALID.add(`nations:flag_${n}`); VALID.add(`nations:panel_${n}`); }
VALID.add("nations:passport"); VALID.add("nations:deck"); VALID.add("nations:paint");
for (const f of readdirSync(new URL("../../addon/nations_bp/items", import.meta.url))) VALID.add(`nations:${f.slice(0, -5)}`);
for (const f of readdirSync(new URL("../../addon/nations_bp/blocks", import.meta.url))) if (/^(sp|fm)_/.test(f)) VALID.add(`nations:${f.slice(0, -5)}`);

const STATES = JSON.parse(readFileSync(new URL("./states.json", import.meta.url), "utf8"));

let restricted = 0;
const free = (what) => { if (restricted) throw new Error(`restricted-execution: ${what}`); };
const check = (id) => { if (!VALID.has(id)) throw new Error(`unknown id ${id}`); return id; };
export const stats = { fills: 0, volume: 0, tickVolume: 0, maxTickVolume: 0, props: 0, titles: 0, boards: 0, signs: [], warnings: [] };

class Signal {
  subs = [];
  constructor(before = false) { this.before = before; }
  subscribe(cb, opt) { this.subs.push([cb, opt]); return cb; } unsubscribe(cb) { this.subs = this.subs.filter(([c]) => c !== cb); }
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
      const values = id.startsWith("nations:") ? { "nations:col": [...Array(id === "nations:paint" ? 16 : 6).keys()], "nations:row": [...Array(id === "nations:paint" ? 16 : 4).keys()], "nations:h": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], "minecraft:cardinal_direction": ["north", "south", "east", "west"] }[k] : STATES.blocks[id]?.includes(k) && STATES.values[k];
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
    return { x, y, z, location: { x, y, z }, dimension: d, setPermutation: (p) => d.setBlockType({ x, y, z }, p.id), get typeId() { return d.id_(x, y, z); }, isValid: true, isLiquid: false, getTags: () => (/stone|_ore|deepslate/.test(d.id_(x, y, z)) ? ["minecraft:is_pickaxe_item_destructible"] : /grass|dirt/.test(d.id_(x, y, z)) ? ["minecraft:is_shovel_item_destructible"] : []), get isAir() { return d.raw(x, y, z) === 0; }, below: () => d.getBlock({ x, y: y - 1, z }), above: () => d.getBlock({ x, y: y + 1, z }), getComponent: (c) => (c === "minecraft:inventory" ? boxes.get(`${x},${y},${z}`) : c === "minecraft:sign" && d.id_(x, y, z).endsWith("wall_sign") ? { setText: (t) => stats.signs.push(t) } : undefined), setType: (t) => d.setBlockType({ x, y, z }, t) };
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
  setBlockType(l, t) { free("setBlockType"); check(t); if (/barrel|shulker_box/.test(t)) boxes.set(at_(l), filled()); else boxes.delete(at_(l)); this.each({ from: l, to: l }, (c, i) => { c[i] = num(t); }); }
  spawnParticle(id, l) { if (id !== "minecraft:totem_particle" && !/^minecraft:(large_explosion|huge_explosion_emitter)$/.test(id) && !existsSync(new URL(`../../addon/nations_rp/particles/${id.slice(8)}.particle.json`, import.meta.url)) || ![l.x, l.y, l.z].every(Number.isFinite)) throw new Error(id); }
  items = []; spawnItem(i, l) { free("spawnItem"); if (![l.x, l.y, l.z].every(Number.isFinite)) throw new Error("spawnItem"); this.items.push(i); }
  entities = [];
  getBlockBelow(l, { maxDistance = 64 } = {}) { for (let y = Math.floor(l.y) - 1; y >= l.y - maxDistance - 1; y--) if (this.raw(Math.floor(l.x), y, Math.floor(l.z))) return this.getBlock({ x: l.x, y, z: l.z }); }
  getPlayers({ location: o, maxDistance = Infinity } = {}) { return players.filter((p) => p.dimension === this && (!o || Math.hypot(p.location.x - o.x, p.location.y - o.y, p.location.z - o.z) <= maxDistance)); }
  /** Straight along an axis only: enough for what the ships ask when they hit something. */
  getBlockFromRay(l, v, { maxDistance = 64 } = {}) { if (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) !== 1) return undefined; for (let t = 0; t <= maxDistance; t++) { const b = this.getBlock({ x: l.x + v.x * t, y: l.y + v.y * t, z: l.z + v.z * t }); if (b && !b.isAir) return { block: b }; } } playSound() { free("sound"); }
  /** Everybody within the radius is hurt by 40, all within the call, as measured on a real server. */
  createExplosion(l, r) {
    free("boom"); const ev = { source: undefined, dimension: this, cancel: false, hit: [], getImpactedBlocks: () => [this.getBlock({ x: l.x, y: l.y - 1, z: l.z })], setImpactedBlocks: (v) => { ev.hit = v; } }; ev.hit = ev.getImpactedBlocks(); world.beforeEvents.explosion.fire(ev); stats.boom = ev.hit.length;
    for (const e of [...players, ...this.entities]) if (e.isValid && e.dimension === this && Math.hypot(e.location.x - l.x, e.location.y - l.y, e.location.z - l.z) <= r) { const h = { hurtEntity: e, damage: 40, damageSource: { cause: "blockExplosion" }, cancel: false }; world.beforeEvents.entityHurt.fire(h); if (!h.cancel) e.took = (e.took ?? 0) + h.damage; }
    return true;
  }
  ship(e) {
    const spec = JSON.parse(readFileSync(new URL(`../../addon/nations_bp/entities/${e.typeId.slice(8)}.json`, import.meta.url), "utf8"))["minecraft:entity"], sig = world.afterEvents.dataDrivenEntityTrigger, dyn = {}; e.riders = []; e.props = {}; e.events = [];
    const say = (eventId) => queueMicrotask(() => sig.fire({ entity: e, eventId }));
    const seat = { seatCount: spec.components["minecraft:rideable"].seat_count, getRiders: () => [...e.riders], addRider: (p) => { free("ride"); if (e.riders.length >= seat.seatCount) return false; e.riders.push(p); p.on = e; say("nations:board"); return true; }, ejectRider: (p) => { free("ride"); e.riders = e.riders.filter((v) => v !== p); p.on = undefined; say("nations:leave"); }, ejectRiders: () => [...e.riders].forEach(seat.ejectRider) };
    return Object.assign(e, { getDynamicProperty: (k) => dyn[k], setDynamicProperty: (k, v) => { free("prop"); dyn[k] = v; }, setProperty: (k, v) => { free("prop"); if (!spec.description.properties[k] || v < 0 || v > 8) throw new Error(`${k} ${v}`); e.props[k] = v; }, triggerEvent: (n) => { free("event"); if (!spec.events[n]) throw new Error(n); e.events.push(n); }, clearVelocity() { free("push"); }, applyImpulse() { free("push"); }, getRotation: () => ({ x: 0, y: 0 }), setRotation() { free("turn"); },
      getComponent: (c) => (c.endsWith("rideable") ? seat : undefined), matches: () => false, playAnimation: (n) => { const a = JSON.parse(readFileSync(new URL(`../../addon/nations_rp/animations/${e.typeId.slice(8)}.animation.json`, import.meta.url), "utf8")); if (!a.animations[n]) throw new Error(n); e.casts = (e.casts ?? 0) + 1; } });
  }
  spawnEntity(typeId, l) {
    free("spawnEntity"); const holo = typeId === "nations:hologram", kind = typeId.replace("minecraft:", "");
    if ((!holo && !MOBS.has(kind) && !existsSync(new URL(`../../addon/nations_bp/entities/${kind.slice(8)}.json`, import.meta.url))) || !this.isChunkLoaded(l)) throw new Error(`spawn ${typeId}`);
    const tags = new Set(), e = { id: `e${++born}`, typeId, dimension: this, location: { ...l }, nameTag: "", isValid: true, hp: 20, getEffect: () => undefined, getAABB() { return { center: { ...this.location, y: this.location.y + 0.95 }, extent: { x: 0.3, y: 0.95, z: 0.3 } }; }, effects: [], teleport(t) { this.location = { ...t }; }, addTag: (t) => tags.add(t), hasTag: (t) => tags.has(t), getTags: () => [...tags], matches: ({ families }) => (families[0] === "undead" ? /zombie/.test(typeId) : families[0] === "arthropod" ? /spider/.test(typeId) : !holo), applyDamage(n, o) { return hurt(e, n, o); }, addEffect: (n) => e.effects.push(n),
      getComponent: (c) => (c.endsWith("health") ? { currentValue: e.hp, effectiveMax: 20 } : undefined), playAnimation: (n) => { if (!/^animation\.nations\.boss_[a-t]\.cast$/.test(n)) throw new Error(n); e.casts = (e.casts ?? 0) + 1; }, remove: () => { this.entities = this.entities.filter((v) => v !== e); e.isValid = false; } };
    if (typeId.startsWith("nations:ship_")) this.ship(e);
    if (typeId.startsWith("nations:pack_")) { const dyn = {}, spec = JSON.parse(readFileSync(new URL(`../../addon/nations_bp/entities/${kind.slice(8)}.json`, import.meta.url), "utf8"))["minecraft:entity"], box = filled(spec.components["minecraft:inventory"].inventory_size); e.props = { "nations:open": 0 }; Object.assign(e, { getDynamicProperty: (k) => dyn[k], setDynamicProperty: (k, v) => { free("prop"); dyn[k] = v; }, setProperty: (k, v) => { free("prop"); if (!(k in e.props)) throw new Error(k); e.props[k] = v; }, getProperty: (k) => e.props[k], setRotation: () => free("rotate"), matches: () => false, triggerEvent: (n) => { free("event"); if (!spec.events[n]) throw new Error(n); }, getComponent: (c) => (c === "minecraft:inventory" ? box : undefined) }); }
    if (typeId.startsWith("nations:part_")) { const dyn = {}; e.getDynamicProperty = (k) => dyn[k]; e.setDynamicProperty = (k, v) => { dyn[k] = v; }; }
    if (typeId === "nations:cannonball") e.getComponent = () => ({ shoot(v) { if (![v.x, v.y, v.z].every(Number.isFinite)) throw new Error("shoot"); e.aim = v; } });
    this.entities.push(e);
    queueMicrotask(() => e.isValid && world.afterEvents.entitySpawn.fire({ entity: e }));
    return e;
  }
  getEntities({ type, tags = [], location: o, maxDistance = Infinity, excludeFamilies, families } = {}) { if (families) return this.entities.filter((e) => families[0] === "nations_pack" && e.typeId.startsWith("nations:pack_") && Math.hypot(e.location.x - o.x, e.location.y - o.y, e.location.z - o.z) <= maxDistance); return [...(excludeFamilies ? players.filter((p) => p.dimension === this) : []), ...this.entities].filter((e) => (!type || e.typeId === type) && tags.every((t) => e.hasTag(t)) && (!o || Math.hypot(e.location.x - o.x, e.location.y - o.y, e.location.z - o.z) <= maxDistance)); }
}
let born = 0;
const MOBS = new Set("zombie husk zombie_villager_v2 skeleton stray bogged parched creeper vindicator pillager witch wither_skeleton blaze ravager".split(" "));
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
const GEAR = /_(pickaxe|axe|shovel|hoe|sword|helmet|chestplate|leggings|boots)$|:(bow|crossbow|shield|elytra|trident|mace|fishing_rod|shears)$/, SINGLE = /passport|totem|shulker|_bucket$|enchanted_book|potion|saddle|minecart|music_disc|_bed$|boat|banner_pattern|horse_armor|spyglass|flint_and_steel|brush|cake|goat_horn|nations:pack_/;
/** Chests with something in them, and the saved chests of the pack: one tool with an Efficiency no script could give. */
export const boxes = new Map();
const saves = new Map(), at_ = (l) => `${l.x},${l.y},${l.z}`;
export const boxAt = (l) => boxes.get(at_(l))?.container;
const filled = (n = 27) => { const s = Array(n); return { container: { size: n, s, get emptySlotsCount() { return n - s.filter(Boolean).length; }, getItem: (i) => s[i]?.clone(), setItem: (i, v) => { free("setItem"); s[i] = v?.clone(); }, clearAll: () => s.fill(undefined) } }; };
const structureManager = { get: (id) => saves.get(id), delete: (id) => { free("structure"); return saves.delete(id); },
createFromWorld(id, dim, a, b, o) { free("structure"); if (saves.has(id) || o.saveMode !== "World" || !/^nations:[a-z0-9_]+$/.test(id)) throw new Error(`save ${id}`); const l = []; for (let y = a.y; y <= b.y; y++) l.push([dim.id_(a.x, y, a.z), boxes.get(at_({ ...a, y }))?.container.s.map((i) => i?.clone())]); saves.set(id, l); },
place(id, dim, at) {
  if (saves.has(id)) { free("structure"); saves.get(id).forEach(([t, s], i) => { const l = { ...at, y: at.y + i }; dim.setBlockType(l, t); if (s) { const c = filled(); s.forEach((v, k) => (c.container.s[k] = v?.clone())); boxes.set(at_(l), c); } }); return; }
  free("structure"); const [, item, star] = /^nations:up_(\w+)_(\d)$/.exec(id);
  if (!existsSync(new URL(`../../addon/nations_bp/structures/nations/${id.slice(8)}.mcstructure`, import.meta.url))) throw new Error(id);
  const it = new ItemStack(`minecraft:${item}`), s = [it]; it.ench = [{ type: EnchantmentTypes.get("efficiency"), level: 5 + Number(star) }];
  dim.setBlockType(at, "minecraft:chest"); boxes.set(`${at.x},${at.y},${at.z}`, { container: { size: 27, getItem: (i) => s[i]?.clone(), setItem: (i, v) => { s[i] = v; } } });
} };
const LEVELS = { smite: 5, power: 5, silk_touch: 1, protection: 4, sharpness: 5, unbreaking: 3, mending: 1, efficiency: 5, fortune: 3, looting: 3, fire_aspect: 2, respiration: 3, aqua_affinity: 1, swift_sneak: 3, feather_falling: 4, depth_strider: 3 };
export class EnchantmentType { constructor(id) { this.id = id; this.maxLevel = LEVELS[id]; } }
export const EnchantmentTypes = { get: (id) => (LEVELS[id.replace("minecraft:", "")] ? new EnchantmentType(id.replace("minecraft:", "")) : undefined) };
const FITS = (item, e) => item === "minecraft:enchanted_book" || (/unbreaking|mending/.test(e) ? (GEAR.test(item) || /bow$|elytra/.test(item)) : /protection/.test(e) ? /helmet|chestplate|leggings|boots/.test(item) : /respiration|aqua/.test(e) ? /helmet/.test(item) : /feather|depth/.test(e) ? /boots/.test(item) : /power/.test(e) ? /bow$/.test(item) : /swift/.test(e) ? /leggings/.test(item) : /efficiency|fortune|silk/.test(e) ? /pickaxe|_axe|shovel|hoe/.test(item) : /sword/.test(item));
export class ItemStack {
  lockMode = "none"; keepOnDeath = false; nameTag = undefined; lore = []; ench = []; wear = 0;
  constructor(t, n = 1) { this.typeId = check(t); this.maxAmount = GEAR.test(t) || SINGLE.test(t) ? 1 : /pearl|:egg$|snowball|_sign$|:bucket$|armor_stand|honey_bottle/.test(t) ? 16 : 64; if (n > this.maxAmount || n < 1 || !Number.isInteger(n)) throw new Error(`stack ${t} x${n}`); this.amount = n; }
  dyn = {}; getDynamicProperty(k) { return this.dyn[k]; } setDynamicProperty(k, v) { this.dyn = { ...this.dyn, [k]: v }; }
  getLore() { return [...this.lore]; } setLore(l) { this.lore = [...(l ?? [])]; }
  clone() { return Object.assign(new ItemStack(this.typeId, this.amount), { ...this, lore: [...this.lore], ench: this.ench.map((e) => ({ ...e })) }); }
  isStackableWith(o) { return this.maxAmount > 1 && o.typeId === this.typeId && o.nameTag === this.nameTag && JSON.stringify(o.lore) === JSON.stringify(this.lore); }
  getComponent(c) {
    const it = this;
    if (c === "minecraft:durability" && GEAR.test(this.typeId)) return { maxDurability: 1000, get damage() { return it.wear; }, set damage(v) { if (v < 0 || v > 1000) throw new Error("damage"); it.wear = v; } };
    if (c === "minecraft:inventory" && /shulker_box/.test(this.typeId)) return { container: { size: 27, emptySlotsCount: it.full ? 26 : 27 } };
    if (c !== "minecraft:enchantable" || !(GEAR.test(this.typeId) || this.typeId === "minecraft:enchanted_book")) return undefined;
    const can = ({ type, level }) => { if (!type) throw new Error("no such enchantment"); return level <= type.maxLevel && FITS(it.typeId, type.id) && !it.ench.some((e) => e.type.id === type.id || ["sharpness smite", "fortune silk_touch"].includes([e.type.id, type.id].sort().join(" "))); };
    return {
      getEnchantments: () => it.ench.map((e) => ({ ...e })), getEnchantment: (id) => it.ench.find((e) => e.type.id === (id.id ?? id)), canAddEnchantment: can,
      addEnchantment: (e) => { if (!can(e)) throw new Error(`enchant ${it.typeId} ${e.type.id} ${e.level}`); it.ench.push(e); }, addEnchantments(l) { l.forEach((e) => this.addEnchantment(e)); },
      removeEnchantment: (t) => { it.ench = it.ench.filter((e) => e.type.id !== t.id); },
    };
  }
}
export const Potions = { resolve: (e, d) => { if (!/^minecraft:[a-z_]+$/.test(e) || !["Consume", "ThrownSplash", "ThrownLingering"].includes(d)) throw new Error("potion"); return new ItemStack("minecraft:potion"); } };
/** Hands out copies, as the game does: changing one does nothing until it is put back. */
class Container {
  size = 36; s = Array(36);
  get emptySlotsCount() { return this.size - this.s.filter(Boolean).length; }
  getItem(i) { return this.s[i]?.clone(); }
  setItem(i, v) { free("setItem"); this.s[i] = v?.clone(); if (v) this.changed?.(v); }
  addItem(v) {
    free("addItem"); let left = v.amount;
    for (let i = 0; i < this.size && left; i++) { const e = this.s[i]; if (e?.isStackableWith(v) && e.amount < e.maxAmount) { const n = Math.min(left, e.maxAmount - e.amount); e.amount += n; left -= n; } }
    if (left) { const i = [...this.s].findIndex((e) => !e), c = v.clone(); c.amount = left; if (i < 0) return c; this.s[i] = c; }
    this.changed?.(v); return undefined;
  }
}
/** What the game does with applyDamage of a player: asks first, then takes it. */
function hurt(e, n, o) { free("damage"); if (!(n > 0)) throw new Error("damage"); e.hp -= n; const ev = { hurtEntity: e, damage: n, damageSource: o, cancel: false }; world.beforeEvents.entityHurt.fire(ev); if (ev.cancel) e.hp += n; else { e.hp += n - ev.damage; e.swept = (e.swept ?? 0) + ev.damage; } return !ev.cancel; }
let seq = 1;
export class Player {
  typeId = "minecraft:player"; isValid = true; isSneaking = false; tags = new Set(); log = []; bar = ""; titles = []; particles = 0; forms = []; hp = 20; yaw = 180;
  constructor(name, at = { x: 0.5, y: 80, z: 0.5 }) {
    this.name = name; this.nameTag_ = name; this.id = `-${4294967296 * seq++}`; this.location = at; this.dimension = dims["minecraft:overworld"]; this.inv = new Container(); this.inv.changed = (itemStack) => queueMicrotask(() => world.afterEvents.playerInventoryItemChange.fire({ player: this, itemStack: itemStack.clone() }));
    this.onScreenDisplay = { setActionBar: (t) => { free("bar"); this.bar = t; }, setTitle: (t, o) => { free("title"); if (/^nd~[0a-h][a-i-]([a-t][a-zA-X][ \d]{3}|--   )[a-jp-][a-t-]§r[^\n]*$/.test(t.replace(/M/g, "B")) && (t[3] === "0" ? o?.subtitle === " " : o?.subtitle.split("\n").length === 10 && !/undefined|NaN/.test(o.subtitle))) stats.boards++; else { stats.titles++; stats.badTitle = [t, o?.subtitle]; } if (o && !("fadeInDuration" in o && "stayDuration" in o && "fadeOutDuration" in o)) throw new Error("title opts"); this.titles.push([t, o?.subtitle]); if (t[4] === "a" && t.slice(13) !== this.note) { this.note = t.slice(13); if (/undefined|NaN|null/.test(this.note)) throw new Error(`bad notice ${this.note}`); this.log.push(this.note); } else if (t[4] === "-") this.note = ""; } };
  }
  set nameTag(v) { free("nameTag"); this.nameTag_ = v; } get nameTag() { return this.nameTag_; }
  sendMessage(m) { if (typeof m !== "string" || /undefined|NaN|null/.test(m)) throw new Error(`bad message ${m}`); this.log.push(m); }
  teleport(l, o) { free("teleport"); this.location = { x: l.x, y: l.y, z: l.z }; if (o?.dimension) this.dimension = o.dimension; }
  eats = { hunger: 20, saturation: 5, exhaustion: 0 }; getComponent(c) { const k = c.split("player.")[1]; if (k in this.eats) return { currentValue: this.eats[k], effectiveMax: 20, setCurrentValue: (v) => { free(k); if (!(v >= 0 && v <= 20)) throw new Error(k); this.eats[k] = v; }, resetToMaxValue: () => { this.eats[k] = 20; }, resetToDefaultValue: () => { this.eats[k] = k === "saturation" ? 5 : 0; } }; return c.endsWith("cursor_inventory") ? { item: undefined, clear() { free("cursor"); } } : c.endsWith("inventory") ? { container: this.inv } : c.endsWith("health") ? { currentValue: this.hp, effectiveMax: 20, setCurrentValue: (v) => { free("heal"); this.hp = v; }, resetToMaxValue: () => { free("heal"); this.hp = 20; } } : c.endsWith("equippable") ? { setEquipment: (slot, v) => { free("equip"); slot === "Offhand" ? (this.offhand = v) : /Head|Chest|Legs|Feet/.test(slot) ? ((this.worn ??= {})[slot] = v) : this.inv.setItem(this.selectedSlotIndex, v); }, getEquipment: (slot) => (slot === "Offhand" ? this.offhand : slot === "Mainhand" ? this.inv.getItem(this.selectedSlotIndex) : this.worn?.[slot]) } : undefined; }
  held = false; inputPermissions = { setPermissionCategory: (c, on) => { free("input"); if (c !== 2) throw new Error("input"); this.held = !on; } }; getEffects() { return []; } getBlockFromViewDirection() { return this.looks && { block: this.looks }; }
  hits = 0; applyDamage(n, o) { if (o?.damagingEntity?.typeId === "minecraft:player") return hurt(this, n, o); free("damage"); if (!(n > 0) || !o?.damagingEntity) throw new Error("damage"); this.hits++; return true; } applyKnockback(h, v) { free("push"); if (![h.x, h.z, v].every(Number.isFinite)) throw new Error("knock"); }
  getHeadLocation() { return { ...this.location, y: this.location.y + 1.6 }; }
  stick = { x: 0, y: 0 }; inputInfo = { getMovementVector: () => this.stick, getButtonState: () => "Released" }; hidden = new Set(); fov = undefined; cam = undefined;
  camera = { setCamera: (n) => { free("camera"); if (n !== "minecraft:first_person") throw new Error(n); this.cam = n; }, setFov: (o) => { free("camera"); if (o && !(o.fov >= 30 && o.fov <= 110)) throw new Error("fov"); this.fov = o?.fov; }, clear: () => { free("camera"); this.cam = undefined; } };
  setPropertyOverrideForEntity(e, k, v) { free("override"); if (k !== "nations:ghost" || v !== 1) throw new Error(k); this.hidden.add(e.id); } clearPropertyOverridesForEntity(e) { free("override"); this.hidden.delete(e.id); }
  ahead = []; getEntitiesFromViewDirection() { return this.ahead.filter((e) => e.isValid).map((entity) => ({ entity, distance: 2 })); }
  selectedSlotIndex = 0; xp = 0; view = { x: 0, y: 0, z: 1 }; mode = "Survival"; commandPermissionLevel = 0; playerPermissionLevel = 1; getGameMode() { return this.mode; } setGameMode(m) { free("mode"); const fromGameMode = this.mode; this.mode = m; if (m !== fromGameMode) world.afterEvents.playerGameModeChange.fire({ player: this, fromGameMode, toGameMode: m }); } getViewDirection() { return this.view; } addExperience(n) { free("xp"); if (!Number.isInteger(n) || n < 1) throw new Error("xp"); this.xp += n; }
  hasTag(t) { return this.tags.has(t); } addEffect() { free("effect"); } removeEffect() { free("effect"); } addTag(t) { this.tags.add(t); } removeTag(t) { this.tags.delete(t); }
  setSpawnPoint(s) { free("spawn"); this.spawn = s; } playSound() {} extinguishFire() { free("fire"); return true; } getRotation() { return { x: 0, y: this.yaw }; }
  sparks = []; isOnGround = true; isSprinting = false; fx = {}; getEffect(k) { return this.fx[k] === undefined ? undefined : { amplifier: this.fx[k] }; } matches({ families }) { return families.includes("player"); }
  getAABB() { return { center: { ...this.location, y: this.location.y + 0.9 }, extent: { x: 0.3, y: 0.9, z: 0.3 } }; }
  spawnParticle(id, l, m) { free("particle"); if (id === "nations:damage") { if (!(m.f["variable.number"] >= 0 && m.f["variable.number"] < 672 && m.f["variable.size"] > 0)) throw new Error("number"); return void this.sparks.push(m.f["variable.number"]); } if (!/^nations:border_[xz]$/.test(id)) throw new Error(id); if (!this.dimension.isChunkLoaded(l)) throw new Error("LocationInUnloadedChunkError"); this.particles++; }
}
const players = [];
export function connect(name, at) { const p = new Player(name, at); players.push(p); world.afterEvents.playerSpawn.fire({ player: p, initialSpawn: true }); return p; }
export function rejoin(p) { players.push(p); world.afterEvents.playerSpawn.fire({ player: p, initialSpawn: true }); }
export function disconnect(p) { players.splice(players.indexOf(p), 1); p.isValid = false; world.afterEvents.playerLeave.fire({ playerId: p.id, playerName: p.name }); }

/* ---------- world ---------- */
export const props = new Map();
const objectives = new Map();
export const world = { gameRules: { naturalRegeneration: true }, getDifficulty: () => "Easy",
  beforeEvents: signals(true), afterEvents: signals(false), tickingAreaManager, structureManager,
  getLootTableManager: () => ({ generateLootFromBlock: (b, t) => (/diamond_ore/.test(b.typeId) && /stone_|wooden_/.test(t.typeId) ? undefined : [new ItemStack(b.typeId, 1)]) }),
  getAllPlayers: () => [...players], getEntity: (id) => players.find((p) => p.id === id) ?? Object.values(dims).flatMap((d) => d.entities).find((e) => e.id === id), getDimension: (id) => dims[id],
  sendMessage: (m) => players.forEach((p) => p.sendMessage(m)), setDefaultSpawnLocation: (l) => { world.spawn = l; },
  getDynamicProperty: (k) => props.get(k), getDynamicPropertyIds: () => [...props.keys()],
  setDynamicProperty(k, v) { free("prop"); if (typeof v === "string" && Buffer.byteLength(v) > 32767) throw new Error(`property ${k} too long`); stats.props++; v === undefined ? props.delete(k) : props.set(k, v); },
  scoreboard: { getObjective: (i) => objectives.get(i), addObjective: (i) => { const o = { id: i, scores: {}, setScore: (n, v) => { if (!Number.isInteger(v)) throw new Error("score"); o.scores[n] = v; } }; objectives.set(i, o); return o; }, slot: undefined, setObjectiveAtDisplaySlot(s, o) { this.slot = o; }, getObjectiveAtDisplaySlot() { return this.slot; }, clearObjectiveAtDisplaySlot() { this.slot = undefined; } },
};
export class MolangVariableMap { f = {}; setFloat(n, v) { if (!Number.isFinite(v)) throw new Error("float"); this.f[n] = v; } setColorRGB(n, c) { if (![c.red, c.green, c.blue].every(Number.isFinite)) throw new Error("rgb"); this.rgb = [c.red, c.green, c.blue]; } }
export const BlockTypes = { get: (id) => (/^minecraft:(stone|dirt|oak_planks|cobblestone|torch)$/.test(id) ? { id } : undefined) }, InputButton = { Sneak: "Sneak", Jump: "Jump" };
export const DisplaySlotId = { Sidebar: "Sidebar" }, ObjectiveSortOrder = { Descending: 1 }, ItemLockMode = { inventory: "inventory" };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2 }, PlayerPermissionLevel = { Operator: 2 }, CustomCommandParamType = { String: "String", Integer: "Integer", Enum: "Enum" }, GameMode = { Survival: "Survival", Creative: "Creative" }, CustomCommandStatus = { Success: 0, Failure: 1 };
const warn = console.warn;
console.warn = (m) => { stats.warnings.push(m); warn(m); };
export const StructureSaveMode = { World: "World", Memory: "Memory" }, InputPermissionCategory = { Movement: 2 };
export const Difficulty = { Peaceful: "Peaceful", Easy: "Easy" };
export const EquipmentSlot = { Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet", Mainhand: "Mainhand", Offhand: "Offhand" };
