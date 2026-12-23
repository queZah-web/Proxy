// The end of the world: every chunk past the edge is emptied down to nothing,
// just before anyone can see it. The bedrock layer goes last, so "is the bottom
// block air?" tells us a chunk is finished without storing anything.
//
// Scripts only reach chunks a few steps from a player, while players see much
// further, so the edge is cleared in tiles that load themselves.
import { world, system, BlockVolume } from "@minecraft/server";
import { VOID_CHUNKS, BORDER_LINES } from "./config.js";
import { HALF, OVERWORLD, NETHER, BORDERS, halfOf, inWorld, zoneAt } from "./geo.js";
import { withArea } from "./blocks.js";
import { groundY, building } from "./sites.js";
import { meta, saveMeta } from "./store.js";

const LIQUID = ["water", "flowing_water", "lava", "flowing_lava", "kelp", "seagrass", "bubble_column"].map((b) => `minecraft:${b}`);
const TILE = 6; // chunks
/** finished tiles @type {Set<string>} */
const done = new Set();
const busy = new Set();
/** tiles players are close to: key -> tile and distance @type {Map<string, {dim:any, tx:number, tz:number, d:number}>} */
const wanted = new Map();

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

/** Is this square completely inside the world? */
const isInside = (x, z, size, h) => x >= -h && x + size <= h && z >= -h && z + size <= h;

/**
 * Empties one chunk, one slab per step. Returns false when it (or its
 * neighbour) is not loaded yet; stopping half way is safe, see above.
 * @returns {Generator<void, boolean, void>}
 */
export function* carve(dim, cx, cz) {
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
    if (lo > min) yield;
  }
  return true;
}

/** Note the outside tiles near a player; the nearest are cleared first. */
export function scanEdge(player) {
  const dim = player.dimension;
  if (dim.id !== OVERWORLD && dim.id !== NETHER) return;
  const h = halfOf(dim.id), { x, z } = player.location, reach = VOID_CHUNKS * 16, size = TILE * 16;
  if (Math.max(Math.abs(x), Math.abs(z)) < h - reach) return;
  for (let tx = Math.floor((x - reach) / size); tx * size <= x + reach; tx++)
    for (let tz = Math.floor((z - reach) / size); tz * size <= z + reach; tz++) {
      if (isInside(tx * size, tz * size, size, h)) continue;
      const key = `${dim.id}|${tx}|${tz}`;
      if (done.has(key) || busy.has(key)) continue;
      const d = Math.hypot((tx + 0.5) * size - x, (tz + 0.5) * size - z);
      wanted.set(key, { dim, tx, tz, d: Math.min(d, wanted.get(key)?.d ?? Infinity) });
    }
}

/** chunks loaded and waiting @type {{gen:Generator<void, boolean, void>, end:(ok:boolean)=>void}[]} */
const ready = [];
let near = 0; // tiles being cleared for a player nearby
/** Called every tick: clears slabs until the time budget is spent. */
export function edgeTick() {
  const start = Date.now(), budget = near ? 9 : 5; // the background job stays out of the way
  for (let slabs = 0; slabs < 6 && ready.length && Date.now() - start < budget; slabs++) {
    const c = ready[0];
    try {
      const r = c.gen.next();
      if (!r.done) continue;
      ready.shift();
      c.end(!!r.value);
    } catch {
      ready.shift();
      c.end(false); // unloaded in the meantime: retried by the next scan
    }
  }
}

