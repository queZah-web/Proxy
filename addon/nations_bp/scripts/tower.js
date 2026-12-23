// The two towers of a hundred waves: three pieces, two of them floating, held
// together by a beam. Ten storeys of four halls; a storey is ten waves, and its
// four halls look alike, so several teams can fight on the same storey at once.
// Local coordinates: middle of the tower, front (steps, door, button) towards +z.
import * as A from "./arch.js";
import * as D from "./decor.js";
import { cloth } from "./lobby.js";
import { NATIONS } from "./config.js";
const { noise, TREE, blob, toro } = A;
const both = (fn) => { for (const s of [-1, 1]) fn(s); };

/** Height of the floor of every storey over the ground of the lobby. */
export const FLOORS = [19, 32, 45, 58, 92, 105, 118, 152, 165, 178];
export const HALL = 6; // the entrance hall at the top of the steps
const PIECES = [[HALL, 71, 0], [92, 131, 1], [152, 191, 2]]; // bottom, roof, which
const R = 21; // the outer wall; the halls are x, z = 1..20

/** Where the button stands, and where people are put down when they leave. */
export const STAND = { x: 0, z: 33 };
export const GATE = { x: 0, z: 35 };
/** Inside a hall (local to its quarter): arrival, chest and the two buttons on the wall z = 0. */
export const SPOT = { arrive: [10, 5], chest: [10, 1, 1], next: [8, 2, 1], leave: [12, 2, 1] };

export const SKIN = {
  dark: { wall: "polished_blackstone_bricks", alt: "deepslate_tiles", rough: "blackstone", cap: "polished_blackstone", face: "black_concrete", line: "red_concrete", glass: "red_stained_glass", light: "shroomlight", floor: "polished_blackstone", floor2: "chiseled_polished_blackstone", gem: "redstone_block", st: "polished_blackstone_brick_stairs", rail: "polished_blackstone_brick_wall", carpet: "red", wood: "crimson" },
  light: { wall: "calcite", alt: "smooth_quartz", rough: "polished_diorite", cap: "quartz_bricks", face: "white_concrete", line: "light_blue_concrete", glass: "light_blue_stained_glass", light: "sea_lantern", floor: "polished_diorite", floor2: "chiseled_quartz_block", gem: "gold_block", st: "smooth_quartz_stairs", rail: "diorite_wall", carpet: "light_blue", wood: "birch" },
};

