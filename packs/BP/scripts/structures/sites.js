// Where structures are. The overworld is divided into 288x288 regions;
// most regions hold one site whose type, position and depth come from a
// hash of the region and the world seed, so every world is different but
// a given world never changes. Sites are built from script the first time
// a player comes near (and their chunks are loaded).
import { world } from "@minecraft/server";
import { STRUCTURES } from "./types.js";
import { getFlag, setFlag } from "../state.js";
import { inCity } from "../world/cities.js";
import { prebuilt } from "../world/mapmode.js";
import { MAP_SITES } from "../world/map_data.js";

const MAP_BUILT = new Set(MAP_SITES);

const REGION = 288;
const BUILD_DISTANCE = 72;
const SITE_CHANCE = 0.7;

function seed() {
  let s = world.getDynamicProperty("bz:seed");
  if (typeof s !== "number") {
    s = Math.floor(Math.random() * 2147483647);
    world.setDynamicProperty("bz:seed", s);
  }
  return s;
}

export function hash(x, z, salt) {
  let h = (x * 73856093) ^ (z * 19349663) ^ ((seed() + salt * 83492791) | 0);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

const TYPES = Object.entries(STRUCTURES);
const TOTAL_WEIGHT = TYPES.reduce((a, [, s]) => a + s.weight, 0);

/** The site of a region, or undefined if the region is empty. */
export function siteOf(rx, rz) {
  if (hash(rx, rz, 1) >= SITE_CHANCE) return undefined;
  let r = hash(rx, rz, 2) * TOTAL_WEIGHT;
  const [type, def] = TYPES.find(([, s]) => (r -= s.weight) < 0) ?? TYPES[0];
  const margin = 40;
  const x = rx * REGION + margin + Math.floor(hash(rx, rz, 3) * (REGION - margin * 2));
  const z = rz * REGION + margin + Math.floor(hash(rx, rz, 4) * (REGION - margin * 2));
  const y = def.kind === "fixed" ? def.depth[0] + Math.floor(hash(rx, rz, 5) * (def.depth[1] - def.depth[0])) : undefined;
  return { id: `${rx},${rz}`, rx, rz, type, def, x, y, z };
}

// ------------------------------------------------------------ registry
const built = new Map();

function isBuilt(id) {
  if (!built.has(id)) built.set(id, world.getDynamicProperty(`bz:s:${id}`) !== undefined);
  return built.get(id);
}

function markBuilt(id, value) {
  built.set(id, true);
  world.setDynamicProperty(`bz:s:${id}`, value);
}

/** No structure within `r` blocks of (x, z)? Used to place new shelters. */
export function siteClear(x, z, r) {
  const rx = Math.floor(x / REGION);
  const rz = Math.floor(z / REGION);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const site = siteOf(rx + dx, rz + dz);
      if (site && Math.hypot(site.x - x, site.z - z) < r + site.def.size) return false;
    }
  }
  return true;
}

/** Shelters of players, so nothing is built on top of them. */
function bunkers() {
  try {
    return JSON.parse(String(world.getDynamicProperty("bz:bunkers") ?? "[]"));
  } catch {
    return [];
  }
}

export function registerBunker(c) {
  const list = bunkers();
  list.push({ x: c.x, z: c.z });
  world.setDynamicProperty("bz:bunkers", JSON.stringify(list));
}

export function blocked(site) {
  if (inCity(site.x, site.z, site.def.kind === "surface" ? 40 : -9999)) return true;
  const spawn = world.getDefaultSpawnLocation();
  if (Math.hypot(site.x - spawn.x, site.z - spawn.z) < 120) return true;
  return bunkers().some((b) => Math.hypot(site.x - b.x, site.z - b.z) < 48);
}

function chunksLoaded(dim, site) {
  const r = site.def.size + 2;
  const y = site.y ?? 64;
  try {
    return [
      { x: site.x - r, y, z: site.z - r },
      { x: site.x + r, y, z: site.z + r },
      { x: site.x - r, y, z: site.z + r },
      { x: site.x + r, y, z: site.z - r },
    ].every((p) => dim.isChunkLoaded(p));
  } catch {
    return false;
  }
}

