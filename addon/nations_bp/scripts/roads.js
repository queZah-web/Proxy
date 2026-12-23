// The twelve roads from the neutral city to the capitals. A road follows the
// ground gently (half-block steps), cuts through hills and bridges valleys.
import { world, system } from "@minecraft/server";
import { CAPITAL_DIST } from "./config.js";
import { outward, OVERWORLD } from "./geo.js";
import { Plan, execute, withArea } from "./blocks.js";
import { HUB, GATE } from "./hub.js";
import { R } from "./nations.js";
import { groundY } from "./sites.js";
import { noise } from "./arch.js";

const START = HUB + 5, END = CAPITAL_DIST - R - 5, LEN = END - START, SLOPE = 1 / 3;
const SOFT = ["air", "water", "flowing_water", "lava", "flowing_lava", "seagrass", "kelp", "short_grass", "tall_grass", "fern", "large_fern", "snow_layer", "vine"].map((b) => `minecraft:${b}`);

/** Sideways position of the middle of the road at distance t from the centre. */
const across = (n, t) => {
  const a = n.slot * GATE, b = (n.slot * CAPITAL_DIST * 2) / 3;
  return Math.round(a + ((b - a) * Math.max(0, Math.min(LEN, t - START))) / LEN);
};

/** Heights every block along the road: smooth, never steeper than SLOPE. */
export function profile(terrain, y0, y1) {
  const n = terrain.length, W = 14;
  const h = terrain.map((_, i) => {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) (s += terrain[j]), c++;
    return s / c;
  });
  for (let i = 1; i < n; i++) h[i] = Math.min(h[i], h[i - 1] + SLOPE);
  for (let i = n - 2; i >= 0; i--) h[i] = Math.min(h[i], h[i + 1] + SLOPE);
  const clamp = (v, y, d) => Math.max(y - SLOPE * d, Math.min(y + SLOPE * d, v));
  return h.map((v, i) => Math.round(clamp(clamp(v, y0, i), y1, n - 1 - i) * 2) / 2);
}

export async function buildRoad(n, y0, y1) {
  const dim = world.getDimension(OVERWORLD), at = (t, m) => outward(n.side, t, m);
  /** @type {number[]} */
  const terrain = [];
  for (let from = START; from <= END; from += 64) {
    await system.waitTicks(4); // let the last area go first
    const to = Math.min(END, from + 63), a = at(from, across(n, from)), b = at(to, across(n, to));
    await withArea(dim, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), async () => {
      for (let t = from; t <= to; t++) {
        const [x, z] = at(t, across(n, t));
        terrain.push(Math.max(64, groundY(dim, x, z) ?? 64));
      }
    });
  }
  await execute(roadPlan(n, terrain, profile(terrain, y0, y1)));
}

export function roadPlan(n, terrain, h) {
  const p = new Plan(0, 0, 0), [main, accent] = n.color;
  const put = (t, m0, m1, ya, yb, block, only) => {
    const a = outward(n.side, t, m0), b = outward(n.side, t, m1);
    p.box(a[0], ya, a[1], b[0], yb, b[1], block, only);
  };
  // earth first, so neighbouring rows never bury each other
  h.forEach((v, i) => {
    const t = START + i, c = across(n, t), y = Math.floor(v);
    for (let d = 0; d <= 5; d++) put(t, c - 6 - d, c + 6 + d, y + 1 + d, y + 24, "air");
    if (terrain[i] >= y - 5) {
      put(t, c - 6, c + 6, y - 7, y - 1, "dirt", SOFT);
      put(t, c - 7, c - 7, y - 7, y - 1, "grass_block", SOFT);
      put(t, c + 7, c + 7, y - 7, y - 1, "grass_block", SOFT);
    }
  });
  h.forEach((v, i) => {
    const t = START + i, c = across(n, t), y = Math.floor(v), half = v !== y, bridge = terrain[i] < y - 5;
    put(t, c - 6, c + 6, y, y, bridge ? "stone_bricks" : "grass_block");
    put(t, c - 5, c + 5, y - 1, y - 1, "stone_bricks");
    put(t, c - 5, c + 5, y, y, "polished_blackstone");
    put(t, c - 4, c + 4, y, y, "polished_andesite");
    put(t, c - 2, c + 2, y, y, "polished_diorite");
    for (let m = -4; m <= 4; m++) if (noise(t, 21, m + n.x) < 0.15) put(t, c + m, c + m, y, y, "stone_bricks");
    put(t, c, c, y, y, i % 6 === 3 ? "sea_lantern" : i % 6 < 3 ? main : accent);
    if (half) {
      put(t, c - 5, c + 5, y + 1, y + 1, "polished_andesite_slab");
      put(t, c, c, y + 1, y + 1, "smooth_quartz_slab");
    }
    if (bridge) {
      for (const s of [-6, 6]) put(t, c + s, c + s, y + 1, y + 1, "stone_brick_wall");
      put(t, c - 5, c + 5, y - 2, y - 2, "stone_brick_slab^");
      if (i % 14 < 2) for (const s of [-5, 4]) put(t, c + s, c + s + 1, Math.max(terrain[i] - 24, 40), y - 2, "stone_bricks", SOFT);
    }
    if (i % 14 === 7) for (const s of [-6, 6]) {
      put(t, c + s, c + s, y + 1, y + 1, "polished_blackstone");
      put(t, c + s, c + s, y + 2, y + 4, "polished_blackstone_wall");
      put(t, c + s, c + s, y + 5, y + 5, "sea_lantern");
      put(t, c + s, c + s, y + 6, y + 6, "polished_blackstone_slab");
    }
  });
  return p;
}
