// The neutral city: a round fountain square with the globe, two arenas, a lake
// garden, a bazaar and twelve gates, one for each nation.
import { NATIONS, ARENAS } from "./config.js";
import { outward } from "./geo.js";
import * as A from "./arch.js";
const { TILE, TREE, lamp, bench, meadow, bed, pond, stairRing, blob } = A;

export const HUB = 118;
export const GATE = 78; // sideways position of the outer gates
const Q = "smooth_quartz";
const both = (fn) => { for (const s of [-1, 1]) fn(s); };
const ringPoints = (n, r, fn, off = 0.5) => { for (let i = 0; i < n; i++) { const a = ((i + off) * 2 * Math.PI) / n; fn(Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a)), i, a); } };

/** Flag cloth 6x4, lower left corner at x, y; reads from +z. */
export function cloth(p, x, y, z, id) {
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.set(x + c, y + 3 - r, z, `nations:panel_${id}@s#${c},${r}`);
}

function globe(p, cy, R) {
  for (let v = -R; v <= R; v++)
    for (let w = -R; w <= R; w++) {
      let run = null, start = 0;
      for (let u = -R; u <= R + 1; u++) {
        const d = Math.sqrt(u * u + v * v + w * w);
        let t = null;
        if (d <= R + 0.3 && d > R - 1.6) {
          const lat = v / R, lon = Math.atan2(w, u);
          const land = Math.sin(lon * 2 + lat * 2.1) + Math.sin(lon * 3 - lat * 4 + 1) * 0.7 + Math.cos(lat * 5 + lon) * 0.5;
          t = Math.abs(lat) > 0.88 ? "white_concrete" : land > 0.5 ? (land > 1.2 ? "lime_concrete" : "green_concrete") : land > 0.36 ? "smooth_sandstone" : A.noise(u, v, w) < 0.1 ? "sea_lantern" : "blue_stained_glass";
        }
        if (t !== run) {
          if (run) p.box(start, cy + v, w, u - 1, cy + v, w, run);
          run = t;
          start = u;
        }
      }
    }
  // tilted golden orbit
  for (let i = 0; i < 160; i++) {
    const a = (i * Math.PI) / 80, x = (R + 3) * Math.cos(a), z = (R + 3) * Math.sin(a);
    p.set(Math.round(x), cy + Math.round(x * 0.38), Math.round(z * 0.95), i % 10 === 0 ? "ochre_froglight" : "gold_block");
  }
}

function square(p) {
  p.cyl(0, 0, 41.4, 0, 0, "polished_blackstone").cyl(0, 0, 40.4, 0, 0, "polished_diorite");
  p.cyl(0, 0, 37.4, 0, 0, "polished_andesite", 35.4).cyl(0, 0, 27.4, 0, 0, "light_blue_concrete", 26.4).cyl(0, 0, 22.4, 0, 0, "polished_andesite");
  // compass star inlaid in the floor
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, len = i % 2 ? 25 : 35;
    for (let r = 20; r <= len; r++) {
      const w = Math.max(0, ((len - r) / (len - 19)) * (i % 2 ? 1.6 : 2.6));
      for (let v = -w; v <= w; v += 0.5) p.set(Math.round(r * Math.cos(a) - v * Math.sin(a)), 0, Math.round(r * Math.sin(a) + v * Math.cos(a)), v < 0 ? "blue_concrete" : "light_blue_concrete");
    }
  }
  // fountain
  p.cyl(0, 0, 17.4, 0, 1, Q, 15.4).cyl(0, 0, 17.4, 2, 2, "smooth_quartz_slab", 15.4).cyl(0, 0, 15.4, -1, -1, "prismarine_bricks").cyl(0, 0, 15.4, 0, 1, "water");
  p.cyl(0, 0, 13.4, -1, -1, "sea_lantern", 12.4).cyl(0, 0, 8.4, -1, -1, "sea_lantern", 7.4);
  p.cyl(0, 0, 9.4, 0, 3, Q).cyl(0, 0, 9.4, 4, 4, Q, 8.2).cyl(0, 0, 8.2, 3, 3, "sea_lantern").cyl(0, 0, 8.2, 4, 4, "water");
  p.cyl(0, 0, 5.4, 4, 6, Q).cyl(0, 0, 5.4, 7, 7, Q, 4.2).cyl(0, 0, 4.2, 6, 6, "sea_lantern").cyl(0, 0, 4.2, 7, 7, "water");
  p.cyl(0, 0, 1.4, 7, 10, "gold_block").cyl(0, 0, 2.4, 11, 11, "gold_block");
  ringPoints(8, 13, (x, z) => p.box(x, 0, z, x, 3, z, Q).set(x, 4, z, "sea_lantern").set(x, 5, z, "smooth_quartz_slab"));
  ringPoints(12, 9, (x, z) => p.box(x, 5, z, x, 5, z, "end_rod"));
  globe(p, 21, 9);
  // twelve nations on poles, in the same directions as their lands
  const turn = ["n", "e", "s", "w"];
  for (const n of NATIONS) {
    // the cloth faces the fountain
    const [x, z] = outward(n.side, n.slot ? 28 : 33, n.slot * 17 + (n.slot ? 0 : 9)), f = p.at(x, 0, z, turn.indexOf(n.side));
    f.box(-1, 1, -1, 1, 1, 1, Q).walls(-2, 0, -2, 2, 0, 2, n.color[0]).box(0, 2, 0, 0, 12, 0, "quartz_pillar").set(0, 13, 0, "gold_block");
    cloth(f, 1, 9, 0, n.id);
  }
  ringPoints(16, 39, (x, z, i) => i % 2 && lamp(p, x, z, "iron"));
  ringPoints(8, 23, (x, z) => { p.box(x - 1, 0, z - 1, x + 1, 1, z + 1, Q).set(x, 1, z, "grass_block"); blob(p, x, 3, z, 1, 1, "azalea_leaves"); });
}

