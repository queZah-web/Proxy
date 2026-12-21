// A stand-in for @minecraft/server used by tools/worldgen: the add-on's own
// city and structure builders run against it in node, and every block they
// place, every chest they fill and every entity they spawn is recorded.
import { readFileSync } from "node:fs";

const OUT = globalThis.bzWorld; // set up by build.mjs before the scripts load

// ------------------------------------------------------------------ blocks
const STATES = JSON.parse(readFileSync(OUT.statesFile, "utf8")).blocks;
for (const id of OUT.customBlocks) STATES[id] = { d: {}, v: {} };

function check(name, states) {
  const b = STATES[name];
  if (!b) throw new Error(`unknown block ${name}`);
  for (const [k, v] of Object.entries(states ?? {})) {
    if (!(k in b.d)) throw new Error(`bad state ${k} on ${name}`);
    const vals = b.v[k];
    const val = typeof v === "boolean" ? Number(v) : v;
    if (vals && !vals.includes(val)) throw new Error(`bad value ${k}=${v} on ${name}`);
  }
}

export class BlockPermutation {
  constructor(name, states) {
    this.type = { id: name };
    this.name = name;
    this.states = states ?? {};
  }
  static resolve(name, states) {
    const n = name.includes(":") ? name : `minecraft:${name}`;
    check(n, states);
    return new BlockPermutation(n, states);
  }
  getAllStates() {
    return this.states;
  }
  matches(name) {
    return this.name === name;
  }
}

export class BlockVolume {
  constructor(from, to) {
    this.from = from;
    this.to = to;
  }
}

// --------------------------------------------------------------- items
export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId.includes(":") ? typeId : `minecraft:${typeId}`;
    this.amount = amount;
    this.nameTag = undefined;
    this.lore = [];
    this.maxAmount = 64;
    this.keepOnDeath = false;
    this.lockMode = "none";
  }
  setLore(l) {
    this.lore = l ?? [];
  }
  getLore() {
    return this.lore;
  }
  setDynamicProperty() {}
  getDynamicProperty() {
    return undefined;
  }
  getComponent() {
    return undefined;
  }
  hasTag() {
    return false;
  }
  isStackableWith(o) {
    return o.typeId === this.typeId && !o.nameTag && !this.nameTag && !o.lore.length && !this.lore.length;
  }
  clone() {
    const c = new ItemStack(this.typeId, this.amount);
    c.nameTag = this.nameTag;
    c.lore = [...this.lore];
    return c;
  }
}

class Container {
  constructor(size) {
    this.size = size;
    this.slots = new Array(size).fill(undefined);
    this.emptySlotsCount = size;
  }
  getItem(i) {
    return this.slots[i];
  }
  setItem(i, it) {
    this.slots[i] = it;
  }
  addItem(it) {
    for (let i = 0; i < this.size; i++) {
      const s = this.slots[i];
      if (s && s.isStackableWith(it) && s.amount + it.amount <= 64) {
        s.amount += it.amount;
        return undefined;
      }
    }
    const i = this.slots.findIndex((x) => !x);
    if (i >= 0) this.slots[i] = it;
    return i >= 0 ? undefined : it;
  }
  clearAll() {
    this.slots.fill(undefined);
  }
}

const CONTAINER_BLOCKS = new Set(["minecraft:chest", "minecraft:barrel", "minecraft:trapped_chest"]);

// ------------------------------------------------------------- dimension
const key = (x, y, z) => `${x},${y},${z}`;

class Block {
  constructor(dim, x, y, z) {
    this.dimension = dim;
    this.location = { x, y, z };
    this.x = x;
    this.y = y;
    this.z = z;
  }
  get typeId() {
    return OUT.blockAt(this.x, this.y, this.z);
  }
  get permutation() {
    return new BlockPermutation(this.typeId, {});
  }
  get isAir() {
    return this.typeId === "minecraft:air";
  }
  get isLiquid() {
    return this.typeId.includes("water") || this.typeId.includes("lava");
  }
  setType(t) {
    this.dimension.setBlockType(this.location, t);
  }
  setPermutation(p) {
    this.dimension.setBlockPermutation(this.location, p);
  }
  above(n = 1) {
    return new Block(this.dimension, this.x, this.y + n, this.z);
  }
  below(n = 1) {
    return new Block(this.dimension, this.x, this.y - n, this.z);
  }
  getComponent(name) {
    if (name !== "minecraft:inventory" && name !== "inventory") return undefined;
    if (!CONTAINER_BLOCKS.has(this.typeId)) return undefined;
    const k = key(this.x, this.y, this.z);
    if (!OUT.containers.has(k)) OUT.containers.set(k, new Container(27));
    return { container: OUT.containers.get(k) };
  }
}

