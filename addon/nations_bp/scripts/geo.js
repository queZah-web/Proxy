// Territory maths. Pure functions: called for every block a player touches.
import { WORLD_SIZE, HUB_RADIUS, CAPITAL_RADIUS, SECTOR, NATIONS } from "./config.js";

export const HALF = WORLD_SIZE / 2;
export const CELL = WORLD_SIZE / 4;
export const OVERWORLD = "minecraft:overworld";
export const NETHER = "minecraft:nether";

export const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
const grid = [];
for (const n of NATIONS) {
  grid[n.row * 4 + n.col] = n;
  n.x = Math.round((n.col - 1.5) * CELL);
  n.z = Math.round((n.row - 1.5) * CELL);
}

/** Inclusive block bounds are [-half, half - 1]. The Nether is 8x smaller. */
export const halfOf = (dim) => (dim === NETHER ? Math.floor(HALF / 8) : HALF);
export function inWorld(x, z, dim = OVERWORLD) {
  const h = halfOf(dim);
  return x >= -h && x < h && z >= -h && z < h;
}

export const sectorKey = (x, z) => `${Math.floor(x / SECTOR)},${Math.floor(z / SECTOR)}`;

/**
 * What is at this column?
 * kind: void | hub | capital | nation | sector | wild
 */
export function zoneAt(x, z, dim = OVERWORLD) {
  if (!inWorld(x, z, dim)) return { kind: "void", key: "void" };
  if (dim !== OVERWORLD) return { kind: "wild", key: dim };
  const n = grid[Math.floor((z + HALF) / CELL) * 4 + Math.floor((x + HALF) / CELL)];
  if (n) {
    const cap = Math.abs(x - n.x) <= CAPITAL_RADIUS && Math.abs(z - n.z) <= CAPITAL_RADIUS;
    return { kind: cap ? "capital" : "nation", nation: n, key: n.id + (cap ? "*" : "") };
  }
  if (x >= -HUB_RADIUS && x < HUB_RADIUS && z >= -HUB_RADIUS && z < HUB_RADIUS) return { kind: "hub", key: "hub" };
  const s = sectorKey(x, z);
  return { kind: "sector", sector: s, key: s };
}

/** Nation borders: every grid line piece with different owners on each side. */
export const BORDERS = [];
const at = (c, r) => (c < 0 || r < 0 || c > 3 || r > 3 ? undefined : (grid[r * 4 + c] ?? null));
for (let i = 1; i < 4; i++)
  for (let j = 0; j < 4; j++) {
    const line = -HALF + i * CELL, from = -HALF + j * CELL;
    const w = at(i - 1, j), e = at(i, j), n = at(j, i - 1), s = at(j, i);
    if (w || e) BORDERS.push({ axis: "x", at: line, from, to: from + CELL, a: w, b: e });
    if (n || s) BORDERS.push({ axis: "z", at: line, from, to: from + CELL, a: n, b: s });
  }

/**
 * Walls near a point, for the glowing border: lines where the zone changes.
 * Returns [{axis, at, dist}] - axis "x" is the plane x = at.
 */
export function wallsNear(x, z, range) {
  const out = [];
  const test = (axis, line) => {
    const p = axis === "x" ? x : z;
    const dist = Math.abs(p - line);
    if (dist <= range && Math.abs(line) <= HALF) out.push({ axis, at: line, dist });
  };
  for (const axis of ["x", "z"]) {
    const p = axis === "x" ? x : z;
    test(axis, Math.round(p / CELL) * CELL);
    const s = Math.round(p / SECTOR) * SECTOR;
    if (s % CELL !== 0) test(axis, s);
  }
  return out;
}