/* ---------- outside ---------- */
/** A letter nobody can read, 3 wide and 5 high, the same from both sides. */
function rune(q, m, y, z, t, seed) {
  for (let r = 0; r < 5; r++) {
    const v = Math.floor(noise(seed, r, 7) * 4);
    if (v & 1 || r === 0) q.set(m, y + r, z, t);
    if (v & 2) q.set(m - 1, y + r, z, t).set(m + 1, y + r, z, t);
  }
}
/** Slabs of different height and depth side by side, a bright line between them. n = which piece. */
const SLABS = [[-23, -20], [-18, -15], [-13, -10], [-8, -4], [-2, 2], [4, 8], [10, 13], [15, 18], [20, 23]];
const DEEP = [22, 23, 22, 24, 23]; // by distance from the middle
const CROWN = [[1, 3, 0, -3, -8], [2, 4, 0, -3, -7], [4, 13, 7, 17, 9]], ROOT = [[0, 0, 0, 0, 0], [6, 3, 0, -4, -10], [7, 4, 0, -4, -11]];
function mantle(q, S, y0, y1, n, gap = 0) {
  q.box(-R, y0, R, R, y1, R, S.wall);
  SLABS.forEach(([a, b], i) => {
    const mid = Math.abs(i - 4), top = y1 + CROWN[n][mid], low = y0 - ROOT[n][mid], depth = DEEP[mid], t = mid % 2 ? S.wall : S.alt;
    if (gap && !mid) q.box(a, y0 + 14, 22, b, top, depth, t);
    else {
      q.box(a, low, 22, b, top, depth, t);
      // pointed foot
      if (n) for (let k = 1; k <= 2; k++) q.box(a + k, low - k * 2, depth, b - k, low - k * 2 + 1, depth, t);
    }
    // the head climbs in steps
    q.box(a + 1, top + 1, depth, b - 1, top + 2, depth, t).box((a + b) >> 1, top + 3, depth, (a + b + 1) >> 1, top + 4, depth, S.rough).set((a + b) >> 1, top + 5, depth, mid % 2 ? S.gem : S.rough);
    if (i < 8) q.box(b + 1, gap && (i === 3 || i === 4) ? y0 + 14 : y0, 22, b + 1, y1 - 1, 22, S.line);
    if (mid === 1 || mid === 3) for (let y = top - 7; y > y0 + 4; y -= 8) rune(q, (a + b) >> 1, y, depth, S.line, n * 50 + mid * 9 + y);
  });
}
/** Round emblem of glowing glass in front of a dark disc: the eight-pointed star of the eight nations. */
function emblem(q, S, y, r, kind) {
  for (let a = -r - 1; a <= r + 1; a++) for (let b = -r - 1; b <= r + 1; b++) {
    const d = Math.hypot(a, b);
    if (d > r + 1.3) continue;
    const box = Math.max(Math.abs(a), Math.abs(b)), dia = Math.abs(a) + Math.abs(b), k = r * 0.5, ang = (Math.atan2(b, a) * 16) / Math.PI;
    let on = Math.abs(d - r) < 0.55 || Math.abs(d - r * 0.74) < 0.5 || (d > r * 0.78 && d < r - 0.5 && Math.abs(ang - Math.round(ang)) < 0.2 && Math.round(ang) % 2 === 0);
    if (kind === 0) on ||= (box === Math.round(k) && dia <= k * 2) || (Math.abs(dia - Math.round(k * 1.42)) < 0.5 && box <= k * 1.42) || d < 1.2;
    else if (kind === 1) on ||= (a === 0 && b > -r * 0.6 && b < r * 0.66) || (b === -Math.round(r * 0.3) && Math.abs(a) <= r * 0.36) || (Math.abs(a) === 1 && b > -r * 0.2 && b < r * 0.4 && b % 3 === 0);
    else on ||= (b <= -r * 0.3 && b > -r * 0.3 - 2 && Math.abs(a) <= r * 0.5) || (b > -r * 0.3 && d < r * 0.68 && Math.abs(a) <= r * 0.5 && b <= [r * 0.45, 0, r * 0.1, r * 0.3, r * 0.4][Math.min(4, Math.abs(a))] && (b + a) % 2 === 0);
    q.set(a, y + b, 25, on ? S.light : S.face).box(a, y + b, 22, a, y + b, 24, S.wall);
    if (on) q.set(a, y + b, 26, S.glass);
  }
}
/** A slab hanging in the air, thin, with a line of runes. */
function shard(q, S, x, y, z, w, h, seed) {
  for (let i = 0; i < w; i++) { const cut = Math.round((i / Math.max(1, w - 1)) * 3), v = Math.floor(noise(seed, i, 5) * 2); q.box(x + i, y + cut + v, z, x + i, y + h - 3 + cut - v, z + 1, i === 0 || i === w - 1 ? S.rough : S.wall); }
  if (w > 3) for (let v = y + 6; v + 6 < y + h - 2; v += 8) rune(q, x + (w >> 1), v, z + 2, S.line, seed + v);
}

