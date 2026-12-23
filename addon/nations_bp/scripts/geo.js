// Territory maths. Pure functions: called for every block a player touches.
import { WORLD_SIZE, HUB_RADIUS, CAPITAL_RADIUS, CAPITAL_DIST, NATION_EDGE, SECTOR, ARENAS, NATIONS } from "./config.js";

export const HALF = WORLD_SIZE / 2;
export const OVERWORLD = "minecraft:overworld";
export const NETHER = "minecraft:nether";

export const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
const TURN = { n: 0, e: 1, s: 2, w: 3 };
/** Major (away from the city) and minor axis of a side -> world x, z. */
export const outward = (side, major, minor) => (side === "n" ? [minor, -major] : side === "s" ? [minor, major] : side === "w" ? [-major, minor] : [major, minor]);
const slices = { n: [], e: [], s: [], w: [] };
for (const n of NATIONS) {
  [n.x, n.z] = outward(n.side, CAPITAL_DIST, Math.round((n.slot * CAPITAL_DIST * 2) / 3));
  n.turn = TURN[n.side]; // quarter turns that make its gate face the city
  slices[n.side][n.slot + 1] = n;
}

/** Inclusive block bounds are [-half, half - 1]. The Nether is 8x smaller. */
export const halfOf = (dim) => (dim === NETHER ? Math.floor(HALF / 8) : HALF);
export function inWorld(x, z, dim = OVERWORLD) {
  const h = halfOf(dim);
  return x >= -h && x < h && z >= -h && z < h;
}

export const sectorKey = (x, z) => `${Math.floor(x / SECTOR)},${Math.floor(z / SECTOR)}`;

/** The slice a column lies in. */
export function nationAt(x, z) {
  const cx = x + 0.5, cz = z + 0.5, ax = Math.abs(cx), az = Math.abs(cz);
  const ns = az >= ax, minor = ns ? cx : cz, major = ns ? az : ax;
  return slices[ns ? (cz < 0 ? "n" : "s") : cx < 0 ? "w" : "e"][minor * 3 < -major ? 0 : minor * 3 > major ? 2 : 1];
}

/**
 * What is at this column?
 * kind: void | hub | arena | capital | nation | sector | wild
 */
export function zoneAt(x, z, dim = OVERWORLD) {
  if (!inWorld(x, z, dim)) return { kind: "void", key: "void" };
  if (dim !== OVERWORLD) return { kind: "wild", key: dim };
  const far = Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5));
  if (far <= HUB_RADIUS) {
    for (const a of ARENAS) if ((x - a.x) ** 2 + (z - a.z) ** 2 <= (a.r + 0.5) ** 2) return { kind: "arena", arena: a, key: a.id };
    return { kind: "hub", key: "hub" };
  }
  if (far > NATION_EDGE) {
    const s = sectorKey(x, z);
    return { kind: "sector", sector: s, key: s };
  }
  const n = nationAt(x, z);
  const cap = Math.abs(x - n.x) <= CAPITAL_RADIUS && Math.abs(z - n.z) <= CAPITAL_RADIUS;
  return { kind: cap ? "capital" : "nation", nation: n, key: n.id + (cap ? "*" : "") };
}

/**
 * Border lines: 12 rays between the slices, then the square round all nations.
 * A line is walked along its longer axis t; at(t) gives the middle column and
 * (sx, sz) is the step to its left and right neighbour.
 */
export const BORDERS = [];
for (const side of ["n", "e", "s", "w"]) {
  const ns = side === "n" || side === "s";
  // the diagonals belong to n and s, one each way
  for (const k of ns ? [-1, -1 / 3, 1 / 3, 1] : [-1 / 3, 1 / 3])
    BORDERS.push({ from: HUB_RADIUS + 1, to: NATION_EDGE, at: (t) => outward(side, t, Math.round(t * k)), sx: ns ? 1 : 0, sz: ns ? 0 : 1 });
  BORDERS.push({ from: -NATION_EDGE, to: NATION_EDGE, at: (t) => outward(side, NATION_EDGE, t), sx: ns ? 0 : 1, sz: ns ? 1 : 0 });
}

/**
 * Straight walls near a point, for the glow: the world's edge and the sides of
 * sectors. Returns [{axis, at, dist}] - axis "x" is the plane x = at.
 */
export function wallsNear(x, z, range) {
  const out = [];
  if (Math.max(Math.abs(x), Math.abs(z)) < NATION_EDGE + range) return out;
  for (const axis of ["x", "z"]) {
    const p = axis === "x" ? x : z, line = Math.round(p / SECTOR) * SECTOR, dist = Math.abs(p - line);
    if (dist <= range && Math.abs(line) <= HALF) out.push({ axis, at: line, dist });
  }
  return out;
}
