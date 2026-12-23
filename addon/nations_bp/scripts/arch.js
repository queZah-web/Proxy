// Building kit: roofs, houses, walls, trees, lamps. Everything is drawn in
// local coordinates (door / front towards +z) and turned by the plan.
import { spec } from "./spec.js";

/** Repeatable noise in [0,1). */
export const noise = (x, y, z = 0) => {
  let h = Math.imul(x * 73 + 11, 374761393) ^ Math.imul(y * 31 + 7, 668265263) ^ Math.imul(z * 17 + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const kit = (stairs, slab, block) => ({ st: stairs, sl: slab, bl: block });
export const TILE = {
  slate: kit("deepslate_tile_stairs", "deepslate_tile_slab", "deepslate_tiles"),
  gold: kit("waxed_cut_copper_stairs", "waxed_cut_copper_slab", "waxed_cut_copper"),
  jade: kit("waxed_oxidized_cut_copper_stairs", "waxed_oxidized_cut_copper_slab", "waxed_oxidized_cut_copper"),
  prism: kit("dark_prismarine_stairs", "dark_prismarine_slab", "dark_prismarine"),
  brick: kit("brick_stairs", "brick_slab", "brick_block"),
  granite: kit("granite_stairs", "granite_slab", "granite"),
  mud: kit("mud_brick_stairs", "mud_brick_slab", "mud_bricks"),
  spruce: kit("spruce_stairs", "spruce_slab", "spruce_planks"),
  dark: kit("dark_oak_stairs", "dark_oak_slab", "dark_oak_planks"),
  quartz: kit("smooth_quartz_stairs", "smooth_quartz_slab", "smooth_quartz"),
  sand: kit("smooth_sandstone_stairs", "smooth_sandstone_slab", "smooth_sandstone"),
  stone: kit("stone_brick_stairs", "stone_brick_slab", "stone_bricks"),
  calcite: kit("polished_calcite_stairs", "polished_calcite_slab", "polished_calcite"),
  black: kit("polished_blackstone_brick_stairs", "polished_blackstone_brick_slab", "polished_blackstone_bricks"),
  crimson: kit("mangrove_stairs", "mangrove_slab", "mangrove_planks"),
  wine: kit("red_nether_brick_stairs", "red_nether_brick_slab", "red_nether_brick"),
  andesite: kit("andesite_stairs", "andesite_slab", "andesite"),
  red: kit("red_concrete_stairs", "red_concrete_slab", "red_concrete"),
  green: kit("green_concrete_stairs", "green_concrete_slab", "green_concrete"),
  blue: kit("blue_concrete_stairs", "blue_concrete_slab", "blue_concrete"),
};

/** One rectangle of stairs climbing inwards. */
export function stairRing(p, x0, z0, x1, z1, y, st, up = "") {
  p.box(x0, y, z0, x1, y, z0, `${st}@s${up}`).box(x0, y, z1, x1, y, z1, `${st}@n${up}`);
  if (z1 - z0 > 1) p.box(x0, y, z0 + 1, x0, y, z1 - 1, `${st}@e${up}`).box(x1, y, z0 + 1, x1, y, z1 - 1, `${st}@w${up}`);
  return p;
}
const ring = (p, x0, z0, x1, z1, y, t) => p.walls(x0, y, z0, x1, y, z1, t);

/**
 * Sweeping East Asian eaves: shallow at the edge, steeper inside, raised tips.
 * Covers `depth` rows inwards from the rectangle; returns the next free height.
 */
export function eaves(p, x0, z0, x1, z1, y, T, ridge, depth = 4) {
  for (let i = 0; i < depth; i++) {
    const a = x0 + i, b = z0 + i, c = x1 - i, d = z1 - i;
    if (a > c || b > d) break;
    if (i === 0) ring(p, a, b, c, d, y, T.sl);
    else if (i === 1) ring(p, a, b, c, d, y, `${T.sl}^`);
    else stairRing(p, a, b, c, d, y + i - 1, T.st);
    // light ridge down every corner
    const h = i < 2 ? y + 1 : y + i;
    if (i > 0) for (const [x, z] of [[a, b], [c, b], [a, d], [c, d]]) p.set(x, h - 1, z, ridge.bl).set(x, h, z, ridge.sl);
  }
  for (const [sx, X] of [[-1, x0], [1, x1]])
    for (const [sz, Z] of [[-1, z0], [1, z1]]) {
      p.set(X, y, Z, `${ridge.sl}^`).set(X, y + 1, Z, ridge.sl).set(X + sx, y + 1, Z + sz, `${ridge.sl}^`);
      p.set(X, y + 1, Z + sz, ridge.sl).set(X + sx, y + 1, Z, ridge.sl);
    }
  return y + Math.max(1, depth - 1);
}

/** Straight gable, ridge along x, gable walls filled. Eaves reach `over` past the ends. */
export function gable(p, x0, z0, x1, z1, y, T, wall, { over = 1, trim = T, steep = false } = {}) {
  let h = y;
  for (let i = 0; z0 + i <= z1 - i; i++) {
    const a = z0 + i, b = z1 - i, A = x0 - over, B = x1 + over;
    if (b - a >= 2) for (const x of [x0, x1]) p.box(x, h, a + 1, x, h + (steep ? 1 : 0), b - 1, wall);
    if (a === b) p.box(A, h, a, B, h, a, T.sl);
    else if (b - a === 1) p.box(A, h, a, B, h, b, T.bl);
    else {
      if (steep) p.box(A, h, a, B, h, a, T.bl).box(A, h, b, B, h, b, T.bl), h++;
      p.box(A, h, a, B, h, a, `${T.st}@s`).box(A, h, b, B, h, b, `${T.st}@n`);
      if (trim !== T) for (const x of [A, B]) {
        p.set(x, h, a, `${trim.st}@s`).set(x, h, b, `${trim.st}@n`);
        if (steep) p.set(x, h - 1, a, trim.bl).set(x, h - 1, b, trim.bl);
      }
    }
    h++;
  }
  return h;
}

/** Hip-and-gable roof (irimoya): eaves all round, gable on top, ridge along x. */
export function irimoya(p, x0, z0, x1, z1, y, T, ridge, wall, depth = 4) {
  const top = eaves(p, x0, z0, x1, z1, y, T, ridge, depth);
  const a = x0 + depth, b = x1 - depth, c = z0 + depth, d = z1 - depth;
  if (a > b || c > d) return top;
  const end = gable(p, a, c, b, d, top, T, wall, { over: 1, trim: ridge });
  p.box(a - 1, end, (c + d) >> 1, b + 1, end, (c + d + 1) >> 1, ridge.sl);
  for (const x of [a - 2, b + 2]) p.box(x, end - 1, (c + d) >> 1, x, end, (c + d + 1) >> 1, ridge.bl);
  return end;
}
/** Four-sided pointed roof. */
export function hip(p, x0, z0, x1, z1, y, T, finial = "") {
  let i = 0;
  for (; x0 + i < x1 - i && z0 + i < z1 - i; i++) stairRing(p, x0 + i, z0 + i, x1 - i, z1 - i, y + i, T.st);
  if (x0 + i <= x1 - i && z0 + i <= z1 - i) p.box(x0 + i, y + i, z0 + i, x1 - i, y + i, z1 - i, T.bl);
  if (finial) p.box((x0 + x1) >> 1, y + i + 1, (z0 + z1) >> 1, (x0 + x1) >> 1, y + i + 2, (z0 + z1) >> 1, finial);
  return y + i;
}
/** Round pointed roof. */
export function cone(p, x, z, r, y, T, finial = "", slope = 2) {
  const n = Math.round(r * slope);
  for (let i = 0; i <= n; i++) p.cyl(x, z, (r + 0.4) * (1 - i / (n + 1)), y + i, y + i, T.bl);
  if (finial) p.box(x, y + n + 1, z, x, y + n + 2, z, finial);
}
/** Onion / pointed dome from a profile. */
export function onion(p, x, z, r, y, t, finial = "gold_block") {
  const prof = [0.82, 0.96, 1, 1, 0.94, 0.8, 0.62, 0.44, 0.28, 0.16];
  const n = Math.max(5, Math.round(r * 2.2));
  const radii = [];
  for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * (prof.length - 1), a = Math.floor(q);
    radii.push(r * (prof[a] + ((prof[a + 1] ?? prof[a]) - prof[a]) * (q - a)) + 0.3);
  }
  p.lathe(x, z, y, radii, t).box(x, y + n, z, x, y + n + 1, z, finial);
}

/* ---------- plants ---------- */
export function blob(p, x, y, z, rx, ry, t) {
  for (let v = -ry; v <= ry; v++)
    for (let w = -rx; w <= rx; w++) {
      const q = 1 - (v / (ry + 0.4)) ** 2 - (w / (rx + 0.4)) ** 2;
      if (q <= 0) continue;
      const u = Math.floor((rx + 0.4) * Math.sqrt(q)), a = noise(x + v, y, z + w) < 0.35 ? 1 : 0, b = noise(z + v, y, x - w) < 0.35 ? 1 : 0;
      if (u - b >= a - u) p.box(x - u + a, y + v, z + w, x + u - b, y + v, z + w, t);
    }
}
export const TREE = {
  oak(p, x, z, s = 0) { blob(p, x, 7 + s, z, 3, 2, "oak_leaves"); blob(p, x + 1, 9 + s, z, 2, 1, "oak_leaves"); p.box(x, 1, z, x, 7 + s, z, "oak_log"); },
  birch(p, x, z) { blob(p, x, 8, z, 2, 3, "birch_leaves"); p.box(x, 1, z, x, 8, z, "birch_log"); },
  dark(p, x, z) { blob(p, x, 6, z, 3, 2, "dark_oak_leaves"); blob(p, x - 1, 8, z + 1, 2, 1, "dark_oak_leaves"); p.box(x, 1, z, x, 6, z, "dark_oak_log"); },
  spruce(p, x, z, h = 13) {
    for (let y = 3; y <= h; y++) {
      const r = ((h - y) * 0.36 + 0.5) * (y % 3 === 0 ? 1.15 : y % 3 === 1 ? 0.85 : 0.6);
      p.cyl(x, z, Math.max(0.5, r), y, y, "spruce_leaves");
    }
    p.box(x, 1, z, x, h - 2, z, "spruce_log").set(x, h + 1, z, "spruce_leaves");
  },
  cypress(p, x, z, h = 12) { for (let y = 2; y <= h; y++) p.cyl(x, z, y > h - 2 ? 0.5 : y > h - 5 || y === 2 ? 1 : 1.5, y, y, "dark_oak_leaves"); p.box(x, 1, z, x, 3, z, "dark_oak_log"); },
  palm(p, x, z, h = 9) {
    const L = "jungle_leaves";
    p.box(x, 1, z, x, h, z, "jungle_log").set(x, h + 1, z, L);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.box(x + a, h + 1, z + b, x + a * 2, h + 1, z + b * 2, L).set(x + a * 3, h, z + b * 3, L).set(x + a * 4, h - 1, z + b * 4, L);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.set(x + a, h + 1, z + b, L).set(x + a * 2, h, z + b * 2, L).set(x + a * 3, h - 1, z + b * 3, L).set(x + a, h - 1, z, "honeycomb_block");
  },
  cherry(p, x, z) {
    const L = "cherry_leaves", W = "cherry_log";
    blob(p, x + 1, 8, z, 3, 2, L); blob(p, x - 2, 7, z + 1, 2, 1, L); blob(p, x, 10, z - 1, 2, 1, L);
    p.box(x, 1, z, x, 7, z, W).set(x + 1, 7, z, W);
    petals(p, x, z, 4);
  },
  /** The great courtyard cherry. */
  cherryBig(p, x, z) {
    const L = "cherry_leaves", W = "cherry_wood";
    for (const [a, y, c, r, h] of [[5, 12, 1, 4, 2], [-5, 11, -1, 4, 2], [1, 15, 0, 5, 3], [0, 11, 6, 3, 2], [-1, 12, -5, 4, 2], [-4, 14, 4, 3, 2], [4, 14, -4, 3, 2]]) blob(p, x + a, y, z + c, r, h, L);
    p.box(x - 1, 1, z, x + 1, 2, z, W).box(x, 1, z - 1, x, 2, z + 1, W).box(x, 3, z, x + 1, 5, z, W).box(x, 5, z, x, 9, z, W).box(x, 9, z, x + 1, 13, z, W);
    for (const [a, b] of [[1, 0], [-1, 0]]) p.box(x + a, 7, z, x + a * 2, 8, z, W).box(x + a * 3, 9, z, x + a * 4, 10, z, W);
    p.box(x, 8, z + 1, x, 8, z + 3, W).box(x, 9, z + 4, x, 10, z + 5, W).box(x, 8, z - 1, x, 9, z - 2, W).box(x, 10, z - 3, x, 11, z - 4, W);
    petals(p, x, z, 8);
  },
};
export function petals(p, x, z, r) {
  for (let a = -r; a <= r; a++)
    for (let b = -r; b <= r; b++)
      if ((a || b) && a * a + b * b <= r * r && noise(x + a, 5, z + b) < 0.22) {
        const [wx, wz] = p.xz(x + a, z + b);
        p.late.push([wx, p.o[1] + 1, wz, (a * a + b) & 3]);
      }
}
/** Columns whose block at height y is soil, after everything drawn so far. */
function soilAt(p, y) {
  const lawn = new Set(), SOIL = /:(grass_block|moss_block|podzol)$/;
  for (const { a, b, t } of p.ops) {
    if (a[1] > y || b[1] < y) continue;
    const soil = SOIL.test(t.id);
    for (let x = a[0]; x <= b[0]; x++) for (let z = a[2]; z <= b[2]; z++) soil ? lawn.add(x * 65536 + z) : lawn.delete(x * 65536 + z);
  }
  return lawn;
}
const BLOOM = ["poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy", "allium", "orange_tulip", "white_tulip", "pink_tulip"];
/** Scattered flowers and grass on lawns only (placed where there is air). */
export function meadow(p, x0, z0, x1, z1, amount = 0.06, set = BLOOM) {
  const lawn = soilAt(p, p.o[1]), air = ["minecraft:air"], soil = new Map([[p.o[1], lawn]]);
  for (const [x, y, z, d] of p.late.splice(0)) {
    if (!soil.has(y - 1)) soil.set(y - 1, soilAt(p, y - 1));
    if (!soil.get(y - 1).has(x * 65536 + z)) continue;
    const t = spec(typeof d === "string" ? d : `pink_petals@${"nsew"[d]}`);
    p.ops.push({ a: [x, y, z], b: [x, y, z], t, only: air });
  }
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) {
      const v = noise(x, 9, z), [wx, wz] = p.xz(x, z);
      if (!lawn.has(wx * 65536 + wz)) continue;
      if (v < amount) p.box(x, 1, z, x, 1, z, v < amount * 0.6 ? "short_grass" : set[Math.floor(noise(x, 3, z) * set.length)], ["minecraft:air"]);
    }
}
/** Framed flower bed. */
export function bed(p, x0, z0, x1, z1, edge, set, hedge = "") {
  p.walls(x0, 0, z0, x1, 0, z1, edge).box(x0 + 1, 0, z0 + 1, x1 - 1, 0, z1 - 1, "grass_block");
  if (hedge) p.walls(x0, 1, z0, x1, 1, z1, hedge);
  for (let x = x0 + 1; x < x1; x++) for (let z = z0 + 1; z < z1; z++) p.set(x, 1, z, set[(x - x0 + z - z0) % set.length]);
}
/** Pond with a stone rim, flush with the ground. */
export function pond(p, cx, cz, rx, rz, rim = "stone", floor = "sand", lilies = true) {
  for (let z = -rz - 1; z <= rz + 1; z++)
    for (let x = -rx - 1; x <= rx + 1; x++) {
      const w = (noise(cx + x, 2, cz + z) - 0.5) * 0.16, d = (x / (rx + 0.3)) ** 2 + (z / (rz + 0.3)) ** 2 + w;
      if (d <= 1) p.box(cx + x, -2, cz + z, cx + x, -2, cz + z, noise(x, 4, z) < 0.06 ? "sea_lantern" : floor).box(cx + x, -1, cz + z, cx + x, 0, cz + z, "water");
      else if (d <= 1.5) p.box(cx + x, 0, cz + z, cx + x, 0, cz + z, noise(x, 8, z) < 0.4 ? "mossy_cobblestone" : rim);
      if (lilies && d <= 0.8 && noise(x, 6, z) < 0.07) p.set(cx + x, 1, cz + z, "waterlily");
    }
}