function shell(p, S, dark) {
  for (const [y0, y1, n] of PIECES) {
    p.box(-R, y1, -R, R, y1, R, S.wall).box(-R, y0, -R, R, y0, R, S.wall);
    if (n) p.box(-R, y0 - 1, -R, R, y0 - 1, R, S.wall);
    // the stone hanging under the floating pieces narrows to a point
    if (n) for (let i = 1; i <= 11; i++) {
      const w = Math.round((R - 5) * (1 - i / 11.5)) - (i % 3 === 0 ? 1 : 0);
      if (w > 0) p.box(-w, y0 - i, -w, w, y0 - i, w, i % 6 === 5 ? S.line : i % 2 ? S.wall : S.rough);
    }
    // stepped spire on the roof
    for (const [w, h] of n === 2 ? [[13, 5], [9, 12], [5, 20], [2, 26]] : [[12, 1], [7, 3], [3, 5]]) p.box(-w, y1 + 1, -w, w, y1 + h, w, w % 4 === 1 ? S.alt : S.wall).walls(-w, y1 + h, -w, w, y1 + h, w, S.line);
    for (let k = 0; k < 4; k++) {
      const q = p.at(0, 0, 0, k);
      mantle(q, S, y0, y1, n, n === 0 && k === 0 ? 1 : 0);
      emblem(q, S, n === 0 ? 47 : n === 1 ? 111 : 171, [11, 9, 11][n], n);
      if (n === 0) {
        // buttresses at the corners, lower than the body
        for (const [d, h] of [[24, 44], [25, 31], [26, 20]]) q.box(19, 0, 22, d, h, d, d === 25 ? S.alt : S.wall).box(22, 0, 19, d, h, d, d === 25 ? S.alt : S.wall).set(d, h + 1, d, S.line).set(d, h + 2, d, S.light);
        q.box(-24, 0, 22, -21, 38, 25, S.wall).box(-23, 39, 22, -22, 41, 24, S.alt).box(-21, 4, 25, -21, 34, 25, S.line);
      } else {
        // slabs that have come loose from the corners
        const y = n === 1 ? 96 : 163, h = n === 1 ? 26 : 40;
        for (let i = 0; i < 4; i++) q.box(24 + (i > 1 ? 1 : 0), y + i * 3, 21 + i, 26, y + h - (3 - i) * 4, 21 + i, i === 1 ? S.line : i % 2 ? S.wall : S.rough);
        q.box(21, y + 4, 25, 23, y + h - 8, 26, S.wall).box(22, y + 1, 25, 22, y + h - 5, 26, S.alt);
      }
    }
  }
  // the beam in the gaps, and its rings
  for (const [a, b] of [[92, 72], [152, 132]]) p.box(-1, b, 0, 1, a, 0, S.glass).box(0, b, -1, 0, a, 1, S.glass).box(0, b, 0, 0, a, 0, S.light);
  p.box(-1, 217, 0, 1, 221, 0, S.glass).box(0, 217, -1, 0, 221, 1, S.glass).box(0, 217, 0, 0, 226, 0, S.light);
  for (const [y, r] of [[78, 11.4], [138, 11.4], [80, 7.4], [140, 7.4]]) p.cyl(0, 0, r, y, y, r > 10 ? S.line : S.glass, r - 1);
  p.cyl(0, 0, 27.3, 103, 103, S.line, 26.3).cyl(0, 0, 27.3, 109, 109, S.line, 26.3);
  for (let i = 0; i < 64; i++) { const a = (i * Math.PI) / 32, x = Math.round(26.8 * Math.cos(a)), z = Math.round(26.8 * Math.sin(a)); if (i % 4 === 0) p.box(x, 104, z, x, 108, z, i % 8 ? S.glass : S.light); else p.set(x, 104 + (i * 7) % 5, z, S.glass); }
  // crystal on top
  for (let i = -3; i <= 3; i++) { const w = (4 - Math.abs(i)) >> 1; p.box(-w, 225 + i, -w, w, 225 + i, w, i ? S.gem : S.light); }
  // shards drifting in the gaps
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k), s = k * 7 + (dark ? 90 : 0);
    shard(q, S, -21 + k, 74 + k, 21, 4, 13, s + 1);
    shard(q, S, 15 - k, 134 + k, 21, 4, 13, s + 2);
    shard(q, S, 8 + k, 77 + k, 18, 3, 9, s + 4);
    shard(q, S, -13 - k, 136 + k, 17, 3, 11, s + 5);
    for (let i = 0; i < 12; i++) { const x = Math.round(noise(i, 1, s) * 40 - 20), y = 76 + Math.round(noise(i, 2, s) * 13) + (i % 2) * 60, z = 12 + Math.round(noise(i, 3, s) * 13); q.box(x, y, z, x + (i % 3 === 0 ? 1 : 0), y + (i % 4 === 0 ? 1 : 0), z, i % 4 ? S.wall : S.line); }
  }
}

