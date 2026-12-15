// =============================================================
//  Spawn generator — pure JavaScript (no Minecraft imports).
//  Fills a voxel Grid with material ids. The same file is used
//  in-game (by main.js) and by tools/preview.mjs for previews.
//
//  World layout (Bedrock: -Z = north, +X = east):
//    North  : rocky mountain with terraces + central gorge waterfall
//    Center : raised round terrace at [0,0] ringed by a moat
//    South  : sunken octagonal arena basin
//    East   : sunken harbor bay opening to the outer sea
//    West   : stepped water channel (3 levels) ending in a waterfall
//    Edges  : outer sea ring with deep cliff walls
// =============================================================

export const HALF = 150; // x,z in [-150, 149]
export const SIZE = 300;
export const Y0 = 20; // bottom of the build volume
export const H = 150; // volume height -> top y = Y0 + H - 1 = 169
export const YTOP = Y0 + H - 1;
export const BASE = 64; // main ground level (top block)
export const SEA = 52; // sea / harbor water level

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
const Z_SEA = 1, Z_LAND = 2, Z_MOUNT = 3, Z_PLATFORM = 4, Z_MOAT = 5, Z_BAY = 6,
  Z_CHANNEL = 7, Z_ARENA = 8, Z_POOL = 9, Z_STREAM = 10;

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

// ---------- layout constants (shared with later phases) ----------
export const LAYOUT = {
  platformR: 34, platformTop: BASE + 12, // central terrace
  moatR: 48, moatWater: BASE - 1,
  basin: { x: 0, z: -64, r: 15 }, // pool behind the tree
  gorge: { halfW: 9, z1: -114, zDrop: -86, upperWater: BASE + 30 },
  mountain: { x: 0, z: -128, rx: 150, rz: 78, peak: 88 },
  arena: { x: 0, z: 100, floor: BASE - 6, floorR: 26, outerR: 44 },
  bay: { x: 100, z: 12, rx: 44, rz: 52, floor: SEA - 8 },
  west: { edgeX: -58, levels: [[-40, BASE], [25, BASE - 3], [999, BASE - 6]] },
  springs: [[-118, 1], [1, -70], [-1, -40]], // [coord, side] -> outer waterfalls
};

const octDist = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) / 1.35);
const westCenter = (z) => -100 + 8 * Math.sin(z / 23);

// ---------- per-column terrain description ----------
function westGround(z, x = 0) {
  const j = fbm(x, z, 9, 12) * 6;
  for (const [zMax, g] of LAYOUT.west.levels) if (z < zMax + j) return g;
  return BASE - 6;
}