/* ---------- street furniture ---------- */
export function lamp(p, x, z, kind = "stone") {
  if (kind === "asian") p.set(x, 1, z, "polished_andesite").set(x, 2, z, "stone_brick_wall").set(x, 3, z, "ochre_froglight").set(x, 4, z, "deepslate_tile_slab");
  else if (kind === "iron") p.set(x, 1, z, "polished_blackstone").box(x, 2, z, x, 4, z, "polished_blackstone_wall").set(x, 5, z, "sea_lantern").set(x, 6, z, "polished_blackstone_slab");
  else if (kind === "sand") p.set(x, 1, z, "cut_sandstone").box(x, 2, z, x, 3, z, "sandstone_wall").set(x, 4, z, "ochre_froglight").set(x, 5, z, "smooth_sandstone_slab");
  else if (kind === "wood") p.set(x, 1, z, "cobblestone").box(x, 2, z, x, 4, z, "spruce_fence").set(x, 5, z, "spruce_slab").set(x + 1, 5, z, "spruce_slab").set(x + 1, 4, z, "lantern~");
  else if (kind === "white") p.set(x, 1, z, "smooth_quartz").box(x, 2, z, x, 4, z, "diorite_wall").set(x, 5, z, "sea_lantern").set(x, 6, z, "smooth_quartz_slab");
  else p.set(x, 1, z, "polished_andesite").box(x, 2, z, x, 3, z, "stone_brick_wall").set(x, 4, z, "glowstone").set(x, 5, z, "stone_brick_slab");
}
/** Japanese stone lantern. */
export function toro(p, x, z, y = 0) {
  p.set(x, y + 1, z, "stone_bricks").set(x, y + 2, z, "stone_brick_wall").set(x, y + 3, z, "ochre_froglight").set(x, y + 4, z, "stone_bricks").set(x, y + 5, z, "stone_brick_slab");
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + a, y + 4, z + b, "stone_brick_slab");
}
/** One bamboo stalk with leaves at the top. */
export function bamboo(p, x, z, h, y = 0) {
  p.box(x, y + 1, z, x, y + h - 3, z, "bamboo").set(x, y + h - 2, z, "bamboo~").box(x, y + h - 1, z, x, y + h, z, "bamboo^");
}
/** A stand of bamboo on soil. keep(x, z) says where. */
export function grove(p, x0, z0, x1, z1, density, keep = (_x, _z) => true) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (noise(x, 31, z) < density && keep(x, z)) bamboo(p, x, z, 9 + Math.floor(noise(x, 32, z) * 6));
}
/** Torii: posts at x = -w and w, h blocks up to the lower beam. */
export function torii(p, w, h, post = "red_concrete", T = TILE.slate, thick = 0) {
  for (const s of [-1, 1]) {
    p.box(s * w, 1, 0, s * (w + thick), h + 3, thick, post).box(s * w - (s < 0 ? thick : 0), 1, 0, s * w + (s > 0 ? thick : 0), 1, thick, "polished_blackstone");
    if (thick) for (const z of [-3, thick + 3]) p.box(s * w, 1, z, s * (w + thick), Math.floor(h / 2), z, post).box(s * w, Math.floor(h / 2) - 1, Math.min(z, thick), s * (w + thick), Math.floor(h / 2) - 1, Math.max(z, 0), post).box(s * w, Math.floor(h / 2) + 1, z, s * (w + thick), Math.floor(h / 2) + 1, z, T.sl);
  }
  const o = w + thick + 2;
  p.box(-o + 1, h, 0, o - 1, h, thick, post).box(-o, h + 3, 0, o, h + 3, thick, post).box(-1, h + 1, 0, 1, h + 2, thick, "polished_blackstone").set(0, h + 1, 0, "gold_block");
  p.box(-o - 1, h + 4, 0, o + 1, h + 4, thick, T.bl).box(-o - 1, h + 4, -1, o + 1, h + 4, -1, `${T.st}@s`).box(-o - 1, h + 4, thick + 1, o + 1, h + 4, thick + 1, `${T.st}@n`);
  p.box(-o - 1, h + 5, 0, o + 1, h + 5, thick, T.sl);
  for (const s of [-1, 1]) p.box(s * (o + 1), h + 5, 0, s * (o + 2), h + 5, thick, T.bl).box(s * (o + 2), h + 6, 0, s * (o + 2), h + 6, thick, T.sl).set(s * (o - 1), h + 2, 0, "iron_chain").set(s * (o - 1), h + 1, 0, "lantern~");
}
/** Pagoda with `tiers` storeys; half = half width of the lowest one. Entrance at +z. */
export function pagoda(p, half, tiers, S, spire = "gold_block") {
  let y = 1, a = half;
  p.box(-a - 2, 0, -a - 2, a + 2, 0, a + 2, S.base).walls(-a - 1, 1, -a - 1, a + 1, 1, a + 1, S.rail).box(-1, 1, a + 1, 1, 1, a + 1, "air");
  for (let i = 0; i < tiers; i++) {
    const h = i ? 3 : 4;
    p.walls(-a, y, -a, a, y + h - 1, a, S.wall).box(-a + 1, y, -a + 1, a - 1, y + h - 1, a - 1, "air").box(-a + 1, y - 1, -a + 1, a - 1, y - 1, a - 1, S.floor);
    for (let k = -a; k <= a; k += Math.max(2, Math.floor(a / 2))) for (const s of [-a, a]) p.box(k, y, s, k, y + h - 1, s, S.post).box(s, y, k, s, y + h - 1, k, S.post);
    for (const s of [-a, a]) for (const t of [-a, a]) p.box(s, y, t, s, y + h - 1, t, S.post);
    p.walls(-a, y + h - 1, -a, a, y + h - 1, a, S.post);
    for (const [q, w] of [[p, a], [p.at(0, 0, 0, 1), a], [p.at(0, 0, 0, 2), a], [p.at(0, 0, 0, 3), a]]) if (i) q.box(-1, y + 1, w, 1, y + 1, w, S.glass);
    if (!i) p.box(-1, 1, a, 1, 3, a, "air").box(-2, 1, a, -2, 3, a, S.post).box(2, 1, a, 2, 3, a, S.post);
    p.set(0, y + h - 1, 0, S.floor).set(0, y + h - 2, 0, "lantern~");
    const top = y + h, o = a + 3;
    p.box(-a, top, -a, a, top, a, S.floor);
    const next = eaves(p, -o, -o, o, o, top, S.T, S.ridge ?? S.T, i === tiers - 1 ? o + 1 : 3);
    for (const s of [-o, o]) for (const t of [-o, o]) p.set(s, top, t, S.post).set(s, top - 1, t, S.lamp ?? "lantern~"); // lanterns fall off slabs
    if (i < tiers - 1) {
      // the storey above stands on the roof, behind a little balcony
      p.box(-a - 1, top + 1, -a - 1, a + 1, next, a + 1, S.floor).walls(-a - 1, next + 1, -a - 1, a + 1, next + 1, a + 1, S.rail);
      a = Math.max(2, a - 1);
      y = next + 1;
    } else {
      p.box(0, top, 0, 0, next + 2, 0, S.post).box(0, next + 3, 0, 0, next + 7, 0, spire).set(0, next + 8, 0, "lightning_rod");
      y = next;
    }
  }
  return y;
}
/** Arched bridge along z from z0 to z1, half width w, rising `rise` blocks. */
export function bridge(p, z0, z1, rise = 3, w = 2, rail = "mangrove_fence", post = "stripped_mangrove_log") {
  const mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
  let last = 0;
  for (let z = z0; z <= z1; z++) {
    const h = Math.round(rise * 2 * Math.sqrt(Math.max(0, 1 - ((z - mid) / (half + 0.6)) ** 2))) / 2, y = Math.floor(h), slab = h > y;
    p.box(-w, y, z, w, y, z, slab || !y ? "spruce_planks" : "stripped_spruce_log%z");
    if (slab) p.box(-w, y + 1, z, w, y + 1, z, "spruce_slab");
    const edge = z === z0 || z === z1 || (z - z0) % 5 === 0, top = y + 1;
    for (const x of [-w - 1, w + 1]) {
      p.box(x, y ? y : 0, z, x, top, z, "red_concrete").set(x, top + 1, z, edge ? post : rail);
      if (z === z0 || z === z1) p.set(x, top + 2, z, "lantern");
    }
    last = y;
  }
  return last;
}
export function bench(p, x, z, dir, T = TILE.spruce) {
  const side = dir === "n" || dir === "s";
  for (const o of [-1, 0, 1]) p.set(x + (side ? o : 0), 1, z + (side ? 0 : o), `${T.st}@${dir}`);
}
/** 6x4 cloth made of flag tiles, on a pole. Reads from +z. */
export function flagpole(p, x, z, id, h = 12, base = "polished_andesite") {
  p.box(x - 1, 1, z - 1, x + 1, 1, z + 1, `${base.replace(/s$/, "")}_slab`).set(x, 1, z, base).box(x, 2, z, x, h, z, "quartz_pillar").set(x, h + 1, z, "gold_block");
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.set(x + 1 + c, h - r, z, `nations:panel_${id}@s#${c},${r}`);
}
/** Round tiered fountain. */
export function fountain(p, x, z, r, T, bowl = 2) {
  p.cyl(x, z, r + 0.4, 0, 0, T.bl).cyl(x, z, r + 0.4, 1, 1, T.bl, r - 0.7).cyl(x, z, r - 0.7, 0, 0, "sea_lantern").cyl(x, z, r - 0.7, 1, 1, "water");
  p.box(x, 1, z, x, 4, z, T.bl);
  if (bowl > 0) p.cyl(x, z, 2.3, 4, 4, T.bl).cyl(x, z, 2.3, 5, 5, T.sl, 1.3).cyl(x, z, 1.3, 5, 5, "water").box(x, 5, z, x, 6, z, T.bl);
  if (bowl > 1) p.cyl(x, z, 1.3, 7, 7, T.sl).set(x, 7, z, T.bl).set(x, 8, z, "sea_lantern").set(x, 9, z, T.sl);
}