/* ---------- the way in ---------- */
function entrance(p, S, T) {
  // foundation and the hall over it
  p.box(-24, 0, -24, 24, 0, 24, S.rough).box(-24, 1, -24, 24, HALL - 1, 24, S.wall).walls(-24, HALL - 1, -24, 24, HALL - 1, 24, S.cap);
  p.box(-20, HALL + 1, -20, 20, 17, 20, "air").box(-20, HALL, -20, 20, HALL, 20, S.floor);
  for (let x = -18; x <= 18; x += 4) for (let z = -18; z <= 18; z += 4) p.set(x, HALL, z, S.floor2);
  p.box(-2, HALL, 3, 2, HALL, 24, S.line).box(-1, HALL, 3, 1, HALL, 24, S.cap);
  p.box(-20, 17, -20, 20, 17, 20, S.wall);
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, HALL, 0, k);
    for (const x of [-13, 13]) {
      q.box(x - 1, 1, 12, x + 1, 1, 14, S.cap).box(x, 2, 13, x, 10, 13, S.line).box(x - 1, 9, 12, x + 1, 10, 14, S.cap).set(x, 5, 13, S.light);
      D.hanging(q, x / 13 * 6, 10, 6, 3, "lantern~");
    }
    q.box(-20, 1, 20, 20, 1, 20, S.cap).box(-20, 10, 20, 20, 10, 20, S.line);
    for (const x of [-17, -9, 9, 17]) q.box(x, 2, 20, x, 9, 20, S.alt).set(x, 6, 20, S.light);
    if (k === 1 || k === 3) for (const x of [-13, 13]) D.sofa(q.at(0, 0, 18, 2), -x - 1, 0, 3, S.wood === "crimson" ? "dark_oak" : "birch", S.carpet);
  }
  // the beam rises out of a basin
  p.cyl(0, 0, 5.4, HALL + 1, HALL + 1, S.cap, 3.4).cyl(0, 0, 3.4, HALL, HALL, S.light).cyl(0, 0, 3.4, HALL + 1, HALL + 1, S.glass);
  p.box(-1, HALL + 2, 0, 1, 17, 0, S.glass).box(0, HALL + 2, -1, 0, 17, 1, S.glass).box(0, HALL + 2, 0, 0, 17, 0, S.light);
  // banners of the eight nations at the back
  NATIONS.forEach((n, i) => cloth(p, -18 + (i % 4) * 9 + (i % 4 > 1 ? 3 : 0), HALL + (i < 4 ? 7 : 2), -19, n.id));
  // door: a pointed arch through wall and slabs
  for (let i = 0; i <= 12; i++) { const w = i < 8 ? 4 : Math.max(0, 4 - (i - 7)); p.box(-w, HALL + 1 + i, 20, w, HALL + 1 + i, 26, i > 10 ? S.wall : "air"); }
  both((s) => {
    p.box(s * 5, HALL + 1, 22, s * 6, HALL + 9, 25, S.wall).box(s * 5, HALL + 1, 26, s * 5, HALL + 9, 26, S.line).set(s * 6, HALL + 10, 25, S.light);
    for (let i = 0; i < 4; i++) p.box(s * (4 - i), HALL + 10 + i, 26, s * (5 - i), HALL + 10 + i, 26, S.line);
    p.box(s * 8, HALL, 22, s * 12, HALL, 25, S.cap).box(s * 9, HALL + 1, 25, s * 9, HALL + 3, 25, S.rail).set(s * 9, HALL + 4, 25, S.light);
    toro(p, s * 7, 34); toro(p, s * 7, 30);
  });
  p.box(-7, 0, 24, 7, HALL - 1, 25, S.wall).box(-7, HALL, 24, 7, HALL, 25, S.cap);
  // steps between blossoms, down to the button
  p.box(-10, 0, 25, 10, 0, 36, "stone_bricks");
  D.sakuraSteps(p.at(0, 0, 30), 4, 5, T.soft ? "cherry" : "mangrove");
  p.box(-4, 1, 25, 4, HALL - 1, 25, S.cap).box(-4, HALL, 24, 4, HALL, 25, S.cap).box(-4, HALL + 1, 24, 4, HALL + 6, 30, "air");
  both((s) => { TREE.cherry(p.at(s * 14, 0, 29), 0, 0); D.planter(p, s * 10, 35, T.soft ? 5 : 4); D.planter(p, s * 21, 29, T.soft ? 0 : 2); });
  drawStand(p, S);
  p.sign(-6, HALL + 4, 26, "s", `§l${T.soft ? "§3" : "§4"}${T.name}\n§0100 موجة`).sign(6, HALL + 4, 26, "s", T.soft ? "§l§2كيب انفنتوري\n§0أغراضك تبقى وياك" : "§l§4بدون كيب\n§0تموت = تطيح أغراضك");
}
/** Stand with a button on every side. */
function drawStand(p, S) {
  const { x, z } = STAND;
  p.box(x - 1, 0, z - 1, x + 1, 0, z + 1, S.cap).set(x, 1, z, S.floor2).set(x, 2, z, S.light).set(x, 3, z, S.cap).set(x, 4, z, S.gem);
  p.set(x, 2, z + 1, "polished_blackstone_button@s").set(x, 2, z - 1, "polished_blackstone_button@n").set(x + 1, 2, z, "polished_blackstone_button@e").set(x - 1, 2, z, "polished_blackstone_button@w");
}