function column(x, z) {
  const L = LAYOUT;
  const e = Math.min(x + HALF, HALF - 1 - x, z + HALF, HALF - 1 - z);
  let col = { top: BASE, water: -1, zone: Z_LAND };

  // --- mountain (north) ---
  const mdx = (x - L.mountain.x) / L.mountain.rx;
  const mdz = Math.max(0, z - L.mountain.z) / L.mountain.rz; // flat behind the peak
  const md = Math.sqrt(mdx * mdx + mdz * mdz) + fbm(x, z, 26, 3) * 0.12;
  let mountainH = 0;
  if (md < 1) {
    const raw = L.mountain.peak * Math.pow(1 - md, 1.15) + fbm(x, z, 9, 5) * 6 * (1 - md);
    const t = raw / 11, fl = Math.floor(t), f = t - fl; // terraces: flat ledges + steep steps
    mountainH = Math.max(0, Math.round((fl + (f < 0.55 ? 0 : (f - 0.55) / 0.45)) * 11));
  }

  // --- outer sea ring ---
  const coast = (z < -100 ? 3 : 10) + (fbm(x, z, 18, 1) + 1) * 2.5;
  if (e < coast && mountainH < 6) {
    col = { top: 40 + Math.round(fbm(x, z, 12, 2) * 3), water: SEA, zone: Z_SEA };
    if (e === 0) col = { top: BASE - 1, water: -1, zone: Z_SEA, rim: true }; // sea wall keeps outside water out
    return col;
  }

  // --- west terraces ---
  if (x < L.west.edgeX + fbm(x, z, 14, 4) * 4) col.top = westGround(z, x);

  // --- mountain overrides ---
  if (mountainH > 0 && BASE + mountainH > col.top) {
    col.top = BASE + mountainH;
    col.zone = Z_MOUNT;
  }

  // --- central gorge with upper pool + waterfall ---
  const g = L.gorge;
  const gw = g.halfW + fbm(x, z, 10, 6) * 2;
  if (Math.abs(x) < gw && z > g.z1 && z < L.basin.z && col.zone === Z_MOUNT) {
    if (z < g.zDrop) {
      if (col.top > g.upperWater) col = { top: g.upperWater - 3, water: g.upperWater, zone: Z_POOL };
    } else {
      col = { top: BASE - 5, water: L.moatWater, zone: Z_POOL };
    }
  }

  // --- harbor bay (east) ---
  const b = L.bay;
  const bd = Math.hypot((x - b.x) / b.rx, (z - b.z) / b.rz) + fbm(x, z, 15, 8) * 0.08;
  const mouth = x > b.x + 10 && Math.abs(z - (b.z + 12)) < 18;
  if (bd < 1 || mouth) col = { top: b.floor + Math.round(fbm(x, z, 8, 9) * 2), water: SEA, zone: Z_BAY };

  // --- central terrace, moat, basin ---
  const r = Math.hypot(x, z);
  const bs = L.basin;
  if (r <= L.platformR) col = { top: L.platformTop, water: -1, zone: Z_PLATFORM };
  else if (r <= L.moatR || Math.hypot(x - bs.x, z - bs.z) <= bs.r ||
    (Math.abs(x) < bs.r && z < 0 && z > bs.z)) {
    if (col.zone !== Z_POOL || z > g.zDrop) col = { top: BASE - 5, water: L.moatWater, zone: Z_MOAT };
  }

  // --- arena basin (south) ---
  const a = L.arena;
  const od = octDist(x - a.x, z - a.z);
  if (od < a.outerR) {
    if (od < a.floorR) col = { top: a.floor, water: -1, zone: Z_ARENA };
    else if (od < a.outerR - 6) {
      col = { top: Math.min(BASE, a.floor + 1 + Math.floor((od - a.floorR) / 2)), water: -1, zone: Z_ARENA };
    } else col = { top: BASE, water: -1, zone: Z_ARENA };
  }

  // --- west stepped channel ---
  if (z > -82 && z < HALF) {
    const lake = z > 25 ? 12 : 0;
    const w = 13 + lake + fbm(x, z, 16, 10) * 4;
    if (Math.abs(x - westCenter(z)) < w) {
      const ground = westGround(z, x);
      col = { top: ground - 4 + Math.round(fbm(x, z, 6, 11)), water: ground - 1, zone: Z_CHANNEL };
    }
  }
  return col;
}

// ---------- materials per block ----------
function rockMat(x, y, z) {
  const n = hash(x, y, z, 21), p = vnoise(x + y * 3, z - y * 2, 7, 22);
  if (p > 0.78) return n < 0.5 ? M.mossy_cobble : M.moss;
  if (n < 0.52) return M.stone;
  if (n < 0.72) return M.andesite;
  if (n < 0.84) return M.cobble;
  if (n < 0.93) return M.tuff;
  return M.mossy_cobble;
}
function brickMat(x, y, z) {
  const n = hash(x, y, z, 31);
  return n < 0.74 ? M.stone_bricks : n < 0.9 ? M.mossy_stone_bricks : M.cracked_stone_bricks;
}
function deepMat(x, y, z) {
  return y < 34 + Math.floor(hash(x, 0, z, 41) * 4) ? M.deepslate : M.stone;
}

