// Persistent list of every placed machine. Each machine is stored as its
// own world dynamic property ("bz:m:<dimension>|x,y,z") so the list can grow
// without hitting the size limit of a single property.
import { world } from "@minecraft/server";
import { MACHINES } from "./machines.js";

const PREFIX = "bz:m:";

/** @type {Map<string, {key:string,type:string,dim:string,x:number,y:number,z:number,energy:number,enabled:boolean,data:any}>} */
const machines = new Map();
const dirty = new Set();
let loaded = false;

export const keyOf = (dimId, p) => `${dimId}|${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`;

function load() {
  if (loaded) return;
  loaded = true;
  for (const id of world.getDynamicPropertyIds()) {
    if (!id.startsWith(PREFIX)) continue;
    const raw = world.getDynamicProperty(id);
    if (typeof raw !== "string") continue;
    try {
      const m = JSON.parse(raw);
      if (MACHINES[m.type]) machines.set(m.key, m);
      else world.setDynamicProperty(id, undefined);
    } catch {
      world.setDynamicProperty(id, undefined);
    }
  }
}

export function allMachines() {
  load();
  return machines.values();
}

export function getMachine(dimId, p) {
  load();
  return machines.get(keyOf(dimId, p));
}

export function addMachine(type, dimId, p) {
  load();
  const key = keyOf(dimId, p);
  const existing = machines.get(key);
  if (existing && existing.type === type) return existing;
  const m = {
    key,
    type,
    dim: dimId,
    x: Math.floor(p.x),
    y: Math.floor(p.y),
    z: Math.floor(p.z),
    energy: 0,
    enabled: true,
    data: {},
  };
  machines.set(key, m);
  markDirty(m);
  return m;
}

export function removeMachine(key) {
  load();
  machines.delete(key);
  dirty.delete(key);
  world.setDynamicProperty(PREFIX + key, undefined);
}

export function markDirty(m) {
  dirty.add(m.key);
}

/** Write changed machines to the world. Called every few seconds. */
export function flush() {
  for (const key of dirty) {
    const m = machines.get(key);
    if (m) world.setDynamicProperty(PREFIX + key, JSON.stringify(m));
  }
  dirty.clear();
}