function avenue(p) {
  p.box(-6, 0, 38, 6, 0, HUB + 3, "polished_diorite").box(-3, 0, 38, 3, 0, HUB + 3, "polished_andesite").box(0, 0, 38, 0, 0, HUB + 3, "light_blue_concrete");
  for (const s of [-1, 1]) {
    p.box(s * 7, 0, 41, s * 7, 0, HUB + 3, "polished_blackstone").box(s * 13, 0, 41, s * 13, 0, 92, "polished_blackstone");
    p.box(s * 8, 0, 42, s * 12, 0, 92, "grass_block");
    for (let z = 46; z <= 90; z += 11) {
      TREE.cherry(p, s * 10, z);
      if (z !== 57) bed(p, Math.min(s * 8, s * 12), z + 4, Math.max(s * 8, s * 12), z + 7, Q, ["blue_orchid", "white_tulip", "allium"]);
    }
    for (let z = 51; z <= 90; z += 11) { lamp(p, s * 7, z, "iron"); bench(p, s * 7, z + 4, s > 0 ? "e" : "w", TILE.quartz); }
  }
  for (let z = 44; z < HUB; z += 6) p.set(0, 0, z, "sea_lantern");
}

function ringRoad(p) {
  p.box(-108, 0, 98, 108, 0, 107, "polished_andesite").box(-108, 0, 97, 108, 0, 97, "polished_blackstone").box(-108, 0, 108, 108, 0, 108, "polished_blackstone");
  p.box(-97, 0, 102, 97, 0, 103, "polished_diorite");
  for (let x = -102; x <= 102; x += 12) {
    if (Math.abs(x) < 10) continue;
    lamp(p, x, 95, "iron");
    if (Math.abs(Math.abs(x) - GATE) > 9) TREE[Math.abs(x) % 24 === 6 ? "oak" : "birch"](p, x + 6 * Math.sign(-x), 112);
  }
}