/* ---------- walls round a city ---------- */
export function cityWall(p, R, gap, W) {
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k), spans = k === 0 ? [[-R, -gap - 1], [gap + 1, R]] : [[-R, R]];
    for (const [a, b] of spans) W.run(q, a, b, R);
  }
  for (let k = 0; k < 4; k++) W.corner(p.at(0, 0, 0, k), R);
}
export const WALL = {
  /** Plastered wall under a little tiled roof. */
  tiled: (T, body, post, base) => ({
    run(q, a, b, z) {
      q.box(a, 1, z, b, 1, z, base).box(a, 2, z, b, 4, z, body);
      for (let x = Math.ceil(a / 6) * 6; x <= b; x += 6) q.box(x, 1, z, x, 4, z, post);
      q.box(a, 5, z - 1, b, 5, z - 1, `${T.st}@s`).box(a, 5, z + 1, b, 5, z + 1, `${T.st}@n`).box(a, 5, z, b, 5, z, T.bl).box(a, 6, z, b, 6, z, T.sl);
    },
    corner(q, R) {
      q.box(R - 3, 1, R - 3, R + 2, 1, R + 2, base).box(R - 2, 2, R - 2, R + 1, 7, R + 1, body).box(R - 1, 2, R - 1, R, 7, R, post);
      for (const x of [R - 2, R + 1]) for (const z of [R - 2, R + 1]) q.box(x, 2, z, x, 7, z, post);
      eaves(q, R - 4, R - 4, R + 3, R + 3, 8, T, T, 4);
      q.set(R, 12, R, T.sl);
    },
  }),
  /** Battlements; merlon 2 wide. */
  battle: (body, base, cap, T, towerRoof = "flat", accent = body) => ({
    run(q, a, b, z) {
      q.box(a, 1, z - 1, b, 1, z + 1, base).box(a, 2, z, b, 5, z, body).box(a, 6, z - 1, b, 6, z, cap).box(a, 6, z + 1, b, 6, z + 1, cap);
      for (let x = Math.ceil(a / 3) * 3; x <= b; x += 3) q.box(x, 7, z + 1, Math.min(b, x + 1), 7, z + 1, body);
      for (let x = Math.ceil(a / 9) * 9; x <= b; x += 9) q.box(x, 1, z + 1, x, 5, z + 1, accent);
    },
    corner(q, R) {
      q.cyl(R, R, 4.4, 1, 10, body).cyl(R, R, 4.8, 1, 1, base).cyl(R, R, 5.2, 10, 10, cap).cyl(R, R, 5.2, 11, 11, body, 4.2);
      for (const [x, z] of [[R + 4, R], [R, R + 4]]) q.box(x, 5, z, x, 6, z, "glass_pane");
      if (towerRoof === "cone") cone(q, R, R, 5, 12, T, "gold_block", 1.8);
      else if (towerRoof === "onion") onion(q, R, R, 3.6, 12, T.bl);
      else for (let i = 0; i < 12; i += 2) q.set(R + Math.round(5 * Math.cos((i * Math.PI) / 6)), 12, R + Math.round(5 * Math.sin((i * Math.PI) / 6)), body);
    },
  }),
  /** Clipped hedge with stone piers. */
  hedge: (leaf, T, light) => ({
    run(q, a, b, z) {
      q.box(a, 1, z, b, 3, z, leaf).box(a, 0, z, b, 0, z, "dirt").box(a, 1, z + 1, b, 1, z + 1, `${T.st}@n`);
      for (let x = Math.ceil(a / 8) * 8; x <= b; x += 8) q.box(x, 1, z, x, 4, z, T.bl).set(x, 5, z, light).set(x, 6, z, T.sl);
    },
    corner(q, R) {
      q.box(R - 1, 1, R - 1, R + 1, 4, R + 1, T.bl);
      stairRing(q, R - 2, R - 2, R + 2, R + 2, 5, T.st, "^");
      q.box(R - 1, 5, R - 1, R + 1, 5, R + 1, T.bl);
      blob(q, R, 7, R, 2, 1, leaf);
    },
  }),
  /** Uneven sharpened logs. */
  palisade: (log, T) => ({
    run(q, a, b, z) {
      for (let x = a; x <= b; x++) {
        const h = 4 + (noise(x, z) < 0.5 ? 1 : 0);
        q.box(x, 1, z, x, h, z, log).set(x, h + 1, z, "spruce_fence");
      }
      q.box(a, 3, z - 1, b, 3, z - 1, `${T.sl}^`);
    },
    corner(q, R) {
      for (const x of [R - 2, R + 2]) for (const z of [R - 2, R + 2]) q.box(x, 1, z, x, 11, z, log);
      q.box(R - 2, 7, R - 2, R + 2, 7, R + 2, T.bl).walls(R - 2, 8, R - 2, R + 2, 8, R + 2, "spruce_fence").set(R, 8, R, "lantern");
      hip(q, R - 3, R - 3, R + 3, R + 3, 12, T);
    },
  }),
  /** Low arcade with lit niches. */
  arcade: (body, T, accent, light, dome = "") => ({
    run(q, a, b, z) {
      q.box(a, 1, z, b, 4, z, body).box(a, 1, z + 1, b, 1, z + 1, `${T.st}@n`).box(a, 5, z, b, 5, z, T.sl).box(a, 5, z - 1, b, 5, z - 1, `${T.st}@s^`).box(a, 5, z + 1, b, 5, z + 1, `${T.st}@n^`);
      for (let x = Math.ceil(a / 6) * 6; x <= b; x += 6) {
        q.box(x, 1, z - 1, x, 4, z + 1, T.bl).set(x, 5, z, T.bl).set(x, 6, z, light).set(x, 7, z, T.sl);
        if (x + 4 <= b) q.box(x + 2, 2, z, x + 4, 3, z, accent);
      }
    },
    corner(q, R) {
      q.box(R - 3, 1, R - 3, R + 2, 8, R + 2, body).walls(R - 3, 8, R - 3, R + 2, 8, R + 2, accent);
      stairRing(q, R - 4, R - 4, R + 3, R + 3, 9, T.st, "^");
      q.box(R - 3, 9, R - 3, R + 2, 9, R + 2, T.bl);
      if (dome) q.dome(R, R, 2, 10, dome), q.box(R, 13, R, R, 14, R, "gold_block");
      else for (const x of [R - 3, R + 2]) for (const z of [R - 3, R + 2]) q.set(x, 10, z, T.sl);
    },
  }),
};

