// Territory maths. Pure functions: called for every block a player touches.
import { WORLD_CHUNKS, LOBBY_HALF, NATION_HALF, NATION_STEP, NATION_EDGE, SPAWN_HALF, SECTOR, ARENAS, NATIONS, TOWERS, TOWER_HALF, COURT, EVENT } from "./config.js";

export const OVERWORLD = "minecraft:overworld";
export const NETHER = "minecraft:nether";

export const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
const grid = new Map();
for (const n of NATIONS) {
  n.x = n.gx * NATION_STEP;
  n.z = n.gz * NATION_STEP;
  n.turn = n.gz < 0 ? 0 : n.gz > 0 ? 2 : n.gx < 0 ? 3 : 1; // quarter turns that make its gate face the lobby
  n.door = n.gz ? { x: n.gx * 448, z: n.gz * 416 } : { x: n.gx * 416, z: 0 }; // the gate in its fence
  grid.set(n.gx * 3 + n.gz, n);
}

/**
 * Inclusive bounds [lo, hi], the same for x and z. The edge lies between two
 * chunks, so the empty chunks behind it come ready with the world file and
 * nothing ever has to be erased while people play. The Nether is 8x smaller.
 */
const LO = -Math.floor(WORLD_CHUNKS / 2) * 16, HI = LO + WORLD_CHUNKS * 16 - 1;
const SMALL = { lo: Math.floor(LO / 128) * 16, hi: Math.ceil((HI + 1) / 128) * 16 - 1 };
const BIG = { lo: LO, hi: HI };
export const bounds = (dim = OVERWORLD) => (dim === NETHER ? SMALL : BIG);
export function inWorld(x, z, dim = OVERWORLD) {
  const { lo, hi } = bounds(dim);
  return x >= lo && x <= hi && z >= lo && z <= hi;
}
/** Nearest safe point inside, or undefined when already inside. */
export function backInside(player) {
  const { x, y, z } = player.location, dim = player.dimension.id;
  if (dim !== OVERWORLD && dim !== NETHER) return undefined;
  if (inWorld(Math.floor(x), Math.floor(z), dim)) return undefined;
  const { lo, hi } = bounds(dim), c = (v) => Math.max(lo + 3, Math.min(hi - 2, v));
  return { x: c(x), y, z: c(z) };
}

export const sectorKey = (x, z) => `${Math.floor(x / SECTOR)},${Math.floor(z / SECTOR)}`;

/** The ground of the two towers, `more` blocks wider. */
export const inCourt = (x, z, more = 0) => x >= COURT.x0 - more && x <= COURT.x1 + more && z >= COURT.z0 - more && z <= COURT.z1 + more;

/** The ground for events with its fence, `more` blocks wider. */
export const inEvent = (x, z, more = 0) => Math.max(Math.abs(x - EVENT.x), Math.abs(z - EVENT.z)) <= EVENT.half + more;

/** The nation whose square holds this column, if any. */
export function nationAt(x, z) {
  const gx = Math.round(x / NATION_STEP), gz = Math.round(z / NATION_STEP);
  if (gx < -1 || gx > 1 || gz < -1 || gz > 1) return undefined;
  const n = grid.get(gx * 3 + gz);
  return n && Math.abs(x - n.x) <= NATION_HALF && Math.abs(z - n.z) <= NATION_HALF ? n : undefined;
}

/**
 * What is at this column?
 * kind: void | hub (the lobby, the towers, the ground for events) | arena | open (roads and all ground between
 * the nations) | capital (the 15 x 15 spawn) | fence (with its gate) | nation |
 * sector | wild. Only hub, arena and the land of a nation are protected.
 */
export function zoneAt(x, z, dim = OVERWORLD) {
  if (!inWorld(x, z, dim) && (dim === OVERWORLD || dim === NETHER)) return { kind: "void", key: "void" };
  if (dim !== OVERWORLD) return { kind: "wild", key: dim };
  if (Math.max(Math.abs(x), Math.abs(z)) > NATION_EDGE) {
    if (inEvent(x, z)) return { kind: "hub", key: "event" };
    const s = sectorKey(x, z);
    return { kind: "sector", sector: s, key: s };
  }
  const n = nationAt(x, z);
  if (!n) {
    for (const a of ARENAS) if (a.half ? Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) <= a.half : (x - a.x) ** 2 + (z - a.z) ** 2 <= (a.r + 0.5) ** 2) return { kind: "arena", arena: a, key: a.id };
    const far = Math.max(Math.abs(x), Math.abs(z));
    if (far <= LOBBY_HALF) return { kind: "hub", key: "hub" };
    if (inCourt(x, z)) {
      const t = TOWERS.find((v) => Math.abs(x - v.x) <= TOWER_HALF && Math.abs(z - v.z) <= TOWER_HALF);
      return { kind: "hub", key: t ? t.id : "court", tower: t };
    }
    // the gates stick out of the fence a little
    if (far >= NATION_HALF && far <= NATION_HALF + 60) for (const v of NATIONS) if (Math.max(Math.abs(x - v.door.x), Math.abs(z - v.door.z)) <= 6) return { kind: "fence", nation: v, key: v.id };
    return { kind: "open", key: "open" };
  }
  const d = Math.max(Math.abs(x - n.x), Math.abs(z - n.z));
  if (d <= SPAWN_HALF) return { kind: "capital", nation: n, key: `${n.id}*` };
  return { kind: d >= NATION_HALF - 1 ? "fence" : "nation", nation: n, key: n.id };
}

/**
 * Straight walls near a point, for the glow: the limit of the lobby, the
 * world's edge and the sides of sectors. Returns [{axis, at, dist}] - axis "x" is the plane x = at.
 */
export function wallsNear(x, z, range) {
  const out = [];
  if (Math.max(Math.abs(x), Math.abs(z)) < NATION_EDGE) {
    if (Math.max(Math.abs(x), Math.abs(z)) > LOBBY_HALF + range && !inCourt(x, z, range)) return out;
    for (const axis of ["x", "z"]) for (const at of [-LOBBY_HALF, LOBBY_HALF + 1, ...(axis === "x" ? [COURT.x0, COURT.x1 + 1] : [COURT.z0])]) {
      const dist = Math.abs((axis === "x" ? x : z) - at);
      if (dist <= range) out.push({ axis, at, dist });
    }
    return out;
  }
  for (const axis of ["x", "z"]) {
    const p = axis === "x" ? x : z;
    for (const at of [Math.round(p / SECTOR) * SECTOR, LO, HI + 1]) {
      const dist = Math.abs(p - at);
      if (dist <= range && at >= LO && at <= HI + 1) out.push({ axis, at, dist });
    }
  }
  return out;
}
