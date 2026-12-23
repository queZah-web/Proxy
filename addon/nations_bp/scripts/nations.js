// The 12 spawns. Every plan is drawn with its gate towards +z (the neutral
// city) and stays inside R + 4 blocks from its centre.
import { MONUMENTS } from "./monuments.js";
import * as A from "./arch.js";
const { TILE, TREE, WALL, house, lamp, bench, flagpole, meadow, bed, pond, eaves, irimoya, hip, cone, onion, stairRing, blob } = A;

export const R = 48; // the wall
const GAP = 5; // half width of the gate

/* ---------- shared pieces ---------- */
function paths(p, S, { w = 4, cross = true } = {}) {
  p.box(-w, 0, -R + 2, w, 0, R + 4, S.path).box(-w - 1, 0, -R + 2, -w - 1, 0, R + 4, S.kerb).box(w + 1, 0, -R + 2, w + 1, 0, R + 4, S.kerb);
  if (cross) p.box(-R + 4, 0, -2, R - 4, 0, 2, S.path).box(-R + 4, 0, -3, R - 4, 0, -3, S.kerb).box(-R + 4, 0, 3, R - 4, 0, 3, S.kerb).box(-w, 0, -3, w, 0, 3, S.path);
  // scattered second tone keeps big floors alive
  for (let z = -R + 2; z <= R + 4; z++) for (let x = -w; x <= w; x++) if (A.noise(x, 1, z) < 0.16) p.set(x, 0, z, S.path2);
  if (cross) for (let x = -R + 4; x <= R - 4; x++) for (let z = -2; z <= 2; z++) if (A.noise(x, 1, z) < 0.16) p.set(x, 0, z, S.path2);
}
function plaza(p, S, r) {
  p.cyl(0, 0, r + 0.4, 0, 0, S.kerb).cyl(0, 0, r - 0.6, 0, 0, S.path);
  p.cyl(0, 0, r - 3.4, 0, 0, S.accent, r - 4.4);
}
const flagsAtGate = (p, id, base) => { flagpole(p, -14, 41, id, 12, base); flagpole(p, 8, 41, id, 12, base); };
/** Houses on both sides, doors to the avenue. */
function row(p, S, x, zs, a, b, opt, side = 0) {
  zs.forEach((z, i) => {
    for (const s of side ? [side] : [-1, 1]) {
      house(p.at(s * x, 0, z, s > 0 ? 1 : 3), S, a, b, { ...opt, kind: i + (s > 0 ? 1 : 0) });
      const d = x - b - 1;
      p.box(Math.min(s * 6, s * d), 0, z - 1, Math.max(s * 6, s * d), 0, z + 1, S.path);
    }
  });
}
const both = (fn) => { for (const s of [-1, 1]) fn(s); };
/** Two gate towers and a lintel. */
function gate(p, { body, base, cap, T, h = 10, top = "flat", light = "lantern~", band = body, w = 3 }) {
  both((s) => {
    const x = s * (GAP + w + 1);
    p.box(x - w, 1, R - w, x + w, h, R + w, body).box(x - w, 1, R - w, x + w, 1, R + w, base);
    stairRing(p, x - w - 1, R - w - 1, x + w + 1, R + w + 1, h, `${T.st}`, "^");
    p.box(x - w, h, R - w, x + w, h, R + w, T.bl).walls(x - w, h - 2, R - w, x + w, h - 2, R + w, band);
    for (const z of [R - w, R + w]) p.box(x, 3, z, x, 5, z, "glass_pane");
    if (top === "flat") for (let i = -w - 1; i <= w + 1; i += 2) for (const e of [-w - 1, w + 1]) p.set(x + i, h + 1, R + e, cap).set(x + e, h + 1, R + i, cap);
    else if (top === "hip") hip(p, x - w - 1, R - w - 1, x + w + 1, R + w + 1, h + 1, T, "gold_block");
    else if (top === "cone") p.cyl(x, R, w + 1.3, h + 1, h + 1, T.bl), cone(p, x, R, w + 1, h + 2, T, "gold_block", 1.8);
    else if (top === "onion") p.cyl(x, R, w - 0.6, h + 1, h + 2, body), onion(p, x, R, w - 0.2, h + 3, T.bl);
  });
  p.box(-GAP, h - 3, R - 1, GAP, h - 1, R + 1, body).box(-GAP, h - 2, R + 1, GAP, h - 2, R + 1, band).box(-GAP, h - 2, R - 1, GAP, h - 2, R - 1, band);
  p.box(-GAP, h, R - 1, GAP, h, R + 1, T.sl).box(-GAP, 1, R - 3, GAP, h - 4, R + 3, "air");
  both((s) => {
    for (let k = 0; k < 2; k++) p.box(s * (GAP - k), h - 4 - 0, R - 1, s * (GAP - k), h - 4, R + 1, `${T.st}@${s > 0 ? "e" : "w"}^`);
    p.set(s * 2, h - 4, R, light);
  });
}
function lawnTrees(p, list, kind) { for (const [x, z] of list) both((s) => TREE[kind](p, s * x, z)); }
function lamps(p, kind, x = 7, zs = [36, 28, 20, 12, -12, -20]) { for (const z of zs) both((s) => lamp(p, s * x, z, kind)); }
/** Raised platform with front stairs. */
function terrace(p, x0, z0, x1, z1, h, T, wide = 4) {
  for (let i = 0; i < h; i++) p.box(x0, 1 + i, z0, x1, 1 + i, z1, T.bl);
  for (let i = 0; i < h; i++) p.box(-wide, 1 + i, z1 + 1, wide, 1 + i, z1 + h - i, T.bl).box(-wide, 1 + i, z1 + h - i, wide, 1 + i, z1 + h - i, `${T.st}@n`);
}
function stall(p, wool, wood = "spruce") {
  for (const x of [-2, 2]) for (const z of [-1, 1]) p.box(x, 1, z, x, 3, z, `${wood}_fence`);
  p.box(-1, 1, 1, 1, 1, 1, "barrel").box(-1, 1, -1, 0, 1, -1, "composter");
  for (let x = -3; x <= 3; x++) p.box(x, 4, -2, x, 4, 2, x & 1 ? wool : "white_wool");
  p.box(-2, 5, -1, 2, 5, 1, "white_carpet").set(0, 3, 0, "lantern~");
}

/* ---------- Japan ---------- */
const JP = { base: "stone_bricks", wall: "smooth_quartz", post: "dark_oak_log", beam: "stripped_dark_oak_log", glass: "birch_trapdoor@s!", floor: "spruce_planks", T: TILE.slate, ridge: TILE.calcite,
  light: "lantern~", carpet: "red_carpet", path: "gravel", path2: "light_gray_concrete_powder", kerb: "polished_andesite", accent: "polished_diorite" };