/* ---------- houses ---------- */
/**
 * S: { base, wall, post, beam, glass, floor, T, trim, sill, light, fill }
 * Origin = middle of the house, door towards +z. a, b = half sizes.
 */
export function house(p, S, a, b, { floors = 1, h = 4, roof = "gable", wide = a >= 5, jetty = 0, kind = 0 } = {}) {
  const post = S.post, H = floors * h;
  p.box(-a - 1, 0, -b - 1, a + 1, 0, b + 1, S.base).box(-a, 0, -b, a, 0, b, S.floor);
  for (let f = 0; f < floors; f++) {
    const y = 1 + f * h, j = f ? jetty : 0, A = a + j, B = b + j;
    if (j) stairRing(p, -A, -B, A, B, y - 1, S.T.st, "^"), p.box(-a, y - 1, -b, a, y - 1, b, S.floor);
    p.walls(-A, y, -B, A, y + h - 1, B, S.wall).box(-A + 1, y, -B + 1, A - 1, y + h - 1, B - 1, "air");
    if (!f) p.walls(-A, y, -B, A, y, B, S.base);
    // frame
    p.box(-A, y + h - 1, -B, A, y + h - 1, -B, S.beam.includes("log") ? `${S.beam}%x` : S.beam).box(-A, y + h - 1, B, A, y + h - 1, B, S.beam.includes("log") ? `${S.beam}%x` : S.beam);
    p.box(-A, y + h - 1, -B, -A, y + h - 1, B, S.beam.includes("log") ? `${S.beam}%z` : S.beam).box(A, y + h - 1, -B, A, y + h - 1, B, S.beam.includes("log") ? `${S.beam}%z` : S.beam);
    for (const x of [-A, A]) for (const z of [-B, B]) p.box(x, y, z, x, y + h - 1, z, post);
    // windows, mirrored round the door
    for (const s of [-1, 1]) {
      for (let x = 2; x < A; x += 3) {
        if (x + 0 >= A) break;
        const front = !f && x <= (wide ? 2 : 1);
        for (const z of [-B, B]) if (!(front && z === B)) window(p, s * x, y + 1, z, z > 0 ? "s" : "n", S, h - 2);
      }
      for (let z = -B + 2; z < B - 0; z += 3) window(p, s * A, y + 1, z, s > 0 ? "e" : "w", S, h - 2);
    }
    if (f) p.box(-a + 1, y - 1, -b + 1, a - 1, y - 1, b - 1, S.floor).box(-1, y - 1, -1, 1, y - 1, 1, "air");
  }
  // door
  const w = wide ? 1 : 0;
  p.box(-w, 1, b, w, 3, b, "air").box(-w - 1, 1, b, -w - 1, 3, b, post).box(w + 1, 1, b, w + 1, 3, b, post);
  if (wide) p.set(-1, 3, b, `${S.T.st}@w^`).set(1, 3, b, `${S.T.st}@e^`);
  p.box(-w - 2, 4, b + 1, w + 2, 4, b + 1, S.T.sl).box(-w - 1, 0, b + 1, w + 1, 0, b + 2, S.base);
  for (const x of [-w - 2, w + 2]) p.set(x, 4, b + 1, S.beam).set(x, 3, b + 1, S.light);
  // inside
  p.set(0, H, 0, "iron_chain").set(0, H - 1, 0, "lantern~").box(-1, 1, -1, 1, 1, b - 1, S.carpet);
  const goods = [["bookshelf", "lectern@s", "bookshelf"], ["barrel", "crafting_table", "barrel"], ["cartography_table", "loom", "bookshelf"]][kind % 3];
  goods.forEach((g, i) => p.set(-1 + i, 1, -b + 1, g));
  p.set(-a + 1, 1, -b + 1, "barrel").set(a - 1, 1, -b + 1, S.post).set(a - 1, 2, -b + 1, "lantern");
  // roof
  const A = a + (floors > 1 ? jetty : 0), B = b + (floors > 1 ? jetty : 0), y = H + 1;
  p.box(-A + 1, y, -B + 1, A - 1, y, B - 1, S.floor);
  if (roof === "asian") irimoya(p, -A - 2, -B - 2, A + 2, B + 2, y, S.T, S.ridge ?? S.T, S.wall, 4);
  else if (roof === "hip") hip(p, -A - 1, -B - 1, A + 1, B + 1, y, S.T);
  else if (roof === "flat") {
    p.box(-A, y, -B, A, y, B, S.T.bl).walls(-A, y + 1, -B, A, y + 1, B, S.wall);
    for (const x of [-A, A]) for (const z of [-B, B]) p.set(x, y + 2, z, S.T.sl);
    for (let x = -A + 1; x < A; x += 2) p.set(x, H, B + 1, "spruce_trapdoor@s^");
  } else if (roof === "mansard") {
    stairRing(p, -A - 1, -B - 1, A + 1, B + 1, y, S.trim.st, "^");
    p.box(-A, y, -B, A, y, B, S.trim.bl).walls(-A, y + 1, -B, A, y + 2, B, S.T.bl).box(-A + 1, y + 1, -B + 1, A - 1, y + 2, B - 1, "air");
    stairRing(p, -A, -B, A, B, y + 3, S.T.st);
    hip(p, -A + 1, -B + 1, A - 1, B - 1, y + 4, { ...S.T, st: S.T.st });
    for (let x = -A + 2; x <= A - 2; x += 4) for (const z of [-B, B]) p.box(x, y + 1, z, x, y + 2, z, S.glass).set(x, y + 3, z + Math.sign(z), S.trim.sl);
  } else {
    const long = a >= b, q = long ? p : p.at(0, 0, 0, 1), X = long ? A : B, Z = long ? B : A;
    const top = gable(q, -X, -Z - 1, X, Z + 1, y, S.T, S.wall, { over: 1, trim: S.trim ?? S.T, steep: roof === "steep" });
    if (roof === "steep") q.box(X - 2, y + 1, Z - 2, X - 1, top + 1, Z - 1, "brick_block").box(X - 2, top + 2, Z - 2, X - 1, top + 2, Z - 1, "brick_slab");
    for (const s of [-1, 1]) q.box(s * X, y + 2, 0, s * X, y + 3, 0, S.glass);
  }
}
function window(p, x, y, z, dir, S, h) {
  const [ox, oz] = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
  p.box(x, y, z, x, y + h - 1, z, S.glass);
  if (S.sill) p.set(x + ox, y - 1, z + oz, `${S.sill}@${dir}^`);
  if (S.shutter) for (const s of [-1, 1]) p.box(x + (oz ? s : ox), y, z + (ox ? s : oz), x + (oz ? s : ox), y + h - 1, z + (ox ? s : oz), `${S.shutter}@${dir}!`);
}

/** Lit gateway through a wall: opening 2w+1 wide, arch in stairs. */
export function archway(p, w, h, z0, z1, T) {
  p.box(-w, 1, z0, w, h, z1, "air").box(-w, h, z0, -w, h, z1, `${T.st}@w^`).box(w, h, z0, w, h, z1, `${T.st}@e^`);
}