/* ---------- the halls ---------- */
/** Floor in patches of several blocks. */
const patch = (q, set, seed) => { for (let x = 1; x <= 20; x++) for (let z = 1; z <= 20; z++) q.set(x, 0, z, set[Math.floor(noise(x, seed, z) * set.length)]); };
const walls = (q, t, y0 = 1, y1 = 11) => q.box(1, y0, 20, 20, y1, 20, t).box(20, y0, 1, 20, y1, 20, t).box(1, y0, 1, 1, y1, 20, t).box(1, y0, 1, 20, y1, 1, t);
/** Posts along the walls, every 5 blocks. */
const posts = (q, t, h = 11) => { for (const v of [2, 7, 14, 19]) for (const [x, z] of [[v, 19], [19, v], [2, v]]) q.box(x, 1, z, x, h, z, t); };
/** Lit window in the two outer walls. */
const windows = (q, glass, light, frame, y0 = 3, y1 = 8) => { for (const m of [4, 10, 16]) for (const o of [0, 1]) { const b = (x0, y, z0, x1, yy, z1, t) => (o ? q.box(z0, y, x0, z1, yy, x1, t) : q.box(x0, y, z0, x1, yy, z1, t)); b(m - 2, y0 - 1, 20, m + 2, y1 + 1, 20, frame); b(m - 1, y0, 21, m + 1, y1, 21, light); b(m - 1, y0, 20, m + 1, y1, 20, glass); b(m, y0, 20, m, y1, 20, frame); } };

