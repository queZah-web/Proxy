// Renders the generated spawn to PNG images (isometric + top-down map)
// and prints how many /fill commands the in-game build will need.
// Usage: node tools/preview.mjs [outDir]
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { Grid, M, MAT_NAMES, HALF, SIZE, Y0, YTOP } from "../behavior_pack/scripts/generator.js";
import { generate } from "../behavior_pack/scripts/spawn.js";
import { boxes } from "../behavior_pack/scripts/boxes.js";

const out = process.argv[2] || "preview";
mkdirSync(out, { recursive: true });

const G = new Grid();
for (const _ of generate(G));
// optional view rotation (0 = front, 1/2/3 = rotated 90/180/270 degrees)
const ROT = Number(process.env.ROT || 0);
if (ROT) {
  const src = G.d.slice();
  const rot = (x, z) => { for (let i = 0; i < ROT; i++) [x, z] = [-1 - z, x]; return [x, z]; };
  for (let x = -HALF; x < HALF; x++)
    for (let z = -HALF; z < HALF; z++) {
      const [sx, sz] = rot(x, z);
      const a = G.idx(x, Y0, z), b = G.idx(sx, Y0, sz);
      for (let k = 0; k < YTOP - Y0 + 1; k++) G.d[a + k] = src[b + k];
    }
}
const SUF = ROT ? `_rot${ROT}` : "";
// optional cut-away: YCUT=70 removes everything above that height
if (process.env.YCUT) for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) for (let y = Number(process.env.YCUT) + 1; y <= YTOP; y++) G.d[G.idx(x, y, z)] = M.air;

