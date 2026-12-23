// Reading and reshaping the natural ground, column by column.
import { world } from "@minecraft/server";
import { OVERWORLD } from "./geo.js";
import { openArea } from "./blocks.js";
import { noise } from "./arch.js";

export const SOFT = ["air", "water", "flowing_water", "lava", "flowing_lava", "seagrass", "kelp", "short_grass", "tall_grass", "fern", "large_fern", "snow_layer", "bubble_column", "vine"].map((b) => `minecraft:${b}`);
const PLANTS = /:air$|leaves|log|wood|vine|grass$|fern|flower|bamboo|snow_layer|mushroom|water|seagrass|kelp|sapling|cactus|petals|poppy|dandelion|tulip|daisy|bluet|cornflower|allium|bush|litter|bee_nest|cocoa|lily|reeds|orchid|lilac|peony|pumpkin|melon|carpet|roots$/;
export const SEA = 62;
const FLOWERS = ["poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy"];

export const key = (x, z) => (x + 6000) * 12001 + z + 6000;

/** getTopmostBlock looks through leaves, so whatever grows on a column is assumed to be this high. */
const TREES = 34;
/** Kinds of ground worth keeping when a column is raised or lowered. */
const SKIN = /^minecraft:(sand|red_sand|podzol|mycelium|snow|coarse_dirt)$/;
/** Top block of the ground, ignoring trees and water. */
export function groundAt(dim, x, z) {
  let b = dim.getTopmostBlock({ x, z });
  while (b && b.typeId !== "minecraft:grass_block" && PLANTS.test(b.typeId)) b = b.below();
  return b;
}
export const groundY = (dim, x, z) => groundAt(dim, x, z)?.y;

/**
 * Ground of many columns. Returns Map key -> [ground, highest block, kind of ground].
 * @param {Iterable<[number, number]>} cols
 */
export async function survey(cols) {
  const dim = world.getDimension(OVERWORLD), out = new Map(), T = 64;
  /** @type {Map<string, number[][]>} */
  const tiles = new Map();
  for (const c of cols) {
    const k = `${Math.floor(c[0] / T)},${Math.floor(c[1] / T)}`, l = tiles.get(k);
    if (l) l.push(c);
    else tiles.set(k, [c]);
  }
  const todo = [...tiles.values()];
  const worker = async () => {
    for (let l = todo.shift(); l; l = todo.shift()) {
      const xs = l.map((c) => c[0]), zs = l.map((c) => c[1]);
      const close = await openArea(dim, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
      try {
        for (const [x, z] of l) {
          const b = groundAt(dim, x, z), g = b?.y ?? SEA - 10;
          out.set(key(x, z), [g, g + TREES, b && SKIN.test(b.typeId) ? b.typeId.slice(10) : "grass_block"]);
        }
      } finally {
        close();
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker()]);
  return out;
}

/** Like Plan.box for one column, but grows the neighbour's box when it is the same: far fewer steps to keep. */
function column(p, x, y0, y1, z, t) {
  const n = p.ops.length;
  p.box(x, y0, z, x, y1, z, t);
  const o = p.ops[n];
  for (let i = n - 1; i >= Math.max(0, n - 5); i--) {
    const q = p.ops[i];
    if (q.t !== o.t || q.only || q.a[0] !== o.a[0] || q.b[0] !== o.a[0] || q.a[1] !== o.a[1] || q.b[1] !== o.b[1] || q.b[2] !== o.a[2] - 1) continue;
    q.b[2]++;
    p.ops.pop();
    return;
  }
}
/** Make the ground of one column end at y; the map is kept up to date. */
export function regrade(p, map, x, z, y, top = "", clear = 0) {
  const k = key(x, z), [g, high, skin = "grass_block"] = map.get(k) ?? [y, y];
  const from = Math.max(y, SEA) + 1, to = Math.max(high, y + clear);
  if (to >= from) column(p, x, from, to, z, "air");
  if (y > g) column(p, x, g, y - 1, z, "dirt"); // from the old top, so the range is never upside down
  else column(p, x, y - 2, y - 1, z, "dirt");
  column(p, x, y, y, z, top || (y < SEA ? "sand" : skin));
  if (g >= SEA && y < SEA) column(p, x, y + 1, SEA, z, "water");
  map.set(k, [y, y, skin]);
}

export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Square ring r0 < d <= r1 round cx, cz, easing from height y to the natural ground. */
export function* ring(cx, cz, r0, r1) {
  for (let x = cx - r1; x <= cx + r1; x++) for (let z = cz - r1; z <= cz + r1; z++) if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > r0) yield /** @type {[number, number]} */ ([x, z]);
}
export function ease(p, map, cx, cz, r0, r1, y, only = (_x, _z) => true) {
  for (const [x, z] of ring(cx, cz, r0, r1)) {
    if (!only(x, z)) continue;
    // rounded corners
    const dx = Math.max(0, Math.abs(x - cx) - r0), dz = Math.max(0, Math.abs(z - cz) - r0), d = Math.hypot(dx, dz) / (r1 - r0);
    if (d >= 1) continue;
    const g = map.get(key(x, z))?.[0] ?? y;
    const to = Math.round(y + (g - y) * smooth(d)), v = noise(x, 95, z);
    regrade(p, map, x, z, to);
    if (v < 0.1 && to > SEA && map.get(key(x, z))[2] === "grass_block") p.set(x, to + 1, z, v < 0.075 ? "short_grass" : FLOWERS[Math.floor(noise(x, 96, z) * FLOWERS.length)]);
  }
}