/** Ten looks, one a storey. The middle stays free for the fight. */
const LOOK = [
  // 1 glasshouse
  (q) => {
    patch(q, ["grass_block", "grass_block", "moss_block", "podzol", "grass_block"], 1);
    walls(q, "stripped_spruce_log");
    windows(q, "glass", "sea_lantern", "spruce_planks");
    q.box(1, 11, 1, 20, 11, 20, "spruce_planks");
    for (const [x, z, r] of [[5, 16, 3], [16, 16, 4], [16, 5, 3], [4, 6, 2]]) D.canopy(q, x, 10, z, r);
    for (let i = 3; i < 19; i += 1) if (noise(i, 1) < 0.7) q.set(i, 1, 19, noise(i, 2) < 0.4 ? "azalea" : "fern").set(19, 1, i, noise(i, 3) < 0.4 ? "azalea_leaves_flowered" : "poppy");
    D.trough(q, 3, 6, 18); D.trough(q, 13, 17, 18, 0, "birch");
    D.sofa(q.at(18, 0, 10, 1), -1, 0, 3, "spruce", ""); D.planter(q, 3, 12, 0); D.planter(q, 17, 14, 1);
  },
  // 2 living room
  (q) => {
    q.box(1, 0, 1, 20, 0, 20, "stripped_oak_wood"); for (let z = 1; z <= 20; z += 2) q.box(1, 0, z, 20, 0, z, "oak_planks");
    walls(q, "stripped_birch_wood"); posts(q, "stripped_spruce_log");
    windows(q, "orange_stained_glass", "ochre_froglight", "spruce_planks");
    q.box(1, 11, 1, 20, 11, 20, "dark_oak_planks"); for (const z of [4, 8, 12, 16]) q.box(1, 10, z, 20, 10, z, "stripped_dark_oak_log%x");
    D.rug(q, 6, 7, 14, 14, "brown", "white", "light_gray");
    D.sofa(q.at(0, 0, 18, 2), -13, 0, 4, "spruce", ""); D.sofa(q.at(18, 0, 0, 1), 8, 0, 3, "spruce", ""); q.set(17, 1, 17, "spruce_fence").set(17, 2, 17, "spruce_planks").set(17, 3, 17, "lantern");
    D.books(q.at(0, 0, 19, 2), -6, -3, 0, 4); D.couchBed(q.at(18, 0, 4, 1), 0, 0, "white");
    for (const [x, z] of [[6, 7], [14, 7], [6, 15], [14, 15]]) D.hanging(q, x, 9, z, 3);
    D.hearth(q.at(2, 0, 11, 3), 0, 0, 10);
  },
  // 3 library
  (q) => {
    q.box(1, 0, 1, 20, 0, 20, "dark_oak_planks"); for (let v = 2; v <= 19; v += 3) q.box(v, 0, 2, v, 0, 19, "spruce_planks");
    walls(q, "dark_oak_planks"); posts(q, "stripped_dark_oak_log");
    D.books(q.at(0, 0, 19, 2), -18, -3, 0, 7); D.books(q.at(19, 0, 0, 1), 3, 18, 0, 7); D.books(q.at(2, 0, 0, 3), -18, -3, 0, 7);
    // gallery
    q.box(16, 7, 16, 19, 7, 19, "spruce_slab^").box(2, 8, 17, 19, 8, 18, "spruce_slab").box(17, 8, 2, 18, 8, 19, "spruce_slab").box(2, 9, 17, 16, 9, 17, "spruce_fence").box(17, 9, 2, 17, 9, 17, "spruce_fence");
    q.box(1, 11, 1, 20, 11, 20, "stripped_dark_oak_log%x");
    D.rug(q, 6, 6, 14, 14, "red", "black", "yellow");
    for (const [x, z] of [[4, 14], [15, 4]]) q.box(x, 1, z, x + 1, 3, z, "bookshelf").set(x, 4, z, "candle").set(x + 1, 4, z, "lantern");
    q.set(4, 1, 6, "lectern@e").set(15, 1, 15, "enchanting_table").set(14, 1, 17, "chiseled_bookshelf@n");
    for (const [x, z] of [[7, 7], [13, 7], [7, 13], [13, 13]]) D.hanging(q, x, 10, z, 3);
  },
  // 4 cherry grove
  (q) => {
    patch(q, ["grass_block", "grass_block", "grass_block", "moss_block"], 4);
    walls(q, "white_concrete"); posts(q, "stripped_mangrove_log");
    windows(q, "pink_stained_glass", "pearlescent_froglight", "stripped_cherry_log");
    for (let z = 6; z <= 17; z += 1) q.box(9, 0, z, 11, 0, z, z % 3 ? "stone_bricks" : "polished_andesite");
    for (const [x, z] of [[4, 15], [16, 15], [16, 5], [4, 7]]) { q.box(x, 1, z, x, 6, z, "cherry_log").box(x - 1, 6, z, x + 1, 6, z, "cherry_log%x"); blob(q, x, 8, z, 3, 1, "cherry_leaves"); q.set(x + 1, 5, z, "lantern~"); }
    q.box(1, 11, 1, 20, 11, 20, "light_blue_concrete"); blob(q, 10, 10, 10, 6, 0, "cherry_leaves");
    A.torii(q.at(10, 0, 18), 3, 5);
    for (let x = 2; x < 20; x++) for (let z = 3; z < 20; z++) if (Math.abs(x - 10) > (z < 4 ? 4 : 1) && noise(x, 44, z) < 0.3) q.box(x, 1, z, x, 1, z, `pink_petals@${"nsew"[(x + z) & 3]}`, ["minecraft:air"]);
  },
  // 5 the hollow tree
  (q) => {
    patch(q, ["spruce_planks", "stripped_spruce_wood", "spruce_planks", "moss_block"], 5);
    walls(q, "mossy_stone_bricks"); posts(q, "dark_oak_log");
    windows(q, "cyan_stained_glass", "sea_lantern", "dark_oak_planks", 2, 9);
    D.trunk(q, 10, 11, 1, 11);
    q.box(1, 11, 1, 20, 11, 20, "dark_oak_planks"); D.canopy(q, 10, 10, 11, 6, 4); D.canopy(q, 17, 10, 17, 3, 3, "oak_leaves"); D.canopy(q, 4, 10, 17, 3, 3, "oak_leaves");
    // balcony round two sides
    q.box(2, 6, 16, 19, 6, 19, "spruce_slab^").box(16, 6, 2, 19, 6, 19, "spruce_slab^").box(2, 7, 16, 15, 7, 16, "spruce_fence").box(16, 7, 2, 16, 7, 15, "spruce_fence");
    for (const [x, z] of [[4, 16], [12, 16], [16, 12], [16, 4]]) q.set(x, 6, z, "spruce_planks").set(x, 5, z, "lantern~").set(x, 8, z, "lantern");
    D.trough(q.at(0, 6, 0), 5, 9, 18); q.box(18, 7, 6, 18, 8, 9, "bookshelf");
    D.planter(q, 18, 14, 3); D.planter(q, 3, 13, 0); D.table(q, 14, 18);
  },
  // 6 kitchen and cellar
  (q) => {
    patch(q, ["cobblestone", "mossy_cobblestone", "stone_bricks", "andesite", "cobblestone"], 6);
    q.box(6, 0, 6, 14, 0, 15, "spruce_planks");
    walls(q, "cobblestone"); posts(q, "stripped_spruce_log");
    windows(q, "white_stained_glass", "sea_lantern", "spruce_planks", 4, 7);
    q.box(1, 11, 1, 20, 11, 20, "spruce_planks"); for (const x of [5, 10, 15]) q.box(x, 10, 1, x, 10, 20, "spruce_log%z");
    D.kitchen(q.at(0, 0, 19, 2), -17, 0); D.kitchen(q.at(19, 0, 0, 1), 4, 0);
    for (const [x, z] of [[3, 13], [3, 15], [4, 16], [3, 17]]) q.box(x, 1, z, x, 1 + (z % 2), z, "barrel");
    for (const x of [6, 11]) D.canopy(q, x, 9, 18, 2, 2); D.canopy(q, 18, 9, 12, 2, 2);
    for (const [x, z] of [[5, 7], [15, 7], [5, 14], [15, 14], [10, 10]]) D.hanging(q, x, 9, z, 2);
  },
  // 7 crystal cave
  (q) => {
    patch(q, ["deepslate", "tuff", "smooth_basalt", "calcite", "cobbled_deepslate"], 7);
    for (let i = 1; i <= 20; i++) for (let y = 1; y <= 11; y++) { const t = ["deepslate", "tuff", "smooth_basalt", "amethyst_block", "deepslate"]; q.set(i, y, 20, t[Math.floor(noise(i, y, 71) * 5)]).set(20, y, i, t[Math.floor(noise(i, y, 72) * 5)]).set(1, y, i, t[Math.floor(noise(i, y, 73) * 5)]).set(i, y, 1, t[Math.floor(noise(i, y, 74) * 5)]); }
    for (let x = 2; x < 20; x++) for (let z = 2; z < 20; z++) { const e = Math.min(x - 1, 20 - x, 20 - z), n = noise(x >> 1, 75, z >> 1); q.box(x, 11 - Math.max(0, Math.round((1 - e / 4) * 3 * n + n * 1.6)), z, x, 11, z, n > 0.8 ? "amethyst_block" : "deepslate"); if (e === 1 && n > 0.45) q.box(x, 1, z, x, 1 + Math.round(n * 3), z, n > 0.75 ? "amethyst_block" : "tuff"); }
    for (const [x, z, h] of [[5, 17, 5], [17, 16, 6], [17, 5, 4], [4, 12, 3]]) { q.box(x, 1, z, x, h, z, "purple_stained_glass").box(x + 1, 1, z, x + 1, h - 2, z, "magenta_stained_glass").box(x, 1, z + 1, x, h - 1, z + 1, "amethyst_block").set(x + 1, 1, z + 1, "pearlescent_froglight").set(x, 0, z, "sea_lantern"); }
    for (const [x, z] of [[7, 7], [13, 14], [14, 6], [6, 13], [10, 18]]) q.set(x, 0, z, "pearlescent_froglight");
    for (const [x, z] of [[8, 8], [13, 12], [8, 14]]) D.hanging(q, x, 9, z, 2, "soul_lantern~");
  },
  // 8 ice palace
  (q) => {
    patch(q, ["packed_ice", "packed_ice", "snow", "blue_ice", "polished_diorite"], 8);
    walls(q, "packed_ice"); posts(q, "blue_ice"); q.box(1, 1, 20, 20, 2, 20, "snow").box(20, 1, 1, 20, 2, 20, "snow");
    windows(q, "light_blue_stained_glass", "sea_lantern", "smooth_quartz", 3, 9);
    q.box(1, 11, 1, 20, 11, 20, "packed_ice");
    for (const [x, z, h] of [[5, 5, 4], [15, 5, 3], [5, 15, 5], [15, 15, 4], [10, 17, 6], [17, 10, 6]]) { q.box(x, 11 - h + 2, z, x, 10, z, "blue_ice").box(x - 1, 10, z - 1, x + 1, 10, z + 1, "packed_ice"); }
    for (const [x, z] of [[4, 17], [17, 17], [17, 4]]) TREE.spruce(q, x, z, 7);
    for (const [x, z] of [[8, 9], [13, 13]]) D.hanging(q, x, 10, z, 3, "soul_lantern~");
    for (const [x, z] of [[6, 10], [14, 10], [10, 14]]) q.set(x, 0, z, "sea_lantern");
  },
  // 9 forge of fire
  (q) => {
    patch(q, ["polished_blackstone_bricks", "cracked_polished_blackstone_bricks", "blackstone", "nether_brick"], 9);
    walls(q, "polished_blackstone_bricks"); posts(q, "polished_basalt");
    windows(q, "orange_stained_glass", "shroomlight", "red_nether_brick", 2, 7);
    q.box(1, 11, 1, 20, 11, 20, "nether_brick");
    // lava behind glass in the floor: seen, not stepped in
    for (const [x0, z0, x1, z1] of [[4, 16, 16, 17], [16, 4, 17, 16]]) q.box(x0, 0, z0, x1, 0, z1, "orange_stained_glass").box(x0, -1, z0, x1, -1, z1, "shroomlight");
    q.box(1, -1, 1, 20, -1, 1, "polished_blackstone");
    for (const [x, z] of [[4, 6], [4, 14], [14, 4]]) q.set(x, 1, z, "anvil").set(x, 1, z + 1, "smithing_table");
    for (const x of [6, 13]) q.box(x, 1, 19, x + 1, 1, 19, "blast_furnace@n").box(x, 2, 19, x + 1, 2, 19, "furnace@n").box(x, 3, 19, x + 1, 10, 19, "nether_brick");
    for (const [x, z] of [[6, 7], [14, 14], [6, 14], [14, 7]]) D.hanging(q, x, 10, z, 4);
  },
  // 10 throne room
  (q, S) => {
    q.box(1, 0, 1, 20, 0, 20, S.floor); for (let x = 2; x <= 20; x += 3) for (let z = 2; z <= 20; z += 3) q.set(x, 0, z, S.floor2);
    walls(q, S.wall); posts(q, S.line);
    windows(q, S.glass, S.light, S.cap, 3, 9);
    q.box(1, 11, 1, 20, 11, 20, S.alt).box(4, 11, 4, 17, 11, 17, S.line).box(5, 11, 5, 16, 11, 16, S.alt).box(9, 11, 9, 12, 11, 12, S.light);
    q.box(9, 1, 4, 11, 1, 14, `${S.carpet}_carpet`);
    q.box(6, 1, 16, 14, 1, 19, S.cap).box(8, 2, 17, 12, 2, 19, S.cap).box(6, 1, 15, 14, 1, 15, `${S.st}@s`).box(8, 2, 16, 12, 2, 16, `${S.st}@s`);
    q.box(9, 3, 19, 11, 6, 19, S.gem).set(10, 3, 18, `${S.st}@s`).set(9, 3, 18, S.gem).set(11, 3, 18, S.gem).set(10, 7, 19, S.light);
    for (const x of [6, 14]) q.box(x, 2, 18, x, 4, 18, S.rail).set(x, 5, 18, S.light);
    for (const [x, z] of [[6, 6], [14, 6], [6, 12], [14, 12]]) D.hanging(q, x, 10, z, 3, "soul_lantern~");
  },
];
export const LOOKS = ["الحديقة الزجاجية", "البيت الدافي", "المكتبة", "غابة الساكورا", "الشجرة المجوفة", "المطبخ القديم", "كهف البلور", "قصر الجليد", "مصهر النار", "قاعة العرش"];