// ---------- colors ----------
const COLORS = {
  stone: [125, 125, 125], deepslate: [77, 77, 82], dirt: [134, 96, 67], grass: [104, 156, 64],
  moss: [89, 109, 45], mossy_cobble: [100, 118, 90], cobble: [118, 118, 118], andesite: [136, 136, 137],
  tuff: [108, 109, 102], gravel: [131, 127, 126], sand: [219, 207, 163], clay: [160, 166, 179],
  water: [52, 110, 200], stone_bricks: [122, 121, 122], mossy_stone_bricks: [108, 122, 95],
  cracked_stone_bricks: [117, 116, 117], lily: [32, 128, 48], coarse_dirt: [119, 85, 59],
  smooth_stone: [190, 190, 190], podzol: [92, 63, 24], calcite: [223, 224, 220],
  quartz: [236, 230, 223], smooth_quartz: [236, 230, 223], white_concrete: [207, 213, 214],
  purple_concrete: [100, 31, 156], amethyst: [133, 97, 191], sea_lantern: [172, 199, 190],
  quartz_pillar: [233, 228, 220], quartz_bricks: [230, 224, 216], chiseled_quartz: [228, 222, 212],
  cyan_concrete: [21, 119, 136], light_gray_concrete: [142, 142, 134], amethyst_cluster: [170, 130, 220],
  purpur: [169, 125, 169], stripped_birch: [196, 176, 118], leaves_oak: [60, 120, 40],
  leaves_azalea: [80, 135, 55], leaves_dark: [45, 95, 35], leaves_flower: [110, 130, 80],
  stairs_n: [236, 230, 223], stairs_s: [236, 230, 223], stairs_e: [236, 230, 223], stairs_w: [236, 230, 223],
  purple_glass: [150, 70, 220], cyan_glass: [60, 200, 220], crying_obsidian: [70, 20, 110],
  iron_block: [220, 220, 220], beacon: [120, 220, 220], spruce_planks: [114, 84, 48],
  dark_oak_planks: [66, 43, 20], spruce_log: [58, 37, 16], spruce_fence: [114, 84, 48],
  white_wool: [234, 236, 237], purple_wool: [122, 42, 173], blue_wool: [53, 57, 157],
  deepslate_tiles: [54, 54, 55], deepslate_bricks: [70, 70, 71], polished_deepslate: [72, 72, 73],
  polished_andesite: [132, 135, 134], red_terracotta: [143, 61, 46], gold_block: [246, 208, 61],
  iron_bars: [140, 140, 140], barrel: [134, 100, 58],
  end_rod: [250, 250, 240], lantern: [255, 200, 90], oak_log: [100, 78, 46], dark_oak_log: [60, 46, 26],
  cherry_leaves: [229, 160, 210], magenta_wool: [190, 70, 180], flower_red: [200, 30, 30],
  flower_yellow: [240, 220, 40], flower_allium: [180, 110, 230], flower_blue: [90, 120, 230],
  flower_white: [235, 235, 225], flower_bluet: [200, 220, 240], flower_lily: [240, 240, 240],
  short_grass: [96, 150, 58], fern: [80, 130, 50], bush: [90, 130, 50], bush_flower: [150, 120, 160],
  hay_block: [200, 170, 40],
  end_stone: [219, 222, 158], end_bricks: [218, 224, 162], end_stairs_n: [218, 224, 162], end_stairs_s: [218, 224, 162],
  end_stairs_e: [218, 224, 162], end_stairs_w: [218, 224, 162], purpur_pillar: [171, 129, 171],
  blackstone: [42, 35, 40], polished_blackstone: [53, 48, 56], blackstone_bricks: [47, 41, 48],
  chiseled_blackstone: [54, 49, 57], gilded_blackstone: [90, 70, 40], obsidian: [20, 18, 30],
  glowstone: [252, 220, 130], shroomlight: [240, 146, 70], ochre_froglight: [250, 230, 160], pearl_froglight: [235, 200, 240],
  magenta_glass: [200, 90, 210], iron_chain: [60, 65, 75], dark_oak_fence: [66, 43, 20], smooth_sandstone: [223, 214, 170],
  cut_sandstone: [217, 206, 159], moss_carpet: [89, 109, 45], purple_terracotta: [118, 70, 86], cluster_down: [170, 130, 220],
  cherry_log: [55, 33, 44], tinted_glass: [44, 38, 54], budding_amethyst: [132, 96, 186],
  spruce_leaves: [52, 88, 52], birch_log: [216, 215, 210], birch_leaves: [110, 150, 70], glass_pane: [190, 220, 230],
  mangrove_planks: [140, 52, 44], roof_n: [150, 56, 46], roof_s: [128, 46, 38], roof_e: [140, 52, 42], roof_w: [134, 49, 40],
  sb_stairs_n: [122, 121, 122], sb_stairs_s: [122, 121, 122], sb_stairs_e: [122, 121, 122], sb_stairs_w: [122, 121, 122],
  campfire: [230, 150, 60], wheat: [200, 180, 80], farmland: [100, 66, 40], snow: [245, 250, 250], oak_planks: [162, 130, 78],
  red_wool: [160, 39, 34], yellow_wool: [248, 197, 39], lime_wool: [112, 185, 25], orange_wool: [240, 118, 19],
  blue_glass: [60, 80, 220], lime_glass: [120, 200, 40], red_glass: [200, 50, 50], orange_glass: [230, 130, 40],
  chiseled_stone_bricks: [118, 118, 118], fall_water: [90, 150, 230], lantern_hang: [255, 200, 90], pumpkin: [227, 140, 26], melon: [120, 160, 40], grass_path: [148, 122, 72],
  bookshelf: [120, 90, 60], crafting_table: [150, 110, 70], chest: [160, 110, 40], cauldron: [70, 70, 75], enchanting_table: [160, 40, 50],
  brewing_stand: [120, 110, 90], composter: [110, 80, 50], cartography_table: [100, 80, 60], ws_n: [114, 84, 48], ws_s: [114, 84, 48],
  ws_e: [114, 84, 48], ws_w: [114, 84, 48], ladder_n: [150, 120, 70], ladder_s: [150, 120, 70], ladder_e: [150, 120, 70], ladder_w: [150, 120, 70],
  furnace_n: [110, 110, 110], furnace_s: [110, 110, 110], furnace_e: [110, 110, 110], furnace_w: [110, 110, 110],
  red_carpet: [160, 39, 34], brown_carpet: [114, 71, 40], pressure_plate: [114, 84, 48], reeds: [140, 190, 90], carved_pumpkin: [227, 140, 26], leaf_litter: [150, 110, 50], wildflowers: [240, 220, 90], pink_petals: [240, 160, 200],
  firefly_bush: [110, 140, 60], leafy_bush: [80, 120, 45], mushroom_brown: [150, 110, 80], mushroom_red: [200, 40, 40], log_x: [100, 78, 46], log_z: [100, 78, 46],
};
const colorOf = (m) => COLORS[MAT_NAMES[m]] || [255, 0, 255];
const PLANT = new Set([M.air, M.water, M.lily, M.flower_red, M.flower_yellow, M.flower_allium, M.flower_blue, M.flower_white, M.flower_bluet, M.flower_lily, M.short_grass, M.fern, M.end_rod, M.lantern, M.iron_chain, M.moss_carpet, M.cluster_down, M.amethyst_cluster, M.lantern_hang, M.campfire, M.wheat, M.red_carpet, M.brown_carpet, M.pressure_plate, M.ladder_n, M.ladder_s, M.ladder_e, M.ladder_w, M.bush, M.bush_flower, M.reeds, M.leaf_litter, M.wildflowers, M.pink_petals, M.firefly_bush, M.leafy_bush, M.mushroom_brown, M.mushroom_red]);
const transparent = (m) => PLANT.has(m);