export function build(dim, site) {
  let anchor = { x: site.x, y: site.y, z: site.z };
  if (site.def.kind === "surface") {
    let top;
    try {
      top = dim.getTopmostBlock({ x: site.x, z: site.z });
    } catch {
      top = undefined;
    }
    if (!top) return false;
    // Do not build floating ruins on oceans and lava lakes.
    if (top.typeId.includes("water") || top.typeId.includes("lava")) {
      markBuilt(site.id, "skipped");
      return true;
    }
    anchor = { x: site.x, y: top.location.y + 1, z: site.z };
  }
  try {
    site.def.build(dim, anchor);
    markBuilt(site.id, site.type);
  } catch (err) {
    console.warn(`[BELOW ZERO] failed to build ${site.type} at ${site.x},${site.z}: ${err}`);
    markBuilt(site.id, "failed");
  }
  return true;
}

/** Called every couple of seconds: build sites players are approaching. */
export function structureTick() {
  const dim = world.getDimension("overworld");
  const seen = new Set();
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    const prx = Math.floor(p.location.x / REGION);
    const prz = Math.floor(p.location.z / REGION);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const site = siteOf(prx + dx, prz + dz);
        if (!site || seen.has(site.id)) continue;
        seen.add(site.id);
        if (isBuilt(site.id) || prebuilt(site.x, site.z, site.def.size + 2)) {
          markVisited(p, site);
          continue;
        }
        if (Math.hypot(p.location.x - site.x, p.location.z - site.z) > BUILD_DISTANCE) continue;
        if (blocked(site)) {
          markBuilt(site.id, "blocked");
          continue;
        }
        if (chunksLoaded(dim, site)) build(dim, site);
      }
    }
  }
}

// ------------------------------------------------------------- signals
function visited(player) {
  try {
    return JSON.parse(getFlag(player, "visited", "[]"));
  } catch {
    return [];
  }
}

function markVisited(player, site) {
  const ref = { x: site.x, y: site.y ?? player.location.y, z: site.z };
  if (Math.hypot(player.location.x - ref.x, player.location.z - ref.z) > 16) return;
  const list = visited(player);
  if (list.includes(site.id)) return;
  list.push(site.id);
  setFlag(player, "visited", JSON.stringify(list));
  player.sendMessage(`§a[إشارة] تم استكشاف: §f${site.def.name}`);
}

function bearing(dx, dz) {
  const dirs = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  const angle = (Math.atan2(dx, -dz) * 180) / Math.PI;
  return dirs[Math.round(((angle + 360) % 360) / 45) % 8];
}

/** Unexplored sites within `range`, nearest first, for the terminal scanner. */
export function signalsNear(player, range = 600, max = 5) {
  const out = [];
  const seenList = visited(player);
  const prx = Math.floor(player.location.x / REGION);
  const prz = Math.floor(player.location.z / REGION);
  const reach = Math.ceil(range / REGION);
  for (let dx = -reach; dx <= reach; dx++) {
    for (let dz = -reach; dz <= reach; dz++) {
      const site = siteOf(prx + dx, prz + dz);
      if (!site || seenList.includes(site.id)) continue;
      if (prebuilt(site.x, site.z, site.def.size + 2)) {
        if (!MAP_BUILT.has(site.id)) continue;
      } else {
        const status = world.getDynamicProperty(`bz:s:${site.id}`);
        if (status === "skipped" || status === "blocked" || status === "failed") continue;
      }
      const ddx = site.x - player.location.x;
      const ddz = site.z - player.location.z;
      const dist = Math.hypot(ddx, ddz);
      if (dist > range) continue;
      out.push({ site, dist, dir: bearing(ddx, ddz) });
    }
  }
  return out.sort((a, b) => a.dist - b.dist).slice(0, max);
}