/** A gate through the wall, in the colours of the nation behind it. */
function gate(p, n) {
  const [c, a] = n.color;
  p.box(-9, 1, HUB - 3, 9, 13, HUB + 3, Q).box(-5, 1, HUB - 3, 5, 8, HUB + 3, "air").box(-6, 0, 108, 6, 0, HUB + 4, "polished_andesite");
  for (const z of [HUB - 3, HUB + 3]) {
    both((s) => {
      p.box(s * 5, 8, z, s * 5, 8, z, `smooth_quartz_stairs@${s > 0 ? "e" : "w"}^`).box(s * 5, 1, z, s * 5, 7, z, "air");
      p.box(s * 6, 1, z, s * 6, 9, z, "quartz_pillar").box(s * 9, 1, z, s * 9, 13, z, "quartz_pillar").box(s * 7, 3, z, s * 8, 11, z, c).box(s * 7, 6, z, s * 8, 6, z, a);
      p.set(s * 7, 2, z, "ochre_froglight").set(s * 8, 2, z, "ochre_froglight");
    });
  }
  both((s) => p.box(s * 6, 1, HUB - 2, s * 6, 7, HUB + 2, c).box(s * 6, 4, HUB - 2, s * 6, 4, HUB + 2, "sea_lantern"));
  stairRing(p, -10, HUB - 4, 10, HUB + 4, 14, "smooth_quartz_stairs", "^");
  p.box(-9, 14, HUB - 3, 9, 14, HUB + 3, Q).box(-6, 15, HUB - 1, 6, 15, HUB + 1, c).box(-6, 16, HUB, 6, 16, HUB, Q);
  both((s) => p.box(s * 9, 15, HUB - 3, s * 9, 15, HUB + 3, "smooth_quartz_slab").box(s * 8, 15, HUB, s * 8, 17, HUB, Q).set(s * 8, 18, HUB, "sea_lantern"));
  p.box(-3, 17, HUB, 3, 20, HUB, Q);
  cloth(p.at(0, 0, HUB + 1), -3, 17, 0, n.id);
  cloth(p.at(0, 0, HUB - 1, 2), -3, 17, 0, n.id);
  p.box(-4, 17, HUB, -4, 20, HUB, "quartz_pillar").box(4, 17, HUB, 4, 20, HUB, "quartz_pillar").box(-4, 21, HUB, 4, 21, HUB, "gold_block");
  p.sign(-7, 3, HUB - 4, "n", `§l${n.name}`).sign(7, 3, HUB - 4, "n", `§l${n.name}`);
  p.set(-2, 8, HUB, "lantern~").set(2, 8, HUB, "lantern~");
}

function wall(p) {
  const W = A.WALL.arcade("calcite", TILE.quartz, "light_blue_stained_glass", "sea_lantern", "waxed_oxidized_cut_copper");
  const g = [-GATE, 0, GATE];
  let from = -HUB;
  for (const x of [...g, HUB + 10]) {
    W.run(p, from, Math.min(x - 10, HUB), HUB);
    from = x + 10;
  }
  W.corner(p, HUB);
}