// ---------- PNG ----------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function savePNG(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]));
}

// ---------- 3/4 render (camera south-south-east, looking north) ----------
// optional close-up: CROP="x1,z1,x2,z2" SCALE=8
const [CX1, CZ1, CX2, CZ2] = process.env.CROP ? process.env.CROP.split(",").map(Number) : [-HALF, -HALF, HALF - 1, HALF - 1];
const A = Number(process.env.SCALE || 3.2), TH = 45 * Math.PI / 180, EL = 42 * Math.PI / 180;
const ct = Math.cos(TH), st = Math.sin(TH), ce = Math.cos(EL), se = Math.sin(EL);
const proj = (X, Y, Z) => [(X * ct - Z * st) * A, ((X * st + Z * ct) * se - Y * ce) * A];
let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
for (const X of [CX1, CX2 + 1]) for (const Z of [CZ1, CZ2 + 1]) for (const Y of [Y0, YTOP + 1]) {
  const [a, b] = proj(X, Y, Z); mnx = Math.min(mnx, a); mxx = Math.max(mxx, a); mny = Math.min(mny, b); mxy = Math.max(mxy, b);
}
const W = Math.ceil(mxx - mnx) + 40, HH = Math.ceil(mxy - mny) + 40;
const img = Buffer.alloc(W * HH * 3);
for (let i = 0; i < W * HH; i++) { img[i * 3] = 228; img[i * 3 + 1] = 236; img[i * 3 + 2] = 242; }
const P = (X, Y, Z) => { const [a, b] = proj(X, Y, Z); return [a - mnx + 20, b - mny + 20]; };

function fillQuad(pts, col, alpha = 1) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(HH - 1, Math.ceil(Math.max(...ys)));
  for (let y = y0; y < y1; y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    if (xs.length < 2) continue;
    const xa = Math.max(0, Math.round(Math.min(...xs))), xb = Math.min(W, Math.round(Math.max(...xs)));
    for (let x = xa; x < xb; x++) {
      const o = (y * W + x) * 3;
      for (let k = 0; k < 3; k++) img[o + k] = alpha >= 1 ? col[k] : img[o + k] * (1 - alpha) + col[k] * alpha;
    }
  }
}
const shade = (c, f, x, y, z) => {
  const v = 0.94 + ((x * 7 + y * 13 + z * 5) % 7) * 0.02;
  return c.map((ch) => Math.min(255, ch * f * v));
};