/** Walls with posts, paper screens and lanterns, under sweeping eaves. */
function hall(p, x0, z0, x1, z1, y, h, S, { door = 1, red = S.post, base = "" } = {}) {
  p.walls(x0, y, z0, x1, y + h - 1, z1, S.wall).box(x0 + 1, y, z0 + 1, x1 - 1, y + h - 1, z1 - 1, "air");
  if (base) p.walls(x0, y, z0, x1, y, z1, base);
  const mx = (x0 + x1) / 2;
  for (let x = x0; x <= x1; x++) {
    const k = Math.min(x - x0, x1 - x), post = k % 4 === 0;
    for (const z of [z0, z1]) if (post) p.box(x, y, z, x, y + h - 1, z, red);
    else if (k % 4 === 2 && h > 3) for (const z of [z0, z1]) p.box(x - 0, y + 1, z, x, y + h - 2, z, S.screen ?? "glass_pane");
  }
  for (let z = z0; z <= z1; z++) {
    const k = Math.min(z - z0, z1 - z);
    for (const x of [x0, x1]) if (k % 4 === 0) p.box(x, y, z, x, y + h - 1, z, red);
    else if (k % 4 === 2 && h > 3) p.box(x, y + 1, z, x, y + h - 2, z, S.screen ?? "glass_pane");
  }
  p.walls(x0, y + h - 1, z0, x1, y + h - 1, z1, S.beam2 ?? S.beam);
  if (door) p.box(Math.ceil(mx - door), y, z1, Math.floor(mx + door), y + Math.min(3, h - 1) - 1, z1, "air");
}
const hangers = (p, x0, z0, x1, z1, y, step = 4, t = "lantern~") => {
  for (let x = x0; x <= x1; x += step) p.set(x, y, z0, t).set(x, y, z1, t);
  for (let z = z0 + step; z < z1; z += step) p.set(x0, y, z, t).set(x1, y, z, t);
};
function pagoda(p, S, y0, tiers, r0, wallH = 4) {
  let y = y0;
  for (let i = 0; i < tiers; i++) {
    const r = r0 - i;
    hall(p, -r, -r, r, r, y, wallH, S, { door: 1, red: S.pillar ?? S.post });
    p.box(-r + 1, y - 1, -r + 1, r - 1, y - 1, r - 1, S.floor);
    const e = r + 3;
    p.box(-e + 1, y + wallH, -e + 1, e - 1, y + wallH, e - 1, `${S.T.sl}^`);
    const up = eaves(p, -e, -e, e, e, y + wallH, S.T, S.ridge, Math.min(4, e));
    hangers(p, -e + 1, -e + 1, e - 1, e - 1, y + wallH - 1, (e - 1) * 2);
    p.set(0, y + wallH - 1, 0, "lantern~");
    y = up + 0;
    if (i < tiers - 1) p.box(-r + 1, y, -r + 1, r - 1, y, r - 1, S.T.bl).walls(-r, y, -r, r, y, r, `${S.T.sl}`), (y += 1);
  }
  const r = r0 - tiers + 1;
  const top = hip(p, -r + 1, -r + 1, r - 1, r - 1, y, S.T);
  p.box(0, top + 1, 0, 0, top + 7, 0, "gold_block").box(-1, top + 2, 0, 1, top + 2, 0, "gold_block").box(0, top + 2, -1, 0, top + 2, 1, "gold_block").set(0, top + 8, 0, "end_rod");
}
function japan(p) {
  const S = { ...JP, screen: "yellow_stained_glass_pane", pillar: "red_concrete" };
  paths(p, S);
  // stone courtyard
  p.box(-17, 0, -12, 17, 0, 34, "polished_andesite").box(-16, 0, -11, 16, 0, 33, "stone_bricks");
  for (let x = -16; x <= 16; x++) for (let z = -11; z <= 33; z++) { const v = A.noise(x, 2, z); if (v < 0.3) p.set(x, 0, z, v < 0.12 ? "andesite" : v < 0.22 ? "polished_andesite" : "cracked_stone_bricks"); }
  p.box(-2, 0, 8, 2, 0, 34, "smooth_stone").box(-2, 0, -12, 2, 0, -8, "smooth_stone");
  A.cityWall(p, R, GAP, WALL.tiled(S.T, "smooth_quartz", "dark_oak_log", "stone_bricks"));
  // gatehouse with a room over the passage
  p.box(-13, 1, 44, 13, 1, 52, "stone_bricks");
  hall(p, -12, 45, 12, 51, 2, 5, S, { door: 0, red: "red_concrete" });
  p.box(-GAP + 1, 1, 43, GAP - 1, 5, 53, "air").box(-GAP + 1, 0, 43, GAP - 1, 0, 53, "smooth_stone");
  for (const x of [-GAP, GAP]) p.box(x, 1, 43, x, 6, 53, "red_concrete");
  p.box(-GAP, 6, 45, GAP, 6, 51, "dark_oak_planks");
  eaves(p, -15, 42, 15, 54, 7, S.T, S.ridge, 4);
  p.box(-11, 7, 46, 11, 9, 50, "dark_oak_planks");
  hall(p, -9, 46, 9, 50, 10, 4, S, { door: 0, red: "red_concrete" });
  irimoya(p, -12, 43, 12, 53, 14, S.T, S.ridge, "smooth_quartz", 4);
  for (const x of [-10, -7, 7, 10]) for (const z of [43, 53]) p.set(x, 6, z, "lantern~");
  p.set(-2, 5, 48, "lantern~").set(2, 5, 48, "lantern~");
  flagpole(p, -14, 37, "japan", 12);
  flagpole(p, 8, 37, "japan", 12);
  // the great cherry in its round bed
  p.cyl(0, 0, 8.4, 0, 0, "smooth_stone").cyl(0, 0, 7.4, 0, 1, "polished_diorite").cyl(0, 0, 6.4, 1, 1, "moss_block").cyl(0, 0, 7.4, 2, 2, "smooth_quartz_slab", 6.4);
  const up = p.at(0, 1, 0);
  TREE.cherryBig(up, 0, 0);
  for (const [x, z] of [[4, 3], [-4, -3], [-3, 4], [3, -4]]) up.set(x, 1, z, "pink_tulip");
  both((s) => { p.set(s * 9, 1, 0, "lantern").set(0, 1, s * 9, "lantern"); bench(p, s * 11, 5, s > 0 ? "e" : "w", TILE.dark); });
  // main hall: two roofs on a stone terrace
  p.box(-15, 1, -31, 15, 2, -13, "stone_bricks").walls(-15, 2, -31, 15, 2, -13, "polished_andesite");
  for (let i = 0; i < 2; i++) p.box(-4, 1, -12 + i, 4, 2 - i, -12 + i, "stone_bricks").box(-4, 2 - i, -12 + i, 4, 2 - i, -12 + i, "stone_brick_stairs@n");
  both((s) => p.box(s * 5, 1, -12, s * 5, 2, -10, "polished_andesite").set(s * 5, 3, -10, "lantern"));
  for (let x = -15; x <= 15; x++) if (Math.abs(x) > 5) p.set(x, 3, -13, "dark_oak_fence");
  hall(p, -12, -29, 12, -16, 3, 6, S, { door: 2, red: "red_concrete" });
  p.box(-11, 2, -28, 11, 2, -17, "spruce_planks");
  eaves(p, -15, -32, 15, -13, 9, S.T, S.ridge, 5);
  p.box(-11, 9, -28, 11, 9, -17, "dark_oak_planks");
  hall(p, -9, -26, 9, -19, 13, 4, S, { door: 0, red: "red_concrete" });
  p.box(-10, 12, -27, 10, 12, -18, "dark_oak_planks");
  irimoya(p, -13, -30, 13, -15, 17, S.T, S.ridge, "smooth_quartz", 5);
  hangers(p, -14, -31, 14, -14, 8, 4);
  hangers(p, -12, -29, 12, -16, 16, 12);
  p.box(-2, 14, -19, 2, 15, -19, "orange_stained_glass");
  both((s) => { // red and black banners, inside lamps
    p.box(s * 7, 4, -15, s * 7, 8, -15, "red_wool").set(s * 7, 6, -15, "black_wool");
    p.box(s * 6, 7, -22, s * 6, 8, -22, "iron_chain").set(s * 6, 6, -22, "lantern~");
    p.box(s * 10, 3, -27, s * 10, 4, -27, "bookshelf").set(s * 9, 3, -27, "barrel");
  });
  p.box(-1, 3, -28, 1, 3, -26, "red_carpet").box(-1, 2, -26, 1, 2, -17, "red_wool").box(-1, 3, -28, 1, 3, -28, "dark_oak_stairs@n").set(0, 5, -28, "gold_block");
  // pagoda behind the hall
  p.box(-9, 1, -47, 9, 1, -33, "stone_bricks");
  pagoda(p.at(0, 1, -40), { ...S, screen: "yellow_stained_glass_pane" }, 1, 5, 6, 5);
  // side halls and small houses
  both((s) => {
    const q = p.at(s * 32, 0, 4, s > 0 ? 1 : 3);
    q.box(-13, 1, -7, 13, 1, 7, "stone_bricks").box(-2, 1, 8, 2, 1, 8, "stone_brick_stairs@n");
    hall(q, -11, -5, 11, 5, 2, 5, S, { door: 1 });
    q.box(-10, 1, -4, 10, 1, 4, "spruce_planks").box(-10, 7, 0, 10, 7, 0, "dark_oak_planks").box(-1, 2, -4, 1, 2, -4, "bookshelf");
    irimoya(q, -14, -8, 14, 8, 7, S.T, S.ridge, "smooth_quartz", 5);
    hangers(q, -13, -7, 13, 7, 6, 13);
    for (const x of [-6, 0, 6]) q.set(x, 6, 0, "lantern~");
    const h = p.at(s * 32, 0, -30, s > 0 ? 1 : 3);
    h.box(-9, 1, -7, 9, 1, 7, "stone_bricks").box(-1, 1, 8, 1, 1, 8, "stone_brick_stairs@n");
    hall(h, -7, -5, 7, 5, 2, 4, S);
    h.box(-6, 1, -4, 6, 1, 4, "spruce_planks").box(-6, 6, 0, 6, 6, 0, "dark_oak_planks").set(0, 5, 0, "lantern~").box(3, 2, -4, 5, 2, -4, "barrel");
    irimoya(h, -10, -8, 10, 8, 6, S.T, S.ridge, "smooth_quartz", 4);
    hangers(h, -9, -7, 9, 7, 5, 18);
    p.box(Math.min(s * 17, s * 24), 0, 3, Math.max(s * 17, s * 24), 0, 5, "stone_bricks").box(Math.min(s * 17, s * 24), 0, -31, Math.max(s * 17, s * 24), 0, -29, "stone_bricks");
  });
  // pond garden and bamboo garden
  pond(p, 31, 32, 10, 7, "stone", "sand");
  p.box(30, 1, 24, 32, 1, 40, "dark_oak_slab").box(30, 1, 24, 32, 1, 25, "dark_oak_stairs@s").box(30, 1, 39, 32, 1, 40, "dark_oak_stairs@n").box(30, 1, 26, 32, 1, 38, "dark_oak_planks");
  for (const x of [30, 32]) for (let z = 26; z <= 38; z += 1) p.set(x, 2, z, z % 6 === 2 ? "lantern" : "dark_oak_fence");
  TREE.cherry(p, 21, 38);
  TREE.cherry(p, 42, 23);
  TREE.cherry(p, 41, 41);
  p.box(-43, 0, 22, -20, 0, 43, "moss_block").box(-33, 0, 20, -31, 0, 43, "gravel").box(-43, 0, 32, -20, 0, 34, "gravel");
  for (let x = -43; x <= -20; x++) for (let z = 22; z <= 43; z++) {
    if ((x >= -34 && x <= -30) || (z >= 31 && z <= 35)) continue;
    if (A.noise(x, 7, z) < 0.13) { const h = 6 + Math.floor(A.noise(z, 1, x) * 5); p.box(x, 1, z, x, h, z, "bamboo_block").set(x, h + 1, z, "jungle_leaves").set(x + 1, h, z, "jungle_leaves").set(x, h - 1, z + 1, "jungle_leaves"); }
  }
  p.cyl(-32, 33, 3.4, 0, 0, "polished_andesite").box(-32, 1, 33, -32, 1, 33, "polished_andesite").set(-32, 2, 33, "stone_brick_wall").set(-32, 3, 33, "ochre_froglight").box(-33, 4, 32, -31, 4, 34, "deepslate_tile_slab").set(-32, 5, 33, "deepslate_tile_slab");
  for (const z of [30, 22, 14]) both((s) => lamp(p, s * 13, z, "asian"));
  both((s) => { TREE.cherry(p, s * 21, -15); lamp(p, s * 20, -36, "asian"); blob(p, s * 13, 2, 32, 1, 1, "azalea_leaves"); });
}