/** Load one tile and empty the part of it that is outside the world. */
async function clearTile(dim, tx, tz) {
  const key = `${dim.id}|${tx}|${tz}`, h = halfOf(dim.id);
  if (done.has(key) || busy.has(key)) return;
  busy.add(key);
  wanted.delete(key);
  try {
    const x0 = tx * TILE * 16, z0 = tz * TILE * 16, last = TILE * 16 - 1;
    const pad = h % 16 === 0 ? 1 : 0; // the last inside column is then in the next chunk
    const ok = await withArea(dim, x0 - pad, z0 - pad, x0 + last + pad, z0 + last + pad, () => {
      const jobs = [];
      for (let cx = tx * TILE; cx < (tx + 1) * TILE; cx++)
        for (let cz = tz * TILE; cz < (tz + 1) * TILE; cz++)
          if (!isInside(cx * 16, cz * 16, 16, h)) jobs.push(new Promise((end) => ready.push({ gen: carve(dim, cx, cz), end })));
      return Promise.all(jobs);
    });
    if (ok.every(Boolean)) done.add(key);
  } finally {
    busy.delete(key);
  }
}

/** Every tile of the ring round the overworld. */
export function ringTiles() {
  const size = TILE * 16, a = HALF + VOID_CHUNKS * 16, out = [];
  for (let tx = Math.floor(-a / size); tx * size < a; tx++)
    for (let tz = Math.floor(-a / size); tz * size < a; tz++) if (!isInside(tx * size, tz * size, size, HALF)) out.push([tx, tz]);
  return out;
}

export const carveState = () => Math.min(1, meta.carve / ringTiles().length);

// The ring needs nearly all of the ticking-area capacity, so it waits until
// the cities and the lines between them are finished.
let drawn = false;

/**
 * Two workers: one for tiles near players, one that walks the whole ring in
 * the background once the cities stand. meta.carve is the resume point.
 */
export function startEdge(finished = () => {}) {
  const quietly = (p) => p.catch((e) => console.warn(`[nations] edge: ${e}`));
  system.runInterval(() => {
    while (near < 2 && wanted.size) {
      let best;
      for (const t of wanted.values()) if (!best || t.d < best.d) best = t;
      near++;
      quietly(clearTile(best.dim, best.tx, best.tz)).then(() => near--);
    }
  }, 5);
  (async () => {
    const dim = world.getDimension(OVERWORLD), ring = ringTiles();
    while (meta.carve < ring.length) {
      if (!drawn || building || wanted.size || !meta.autoEdge) {
        await system.waitTicks(40);
        continue;
      }
      await Promise.all(ring.slice(meta.carve, meta.carve + 3).map(([tx, tz]) => quietly(clearTile(dim, tx, tz))));
      meta.carve = Math.min(ring.length, meta.carve + 3);
      saveMeta();
      if (meta.carve === ring.length) finished();
    }
  })();
}

/* ---------- the border line in the ground ---------- */

// Three blocks wide: one nation's colour, a white middle with small lights,
// the other nation's colour. Drawn in pieces of 16 when somebody comes near;
// finished pieces are kept as a bit string (hex) per line.
const PIECE = 16;
const seen = BORDERS.map(() => /** @type {Set<number>|undefined} */ (undefined));
const count = (b) => Math.ceil((b.to - b.from) / PIECE);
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
function saveLine(i) {
  const s = builtSet(i);
  let hex = "";
  for (let k = 0; k * 4 <= count(BORDERS[i]); k++) {
    let v = 0;
    for (let b = 0; b < 4; b++) if (s.has(k * 4 + b)) v |= 1 << b;
    hex += v.toString(16);
  }
  meta.pillars[i] = hex;
  saveMeta();
}

const GROUND = /^minecraft:(water|flowing_water|lava|flowing_lava|bedrock|air)$/;
/** On water only a floating light every 8 blocks, so boats can pass. */
function buoy(dim, x, y, z) {
  let b = dim.getBlock({ x, y: y + 1, z }), top;
  for (let i = 0; b && i < 60 && /water|seagrass|kelp/.test(b.typeId); i++) {
    top = b;
    b = b.above();
  }
  if (top && b?.isAir) top.setType("minecraft:sea_lantern");
}