/** Round arena. Two ways to the floor (±z), two to the seats (±x). */
function arena(p, soft) {
  const S = soft
    ? { wall: "calcite", dark: "polished_diorite", seat: Q, seat2: "light_blue_concrete", cap: "smooth_quartz_slab", floor: "smooth_sandstone", floor2: "sandstone", ring: "lime_concrete", main: "lime_concrete", light: "sea_lantern", glass: "lime_stained_glass", post: "quartz_pillar", T: TILE.quartz }
    : { wall: "polished_blackstone_bricks", dark: "polished_blackstone", seat: "deepslate_tiles", seat2: "red_concrete", cap: "polished_blackstone_brick_slab", floor: "deepslate_tiles", floor2: "cracked_deepslate_tiles", ring: "red_concrete", main: "red_concrete", light: "shroomlight", glass: "red_stained_glass", post: "polished_basalt", T: TILE.black };
  p.cyl(0, 0, 31.4, 0, 0, S.dark);
  for (let i = 0; i <= 7; i++) p.cyl(0, 0, 20.4 + i, 1, 4 + i, i % 2 ? S.seat2 : S.seat, 19.4 + i);
  p.cyl(0, 0, 29.4, 1, 14, S.wall, 27.4).cyl(0, 0, 30.4, 14, 14, S.dark, 26.4).cyl(0, 0, 30.4, 15, 15, S.cap, 28.4).cyl(0, 0, 27.4, 12, 13, "air", 26.4);
  p.cyl(0, 0, 19.4, 1, 5, S.wall, 18.4).cyl(0, 0, 19.4, 3, 3, S.main, 18.4).cyl(0, 0, 19.4, 6, 6, S.glass, 18.4);
  // arches, pillars and lights round the outside
  ringPoints(24, 29, (x, z, i) => { p.box(x, 1, z, x, 13, z, S.post); if (i % 2) p.set(x, 16, z, S.light).set(x, 15, z, S.dark); }, 0);
  ringPoints(24, 29, (x, z, i) => { p.box(x, 8, z, x, 11, z, S.glass); if (i % 2 === 0) p.box(x, 3, z, x, 5, z, S.main); }, 0.5);
  ringPoints(12, 27, (x, z) => p.set(x, 12, z, S.light), 0.5);
  // fighting floor
  p.cyl(0, 0, 18.4, 0, 0, S.floor).cyl(0, 0, 16.4, 0, 0, S.ring, 15.4).cyl(0, 0, 9.4, 0, 0, S.dark, 8.4).cyl(0, 0, 4.4, 0, 0, S.ring).cyl(0, 0, 3.4, 0, 0, S.dark).cyl(0, 0, 1.4, 0, 0, S.light);
  for (let x = -18; x <= 18; x++) for (let z = -18; z <= 18; z++) if (A.noise(x, 12, z) < 0.18) p.box(x, 0, z, x, 0, z, S.floor2, [`minecraft:${S.floor}`]);
  ringPoints(16, 17.6, (x, z) => p.set(x, 0, z, S.light), 0.5);
  // cover: four pillars and four low walls
  ringPoints(4, 12, (x, z) => { p.box(x - 1, 1, z - 1, x + 1, 1, z + 1, S.dark).box(x, 2, z, x, 6, z, S.post).set(x, 7, z, S.light).set(x, 8, z, S.cap); }, 0.5);
  both((s) => { p.box(s * 7, 1, -2, s * 7, 2, 2, S.wall).box(s * 7, 3, -1, s * 7, 3, 1, S.cap); });
  // floor gates
  for (const k of [0, 2]) {
    const q = p.at(0, 0, 0, k);
    q.box(-3, 1, 19, 3, 6, 31, S.wall).box(-2, 1, 18, 2, 4, 32, "air").box(-2, 0, 17, 2, 0, 32, S.dark).box(0, 0, 17, 0, 0, 32, S.main);
    q.box(-5, 1, 29, 5, 10, 31, S.wall).box(-2, 1, 28, 2, 5, 32, "air").box(-4, 7, 31, 4, 8, 31, S.main).box(-1, 7, 31, 1, 8, 31, S.light);
    both((s) => q.box(s * 5, 1, 32, s * 5, 9, 32, S.post).set(s * 5, 10, 32, S.light).set(s * 5, 11, 32, S.cap).set(s * 2, 5, 31, `${S.T.st}@${s > 0 ? "e" : "w"}^`).set(s * 2, 5, 29, `${S.T.st}@${s > 0 ? "e" : "w"}^`));
    q.box(-5, 11, 29, 5, 11, 31, S.cap).set(0, 5, 24, S.light);
    q.sign(-3, 3, 32, "s", soft ? "§l§2أرينا المبتدئين\n§0أغراضك تبقى وياك" : "§l§4أرينا الأقوياء\n§0تموت = تطيح أغراضك").sign(3, 3, 32, "s", soft ? "§l§2كيب انفنتوري\n§0للضعفاء" : "§l§4بدون كيب\n§0للأقوياء");
  }
  // seat gates: steps climbing inwards to the first row
  for (const k of [1, 3]) {
    const q = p.at(0, 0, 0, k);
    q.box(-2, 1, 21, 2, 9, 30, S.wall).box(-1, 1, 21, 1, 12, 31, "air").box(-2, 10, 21, 2, 12, 26, "air");
    q.box(-1, 1, 21, 1, 4, 26, S.dark);
    for (let i = 0; i < 4; i++) q.box(-1, 1, 27 + (3 - i), 1, i, 27 + (3 - i), S.dark).box(-1, 1 + i, 27 + (3 - i), 1, 1 + i, 27 + (3 - i), `${S.T.st}@n`);
    q.box(-2, 10, 27, 2, 13, 30, S.wall).box(-1, 9, 30, 1, 9, 30, S.main);
    q.sign(-2, 3, 31, "s", "§lالمدرجات\n§0للمتفرجين").sign(2, 3, 31, "s", "§lالمدرجات\n§0منطقة أمان");
  }
}