/* ---------- China ---------- */
function china(p) {
  const S = { ...JP, wall: "red_concrete", post: "stripped_mangrove_log", beam: "green_glazed_terracotta", beam2: "cyan_terracotta", pillar: "red_terracotta", T: TILE.gold, ridge: TILE.gold, screen: "yellow_stained_glass_pane",
    path: "smooth_stone", path2: "polished_andesite", kerb: "polished_diorite", accent: "red_concrete" };
  p.box(-24, 0, -R + 2, 24, 0, R - 2, "stone").box(-23, 0, -R + 2, 23, 0, R - 2, "polished_andesite");
  for (let x = -20; x <= 20; x += 5) for (let z = -8; z <= 38; z += 5) p.box(x, 0, z, x + 3, 0, z + 3, "smooth_stone");
  paths(p, S);
  A.cityWall(p, R, GAP, WALL.tiled(S.T, "red_terracotta", "red_concrete", "stone_bricks"));
  // fortress gate, three passages
  p.box(-16, 1, 44, 16, 8, 52, "red_terracotta").box(-16, 1, 44, 16, 1, 52, "polished_andesite").box(-17, 9, 43, 17, 9, 53, "smooth_quartz");
  for (const x of [0, -10, 10]) { const w = x ? 1 : 3; p.box(x - w, 1, 44, x + w, x ? 4 : 5, 52, "air"); for (const z of [44, 52]) p.box(x - w, x ? 5 : 6, z, x + w, x ? 5 : 6, z, "gold_block"); p.set(x, x ? 4 : 5, 48, "lantern~"); }
  for (const z of [43, 53]) for (let x = -17; x <= 17; x += 2) p.set(x, 10, z, "diorite_wall");
  hall(p, -12, 45, 12, 51, 10, 4, S, { door: 0, red: "red_concrete" });
  eaves(p, -15, 42, 15, 54, 14, S.T, S.ridge, 4);
  hall(p, -9, 46, 9, 50, 17, 3, S, { door: 0, red: "red_concrete" });
  p.box(-11, 16, 46, 11, 16, 50, S.T.bl);
  irimoya(p, -12, 43, 12, 53, 20, S.T, S.ridge, "red_terracotta", 4);
  hangers(p, -14, 43, 14, 53, 13, 7, "waxed_copper_lantern~");
  flagpole(p, -20, 38, "china"); flagpole(p, 14, 38, "china");
  // centre: bronze incense burner in a ring of water
  p.cyl(0, 0, 9.4, 0, 0, "smooth_quartz").cyl(0, 0, 7.4, 0, 0, "water", 5.4).cyl(0, 0, 7.4, -1, -1, "sea_lantern");
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) p.box(x * 5 - z, 0, z * 5 - x, x * 8 + z, 0, z * 8 + x, "smooth_quartz");
  p.cyl(0, 0, 2.4, 1, 1, "polished_deepslate").cyl(0, 0, 1.4, 2, 3, "waxed_oxidized_cut_copper").cyl(0, 0, 2.4, 4, 4, "gold_block").set(0, 5, 0, "campfire");
  // round temple, triple blue roof on marble terraces
  const q = p.at(0, 0, -28);
  for (let i = 0; i < 3; i++) { q.cyl(0, 0, 18.4 - i * 2.5, 1 + i, 1 + i, "smooth_quartz").cyl(0, 0, 18.4 - i * 2.5, 2 + i, 2 + i, "diorite_wall", 17.4 - i * 2.5); }
  for (let i = 0; i < 3; i++) q.box(-3, 1 + i, 12, 3, 1 + i, 20 - i, "smooth_quartz").box(-3, 1 + i, 20 - i, 3, 1 + i, 20 - i, "smooth_quartz_stairs@n").box(-3, 2 + i, 12, 3, 4, 20 - i, "air").box(-3, 2 + i, 20 - i - 1, 3, 2 + i, 20 - i - 1, i < 2 ? "smooth_quartz_stairs@n" : "air");
  let y = 4;
  for (const [r, h] of [[10, 7], [7.5, 4], [5, 4]]) {
    q.cyl(0, 0, r + 0.4, y, y + h - 1, "red_terracotta", r - 0.7).cyl(0, 0, r + 0.4, y + h - 1, y + h - 1, "blue_glazed_terracotta", r - 0.7).cyl(0, 0, r - 0.7, y, y + h - 1, "air");
    for (let i = 0; i < 24; i++) { const a = ((i + 0.5) * Math.PI) / 12, x = Math.round(r * Math.cos(a)), z = Math.round(r * Math.sin(a)); if (i % 2) q.box(x, y + 1, z, x, y + h - 3, z, "yellow_stained_glass"); else q.box(x, y, z, x, y + h - 2, z, "stripped_mangrove_log"); }
    q.cyl(0, 0, r + 3.4, y + h, y + h, "blue_concrete").cyl(0, 0, r + 1.6, y + h + 1, y + h + 1, "blue_concrete").cyl(0, 0, r + 3.4, y + h - 0, y + h, "gold_block", r + 2.4);
    y += h + 2;
    q.cyl(0, 0, r, y - 1, y - 1, "blue_concrete");
  }
  cone(q, 0, 0, 7, y, TILE.blue, "gold_block", 0.8);
  q.box(-1, 4, 9, 1, 7, 11, "air").set(0, 10, 0, "sea_lantern").cyl(0, 0, 9.3, 3, 3, "red_wool").box(-1, 4, -8, 1, 5, -8, "gold_block").set(0, 6, -8, "end_rod");
  for (const a of [-6, 6]) for (const b of [-6, 6]) q.box(a, 4, b, a, 10, b, "red_concrete").set(a, 9, b + Math.sign(-b), "red_concrete").set(a, 8, b + Math.sign(-b), "lantern~");
  // guardian lions
  both((s) => { const l = p.at(s * 8, 0, 34); l.box(-1, 1, -1, 1, 2, 2, "polished_blackstone").box(0, 3, -1, 0, 4, 1, "gold_block").box(-1, 3, 1, 1, 3, 1, "gold_block").set(0, 5, 1, "gold_block").set(0, 3, 2, "gold_block"); });
  both((s) => {
    for (const z of [22, 2]) {
      const h = p.at(s * 34, 0, z, s > 0 ? 1 : 3);
      h.box(-9, 1, -7, 9, 1, 7, "polished_andesite").box(-1, 1, 8, 1, 1, 8, "polished_andesite_stairs@n");
      hall(h, -7, -5, 7, 5, 2, 5, S, { red: "red_terracotta" });
      h.box(-6, 1, -4, 6, 1, 4, "mangrove_planks").box(-6, 7, 0, 6, 7, 0, "mangrove_planks").set(0, 6, 0, "lantern~").box(3, 2, -4, 5, 3, -4, "bookshelf");
      irimoya(h, -10, -8, 10, 8, 7, S.T, S.ridge, "red_terracotta", 4);
      hangers(h, -9, -7, 9, 7, 6, 9, "waxed_copper_lantern~");
      p.box(Math.min(s * 5, s * 25), 0, z - 1, Math.max(s * 5, s * 25), 0, z + 1, "smooth_stone");
    }
    TREE.cherry(p, s * 27, 38); TREE.spruce(p, s * 40, 38, 10);
    pond(p, s * 34, -28, 8, 9, "stone", "prismarine");
    for (const [a, b] of [[24, -14], [43, -14], [43, -42], [25, -42]]) TREE[b === -14 ? "cherry" : "oak"](p, s * a, b);
  });
  lamps(p, "asian", 7, [28, 20, 12]);
}