/** Draws one piece; false when part of it is not loaded. */
function drawPiece(dim, b, k) {
  const cols = [];
  for (let t = b.from + k * PIECE; t < Math.min(b.to, b.from + (k + 1) * PIECE); t++) {
    const [x, z] = b.at(t);
    for (const d of [-1, 0, 1]) cols.push([x + d * b.sx, z + d * b.sz, d, t]);
  }
  if (cols.some(([x, z]) => inWorld(x, z) && !dim.isChunkLoaded({ x, y: 0, z }))) return false;
  for (const [x, z, d, t] of cols) {
    if (!inWorld(x, z)) continue;
    const y = groundY(dim, x, z);
    if (y === undefined) continue;
    const at = { x, y, z }, above = dim.getBlock({ x, y: y + 1, z });
    if (!above || GROUND.test(dim.getBlock(at).typeId) || /water|lava/.test(above.typeId)) {
      if (d === 0 && t % 8 === 0) buoy(dim, x, y, z);
      continue;
    }
    const zone = zoneAt(x + d * 2 * b.sx, z + d * 2 * b.sz), n = zone.nation;
    dim.setBlockType(at, `minecraft:${d === 0 ? (t % 8 === 0 ? "sea_lantern" : "smooth_quartz") : (n?.color[0] ?? "light_gray_concrete")}`);
    if (!above.isAir && !/leaves|log|wood|bamboo/.test(above.typeId)) above.setType("minecraft:air");
  }
  return true;
}

/** Up to three missing pieces round a player. */
export function linesNear(player) {
  if (!BORDER_LINES || player.dimension.id !== OVERWORLD || building) return;
  const { x, z } = player.location;
  let left = 3;
  for (let i = 0; i < BORDERS.length && left; i++) {
    const b = BORDERS[i], [ox, oz] = b.at(b.from), [ex, ez] = b.at(b.to);
    // nearest point of the line to the player
    const L = (ex - ox) ** 2 + (ez - oz) ** 2, q = Math.max(0, Math.min(1, ((x - ox) * (ex - ox) + (z - oz) * (ez - oz)) / L));
    if (Math.hypot(ox + q * (ex - ox) - x, oz + q * (ez - oz) - z) > 60) continue;
    const mid = Math.floor((q * (b.to - b.from)) / PIECE), s = builtSet(i);
    for (const k of [mid, mid - 1, mid + 1, mid - 2, mid + 2, mid - 3, mid + 3]) {
      if (k < 0 || k >= count(b) || s.has(k) || !left) continue;
      if (!drawPiece(player.dimension, b, k)) continue;
      s.add(k);
      saveLine(i);
      left--;
    }
  }
}

/** The lines between the capitals are drawn together with the cities. */
export async function buildNearLines() {
  try {
    if (BORDER_LINES) await nearLines();
  } finally {
    drawn = true;
  }
}

async function nearLines() {
  const dim = world.getDimension(OVERWORLD);
  for (let i = 0; i < BORDERS.length; i++) {
    const b = BORDERS[i];
    if (b.from < 0) continue; // the outer square comes later
    for (let k = 0; k < 26; k += 2) {
      const s = builtSet(i);
      if (s.has(k) && s.has(k + 1)) continue;
      const p = b.at(b.from + k * PIECE), q = b.at(b.from + (k + 2) * PIECE);
      try {
        await system.waitTicks(4);
        await withArea(dim, Math.min(p[0], q[0]) - 2, Math.min(p[1], q[1]) - 2, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2, async () => {
          for (const j of [k, k + 1]) if (!s.has(j) && drawPiece(dim, b, j)) s.add(j);
        });
        saveLine(i);
      } catch (e) {
        console.warn(`[nations] border: ${e}`);
      }
    }
  }
}

/** Nearest safe point inside, or undefined when already inside. */
export function backInside(player) {
  const { x, y, z } = player.location, h = halfOf(player.dimension.id);
  if (inWorld(x, z, player.dimension.id)) return undefined;
  const c = (v) => Math.max(-h + 3, Math.min(h - 4, v));
  return { x: c(x), y, z: c(z) };
}

