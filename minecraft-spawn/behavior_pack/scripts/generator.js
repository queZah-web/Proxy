// =============================================================
//  Spawn generator — pure JavaScript (no Minecraft imports).
//  Fills a voxel Grid with material ids. The same file is used
//  in-game (by main.js) and by tools/preview.mjs for previews.
//
//  Layout follows the reference images (see LAYOUT below).
// =============================================================

export const HALF = 150; // x,z in [-150, 149]
export const SIZE = 300;
export const Y0 = 20; // bottom of the build volume
export const H = 150; // volume height -> top y = Y0 + H - 1 = 169
export const YTOP = Y0 + H - 1;
export const BASE = 64; // main ground level (top block)
export const SEA = 62; // harbor / pool water level

// ---------- materials ----------
export const MAT_NAMES = [
  "air", "stone", "deepslate", "dirt", "grass", "moss", "mossy_cobble", "cobble",
  "andesite", "tuff", "gravel", "sand", "clay", "water", "stone_bricks",
  "mossy_stone_bricks", "cracked_stone_bricks", "lily", "coarse_dirt", "smooth_stone",
  "podzol", "calcite",
  // phase 2+
  "quartz", "smooth_quartz", "quartz_pillar", "quartz_bricks", "chiseled_quartz", "white_concrete",
  "purple_concrete", "cyan_concrete", "light_gray_concrete", "amethyst", "amethyst_cluster", "purpur",
  "stripped_birch", "leaves_oak", "leaves_azalea", "leaves_dark", "leaves_flower",
  "stairs_n", "stairs_s", "stairs_e", "stairs_w", "purple_glass", "cyan_glass", "sea_lantern",
  "crying_obsidian", "iron_block", "beacon", "spruce_planks", "dark_oak_planks", "spruce_log",
  "spruce_fence", "white_wool", "purple_wool", "blue_wool", "deepslate_tiles", "deepslate_bricks",
  "polished_deepslate", "polished_andesite", "red_terracotta", "gold_block", "iron_bars", "barrel",
  // phase 3
  "end_rod", "lantern", "oak_log", "dark_oak_log", "cherry_leaves", "magenta_wool", "flower_red",
  "flower_yellow", "flower_allium", "flower_blue", "flower_white", "flower_bluet", "flower_lily",
  "short_grass", "fern", "bush", "bush_flower", "hay_block",
];
export const M = Object.fromEntries(MAT_NAMES.map((n, i) => [n, i]));

// ---------- zones (per column) ----------
const Z_LAND = 2, Z_MOUNT = 3, Z_PLATFORM = 4, Z_BAY = 6, Z_ARENA = 8, Z_POOL = 9,
  Z_RIVER = 10, Z_UPOOL = 11, Z_TERRACE = 12;

// ---------- grid ----------
export class Grid {
  constructor() {
    this.d = new Uint8Array(SIZE * SIZE * H);
  }
  inside(x, y, z) {
    return x >= -HALF && x < HALF && z >= -HALF && z < HALF && y >= Y0 && y <= YTOP;
  }
  idx(x, y, z) {
    return ((x + HALF) * SIZE + (z + HALF)) * H + (y - Y0);
  }
  get(x, y, z) {
    return this.inside(x, y, z) ? this.d[this.idx(x, y, z)] : M.air;
  }
  set(x, y, z, m) {
    if (this.inside(x, y, z)) this.d[this.idx(x, y, z)] = m;
  }
  box(x1, y1, z1, x2, y2, z2, m) {
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++)
      for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++)
        for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) this.set(x, y, z, m);
  }
}