const fl = Math.floor;

const dim = {
  id: "minecraft:overworld",
  heightRange: { min: -64, max: 320 },
  isChunkLoaded: () => true,
  getBlock(p) {
    const y = fl(p.y);
    if (y < -64 || y > 319) return undefined;
    return new Block(dim, fl(p.x), y, fl(p.z));
  },
  getTopmostBlock(p) {
    const x = fl(p.x);
    const z = fl(p.z);
    return new Block(dim, x, OUT.topAt(x, z), z);
  },
  setBlockType(p, t) {
    const n = typeof t === "string" ? (t.includes(":") ? t : `minecraft:${t}`) : t.id;
    check(n);
    OUT.set(fl(p.x), fl(p.y), fl(p.z), n, null);
  },
  setBlockPermutation(p, perm) {
    OUT.set(fl(p.x), fl(p.y), fl(p.z), perm.name, perm.states);
  },
  fillBlocks(vol, block) {
    const [name, states] =
      typeof block === "string" ? [block.includes(":") ? block : `minecraft:${block}`, null] : [block.name, block.states];
    check(name, states);
    const a = vol.from;
    const b = vol.to;
    const n = (Math.abs(b.x - a.x) + 1) * (Math.abs(b.y - a.y) + 1) * (Math.abs(b.z - a.z) + 1);
    if (n > 32768) throw new Error(`fill too large: ${n}`);
    OUT.fill(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z), name, states);
    return { getCapacity: () => n };
  },
  spawnEntity(type, pos) {
    OUT.spawn(type, pos);
    const inv = new Container(27);
    return {
      typeId: type,
      location: pos,
      isValid: true,
      nameTag: "",
      setProperty() {},
      setDynamicProperty() {},
      getDynamicProperty() {},
      setRotation() {},
      addTag() {},
      remove() {},
      getComponent: (n) => (n.includes("inventory") ? { container: inv } : undefined),
    };
  },
  spawnItem() {},
  spawnParticle() {},
  playSound() {},
  getEntities: () => [],
  getPlayers: () => [],
  runCommand() {},
};

// ----------------------------------------------------------------- world
const props = {};
const events = new Proxy({}, { get: () => ({ subscribe() {}, unsubscribe() {} }) });

export const world = {
  getDimension: () => dim,
  getAllPlayers: () => [],
  getPlayers: () => [],
  getDefaultSpawnLocation: () => ({ x: 0, y: 64, z: 0 }),
  getDynamicProperty: (k) => props[k],
  setDynamicProperty: (k, v) => {
    if (v === undefined) delete props[k];
    else props[k] = v;
  },
  getDynamicPropertyIds: () => Object.keys(props),
  getDay: () => 0,
  getTimeOfDay: () => 6000,
  getAbsoluteTime: () => 0,
  getEntity: () => undefined,
  sendMessage() {},
  afterEvents: events,
  beforeEvents: events,
  scoreboard: { getObjective: () => undefined, addObjective: () => ({}) },
  gameRules: {},
};

export const system = {
  currentTick: 0,
  run(f) {
    return 0;
  },
  runTimeout() {
    return 0;
  },
  runInterval() {
    return 0;
  },
  clearRun() {},
  runJob(g) {
    for (const _ of g);
    return 0;
  },
  afterEvents: events,
  beforeEvents: events,
};

export const EquipmentSlot = { Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet", Offhand: "Offhand", Mainhand: "Mainhand" };
export const ItemLockMode = { slot: "slot", inventory: "inventory", none: "none" };
export const GameMode = { Creative: "Creative", Survival: "Survival", Adventure: "Adventure", Spectator: "Spectator" };
export class Entity {}
export class Player extends Entity {}
export class ScreenDisplay {}