// collect visible blocks, sort far -> near (painter's algorithm)
const vis = [];
for (let x = CX1; x <= CX2; x++)
  for (let z = CZ1; z <= CZ2; z++)
    for (let y = Y0; y <= YTOP; y++) {
      const m = G.get(x, y, z);
      if (m === M.air) continue;
      const up = G.get(x, y + 1, z), s = G.get(x, y, z + 1), e = G.get(x + 1, y, z);
      const v = m === M.water || m === M.lily
        ? up === M.air || up === M.lily || s === M.air || e === M.air
        : transparent(up) || transparent(s) || transparent(e) || z === CZ2 || x === CX2;
      if (v) vis.push([(x * st + z * ct) * ce + y * se, x, y, z, m]);
    }
vis.sort((a, b) => a[0] - b[0]);
const buckets = new Map([[0, vis.flatMap((v) => v.slice(1))]]);
for (const k of [...buckets.keys()].sort((a, b) => a - b)) {
  const b = buckets.get(k);
  for (let i = 0; i < b.length; i += 4) {
    const [x, y, z, m] = [b[i], b[i + 1], b[i + 2], b[i + 3]];
    const c = colorOf(m);
    const alpha = m === M.water ? 0.78 : 1;
    if (m === M.lily) {
      fillQuad([P(x + 0.2, y + 0.1, z + 0.2), P(x + 0.8, y + 0.1, z + 0.2), P(x + 0.8, y + 0.1, z + 0.8), P(x + 0.2, y + 0.1, z + 0.8)], c);
      continue;
    }
    const s = G.get(x, y, z + 1), e = G.get(x + 1, y, z), up = G.get(x, y + 1, z);
    const showS = m === M.water ? s === M.air : transparent(s) || z === HALF - 1;
    const showE = m === M.water ? e === M.air : transparent(e) || x === HALF - 1;
    const showT = m === M.water ? up !== M.water : transparent(up);
    if (showS) fillQuad([P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], shade(c, 0.78, x, y, z), alpha);
    if (showE) fillQuad([P(x + 1, y, z), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z)], shade(c, 0.62, x, y, z), alpha);
    if (showT) fillQuad([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], shade(c, 1, x, y, z), alpha);
  }
}
savePNG(`${out}/spawn_view${SUF}.png`, W, HH, img);

// ---------- top-down map ----------
const S = 3, mw = SIZE * S;
const map = Buffer.alloc(mw * mw * 3);
for (let x = -HALF; x < HALF; x++)
  for (let z = -HALF; z < HALF; z++) {
    let y = YTOP;
    while (y > Y0 && G.get(x, y, z) === M.air) y--;
    const m = G.get(x, y, z);
    let yw = y; // look below lily
    const hN = (() => { let t = YTOP; while (t > Y0 && G.get(x, t, z - 1) === M.air) t--; return t; })();
    const f = Math.max(0.55, Math.min(1.25, 1 + (y - hN) * 0.08)) * (0.75 + (yw - Y0) / (YTOP - Y0) * 0.5);
    const c = colorOf(m).map((v) => Math.min(255, v * f));
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const o = (((z + HALF) * S + j) * mw + (x + HALF) * S + i) * 3;
      map[o] = c[0]; map[o + 1] = c[1]; map[o + 2] = c[2];
    }
  }
savePNG(`${out}/spawn_map${SUF}.png`, mw, mw, map);

// ---------- fill command count (same 3 passes as in-game) ----------
const LATE = new Set(["water", "lily", "sand", "gravel", "flower_red", "flower_yellow", "flower_allium",
  "flower_blue", "flower_white", "flower_bluet", "flower_lily", "short_grass", "fern", "bush", "bush_flower",
  "lantern", "end_rod", "amethyst_cluster"].map((n) => M[n]));
let n = 0;
for (const [inc, td] of [[(m) => m !== M.air && !LATE.has(m), false], [(m) => m === M.air, true], [(m) => LATE.has(m), false]])
  for (const b of boxes(G, -HALF, -HALF, HALF - 1, HALF - 1, inc, td)) if (b) n++;
console.log(`${n} fill commands`);