// ---------- PHASE 1: terrain, water, borders ----------
export function* phase1(G) {
  const cols = new Array(SIZE * SIZE);
  const ci = (x, z) => (x + HALF) * SIZE + (z + HALF);
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) cols[ci(x, z)] = column(x, z);
    if ((x & 7) === 0) yield;
  }
  const C = (x, z) => (x < -HALF || x >= HALF || z < -HALF || z >= HALF ? null : cols[ci(x, z)]);
  const wet = (c) => c && (c.zone === Z_MOAT || c.zone === Z_BAY || c.zone === Z_POOL);

  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      const c = cols[ci(x, z)];
      let minN = c.top, nearWet = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const n = C(x + dx, z + dz);
        if (!n) continue;
        minN = Math.min(minN, n.top);
        if (wet(n)) nearWet = true;
      }
      const ledge = c.top - minN <= 1; // flat ground on top
      const built = c.zone === Z_PLATFORM || c.zone === Z_ARENA ||
        (nearWet && c.water < 0 && c.zone !== Z_MOUNT) || c.rim;

      for (let y = Y0; y <= c.top; y++) {
        const depth = c.top - y;
        let m;
        if (built) {
          m = depth === 0 && c.zone === Z_PLATFORM ? M.smooth_stone
            : depth === 0 && c.zone === Z_ARENA && c.top < BASE ? M.stone_bricks
            : depth === 0 && !c.rim && c.zone !== Z_ARENA ? M.grass
            : y < c.top - 14 ? deepMat(x, y, z) : brickMat(x, y, z);
          if (c.zone === Z_ARENA && depth === 0 && c.top === BASE) m = M.grass;
        } else if (c.water > c.top) {
          // underwater floor
          m = depth === 0 ? (c.zone === Z_SEA || c.zone === Z_BAY
            ? (hash(x, 1, z, 51) < 0.8 ? M.sand : M.gravel)
            : (hash(x, 1, z, 52) < 0.6 ? M.gravel : M.clay))
            : depth < 3 ? (c.zone === Z_SEA || c.zone === Z_BAY ? M.sand : M.dirt) : deepMat(x, y, z);
          if (m === M.sand && depth > 0) m = M.stone; // no floating sand on cave edges
          if (depth === 1 && (c.zone === Z_SEA || c.zone === Z_BAY)) m = M.sand;
        } else if (c.zone === Z_MOUNT) {
          if (ledge && depth === 0) m = hash(x, y, z, 61) < 0.85 ? M.grass : M.moss;
          else if (ledge && depth < 3) m = M.dirt;
          else m = y < 36 ? M.deepslate : rockMat(x, y, z);
        } else {
          // natural land / cliffs
          const face = c.top - minN > 2;
          if (depth === 0) m = M.grass;
          else if (depth < 4) m = face && vnoise(x + y, z - y, 5, 71) > 0.7 ? M.moss : M.dirt;
          else if (face && vnoise(x + y * 2, z + y, 6, 72) > 0.72) m = M.mossy_cobble;
          else m = deepMat(x, y, z);
        }
        G.set(x, y, z, m);
      }
      for (let y = c.top + 1; y <= c.water; y++) G.set(x, y, z, M.water);
      // lily pads on calm inner water
      if ((c.zone === Z_CHANNEL || c.zone === Z_MOAT) && c.water > c.top + 1 && hash(x, 2, z, 81) < 0.05)
        G.set(x, c.water + 1, z, M.lily);
    }
    if ((x & 3) === 0) yield;
  }

  // --- outer waterfalls: small spring channels that spill off the plateau edge ---
  const spring = (x1, z1, dx, dz) => {
    // walk outward from (x1,z1) until we leave the plateau, carving a 3-wide trench
    for (let i = 0; i < 40; i++) {
      const x = x1 + dx * i, z = z1 + dz * i;
      const c = C(x, z);
      if (!c || c.zone === Z_SEA) break;
      for (let w = -1; w <= 1; w++) {
        const tx = x + (dz !== 0 ? w : 0), tz = z + (dx !== 0 ? w : 0);
        const cc = C(tx, tz);
        if (!cc || cc.zone === Z_SEA) continue;
        G.set(tx, cc.top, tz, M.water);
        G.set(tx, cc.top - 1, tz, M.mossy_cobble);
      }
    }
  };
  spring(-118, 128, 0, 1); // south edge, left of the arena
  spring(128, -88, 1, 0); // east edge
  spring(-128, -40, -1, 0); // west edge (from the channel)
  yield;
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