/* ---------- western Europe ---------- */
function germany(p) {
  const S = { base: "stone_bricks", wall: "white_terracotta", post: "dark_oak_log", beam: "stripped_dark_oak_log", glass: "glass_pane", floor: "spruce_planks", T: TILE.brick, trim: TILE.dark, sill: "", shutter: "dark_oak_trapdoor", light: "lantern~", carpet: "red_carpet",
    path: "cobblestone", path2: "stone", kerb: "stone_bricks", accent: "polished_andesite" };
  delete S.shutter;
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.battle("stone_bricks", "cobblestone", "stone_brick_slab", TILE.slate, "cone", "polished_andesite"));
  gate(p, { body: "stone_bricks", base: "cobblestone", cap: "stone_bricks", T: TILE.slate, h: 11, top: "cone", band: "polished_andesite" });
  flagsAtGate(p, "germany");
  A.fountain(p, 0, 0, 5, TILE.stone, 2);
  MONUMENTS.germany(p.at(0, 0, -32));
  row(p, fw(S, "oak_planks"), 30, [30, 12], 7, 6, { floors: 2, roof: "steep", jetty: 1 });
  row(p, fw({ ...S, wall: "yellow_terracotta", T: TILE.slate, trim: TILE.dark }, "oak"), 31, [-9], 7, 6, { floors: 3, roof: "steep", jetty: 1 });
  row(p, fw({ ...S, wall: "calcite", T: TILE.brick }, ""), 32, [-31], 6, 6, { floors: 2, roof: "steep", jetty: 1 });
  // clock tower next to the square
  lamps(p, "iron", 8, [36, 28, 18, -16]);
  both((s) => { TREE.oak(p, s * 13, 22); TREE.oak(p, s * 42, 40); TREE.spruce(p, s * 43, 21); TREE.spruce(p, s * 43, 2); TREE.spruce(p, s * 43, -20, 15); TREE.oak(p, s * 20, -42); bench(p, s * 10, 6, s > 0 ? "e" : "w"); });
  [["red_wool", -13, 8, 1], ["black_wool", 13, 8, 3], ["yellow_wool", -13, -9, 1], ["red_wool", 13, -9, 3]].forEach(([w, x, z, t]) => stall(p.at(+x, 0, +z, (+t + 2) % 4), w));
}
const fw = (S, _) => S;

function france(p) {
  const S = { base: "smooth_stone", wall: "calcite", post: "quartz_pillar", beam: "smooth_quartz", glass: "glass_pane", floor: "birch_planks", T: TILE.slate, trim: TILE.quartz, sill: "quartz_stairs", light: "lantern~", carpet: "blue_carpet",
    path: "smooth_sandstone", path2: "birch_planks", kerb: "smooth_quartz", accent: "smooth_quartz" };
  S.path2 = "cut_sandstone";
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.hedge("oak_leaves", TILE.quartz, "sea_lantern"));
  // triumphal arch
  p.box(-12, 1, 44, 12, 16, 52, "calcite").box(-GAP, 1, 44, GAP, 9, 52, "air");
  for (const z of [44, 52]) { p.box(-GAP, 9, z, -GAP, 9, z, "quartz_stairs@w^").box(GAP, 9, z, GAP, 9, z, "quartz_stairs@e^"); both((s) => p.box(s * 8, 3, z, s * 10, 7, z, "chiseled_quartz_block").box(s * 7, 1, z, s * 7, 12, z, "quartz_pillar").box(s * 12, 1, z, s * 12, 12, z, "quartz_pillar")); }
  for (const y of [11, 13, 16]) stairRing(p, -13, 43, 13, 53, y, "quartz_stairs", y === 13 ? "" : "^");
  p.box(-12, 11, 44, 12, 11, 52, "smooth_quartz").box(-12, 17, 44, 12, 17, 52, "smooth_quartz_slab");
  for (let x = -10; x <= 10; x += 4) for (const z of [44, 52]) p.set(x, 14, z, "gold_block");
  p.box(-3, 8, 48, 3, 8, 48, "iron_chain%x").set(0, 7, 48, "lantern~").set(-3, 8, 48, "sea_lantern").set(3, 8, 48, "sea_lantern");
  flagpole(p, -14, 39, "france", 12, "smooth_quartz"); flagpole(p, 8, 39, "france", 12, "smooth_quartz");
  A.fountain(p, 0, 0, 6, TILE.quartz, 2);
  MONUMENTS.france(p.at(0, 0, -30));
  p.box(-12, 0, -44, 12, 0, -16, "smooth_sandstone").walls(-13, 0, -45, 13, 0, -15, "smooth_quartz");
  row(p, S, 33, [31, 13], 7, 5, { floors: 3, roof: "mansard" });
  row(p, { ...S, wall: "smooth_sandstone" }, 33, [-9], 7, 5, { floors: 2, roof: "mansard" });
  // parterres
  both((s) => {
    for (const z of [30, 17]) bed(p, Math.min(s * 9, s * 19), z - 4, Math.max(s * 9, s * 19), z + 4, "smooth_quartz", s * z % 2 ? ["blue_orchid", "white_tulip", "poppy"] : ["cornflower", "oxeye_daisy", "poppy"], "");
    for (const z of [30, 17]) { p.box(s * 14, 1, z, s * 14, 2, z, "oak_leaves"); TREE.cypress(p, s * 14, z, 8); }
    for (let i = 0; i < 4; i++) bed(p, Math.min(s * 18, s * 42), -22 - i * 6, Math.max(s * 18, s * 42), -19 - i * 6, "smooth_quartz", [["cornflower"], ["oxeye_daisy"], ["poppy"], ["allium"]][i]);
    for (const z of [23, 5, -16]) TREE.birch(p, s * 43, z);
    bench(p, s * 11, 7, s > 0 ? "e" : "w", TILE.quartz);
  });
  lamps(p, "iron", 7, [36, 24, 14, -14]);
}