function lake(p) {
  pond(p, 0, 0, 24, 19, "stone", "sand");
  p.cyl(0, 0, 7.4, -2, 0, "stone").cyl(0, 0, 7.4, 0, 0, "grass_block").cyl(0, 0, 5.4, 0, 0, Q).cyl(0, 0, 5.4, 1, 1, "smooth_quartz_slab", 4.4).cyl(0, 0, 4.4, 1, 1, "polished_diorite");
  // pavilion
  ringPoints(8, 4.6, (x, z) => p.box(x, 1, z, x, 6, z, "quartz_pillar"));
  p.cyl(0, 0, 6.4, 7, 7, Q, 3.4).cyl(0, 0, 5.4, 8, 8, "gold_block", 4.4).dome(0, 0, 5, 8, "waxed_oxidized_cut_copper").box(0, 14, 0, 0, 16, 0, "gold_block");
  p.cyl(0, 0, 1.4, 1, 1, "sea_lantern").set(0, 2, 0, "gold_block").set(0, 3, 0, "end_rod");
  // arched bridges
  for (const k of [0, 1, 2, 3]) {
    const q = p.at(0, 0, 0, k), end = k % 2 ? 26 : 21, mid = (5 + end) / 2, half = (end - 5) / 2;
    q.box(-1, 1, 4, 1, 3, 6, "air").box(-1, 1, 4, 1, 1, 6, "polished_diorite");
    for (let z = 5; z <= end; z++) {
      const h = 1 + Math.round(2 * Math.sqrt(Math.max(0, 1 - ((z - mid) / (half + 0.5)) ** 2)) * 2) / 2, y = Math.floor(h), slab = h !== y;
      q.box(-1, y, z, 1, y, z, slab ? Q : "smooth_quartz_slab").box(-2, y, z, -2, y, z, Q).box(2, y, z, 2, y, z, Q);
      for (const x of [-2, 2]) q.set(x, y + 1, z, z % 5 === 0 ? "sea_lantern" : "diorite_wall");
    }
  }
  for (const [x, z] of [[-26, -22], [26, -22], [-26, 22], [26, 22], [-14, -26], [14, 26]]) TREE.cherry(p, x, z);
  for (const [x, z] of [[14, -26], [-14, 26], [-30, 0], [30, 9]]) TREE.birch(p, x, z);
  for (const x of [-9, 9]) for (const z of [-24, 24]) { bench(p, x, z, z < 0 ? "n" : "s", TILE.quartz); lamp(p, x + 3, z, "white"); }
}

function bazaar(p) {
  p.cyl(0, 0, 29.4, 0, 0, "smooth_sandstone").cyl(0, 0, 29.4, 0, 0, "cut_sandstone", 28.4).cyl(0, 0, 18.4, 0, 0, "orange_terracotta", 17.4).cyl(0, 0, 11.4, 0, 0, "cut_sandstone");
  // covered hall
  p.cyl(0, 0, 9.4, 1, 1, "smooth_sandstone").cyl(0, 0, 10.4, 1, 1, "smooth_sandstone_slab", 9.4);
  ringPoints(12, 9, (x, z) => p.box(x, 2, z, x, 7, z, "cut_sandstone").set(x, 5, z, "ochre_froglight"));
  p.cyl(0, 0, 10.4, 8, 8, "smooth_sandstone", 7.4).cyl(0, 0, 9.4, 9, 9, "orange_terracotta", 7.4);
  const radii = []; for (let i = 0; i <= 7; i++) radii.push(Math.sqrt(Math.max(0.3, 8.4 ** 2 - (i * 1.15) ** 2)));
  p.lathe(0, 0, 9, radii, (i) => (i % 3 === 2 ? "gold_block" : "orange_stained_glass")).box(0, 17, 0, 0, 19, 0, "gold_block");
  p.cyl(0, 0, 2.4, 2, 2, "cut_sandstone").cyl(0, 0, 1.4, 2, 2, "water").set(0, 2, 0, "cut_sandstone").set(0, 3, 0, "ochre_froglight");
  p.box(0, 12, 0, 0, 16, 0, "iron_chain").set(0, 11, 0, "shroomlight");
  ["crafting_table", "loom", "stonecutter_block", "cartography_table", "smithing_table", "ender_chest", "crafting_table", "ender_chest"].forEach((b, i) => { const a = ((i + 0.5) * Math.PI) / 4; p.set(Math.round(5.6 * Math.cos(a)), 2, Math.round(5.6 * Math.sin(a)), b); });
  // a stall for each nation
  NATIONS.forEach((n, i) => {
    const a = ((i + 0.5) * Math.PI) / 6, k = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 1 : 3) : Math.sin(a) > 0 ? 2 : 0;
    const q = p.at(Math.round(23.5 * Math.cos(a)), 0, Math.round(23.5 * Math.sin(a)), k), [c, d] = n.color.map((v) => v.replace(/_(concrete|terracotta)/, "_wool"));
    for (const x of [-3, 3]) for (const z of [-2, 2]) q.box(x, 1, z, x, 4, z, "stripped_spruce_log");
    q.box(-2, 1, 2, 2, 1, 2, "barrel").box(-2, 1, -2, 2, 3, -2, "spruce_planks").box(-2, 2, -1, 2, 2, -1, "spruce_slab^").set(-1, 3, -1, "flower_pot").set(1, 3, -1, "lantern");
    for (let x = -4; x <= 4; x++) q.box(x, 5, -3, x, 5, 3, x & 1 ? c : d).set(x, 4, 4, x & 1 ? c : d);
    q.box(-3, 6, -1, 3, 6, 1, "white_wool").set(0, 4, 0, "lantern~");
    q.box(-3, 7, 0, -3, 11, 0, "spruce_fence");
    cloth(q, -2, 8, 0, n.id);
  });
}