/** Chest and buttons on the wall behind the arrival point; the same in every hall. */
function desk(q, S, level) {
  q.box(6, 0, 1, 14, 0, 3, S.cap).box(6, 1, 0, 14, 5, 1, S.wall).box(7, 1, 1, 13, 4, 1, "air").box(7, 5, 1, 13, 5, 1, S.line).set(6, 3, 1, S.light).set(14, 3, 1, S.light);
  q.box(7, 1, 2, 13, 4, 4, "air");
  const [cx, cy, cz] = SPOT.chest, [nx, ny] = SPOT.next, [lx, ly] = SPOT.leave;
  q.set(cx, cy, cz, "chest@s").set(nx, ny, 0, "emerald_block").set(nx, ny, 1, "polished_blackstone_button@s").set(lx, ly, 0, "redstone_block").set(lx, ly, 1, "polished_blackstone_button@s");
  q.sign(nx, 3, 1, "s", "§l§2الموجة التالية\n§0بعد التصفية").sign(lx, 3, 1, "s", "§l§4خروج\n§0للبوابة").sign(cx, 3, 1, "s", `§lالطابق ${level + 1}\n§0جوائز الموجة`);
}
/** One hall. The quarter k of the storey is the plan turned k times. */
export function drawHall(q, S, level) {
  q.box(0, 0, 0, R, 0, R, S.wall).box(0, 12, 0, R, 12, R, S.wall).box(1, 1, 1, 20, 11, 20, "air");
  LOOK[level](q, S);
  q.box(0, 0, 0, R, 12, 0, S.wall).box(0, 0, 0, 0, 12, R, S.wall);
  // the beam passes the inner corner
  q.box(1, 1, 1, 2, 11, 2, S.glass).box(1, 1, 1, 1, 11, 1, S.light);
  desk(q, S, level);
  // nobody is walled in on arrival
  q.box(9, 1, 4, 11, 3, 8, "air", LEAFY);
}
const LEAFY = ["azalea", "fern", "poppy", "pink_petals"].map((v) => `minecraft:${v}`);

/** T: an entry of TOWERS; the plan stands on the ground of the lobby at its middle. */
export function drawTower(p, T) {
  const S = SKIN[T.id];
  shell(p, S, !T.soft);
  for (let l = 0; l < FLOORS.length; l++) for (let k = 0; k < 4; k++) drawHall(p.at(0, FLOORS[l], 0, k), S, l);
  entrance(p, S, T);
}