function italy(p) {
  const S = { base: "smooth_sandstone", wall: "smooth_sandstone", post: "cut_sandstone", beam: "cut_sandstone", glass: "glass_pane", floor: "polished_granite", T: TILE.brick, trim: TILE.brick, sill: "", shutter: "dark_oak_trapdoor", light: "lantern~", carpet: "green_carpet",
    path: "polished_granite", path2: "granite", kerb: "smooth_sandstone", accent: "smooth_sandstone" };
  paths(p, S); plaza(p, S, 14);
  A.cityWall(p, R, GAP, WALL.arcade("smooth_sandstone", TILE.brick, "cut_sandstone", "ochre_froglight"));
  gate(p, { body: "smooth_sandstone", base: "cut_sandstone", cap: "cut_sandstone", T: TILE.brick, h: 11, top: "hip", band: "chiseled_sandstone" });
  flagsAtGate(p, "italy", "cut_sandstone");
  A.fountain(p, 0, 0, 7, TILE.sand, 2);
  MONUMENTS.italy(p.at(0, 0, -30));
  // campanile
  const c = p.at(32, 0, -34);
  for (let y = 1; y <= 28; y++) c.cyl(0, 0, 4.3, y, y, y % 7 === 0 ? "smooth_quartz" : "calcite", 3.2);
  for (let y = 1; y <= 26; y += 1) for (let i = 0; i < 12; i++) if (y % 7 > 1) c.set(Math.round(4 * Math.cos((i * Math.PI) / 6)), y, Math.round(4 * Math.sin((i * Math.PI) / 6)), "quartz_pillar");
  c.cyl(0, 0, 5.3, 29, 29, "smooth_quartz").cyl(0, 0, 3.4, 30, 33, "quartz_pillar", 2.6); cone(c, 0, 0, 4.4, 34, TILE.brick, "gold_block", 0.9);
  c.box(-1, 1, 3, 1, 3, 5, "air").set(0, 30, 0, "bell").set(0, 29, 0, "sea_lantern");
  house(p.at(-32, 0, -32, 3), S, 8, 6, { floors: 2, roof: "hip", kind: 2 });
  row(p, S, 32, [30], 7, 6, { floors: 3, roof: "hip" });
  row(p, { ...S, wall: "orange_terracotta" }, 32, [11], 7, 6, { floors: 2, roof: "hip" });
  row(p, { ...S, wall: "white_terracotta" }, 33, [-9], 7, 6, { floors: 2, roof: "hip" });
  both((s) => { for (const z of [34, 27, 20]) TREE.cypress(p, s * 12, z, 11); for (const z of [40, 20, 1]) TREE.cypress(p, s * 43, z, 13); bench(p, s * 11, 7, s > 0 ? "e" : "w", TILE.sand); bed(p, Math.min(s * 15, s * 21), 23, Math.max(s * 15, s * 21), 37, "cut_sandstone", ["poppy", "dandelion", "oxeye_daisy"]); });
  lamps(p, "sand", 7, [36, 24, 16, -14]);
}

/* ---------- north and steppe ---------- */
function russia(p) {
  const S = { base: "cobbled_deepslate", wall: "spruce_planks", post: "spruce_log", beam: "stripped_spruce_log", glass: "glass_pane", floor: "birch_planks", T: TILE.prism, trim: TILE.quartz, sill: "", shutter: "birch_trapdoor", light: "lantern~", carpet: "red_carpet",
    path: "stone_bricks", path2: "polished_andesite", kerb: "red_nether_brick", accent: "calcite" };
  paths(p, S); plaza(p, S, 14);
  A.cityWall(p, R, GAP, WALL.battle("brick_block", "stone_bricks", "smooth_quartz_slab", TILE.prism, "cone", "red_nether_brick"));
  // clock tower gate
  gate(p, { body: "brick_block", base: "stone_bricks", cap: "smooth_quartz", T: TILE.quartz, h: 11, top: "flat", band: "calcite" });
  p.box(-4, 11, 44, 4, 21, 52, "brick_block").walls(-4, 15, 44, 4, 15, 52, "calcite").walls(-4, 21, 44, 4, 21, 52, "calcite");
  for (const z of [44, 52]) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a * a + b * b <= 5) p.set(a, 18 + b, z, a === 0 && b >= 0 || (b === 0 && a >= 0) ? "gold_block" : "black_concrete");
  hip(p, -5, 43, 5, 53, 22, TILE.prism); p.box(-1, 27, 47, 1, 30, 49, "brick_block"); hip(p, -2, 46, 2, 50, 31, TILE.prism); p.box(0, 34, 48, 0, 36, 48, "gold_block").set(0, 37, 48, "redstone_block");
  flagsAtGate(p, "russia");
  p.cyl(0, 0, 5.4, 0, 0, "calcite").cyl(0, 0, 4.4, 1, 1, "stone_bricks").cyl(0, 0, 3.4, 2, 2, "polished_andesite").box(-1, 3, -1, 1, 6, 1, "polished_deepslate").box(0, 7, 0, 0, 12, 0, "calcite").set(0, 13, 0, "gold_block");
  MONUMENTS.russia(p.at(0, 0, -31));
  row(p, S, 31, [31, 13], 7, 6, { floors: 2, roof: "steep" });
  row(p, { ...S, wall: "birch_planks", T: TILE.jade }, 32, [-7], 7, 6, { floors: 2, roof: "steep" });
  both((s) => {
    for (const [x, z] of [[43, 40], [43, 22], [43, 4], [43, -18], [35, -24], [25, -30], [41, -32], [32, -40], [22, -42]]) TREE.spruce(p, s * x, z, 12 + ((x + z) & 3));
    p.box(Math.min(s * 9, s * 20), 0, 18, Math.max(s * 9, s * 20), 0, 38, "snow").box(Math.min(s * 26, s * 45), 0, -45, Math.max(s * 26, s * 45), 0, -20, "podzol");
    for (const z of [34, 26]) TREE.birch(p, s * 16, z);
    bench(p, s * 11, 7, s > 0 ? "e" : "w");
  });
  lamps(p, "iron", 8, [36, 28, 18, -14]);
}
function mongolia(p) {
  const S = { ...JP, path: "packed_mud", path2: "coarse_dirt", kerb: "smooth_sandstone", accent: "light_blue_terracotta" };
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.palisade("stripped_spruce_log", TILE.spruce));
  // steppe gate
  both((s) => { p.box(s * 6, 1, 46, s * 8, 12, 50, "stripped_spruce_log").box(s * 6, 1, 46, s * 8, 2, 50, "stone_bricks").box(s * 7, 6, 51, s * 7, 9, 51, "light_blue_wool").box(s * 7, 6, 45, s * 7, 9, 45, "light_blue_wool"); });
  p.box(-9, 13, 45, 9, 13, 51, "orange_terracotta");
  irimoya(p, -11, 43, 11, 53, 14, TILE.prism, TILE.gold, "orange_terracotta", 4);
  p.set(-3, 12, 48, "lantern~").set(3, 12, 48, "lantern~");
  flagpole(p, -15, 40, "mongolia"); flagpole(p, 9, 40, "mongolia");
  // sacred cairn
  for (let i = 0; i < 5; i++) p.cyl(0, 0, 5.4 - i, 1 + i, 1 + i, i % 2 ? "cobblestone" : "mossy_cobblestone");
  p.box(0, 6, 0, 0, 12, 0, "spruce_fence").set(0, 13, 0, "gold_block");
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; for (let k = 1; k <= 6; k++) p.set(Math.round(k * 1.4 * Math.cos(a)), Math.max(1, 11 - Math.round(k * 1.6)), Math.round(k * 1.4 * Math.sin(a)), ["light_blue_wool", "yellow_wool", "white_wool"][(i + k) % 3]); }
  bigGer(p.at(0, 0, -30), 13, 7);
  both((s) => {
    for (const [x, z, t] of [[27, 30, 1], [38, 17, 1], [26, 9, 1], [37, -5, 1], [27, -20, 1], [38, -34, 1]]) { bigGer(p.at(s * x, 0, z, s > 0 ? 1 : 3), 5, 4); }
    for (const z of [30, 8]) p.box(Math.min(s * 6, s * 20), 0, z - 1, Math.max(s * 6, s * 20), 0, z + 1, "packed_mud");
    // horse yard
    p.walls(Math.min(s * 32, s * 43), 1, 28, Math.max(s * 32, s * 43), 1, 40, "spruce_fence").box(s * 35, 1, 30, s * 38, 1, 31, "hay_block").set(s * 41, 1, 38, "hay_block").set(s * 32, 1, 34, "air");
    const c = p.at(s * 14, 0, 20); c.box(-1, 1, 0, 1, 1, 3, "spruce_planks").box(-1, 2, 0, 1, 2, 3, "hay_block").set(-2, 1, 1, "spruce_trapdoor@w!").set(2, 1, 1, "spruce_trapdoor@e!").set(0, 1, 4, "spruce_fence");
    p.set(s * 14, 1, 8, "campfire"); for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) p.set(s * 14 + a, 1, 8 + b, "stripped_spruce_log%x");
  });
  lamps(p, "wood", 7, [36, 28, 18, -13]);
}
function bigGer(p, r, h) {
  p.cyl(0, 0, r + 1.3, 0, 0, "coarse_dirt").cyl(0, 0, r + 0.4, 0, 0, "spruce_planks").cyl(0, 0, r + 0.4, 1, h - 1, "white_wool", r - 0.7).cyl(0, 0, r - 0.7, 1, h - 1, "air");
  p.cyl(0, 0, r + 0.4, 2, 2, "light_blue_wool", r - 0.7).cyl(0, 0, r + 0.4, h - 1, h - 1, "orange_terracotta", r - 0.7);
  let y = h, q = r + 1.3;
  for (; q > 1.6; q -= 1.8, y++) p.cyl(0, 0, q, y, y, (y - h) % 3 === 1 ? "light_gray_wool" : "white_wool", q - 2.8 > 0.5 ? q - 2.8 : -1);
  p.cyl(0, 0, 1.3, y, y, "orange_terracotta").set(0, y - 1, 0, "sea_lantern");
  const w = r > 8 ? 2 : 1;
  p.box(-w, 1, r - 1, w, 3, r + 1, "air").box(-w - 1, 1, r, -w - 1, 4, r + 1, "orange_concrete").box(w + 1, 1, r, w + 1, 4, r + 1, "orange_concrete").box(-w, 4, r, w, 4, r + 1, "blue_concrete");
  p.box(-1, 1, -r + 2, 1, 1, -r + 2, "red_carpet").set(-r + 2, 1, 0, "barrel").set(r - 2, 1, 0, "chest");
  if (r > 8) { p.cyl(0, 0, 9.4, 0, 0, "red_wool").cyl(0, 0, 7.4, 0, 0, "orange_terracotta", 6.3).set(0, 1, 0, "campfire").box(-1, 1, -10, 1, 2, -9, "gold_block"); for (const a of [-5, 5]) for (const b of [-5, 5]) p.box(a, 1, b, a, h + 2, b, "orange_concrete").set(a, 1, b + 1, "barrel").set(a, 2, b + 1, "lantern"); }
}