export function drawHub(p) {
  // lawns first, then roads from the outside in
  for (let k = 0; k < 4; k++) ringRoad(p.at(0, 0, 0, k));
  for (let k = 0; k < 4; k++) avenue(p.at(0, 0, 0, k));
  square(p);
  for (let k = 0; k < 4; k++) wall(p.at(0, 0, 0, k));
  // paths into the quarters
  for (const a of ARENAS) {
    const s = Math.sign(a.x);
    p.box(a.x - 3, 0, a.z + 28, a.x + 3, 0, -7, "polished_diorite").box(Math.min(s * 7, a.x - s * 28), 0, a.z - 2, Math.max(s * 7, a.x - s * 28), 0, a.z + 2, "polished_diorite");
    p.box(a.x - 3, 0, -97, a.x + 3, 0, a.z - 28, "polished_diorite").box(Math.min(s * 97, a.x + s * 28), 0, a.z - 2, Math.max(s * 97, a.x + s * 28), 0, a.z + 2, "polished_diorite");
    arena(p.at(a.x, 0, a.z), a.soft);
  }
  both((s) => {
    p.box(s * 62 - 2, 0, 7, s * 62 + 2, 0, 97, "polished_diorite").box(s * 7, 0, 60, s * 97, 0, 64, "polished_diorite");
  });
  lake(p.at(-62, 0, 62));
  bazaar(p.at(62, 0, 62));
  // small gardens in the corners of every quarter
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [x, z] of [[92, 34], [34, 92], [92, 92]]) {
      TREE[x === z ? "oak" : "cherry"](p, sx * x, sz * z);
      p.cyl(sx * x, sz * z, 3.4, 0, 0, Q, 2.4);
    }
    for (const [x, z] of [[30, 45], [45, 30]]) { bed(p, Math.min(sx * (x - 3), sx * (x + 3)), Math.min(sz * (z - 3), sz * (z + 3)), Math.max(sx * (x - 3), sx * (x + 3)), Math.max(sz * (z - 3), sz * (z + 3)), Q, sx * sz > 0 ? ["poppy", "white_tulip", "pink_tulip"] : ["cornflower", "azure_bluet", "allium"]); p.set(sx * x, 1, sz * z, Q).set(sx * x, 2, sz * z, "sea_lantern").set(sx * x, 3, sz * z, "smooth_quartz_slab"); }
    for (const [x, z] of [[20, 96], [44, 96], [96, 20], [96, 44]]) lamp(p, sx * x, sz * z, "iron");
  }
  for (const n of NATIONS) {
    const [x, z] = outward(n.side, 0, n.slot * GATE), k = { n: 2, e: 3, s: 0, w: 1 }[n.side];
    gate(p.at(x, 0, z, k), n);
  }
  meadow(p, -HUB + 2, -HUB + 2, HUB - 2, HUB - 2, 0.07);
}
export const HUB_ARRIVE = { x: 0, z: 30 };