// ---------- deterministic noise ----------
function hash(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function vnoise(x, z, scale, s) {
  const fx = x / scale, fz = z / scale;
  const x0 = Math.floor(fx), z0 = Math.floor(fz);
  const tx = smooth(fx - x0), tz = smooth(fz - z0);
  const a = hash(x0, 0, z0, s), b = hash(x0 + 1, 0, z0, s);
  const c = hash(x0, 0, z0 + 1, s), d = hash(x0 + 1, 0, z0 + 1, s);
  return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * tz;
}
// fractal noise in [-1, 1]
function fbm(x, z, scale, s) {
  return (vnoise(x, z, scale, s) * 0.6 + vnoise(x, z, scale / 2, s + 7) * 0.3 +
    vnoise(x, z, scale / 4, s + 13) * 0.1) * 2 - 1;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- layout (matches the reference images) ----------
// The design is laid out on the DIAGONALS of the 300x300 square, seen from the
// south-east corner:  front corner (+x,+z) = arena, back corner (-x,-z) = mountain,
// right corner (+x,-z) = harbor, left corner (-x,+z) = gardens & lake.
// u = distance towards the front corner, v = distance towards the right corner.
const R2 = Math.SQRT1_2;
export const uv = (x, z) => [(x + z) * R2, (x - z) * R2];
export const LAYOUT = {
  platformR: 34, platformTop: 80, moatR: 50, pool: 62,
  arena: { x: 96, z: 96, floor: 56, floorR: 26, seatR: 43, outerR: 49 },
  bay: { x: 95, z: -62, rx: 46, rz: 37, floor: 50 },
  summitY: 135, upperPool: 128, lake: 56,
};

// mountain height above BASE (0 outside the mountain)
export function mountainH(x, z) {
  const [u, v] = uv(x, z);
  if (u > -35) return 0;
  const a = Math.pow(clamp((-u - 35) / 165, 0, 1), 0.85);
  const lat = clamp(1 - Math.pow(Math.abs(v) / (70 + 0.75 * -u), 2.2), 0, 1);
  const raw = 95 * a * lat + fbm(x, z, 9, 5) * 5 * a + fbm(x, z, 24, 3) * 6 * a;
  if (raw <= 1) return 0;
  const t = raw / 10, fl = Math.floor(t), f = t - fl; // terraces: ledges + steep steps
  return Math.max(0, Math.round((fl + (f < 0.5 ? 0 : (f - 0.5) / 0.5)) * 10));
}
export const riverX = (z) => -76 + 6 * Math.sin(z / 15);

function column(x, z) {
  const L = LAYOUT;
  const [u, v] = uv(x, z);
  const n1 = fbm(x, z, 14, 4) * 4;
  let col = { top: BASE, water: -1, zone: Z_LAND };

  // raised garden plateaus on the left, pergola terrace on the right
  if (x < -108 + n1) col.top = z < 25 + n1 ? BASE + 12 : z < 75 + n1 ? BASE + 6 : BASE;
  if (z < -100 + n1 && x > 45) col = { top: BASE + 12, water: -1, zone: Z_TERRACE };
  // lower ground around the lake (front-left)
  if (x < -8 && z > 72 + n1 && x > -140) col.top = BASE - 5;

  // mountain
  const mh = mountainH(x, z);
  if (mh > 0 && BASE + mh > col.top) col = { top: BASE + mh, water: -1, zone: Z_MOUNT };

  // big pool behind the tree, moat, channels under the back bridges
  const r = Math.hypot(x, z);
  const inPool = (u > -85 && u < -25 && Math.abs(v) < 42 + fbm(x, z, 12, 6) * 4) ||
    (r >= L.platformR && r <= L.moatR && u < 14) ||
    (Math.abs(z) <= 13 && x >= -92 && x <= -30) || (Math.abs(x) <= 13 && z >= -92 && z <= -30) ||
    (z >= -92 && z <= -60 && x >= -13 && x <= 62);
  if (inPool) col = { top: L.pool - 5, water: L.pool, zone: Z_POOL };

  // gorge (lower waterfall) and upper pool below the summit
  if (u > -113 && u < -80 && Math.abs(v) < 9 + fbm(x, z, 6, 7)) col = { top: L.pool - 5, water: L.pool, zone: Z_POOL };
  if (u >= -129 && u <= -113 && Math.abs(v) < 16) col = { top: L.upperPool - 4, water: L.upperPool, zone: Z_UPOOL };
  else if (u >= -132 && u <= -109 && Math.abs(v) < 20 && col.top < L.upperPool + 1 && !(u > -113 && Math.abs(v) < 10))
    col = { top: L.upperPool + 1, water: -1, zone: Z_TERRACE };

  // harbor bay (right)
  const b = L.bay;
  if (Math.hypot((x - b.x) / b.rx, (z - b.z) / b.rz) + fbm(x, z, 15, 8) * 0.06 < 1)
    col = { top: b.floor + Math.round(fbm(x, z, 8, 9) * 2), water: L.pool, zone: Z_BAY };

  // river (left) stepping down to the lake, then the lake and its edge waterfall
  if (z > -13 && z < 90) {
    const w = 10 + fbm(x, z, 10, 10) * 2;
    if (Math.abs(x - riverX(z)) < w) {
      const lvl = z < 38 ? L.pool : z < 62 ? L.pool - 3 : L.lake;
      col = { top: lvl - 4, water: lvl, zone: Z_RIVER };
    }
  }
  const lk = Math.hypot((x + 62) / 52, (z - 114) / 32) + fbm(x, z, 12, 11) * 0.08;
  if (lk < 1 && z <= 140) col = { top: L.lake - 4 + Math.round(fbm(x, z, 5, 12)), water: L.lake, zone: Z_RIVER };
  if (z >= 141 && z <= 148 && x >= -80 && x <= -52) col = { top: 44, water: 48, zone: Z_RIVER };
  if (z === 149 && x >= -81 && x <= -51) col = { top: 49, water: -1, zone: Z_TERRACE };

  // central platform
  if (r <= L.platformR) col = { top: L.platformTop, water: -1, zone: Z_PLATFORM };

  // arena bowl (front)
  const A = L.arena, ra = Math.hypot(x - A.x, z - A.z);
  if (ra < A.outerR + 1) {
    if (ra < A.floorR) col = { top: A.floor, water: -1, zone: Z_ARENA };
    else if (ra < A.seatR) col = { top: Math.min(71, A.floor + 3 + Math.floor((ra - A.floorR) * 0.75)), water: -1, zone: Z_ARENA };
    else col = { top: BASE, water: -1, zone: Z_ARENA };
  }
  return col;
}

// ---------- materials per block ----------
function rockMat(x, y, z) {
  const n = hash(x, y, z, 21), p = vnoise(x + y * 3, z - y * 2, 7, 22);
  if (p > 0.78) return n < 0.5 ? M.mossy_cobble : M.moss;
  if (n < 0.45) return M.stone;
  if (n < 0.68) return M.andesite;
  if (n < 0.8) return M.cobble;
  if (n < 0.92) return M.tuff;
  return M.mossy_cobble;
}
function brickMat(x, y, z) {
  const n = hash(x, y, z, 31);
  return n < 0.74 ? M.stone_bricks : n < 0.9 ? M.mossy_stone_bricks : M.cracked_stone_bricks;
}
function darkMat(x, y, z) {
  const n = hash(x, y, z, 32);
  return n < 0.5 ? M.deepslate_bricks : n < 0.8 ? M.polished_deepslate : M.deepslate_tiles;
}
function deepMat(x, y, z) {
  return y < 34 + Math.floor(hash(x, 0, z, 41) * 4) ? M.deepslate : M.stone;
}

// ---------- terrain, water, cliffs ----------
export function* phase1(G) {
  const cols = new Array(SIZE * SIZE);
  const ci = (x, z) => (x + HALF) * SIZE + (z + HALF);
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) cols[ci(x, z)] = column(x, z);
    if ((x & 7) === 0) yield;
  }
  const C = (x, z) => (x < -HALF || x >= HALF || z < -HALF || z >= HALF ? null : cols[ci(x, z)]);
  const quay = (c) => c && (c.zone === Z_POOL || c.zone === Z_BAY);

  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      const c = cols[ci(x, z)];
      let minN = c.top, nearQuay = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const n = C(x + dx, z + dz);
        if (!n) continue;
        minN = Math.min(minN, n.top);
        if (quay(n)) nearQuay = true;
      }
      const ledge = c.top - minN <= 1;
      for (let y = Y0; y <= c.top; y++) {
        const depth = c.top - y;
        let m;
        if (c.zone === Z_PLATFORM) m = y < c.top - 20 ? deepMat(x, y, z) : darkMat(x, y, z);
        else if (c.zone === Z_TERRACE || c.zone === Z_ARENA || (nearQuay && c.water < 0 && c.zone === Z_LAND && c.top <= BASE)) {
          m = depth === 0 && c.zone !== Z_ARENA && c.top >= BASE ? M.grass
            : y < c.top - 16 ? deepMat(x, y, z) : brickMat(x, y, z);
          if (c.zone === Z_TERRACE && c.top === LAYOUT.upperPool + 1) m = depth === 0 ? M.smooth_quartz : brickMat(x, y, z);
        } else if (c.water > c.top) {
          const sandy = c.zone === Z_BAY;
          m = depth === 0 ? (sandy ? (hash(x, 1, z, 51) < 0.8 ? M.sand : M.gravel) : (hash(x, 1, z, 52) < 0.6 ? M.gravel : M.clay))
            : depth === 1 && sandy ? M.sand : depth < 3 && !sandy ? M.dirt : deepMat(x, y, z);
          if (c.zone === Z_UPOOL && depth < 4) m = depth === 0 ? M.smooth_quartz : brickMat(x, y, z);
        } else if (c.zone === Z_MOUNT) {
          if (ledge && depth === 0) { const g = vnoise(x, z, 6, 62); m = g < 0.5 ? M.grass : g < 0.62 ? M.moss : rockMat(x, y, z); }
          else if (ledge && depth < 3) m = M.dirt;
          else m = y < 36 ? M.deepslate : rockMat(x, y, z);
        } else {
          const face = c.top - minN > 2;
          if (depth === 0) m = M.grass;
          else if (depth < 4) m = face && vnoise(x + y, z - y, 5, 71) > 0.7 ? M.moss : M.dirt;
          else if (face && vnoise(x + y * 2, z + y, 6, 72) > 0.6) m = rockMat(x, y, z);
          else m = deepMat(x, y, z);
        }
        G.set(x, y, z, m);
      }
      for (let y = c.top + 1; y <= c.water; y++) G.set(x, y, z, M.water);
      if (c.zone === Z_RIVER && c.water > c.top + 1 && hash(x, 2, z, 81) < 0.06) G.set(x, c.water + 1, z, M.lily);
    }
    if ((x & 3) === 0) yield;
  }
}

// Hidden blocks don't need variety: make fully enclosed blocks plain
// stone/deepslate so the in-game build needs far fewer /fill commands.
const SEE_THROUGH = new Set([M.air, M.water, M.lily]);
export function* simplifyInterior(G) {
  const d = G.d;
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      const base = G.idx(x, Y0, z);
      for (let y = Y0; y < YTOP; y++) {
        const i = base + (y - Y0);
        const m = d[i];
        if (SEE_THROUGH.has(m) || m === M.sand || m === M.gravel) continue;
        if (SEE_THROUGH.has(d[i + 1]) || (y > Y0 && SEE_THROUGH.has(d[i - 1]))) continue;
        let hidden = true;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (nx < -HALF || nx >= HALF || nz < -HALF || nz >= HALF || SEE_THROUGH.has(d[G.idx(nx, y, nz)])) { hidden = false; break; }
        }
        if (hidden) d[i] = y < 36 ? M.deepslate : M.stone;
      }
    }
    if ((x & 7) === 0) yield;
  }
}