/* ---------- Mediterranean and Middle East ---------- */
function turkey(p) {
  const S = { base: "stone_bricks", wall: "white_terracotta", post: "dark_oak_log", beam: "stripped_dark_oak_log", glass: "glass_pane", floor: "dark_oak_planks", T: TILE.brick, trim: TILE.brick, sill: "", shutter: "dark_oak_trapdoor", light: "lantern~", carpet: "red_carpet",
    path: "calcite", path2: "polished_diorite", kerb: "prismarine_bricks", accent: "light_blue_terracotta" };
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.arcade("calcite", TILE.quartz, "light_blue_glazed_terracotta", "sea_lantern", "prismarine_bricks"));
  gate(p, { body: "calcite", base: "polished_diorite", cap: "smooth_quartz", T: { st: "smooth_quartz_stairs", sl: "smooth_quartz_slab", bl: "smooth_quartz" }, h: 12, top: "flat", band: "light_blue_glazed_terracotta" });
  both((s) => { onion(p, s * 9, 48, 3.2, 13, "prismarine_bricks"); });
  p.cyl(0, 48, 4.4, 13, 13, "smooth_quartz"); p.dome(0, 48, 3.6, 14, "prismarine_bricks"); p.box(0, 18, 48, 0, 19, 48, "gold_block");
  flagsAtGate(p, "turkey", "smooth_quartz");
  // ablution fountain with a dome
  p.cyl(0, 0, 6.4, 1, 1, "smooth_quartz").cyl(0, 0, 4.4, 1, 1, "sea_lantern").cyl(0, 0, 4.4, 2, 2, "smooth_quartz", 3.4).cyl(0, 0, 3.4, 2, 2, "water");
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4; p.box(Math.round(5 * Math.cos(a)), 2, Math.round(5 * Math.sin(a)), Math.round(5 * Math.cos(a)), 6, Math.round(5 * Math.sin(a)), "quartz_pillar"); }
  p.cyl(0, 0, 6.4, 7, 7, "smooth_quartz", 3.4).cyl(0, 0, 5.4, 8, 8, "light_blue_glazed_terracotta", 4.4).dome(0, 0, 5, 8, "prismarine_bricks").box(0, 14, 0, 0, 15, 0, "gold_block");
  MONUMENTS.turkey(p.at(0, 0, -30));
  row(p, S, 31, [31, 13], 6, 6, { floors: 2, roof: "hip", jetty: 1 });
  row(p, { ...S, wall: "yellow_terracotta" }, 32, [-6], 6, 6, { floors: 2, roof: "hip", jetty: 1 });
  both((s) => {
    bed(p, Math.min(s * 9, s * 20), 20, Math.max(s * 9, s * 20), 34, "smooth_quartz", ["red_tulip", "white_tulip", "red_tulip", "orange_tulip"]);
    for (const z of [22, 32]) TREE.cypress(p, s * 14, z, 10);
    for (const z of [40, 22, 3, -18, -30, -42]) TREE.cypress(p, s * 43, z, 12);
    pond(p, s * 31, -31, 7, 8, "calcite", "prismarine_bricks", false);
    bench(p, s * 10, 7, s > 0 ? "e" : "w", TILE.quartz);
    for (const [z, w] of [[-20, "red_wool"], [-40, "light_blue_wool"]]) stall(p.at(s * 23, 0, +z, s > 0 ? 1 : 3), w, "dark_oak");
  });
  lamps(p, "white", 7, [36, 16, -13]);
}
function algeria(p) {
  const S = { base: "smooth_sandstone", wall: "white_concrete", post: "white_concrete", beam: "smooth_quartz", glass: "glass_pane", floor: "polished_granite", T: TILE.quartz, trim: TILE.quartz, sill: "", shutter: "warped_trapdoor", light: "lantern~", carpet: "green_carpet",
    path: "smooth_sandstone", path2: "cut_sandstone", kerb: "green_glazed_terracotta", accent: "green_concrete" };
  S.kerb = "green_terracotta";
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.arcade("white_concrete", TILE.sand, "green_glazed_terracotta", "sea_lantern", "green_concrete"));
  gate(p, { body: "white_concrete", base: "smooth_sandstone", cap: "white_concrete", T: TILE.sand, h: 12, top: "flat", band: "green_glazed_terracotta" });
  both((s) => p.dome(s * 9, 48, 2.6, 13, "green_concrete").box(s * 9, 17, 48, s * 9, 18, 48, "gold_block"));
  flagsAtGate(p, "algeria", "smooth_quartz");
  A.fountain(p, 0, 0, 5, TILE.sand, 1);
  MONUMENTS.algeria(p.at(0, 0, -29));
  // stepped white old town
  both((s) => {
    [[33, 32, 2, 7], [26, 16, 1, 6], [38, 15, 3, 5], [32, -8, 2, 7], [39, -23, 2, 5], [27, -24, 1, 5], [33, -38, 2, 6]].forEach(([x, z, f, a], i) => {
      house(p.at(s * x, 0, z, s > 0 ? 1 : 3), { ...S, shutter: i % 2 ? "warped_trapdoor" : "" }, a, a - 1, { floors: f, roof: "flat", kind: i });
      if (i % 3 === 0) p.dome(s * x, z, 2, 1 + f * 4 + 1, "green_concrete");
    });
    for (const [x, z] of [[13, 34], [13, 20], [19, 27], [18, 8], [43, 42], [20, -14], [44, 1], [19, -38]]) TREE.palm(p, s * x, z, 8 + ((x + z) & 1));
    bed(p, Math.min(s * 10, s * 16), 24, Math.max(s * 10, s * 16), 30, "smooth_sandstone", ["orange_tulip", "white_tulip", "poppy"]);
  });
  lamps(p, "white", 7, [36, 16, -13]);
}
function egypt(p) {
  const S = { base: "cut_sandstone", wall: "smooth_sandstone", post: "chiseled_sandstone", beam: "cut_sandstone", glass: "glass_pane", floor: "smooth_red_sandstone", T: TILE.sand, trim: TILE.sand, sill: "", shutter: "", light: "lantern~", carpet: "orange_carpet",
    path: "smooth_red_sandstone", path2: "cut_red_sandstone", kerb: "cut_sandstone", accent: "lapis_block" };
  p.box(-R + 1, 0, -R + 1, R - 1, 0, R - 1, "sandstone");
  for (let x = -R + 1; x < R; x++) for (let z = -R + 1; z < R; z++) if (A.noise(x, 5, z) < 0.3) p.set(x, 0, z, "smooth_sandstone");
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.battle("smooth_sandstone", "cut_sandstone", "smooth_sandstone_slab", TILE.sand, "flat", "chiseled_sandstone"));
  // temple pylons
  both((s) => {
    for (let y = 1; y <= 17; y++) { const k = Math.floor(y / 6), a = s * (5 + 0), b = s * (17 - k); p.box(a, y, 44 + (k > 1 ? 1 : 0), b, y, 52 - (k > 1 ? 1 : 0), y === 1 ? "cut_sandstone" : y % 8 === 0 ? "chiseled_sandstone" : "smooth_sandstone"); }
    p.box(s * 5, 18, 44, s * 16, 18, 52, "cut_sandstone").box(s * 5, 15, 52, s * 14, 15, 52, "lapis_block").box(s * 5, 15, 44, s * 14, 15, 44, "lapis_block");
    for (const z of [52, 44]) { p.box(s * 8, 5, z, s * 8, 11, z, "gold_block").box(s * 11, 5, z, s * 11, 11, z, "lapis_block").box(s * 8, 12, z, s * 11, 12, z, "gold_block"); }
    p.box(s * 13, 1, 41, s * 13, 13, 41, "cut_sandstone").set(s * 13, 14, 41, "gold_block"); // obelisks
    for (const z of [36, 30, 24, 18]) { const q = p.at(s * 8, 0, z, s > 0 ? 1 : 3); q.box(-1, 1, -2, 1, 1, 3, "cut_sandstone").box(-1, 2, -2, 1, 3, 1, "smooth_sandstone").box(0, 4, 1, 0, 4, 1, "gold_block").set(-1, 4, 1, "lapis_block").set(1, 4, 1, "lapis_block").set(0, 5, 1, "gold_block").set(-1, 2, 3, "smooth_sandstone_slab").set(1, 2, 3, "smooth_sandstone_slab").set(0, 3, 2, "smooth_sandstone"); }
  });
  p.box(-4, 9, 46, 4, 12, 50, "smooth_sandstone").box(-4, 10, 50, 4, 10, 50, "gold_block").box(-4, 10, 46, 4, 10, 46, "gold_block").set(0, 8, 48, "lantern~").box(-4, 13, 46, 4, 13, 50, "smooth_sandstone_slab");
  flagpole(p, -23, 39, "egypt", 12, "cut_sandstone"); flagpole(p, 17, 39, "egypt", 12, "cut_sandstone");
  // central sun obelisk
  p.cyl(0, 0, 5.4, 1, 1, "cut_sandstone").cyl(0, 0, 3.4, 2, 2, "smooth_sandstone").box(-1, 3, -1, 1, 11, 1, "smooth_sandstone").box(0, 12, 0, 0, 15, 0, "cut_sandstone").set(0, 16, 0, "gold_block").walls(-1, 6, -1, 1, 6, 1, "lapis_block").walls(-1, 10, -1, 1, 10, 1, "gold_block");
  // pyramids
  const pyr = (q, r, cap) => { for (let i = 0; i <= r; i++) { stairRing(q, -r + i, -r + i, r - i, r - i, 1 + i, "smooth_sandstone_stairs"); q.box(-r + i + 1, 1 + i, -r + i + 1, r - i - 1, 1 + i, r - i - 1, i > r - cap ? "gold_block" : "sandstone"); if (i > r - cap) q.walls(-r + i, 1 + i, -r + i, r - i, 1 + i, r - i, "gold_block"); if (i === r) break; } };
  const g = p.at(0, 0, -29); pyr(g, 17, 3);
  g.box(-2, 1, 12, 2, 5, 18, "cut_sandstone").box(-1, 1, 4, 1, 3, 18, "air").box(-5, 1, -5, 5, 6, 5, "air").box(-5, 0, -5, 5, 0, 5, "smooth_red_sandstone").box(-1, 1, -3, 1, 1, 0, "gold_block").box(-1, 2, -3, 1, 2, 0, "lapis_block").set(0, 6, 0, "ochre_froglight");
  for (const a of [-4, 4]) for (const b of [-4, 4]) g.box(a, 1, b, a, 5, b, "chiseled_sandstone").set(a, 6, b, "ochre_froglight");
  pyr(p.at(33, 0, -34), 9, 2); pyr(p.at(-33, 0, -34), 9, 2);
  row(p, S, 33, [30], 7, 6, { floors: 2, roof: "flat" });
  row(p, S, 33, [12], 7, 6, { floors: 1, roof: "flat", h: 5 });
  row(p, S, 34, [-9], 6, 6, { floors: 2, roof: "flat" });
  both((s) => {
    pond(p, s * 18, 21, 4, 8, "smooth_sandstone", "sand");
    for (const [x, z] of [[24, 36], [24, 21], [14, 11], [43, 41], [43, 21], [43, 2], [21, -10], [43, -20], [22, -20]]) TREE.palm(p, s * x, z, 8 + ((x + z) & 1));
  });
  lamps(p, "sand", 6, [33, 27, 21, -12]);
}
function iraq(p) {
  const S = { base: "smooth_sandstone", wall: "mud_bricks", post: "cut_sandstone", beam: "smooth_sandstone", glass: "glass_pane", floor: "spruce_planks", T: TILE.mud, trim: TILE.sand, sill: "", shutter: "spruce_trapdoor", light: "lantern~", carpet: "blue_carpet",
    path: "smooth_sandstone", path2: "sandstone", kerb: "lapis_block", accent: "lapis_block" };
  paths(p, S); plaza(p, S, 13);
  A.cityWall(p, R, GAP, WALL.battle("mud_bricks", "smooth_sandstone", "smooth_sandstone_slab", TILE.sand, "flat", "blue_glazed_terracotta"));
  // Ishtar gate as the real entrance
  const blue = "lapis_block", glaze = "blue_concrete", gold = "yellow_terracotta";
  p.box(-18, 1, 44, 18, 13, 52, glaze).box(-18, 1, 44, 18, 2, 52, "smooth_sandstone");
  both((s) => {
    p.box(s * 5, 2, 43, s * 10, 20, 53, blue);
    for (const y of [4, 9, 14, 19]) p.walls(Math.min(s * 5, s * 10), y, 43, Math.max(s * 5, s * 10), y, 53, gold);
    for (const z of [43, 53]) for (const y of [6, 11, 16]) p.box(s * 6, y, z, s * 8, y + 1, z, "gold_block").set(s * 9, y + 1, z, "gold_block").set(s * 6, y - 1, z, "gold_block").set(s * 8, y - 1, z, "gold_block");
    for (let x = 5; x <= 10; x += 2) for (const z of [43, 53]) p.box(s * x, 21, z, s * x, 22, z, blue);
    for (let z = 45; z <= 51; z += 2) for (const x of [5, 10]) p.set(s * x, 21, z, blue);
    p.box(s * 11, 11, 44, s * 18, 11, 44, gold).box(s * 11, 11, 52, s * 18, 11, 52, gold);
    for (const z of [44, 52]) for (const x of [12, 15]) p.box(s * x, 6, z, s * (x + 1), 7, z, "gold_block");
    for (let x = 12; x <= 18; x += 2) for (const z of [44, 52]) p.set(s * x, 14, z, glaze);
  });
  p.box(-4, 12, 44, 4, 17, 52, blue).box(-4, 14, 44, 4, 14, 44, gold).box(-4, 14, 52, 4, 14, 52, gold).box(-4, 1, 43, 4, 11, 53, "air");
  for (let x = -4; x <= 4; x += 2) for (const z of [44, 52]) p.set(x, 18, z, blue);
  for (const z of [44, 52]) both((s) => p.box(s * 4, 11, z, s * 4, 11, z, blue).set(s * 3, 11, z, "blue_concrete_stairs@" + (s > 0 ? "e" : "w") + "^").set(s * 4, 10, z, "blue_concrete_stairs@" + (s > 0 ? "e" : "w") + "^"));
  p.set(0, 11, 48, "lantern~");
  flagpole(p, -15, 39, "iraq", 12, "cut_sandstone"); flagpole(p, 9, 39, "iraq", 12, "cut_sandstone");
  A.fountain(p, 0, 0, 5, TILE.sand, 1);
  // ziggurat with gardens on its terraces
  const z = p.at(0, 0, -30);
  [[17, 1, 5], [13, 6, 9], [9, 10, 13]].forEach(([r, a, b], i) => {
    const d = r - 3;
    z.box(-r, a, -d, r, b, d, "mud_bricks").walls(-r, b, -d, r, b, d, "smooth_sandstone").walls(-r, a, -d, r, a, d, i ? "smooth_sandstone" : "cut_sandstone");
    for (let x = -r + 2; x <= r - 2; x += 3) for (const e of [-d, d]) z.box(x, a + 1, e, x, b - 1, e, "packed_mud");
    for (let x = -d + 2; x <= d - 2; x += 3) for (const e of [-r, r]) z.box(e, a + 1, x, e, b - 1, x, "packed_mud");
    for (let x = -r + 1; x <= r - 1; x++) { if (Math.abs(x) < 5) continue; if (A.noise(x, i, 3) < 0.6) z.set(x, b + 1, d - 1, "azalea_leaves").box(x, b - Math.floor(A.noise(x, i, 5) * 3), d + 1, x, b, d + 1, "azalea_leaves"); }
    for (const x of [-r + 1, r - 1]) for (const e of [-d + 1, d - 1]) z.set(x, b + 1, e, "ochre_froglight");
  });
  z.box(-4, 14, -3, 4, 18, 3, blue).walls(-4, 15, -3, 4, 15, 3, "gold_block").box(-3, 14, -2, 3, 17, 2, "air").box(-1, 14, 3, 1, 16, 3, "air").set(0, 17, 0, "lantern~").box(-1, 14, -2, 1, 14, -2, "gold_block");
  for (let x = -4; x <= 4; x += 2) for (const e of [-3, 3]) z.set(x, 19, e, blue);
  for (let y = 1; y <= 13; y++) { const e = 20 - y; if (e < 4) break; z.box(-3, 1, e, 3, y, e, "mud_bricks").box(-2, y, e, 2, y, e, "smooth_sandstone_stairs@n").box(-2, y + 1, e, 2, y + 4, e, "air").set(-3, y + 1, e, "smooth_sandstone_slab").set(3, y + 1, e, "smooth_sandstone_slab"); }
  row(p, S, 32, [30, 12], 7, 6, { floors: 2, roof: "flat" });
  row(p, S, 33, [-8], 6, 6, { floors: 2, roof: "flat" });
  both((s) => {
    // the two rivers
    p.box(Math.min(s * 14, s * 18), -1, 9, Math.max(s * 14, s * 18), -1, 36, "sand").box(Math.min(s * 14, s * 18), 0, 9, Math.max(s * 14, s * 18), 0, 36, "smooth_sandstone").box(Math.min(s * 15, s * 17), -1, 10, Math.max(s * 15, s * 17), -1, 35, "sea_lantern").box(Math.min(s * 15, s * 17), 0, 10, Math.max(s * 15, s * 17), 0, 35, "water");
    for (const [x, q] of [[12, 34], [12, 24], [12, 14], [21, 38], [21, 20], [43, 41], [43, 21], [43, 2], [22, -9], [43, -18], [26, -20], [40, -28], [27, -42], [42, -42]]) TREE.palm(p, s * x, q, 8 + ((x + q) & 1));
    [["blue_wool", -26], ["red_wool", -35]].forEach(([w, q]) => stall(p.at(s * 34, 0, +q, s > 0 ? 1 : 3), String(w)));
    p.box(Math.min(s * 14, s * 18), 1, 29, Math.max(s * 14, s * 18), 1, 31, "smooth_sandstone_slab").box(Math.min(s * 14, s * 18), 1, 11, Math.max(s * 14, s * 18), 1, 13, "smooth_sandstone_slab");
  });
  lamps(p, "sand", 7, [36, 28, 20, 14, -10]);
}
function uae(p) {
  const S = { base: "smooth_quartz", wall: "white_concrete", post: "smooth_quartz", beam: "smooth_quartz", glass: "light_blue_stained_glass", floor: "polished_diorite", T: TILE.quartz, trim: TILE.quartz, sill: "", shutter: "", light: "sea_lantern", carpet: "white_carpet",
    path: "polished_diorite", path2: "calcite", kerb: "gray_concrete", accent: "light_blue_stained_glass" };
  S.accent = "gold_block"; S.path2 = "polished_diorite";
  paths(p, S); plaza(p, S, 14);
  A.cityWall(p, R, GAP, WALL.arcade("white_concrete", TILE.quartz, "light_blue_stained_glass", "sea_lantern", "gold_block"));
  // sail gate
  both((s) => { for (let y = 1; y <= 22; y++) { const w = Math.round(9 * Math.sqrt(1 - ((y - 1) / 22) ** 2)); if (w < 1) continue; p.box(s * 6, y, 46, s * (6 + w), y, 50, y % 5 === 0 ? "smooth_quartz" : "white_concrete"); if (w > 2) p.box(s * 7, y, 50, s * (5 + w), y, 50, y % 5 === 0 ? "smooth_quartz" : "light_blue_stained_glass").box(s * 7, y, 46, s * (5 + w), y, 46, y % 5 === 0 ? "smooth_quartz" : "light_blue_stained_glass"); } p.box(s * 6, 23, 48, s * 6, 25, 48, "iron_block").set(s * 6, 26, 48, "sea_lantern"); });
  p.box(-5, 10, 47, 5, 11, 49, "smooth_quartz").box(-5, 10, 50, 5, 10, 50, "gold_block").box(-4, 9, 48, 4, 9, 48, "sea_lantern");
  flagpole(p, -15, 39, "uae", 12, "smooth_quartz"); flagpole(p, 9, 39, "uae", 12, "smooth_quartz");
  p.cyl(0, 0, 9.4, 0, 0, "smooth_quartz").cyl(0, 0, 8.4, -1, -1, "sea_lantern").cyl(0, 0, 8.4, 0, 0, "water");
  p.cyl(0, 0, 3.4, 0, 0, "smooth_quartz").cyl(0, 0, 2.4, 1, 2, "smooth_quartz").cyl(0, 0, 1.4, 3, 5, "gold_block").set(0, 6, 0, "sea_lantern");
  MONUMENTS.uae(p.at(0, 0, -30));
  const tower = (x, z, r, h, sq) => {
    const q = p.at(x, 0, z);
    q.box(-r - 1, 0, -r - 1, r + 1, 0, r + 1, "gray_concrete");
    for (let y = 1; y <= h; y++) {
      const t = y % 4 === 0 ? "white_concrete" : "light_blue_stained_glass", c = sq === 1 ? Math.max(0, Math.floor((y - h * 0.6) / 4)) : 0;
      if (sq === 2) q.cyl(0, 0, r + 0.4, y, y, t, r - 0.7);
      else { q.walls(-r + c, y, -r + c, r - c, y, r - c, t); for (const a of [-1, 1]) for (const b of [-1, 1]) q.set(a * (r - c), y, b * (r - c), "smooth_quartz"); }
      if (y % 4 === 0) sq === 2 ? q.cyl(0, 0, r - 0.7, y, y, "smooth_quartz") : q.box(-r + c + 1, y, -r + c + 1, r - c - 1, y, r - c - 1, "smooth_quartz");
      if (y % 8 === 0) q.set(0, y, 0, "sea_lantern");
    }
    const f = sq === 1 ? Math.max(0, Math.floor((h * 0.4) / 4)) : 0;
    if (sq === 2) q.cyl(0, 0, r + 0.4, h + 1, h + 1, "smooth_quartz"); else q.box(-r + f, h + 1, -r + f, r - f, h + 1, r - f, "smooth_quartz");
    q.box(0, h + 2, 0, 0, h + 6, 0, "iron_block").set(0, h + 7, 0, "sea_lantern").at(0, 0, 0, x > 0 ? 1 : 3).box(-1, 1, r, 1, 3, r, "air").box(-1, 0, 0, 1, 0, r + 1, "polished_diorite");
  };
  both((s) => { tower(s * 32, 31, 6, s > 0 ? 28 : 24, 0); tower(s * 33, 11, 6, s > 0 ? 24 : 32, 2); tower(s * 32, -9, 6, s > 0 ? 36 : 28, 1); tower(s * 34, -33, 7, 20, 2);
    for (const z of [31, 11, -9]) p.box(Math.min(s * 6, s * 25), 0, z - 1, Math.max(s * 6, s * 25), 0, z + 1, S.path);
    for (const z of [37, 26, 19, 6, -14, -22]) TREE.palm(p, s * 21, z, 9);
    for (const z of [36, 28, 20]) TREE.palm(p, s * 10, z - 2, 8);
    pond(p, s * 15, 21, 3, 9, "smooth_quartz", "prismarine_bricks", false);
    for (const z of [42, 21, 1, -21, -43]) TREE.palm(p, s * 43, z, 9);
  });
  lamps(p, "white", 7, [37, 29, 21, -14]);
}

const FLOWERS = { japan: ["pink_tulip", "azure_bluet", "white_tulip"], mongolia: ["dandelion", "azure_bluet"], russia: ["oxeye_daisy", "cornflower"], uae: ["white_tulip"] };
const DRAW = { japan, china, germany, france, italy, russia, mongolia, turkey, algeria, egypt, iraq, uae };
export function drawNation(p, id) {
  DRAW[id](p);
  if (id !== "egypt") meadow(p, -R + 2, -R + 2, R - 2, R - 2, id === "mongolia" ? 0.16 : 0.05, FLOWERS[id]);
}
/** Local arrival point: just inside the gate, looking up the avenue. */
export const ARRIVE = { x: 0, z: 24 };
