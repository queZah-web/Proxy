// The end of the world: every chunk past the edge is emptied down to nothing,
// just before anyone can see it. The bedrock layer goes last, so "is the bottom
// block air?" tells us a chunk is finished without storing anything.
import { world, system, BlockVolume } from "@minecraft/server";
import { VOID_CHUNKS, BORDER_PILLARS, PILLAR_STEP } from "./config.js";
import { HALF, CELL, OVERWORLD, NETHER, BORDERS, halfOf, inWorld } from "./geo.js";
import { withArea, job } from "./blocks.js";
import { groundY, building } from "./sites.js";
import { meta, saveMeta } from "./store.js";

const LIQUID = ["water", "flowing_water", "lava", "flowing_lava", "kelp", "seagrass", "bubble_column"].map((b) => `minecraft:${b}`);
const done = new Set();
/** @type {{dim:any, cx:number, cz:number, key:string}[]} */
const queue = [];
const queued = new Set();

/** Parts of a chunk that lie outside [-h, h-1], as [x0,z0,x1,z1]. */
export function outsideParts(cx, cz, h) {
  const x0 = cx * 16, z0 = cz * 16, x1 = x0 + 15, z1 = z0 + 15, out = [];
  if (x0 < -h) out.push([x0, z0, Math.min(x1, -h - 1), z1]);
  if (x1 >= h) out.push([Math.max(x0, h), z0, x1, z1]);
  const ix0 = Math.max(x0, -h), ix1 = Math.min(x1, h - 1);
  if (ix0 <= ix1) {
    if (z0 < -h) out.push([ix0, z0, ix1, Math.min(z1, -h - 1)]);
    if (z1 >= h) out.push([ix0, Math.max(z0, h), ix1, z1]);
  }
  return out;
}

const isChunkInside = (cx, cz, h) => cx * 16 >= -h && cx * 16 + 15 < h && cz * 16 >= -h && cz * 16 + 15 < h;

/** Empties one chunk. False when it (or its neighbour) is not loaded yet. */
export function carve(dim, cx, cz) {
  const h = halfOf(dim.id), parts = outsideParts(cx, cz, h);
  if (!parts.length) return true;
  const { min } = dim.heightRange, max = dim.heightRange.max - 1;
  const [px, pz] = parts[0];
  const bottom = dim.getBlock({ x: px, y: min, z: pz });
  if (!bottom) return false;
  if (bottom.isAir) return true;
  // hold back oceans at the last column with invisible barriers
  const x0 = cx * 16, z0 = cz * 16;
  const clampv = (v) => Math.max(-h, Math.min(h - 1, v));
  for (const [ax, az, bx, bz] of [
    [-h, z0, -h, z0 + 15], [h - 1, z0, h - 1, z0 + 15], [x0, -h, x0 + 15, -h], [x0, h - 1, x0 + 15, h - 1],
  ]) {
    const nearX = ax === bx, line = nearX ? ax : az, c0 = nearX ? x0 : z0;
    if (line < c0 - 1 || line > c0 + 16) continue;
    const sx0 = nearX ? ax : clampv(ax), sx1 = nearX ? bx : clampv(bx);
    const sz0 = nearX ? clampv(az) : az, sz1 = nearX ? clampv(bz) : bz;
    if (nearX ? !(z0 <= h - 1 && z0 + 15 >= -h) : !(x0 <= h - 1 && x0 + 15 >= -h)) continue;
    dim.fillBlocks(new BlockVolume({ x: sx0, y: min, z: sz0 }, { x: sx1, y: max, z: sz1 }), "minecraft:barrier", { blockFilter: { includeTypes: LIQUID } });
  }
  for (let y = max; y >= min; y -= 128) {
    const lo = Math.max(min, y - 127);
    for (const [ax, az, bx, bz] of parts.slice().reverse())
      dim.fillBlocks(new BlockVolume({ x: ax, y: lo, z: az }, { x: bx, y, z: bz }), "minecraft:air");
  }
  return true;
}

/** Queue the outside chunks near a player, nearest first. */
export function scanEdge(player) {
  const dim = player.dimension;
  if (dim.id !== OVERWORLD && dim.id !== NETHER) return;
  const h = halfOf(dim.id), { x, z } = player.location;
  if (Math.max(Math.abs(x), Math.abs(z)) < h - VOID_CHUNKS * 16 || queue.length > 1500) return;
  const pcx = Math.floor(x / 16), pcz = Math.floor(z / 16), found = [];
  for (let dx = -VOID_CHUNKS; dx <= VOID_CHUNKS; dx++)
    for (let dz = -VOID_CHUNKS; dz <= VOID_CHUNKS; dz++) {
      const cx = pcx + dx, cz = pcz + dz;
      if (isChunkInside(cx, cz, h)) continue;
      const key = `${dim.id}|${cx}|${cz}`;
      if (done.has(key) || queued.has(key)) continue;
      found.push({ dim, cx, cz, key, d: dx * dx + dz * dz });
    }
  found.sort((a, b) => a.d - b.d);
  for (const f of found) {
    queue.push(f);
    queued.add(f.key);
  }
}

/** At most one chunk per call; keeps pace with a sprinting player without lag spikes. */
export function edgeTick() {
  for (let n = 0; n < 12 && queue.length; n++) {
    const c = queue.shift();
    queued.delete(c.key);
    let ok = false;
    try {
      ok = c.dim.isChunkLoaded({ x: c.cx * 16, y: 0, z: c.cz * 16 }) && carve(c.dim, c.cx, c.cz);
    } catch {
      ok = false; // unloaded in the meantime: a later scan queues it again
    }
    if (ok) {
      if (done.size > 60000) done.clear();
      done.add(c.key);
      return;
    }
  }
}

/** Slices of the ring for the optional "prepare the whole edge" job. */
export function ringSlices() {
  const out = [], W = VOID_CHUNKS * 16, STEP = 48, a = HALF + W;
  for (let v = -a; v < a; v += STEP) {
    const e = Math.min(a, v + STEP) - 1;
    out.push([v, -a, e, -HALF - 1], [v, HALF, e, a - 1]);
    if (e >= -HALF && v < HALF) {
      const s = Math.max(v, -HALF), t = Math.min(e, HALF - 1);
      out.push([-a, s, -HALF - 1, t], [HALF, s, a - 1, t]);
    }
  }
  return out;
}

let carving = false;
export const carveState = () => (meta.carve < 0 ? 0 : Math.min(1, meta.carve / ringSlices().length));
/** Resumable: meta.carve is the next slice, saved as it goes. */
export async function carveAll(report = (_f) => {}) {
  if (carving) return;
  carving = true;
  const dim = world.getDimension(OVERWORLD), slices = ringSlices();
  if (meta.carve < 0) meta.carve = 0;
  try {
    while (meta.carve < slices.length) {
      while (building) await system.waitTicks(100);
      const [x0, z0, x1, z1] = slices[meta.carve];
      await withArea(dim, x0 - 1, z0 - 1, x1 + 1, z1 + 1, () =>
        job(
          (function* () {
            for (let cx = Math.floor(x0 / 16); cx * 16 <= x1; cx++)
              for (let cz = Math.floor(z0 / 16); cz * 16 <= z1; cz++) {
                carve(dim, cx, cz);
                yield;
              }
          })(),
        ),
      );
      meta.carve++;
      saveMeta();
      if (meta.carve % 40 === 0) report(meta.carve / slices.length);
    }
  } finally {
    carving = false;
  }
}

/* ---------- coloured posts along nation borders ---------- */

const slotsOf = Math.floor(CELL / PILLAR_STEP);
const seen = BORDERS.map(() => /** @type {Set<number>|undefined} */ (undefined));
// built posts are kept as a bit string (hex) per border
function builtSet(i) {
  if (!seen[i]) {
    const s = new Set(), hex = meta.pillars[i] ?? "";
    for (let k = 0; k < hex.length; k++) {
      const v = parseInt(hex[k], 16);
      for (let b = 0; b < 4; b++) if (v & (1 << b)) s.add(k * 4 + b);
    }
    seen[i] = s;
  }
  return seen[i];
}
function savePillars(i) {
  const s = builtSet(i);
  let hex = "";
  for (let k = 0; k * 4 <= slotsOf; k++) {
    let v = 0;
    for (let b = 0; b < 4; b++) if (s.has(k * 4 + b)) v |= 1 << b;
    hex += v.toString(16);
  }
  meta.pillars[i] = hex;
  saveMeta();
}

export function pillarsNear(player) {
  if (!BORDER_PILLARS || player.dimension.id !== OVERWORLD) return;
  const { x, z } = player.location, dim = player.dimension;
  BORDERS.forEach((b, i) => {
    const across = b.axis === "x" ? x : z, along = b.axis === "x" ? z : x;
    if (Math.abs(across - b.at) > 48 || along < b.from - 48 || along > b.to + 48) return;
    const s = builtSet(i);
    for (let k = Math.max(0, Math.floor((along - 48 - b.from) / PILLAR_STEP)); k < slotsOf; k++) {
      const v = b.from + k * PILLAR_STEP + PILLAR_STEP / 2;
      if (v > along + 48) break;
      if (s.has(k)) continue;
      try {
        if (post(dim, b, v)) {
          s.add(k);
          savePillars(i);
        }
      } catch {
        // chunk not ready: next pass
      }
    }
  });
}

function post(dim, b, v) {
  const spots = [[-1, b.a], [0, b.b]].map(([d, n]) => ({ n, x: b.axis === "x" ? b.at + d : v, z: b.axis === "x" ? v : b.at + d }));
  if (spots.some((s) => !inWorld(s.x, s.z) || !dim.isChunkLoaded({ x: s.x, y: 0, z: s.z }))) return false;
  // same height on both sides, standing on water where there is no land
  let y = -Infinity;
  for (const s of spots) y = Math.max(y, groundY(dim, s.x, s.z) ?? 62);
  y = Math.max(y, 62);
  if (y + 8 >= dim.heightRange.max) return true;
  for (const s of spots) {
    const [c0, c1] = s.n ? s.n.color : ["light_gray_concrete", "white_concrete"];
    const put = (dy, t) => dim.setBlockType({ x: s.x, y: y + dy, z: s.z }, `minecraft:${t}`);
    put(1, "polished_andesite");
    put(2, c0); put(3, c1); put(4, c0);
    put(5, "sea_lantern");
  }
  return true;
}

/** Nearest safe point inside, or undefined when already inside. */
export function backInside(player) {
  const { x, y, z } = player.location, h = halfOf(player.dimension.id);
  if (inWorld(x, z, player.dimension.id)) return undefined;
  const c = (v) => Math.max(-h + 3, Math.min(h - 4, v));
  return { x: c(x), y, z: c(z) };
}

