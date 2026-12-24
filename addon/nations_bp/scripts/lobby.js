// The lobby: a walled Japanese garden town, 220 x 220, laid out on a # of
// four streets. Middle: the arrival square. North: the castle on its rock.
// East: the lake with pagoda and great torii. West: zen garden and tea house.
// South: bamboo walk along the water. Corners: village, shrine, two arenas.
import { NATIONS, ARENAS, HUB_RADIUS, LOBBY_HALF, COURT } from "./config.js";
import * as A from "./arch.js";
import * as D from "./decor.js";
import { drawPortals } from "./court.js";
import { drawEndHall } from "./endhall.js";
const { TILE, TREE, noise, toro, bench, bed, pond, grove, torii, pagoda, bridge, eaves, irimoya, stairRing, house, blob, petals, meadow } = A;

export const HUB = HUB_RADIUS;
export const HUB_ARRIVE = { x: 0, z: 8 };
const ST = 33; // the four streets lie at x, z = +-33
const both = (fn) => { for (const s of [-1, 1]) fn(s); };
const ringPoints = (n, r, fn, off = 0.5) => { for (let i = 0; i < n; i++) { const a = ((i + off) * 2 * Math.PI) / n; fn(Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a)), i, a); } };

/** Middle of the gate that leads to a nation, on the lobby's wall, and its side. */
export const gateOf = (n) => (n.gz ? { x: n.gx * 68, z: n.gz * HUB, side: n.gz < 0 ? "n" : "s" } : { x: n.gx * HUB, z: 0, side: n.gx < 0 ? "w" : "e" });

/** Flag cloth 6x4, lower left corner at x, y; reads from +z. */
export function cloth(p, x, y, z, id) {
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.set(x + c, y + 3 - r, z, `nations:panel_${id}@s#${c},${r}`);
}

/* ---------- streets ---------- */
/** Worn stone paving, one block at a time so no two spots look the same. */
function paving(p, x0, z0, x1, z1) {
  p.box(x0, 0, z0, x1, 0, z1, "stone_bricks");
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const v = noise(x, 40, z);
    if (v < 0.5) p.set(x, 0, z, v < 0.16 ? "polished_andesite" : v < 0.28 ? "andesite" : v < 0.36 ? "cracked_stone_bricks" : v < 0.43 ? "mossy_stone_bricks" : "cobblestone");
  }
}
function streets(p) {
  for (const k of [0, 1]) {
    const q = p.at(0, 0, 0, k);
    both((s) => {
      paving(q, s * ST - 2, -106, s * ST + 2, 106);
      q.box(s * ST - 3, 0, -102, s * ST - 3, 0, 102, "polished_andesite").box(s * ST + 3, 0, -102, s * ST + 3, 0, 102, "polished_andesite");
    });
  }
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    paving(q, -107, 103, 107, 107);
    q.box(-102, 0, 102, 102, 0, 102, "polished_andesite").box(-108, 0, 108, 108, 0, 108, "polished_andesite");
  }
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    for (const x of [-96, -84, -52, -40, -26, -14, 14, 26, 40, 52, 84, 96]) toro(q, x, 101);
    if (k !== 1 && k !== 3) for (const x of [-90, -46, 46, 90]) TREE.cherry(q, x, 99);
  }
}

/* ---------- the middle ---------- */
function plaza(p) {
  // chequered square with a round inlay
  p.box(-30, 0, -30, 30, 0, 30, "stone_bricks");
  for (let x = -28; x <= 28; x += 4) for (let z = -28; z <= 28; z += 4) {
    const v = noise(x, 41, z);
    p.box(x - 1, 0, z - 1, x + 1, 0, z + 1, v < 0.12 ? "mossy_cobblestone" : "polished_andesite").set(x, 0, z, v < 0.5 ? "andesite" : "chiseled_stone_bricks");
  }
  p.cyl(0, 0, 17.4, 0, 0, "polished_andesite").cyl(0, 0, 15.4, 0, 0, "gravel").cyl(0, 0, 14.4, 0, 0, "mud_bricks").cyl(0, 0, 11.4, 0, 0, "polished_diorite").cyl(0, 0, 8.4, 0, 0, "andesite").cyl(0, 0, 6.4, 0, 0, "polished_diorite").cyl(0, 0, 3.4, 0, 0, "polished_andesite").cyl(0, 0, 1.4, 0, 0, "smooth_quartz").set(0, 0, 0, "sea_lantern");
  ringPoints(16, 13, (x, z) => p.set(x, 0, z, "sea_lantern"));
  // raised flower beds on the four diagonals of the ring
  for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) {
    const d = Math.hypot(x, z), a = Math.abs(Math.abs(x) - Math.abs(z)) / d;
    if (d < 17.5 || d > 20.6 || a > 0.72) continue;
    if (d < 18.4 || d > 19.7 || a > 0.64) p.set(x, 1, z, "stone_bricks");
    else {
      p.set(x, 1, z, "grass_block");
      const v = noise(x, 42, z);
      p.set(x, 2, z, v < 0.45 ? "azalea_leaves_flowered" : ["red_tulip", "orange_tulip", "poppy", "oxeye_daisy"][Math.floor(v * 40) % 4]);
    }
  }
  // corner trees in stone planters
  both((a) => both((b) => {
    const x = a * 24, z = b * 24;
    p.box(x - 3, 1, z - 3, x + 3, 1, z + 3, "stone_bricks").box(x - 2, 1, z - 2, x + 2, 1, z + 2, "grass_block");
    stairRing(p, x - 4, z - 4, x + 4, z + 4, 1, "stone_brick_stairs");
    a * b > 0 ? TREE.cherryBig(p.at(x, 1, z), 0, 0) : willow(p.at(x, 1, z));
  }));
  // eight nations, four to a side, looking at the square
  NATIONS.forEach((n, i) => {
    const s = i < 4 ? -1 : 1, z = [-12, -5, 5, 12][i % 4], f = p.at(s * 27, 0, z, s < 0 ? 1 : 3);
    // the pole stands on a small foot in the nation's colours
    f.box(-1, 1, -1, 1, 1, 1, "stone_brick_slab").set(0, 1, 0, n.color[0]).box(0, 2, 0, 0, 8, 0, "stripped_dark_oak_log").set(0, 9, 0, "gold_block");
    cloth(f, 1, 5, 0, n.id);
  });
  both((s) => { bench(p, s * 11, -23, "n", TILE.dark); bench(p, s * 11, 23, "s", TILE.dark); toro(p, s * 7, -27); toro(p, s * 7, 27); toro(p, s * 15, -27); toro(p, s * 15, 27); });
  both((s) => both((t) => { D.planter(p, s * 16, t * 23, s * t > 0 ? 1 : 5); D.planter(p, s * 23, t * 16, s * t > 0 ? 0 : 3); }));
  both((s) => D.trough(p, s * 11 - 2, s * 11 + 2, 25));
}
function willow(p) {
  p.box(0, 1, 0, 0, 7, 0, "oak_wood").set(1, 1, 0, "oak_wood").set(0, 1, 1, "oak_wood").set(-1, 1, 0, "oak_wood").box(1, 7, 0, 2, 7, 0, "oak_wood").box(-2, 6, 1, -1, 6, 1, "oak_wood");
  blob(p, 0, 9, 0, 5, 2, "azalea_leaves");
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
    const d = Math.hypot(x, z);
    if (d < 3.6 || d > 5.4 || noise(x, 43, z) > 0.55) continue;
    p.box(x, 8 - Math.floor(noise(x, 44, z) * 4), z, x, 8, z, "azalea_leaves");
  }
}

/* ---------- north: the castle on its rock ---------- */
const PEAK = 20;
function castle(p) {
  // rock: a height for every column, terraces on the way up
  const R = 29, H = (x, z) => {
    const d = Math.hypot(x, z) + (noise(x >> 2, 50, z >> 2) - 0.5) * 3.4;
    if (d <= 12) return PEAK;
    const q = Math.max(0, 1 - (d - 12) / (R - 12.5)), h = PEAK * q ** 1.25, t = Math.round(h / 5) * 5;
    return Math.max(0, Math.round(h * 0.45 + t * 0.55));
  };
  const green = new Map();
  for (let z = -30; z <= 30; z++) for (let x = -30; x <= 30; x++) {
    const h = H(x, z);
    if (h < 1) continue;
    const steep = Math.max(H(x + 1, z), H(x - 1, z), H(x, z + 1), H(x, z - 1)) - Math.min(H(x + 1, z), H(x - 1, z), H(x, z + 1), H(x, z - 1));
    const v = noise(x, 51, z), rock = v < 0.45 ? "stone" : v < 0.7 ? "andesite" : v < 0.85 ? "cobblestone" : "mossy_cobblestone";
    p.box(x, 1, z, x, h, z, rock);
    if (steep <= 2 && Math.hypot(x, z) > 11) {
      p.set(x, h, z, "grass_block");
      green.set(`${x},${z}`, h);
    }
  }
  // grand stair from the street to the top
  for (let i = 0; i <= PEAK; i++) {
    const z = 31 - i;
    p.box(-3, i ? 1 : 0, z, 3, Math.max(0, i), z, "stone_bricks").box(-2, i + 1, z, 2, i + 7, z, "air");
    if (i < PEAK) p.box(-2, i + 1, z, 2, i + 1, z, "stone_brick_stairs@n");
    for (const x of [-3, 3]) p.box(x, i + 1, z, x, i + 2, z, i % 5 ? "stone_brick_wall" : "stone_bricks").box(x, i + 3, z, x, i + 7, z, "air");
    if (i % 5 === 0) for (const x of [-3, 3]) p.set(x, i + 3, z, "lantern");
  }
  torii(p.at(0, 0, 33), 4, 6);
  // keep
  const k = p.at(0, PEAK, -1);
  k.box(-10, 0, -9, 10, 0, 9, "stone_bricks").box(-10, 1, -9, 10, 26, 10, "air");
  k.walls(-9, 1, -8, 9, 3, 8, "stone_bricks").box(-8, 0, -7, 8, 0, 7, "spruce_planks");
  let y = 1;
  [[8, 7, 5], [6, 5, 4], [4, 3, 4]].forEach(([a, b, h], i) => {
    k.walls(-a, y, -b, a, y + h - 1, b, "smooth_quartz").box(-a + 1, y, -b + 1, a - 1, y + h - 1, b - 1, "air").box(-a + 1, y - 1, -b + 1, a - 1, y - 1, b - 1, "spruce_planks");
    k.walls(-a, y + h - 1, -b, a, y + h - 1, b, "dark_oak_planks");
    for (const x of [-a, a]) for (const z of [-b, b]) k.box(x, y, z, x, y + h - 1, z, "stripped_dark_oak_log");
    for (let x = -a + 2; x <= a - 2; x += 2) for (const z of [-b, b]) k.box(x, y + h - 3, z, x, y + h - 2, z, x % 4 ? "black_stained_glass" : "smooth_quartz");
    for (let z = -b + 2; z <= b - 2; z += 2) for (const x of [-a, a]) k.set(x, y + h - 2, z, "black_stained_glass");
    k.set(0, y + h - 1, 0, "spruce_planks").set(0, y + h - 2, 0, "lantern~");
    const t = y + h;
    k.box(-a, t, -b, a, t, b, "spruce_planks");
    if (i < 2) {
      const n = eaves(k, -a - 3, -b - 3, a + 3, b + 3, t, TILE.slate, TILE.andesite, 4);
      k.box(-a + 1, t + 1, -b + 1, a - 1, n, b - 1, "smooth_quartz");
      // small front gable
      k.box(-2, t + 2, b + 1, 2, t + 2, b + 1, "smooth_quartz").box(-1, t + 3, b + 1, 1, t + 3, b + 1, "smooth_quartz").set(0, t + 3, b + 1, "gold_block");
      for (const s of [-1, 1]) k.set(s * 3, t + 2, b + 1, `deepslate_tile_stairs@${s > 0 ? "w" : "e"}`).set(s * 2, t + 3, b + 1, `deepslate_tile_stairs@${s > 0 ? "w" : "e"}`).set(s, t + 4, b + 1, `deepslate_tile_stairs@${s > 0 ? "w" : "e"}`);
      k.set(0, t + 5, b + 1, "deepslate_tile_slab").set(0, t + 4, b + 1, "deepslate_tiles");
      y = n + 1;
    } else {
      const n = irimoya(k, -a - 3, -b - 3, a + 3, b + 3, t, TILE.slate, TILE.andesite, "smooth_quartz", 4);
      for (const s of [-1, 1]) k.set(s * 4, n + 1, 0, "gold_block").set(s * 4, n + 2, 0, "gold_block").set(s * 3, n + 1, 0, "gold_block");
    }
  });
  k.box(-1, 1, 7, 1, 3, 8, "air").box(-2, 1, 8, -2, 4, 8, "stripped_dark_oak_log").box(2, 1, 8, 2, 4, 8, "stripped_dark_oak_log").box(-2, 4, 8, 2, 4, 8, "stripped_dark_oak_log%x");
  k.box(-1, 1, -5, 1, 1, 6, "red_carpet").box(-5, 1, -5, -5, 1, -3, "bookshelf").box(5, 1, -5, 5, 1, -3, "barrel").set(0, 1, -5, "lectern@s");
  // the lord's hall: hearth and seats left, the long table right
  D.hearth(k.at(-7, 0, 0, 3), 0, 0, 4);
  D.rug(k, -5, -1, -3, 3, "red", "white");
  D.sofa(k, -5, 4, 3, "dark_oak", "");
  D.rug(k, 3, -1, 6, 4, "black", "red");
  for (const z of [0, 1, 2, 3]) k.set(5, 1, z, "dark_oak_fence").set(5, 2, z, z % 2 ? "white_carpet" : "red_carpet");
  for (const [x, z, i] of [[-6, -5, 3], [6, 5, 5]]) D.planter(k, x, z, i);
  D.books(k, 2, 4, -6, 3);
  D.books(k, -4, -2, -6, 3);
  k.set(-4, 1, 9, "lantern").set(4, 1, 9, "lantern");
  // red pagoda on stilts to the left, white turrets to the right
  const RED = { base: "spruce_planks", wall: "smooth_quartz", post: "stripped_mangrove_log", floor: "spruce_planks", rail: "mangrove_fence", glass: "yellow_stained_glass", T: TILE.slate };
  for (const x of [-26, -22, -17, -12]) for (const z of [6, 11, 16, 20]) p.box(x, 1, z, x, 9, z, "stripped_spruce_log");
  p.box(-27, 10, 5, -11, 10, 21, "spruce_planks").box(-26, 8, 6, -12, 8, 6, "stripped_spruce_log%x").box(-26, 8, 20, -12, 8, 20, "stripped_spruce_log%x").box(-26, 11, 6, -12, 26, 20, "air");
  p.walls(-27, 11, 5, -11, 11, 21, "spruce_fence").box(-11, 11, 12, -11, 11, 14, "air");
  pagoda(p.at(-19, 10, 13), 3, 3, RED);
  // way from the stair to the platform
  p.box(-11, 11, 12, -3, 15, 14, "air").box(-11, 10, 12, -3, 10, 14, "spruce_planks").box(-3, 11, 20, -3, 14, 22, "air").box(-10, 10, 15, -4, 10, 22, "spruce_planks").box(-10, 11, 15, -4, 15, 22, "air").box(-3, 10, 20, -3, 10, 22, "stone_bricks").walls(-10, 11, 23, -4, 11, 23, "spruce_fence");
  const turret = (x, z, g, a) => {
    const q = p.at(x, g, z);
    q.box(-a - 1, -g + 1, -a - 1, a + 1, 0, a + 1, "stone_bricks").box(-a - 2, 1, -a - 2, a + 2, 12, a + 2, "air").box(-a, 1, -a, a, 4, a, "smooth_quartz");
    for (let v = -a + 1; v < a; v += 2) q.set(v, 3, a, "black_stained_glass").set(a, 3, v, "black_stained_glass");
    for (const u of [-a, a]) for (const v of [-a, a]) q.box(u, 1, v, u, 4, v, "stripped_dark_oak_log");
    irimoya(q, -a - 2, -a - 2, a + 2, a + 2, 5, TILE.slate, TILE.andesite, "smooth_quartz", 3);
  };
  turret(15, 12, 12, 3);
  turret(21, 0, 8, 2);
  // cascade beside the stair: glass over light, so nothing flows or ticks
  for (let z = 10; z <= 27; z++) {
    const h = Math.max(1, H(6, z));
    p.box(6, 1, z, 7, h, z, "light_blue_stained_glass").box(6, 1, z - 1, 7, h, z - 1, z % 3 ? "blue_concrete" : "sea_lantern").box(5, 1, z, 5, h, z, "stone").box(8, 1, z, 8, h, z, "stone").box(6, h + 1, z, 7, h + 4, z, "air");
  }
  pond(p, 13, 27, 6, 2, "mossy_cobblestone", "gravel");
  // blossom on every terrace
  let i = 0;
  for (const [k, h] of green) { const [x, z] = k.split(",").map(Number); if (noise(x, 52, z) < 0.25) { const [wx, wz] = p.xz(x, z); p.late.push([wx, p.o[1] + h + 1, wz, noise(x, 53, z) < 0.5 ? "short_grass" : "fern"]); } }
  for (const [x, z] of [[-14, -14], [14, -14], [0, -21], [-22, -4], [23, -10], [-12, -21], [11, -22], [22, 18], [-22, 24], [12, 21], [19, 25], [-26, -13], [27, 8]]) {
    const h = green.get(`${x},${z}`) ?? Math.max(0, H(x, z)), q = p.at(x, h, z);
    if (!green.has(`${x},${z}`) && h) q.set(0, 0, 0, "grass_block");
    i++ % 4 === 3 ? pine(q) : miniCherry(q);
  }
}
function miniCherry(q) {
  q.box(0, 1, 0, 0, 3, 0, "cherry_log").set(1, 3, 0, "cherry_log").set(1, 4, 0, "cherry_log");
  blob(q, 1, 5, 0, 3, 1, "cherry_leaves");
  blob(q, -1, 4, 1, 2, 0, "cherry_leaves");
}
function pine(q) {
  q.box(0, 1, 0, 0, 7, 0, "spruce_log");
  for (const [x, y, z, r] of [[1, 3, 1, 2], [-1, 5, 0, 3], [0, 8, 0, 2]]) blob(q, x, y, z, r, 0, "spruce_leaves");
}

/* ---------- east: the lake ---------- */
/** A small koi on the bottom, between the plants. */
function koi(p, x, z, k, dir = 1) {
  p.set(x, -1, z, k ? "white_concrete" : "orange_concrete").set(x + dir, -1, z, k ? "orange_concrete" : "white_concrete").set(x + 2 * dir, -1, z + 1, "orange_concrete");
}
function lake(p) {
  pond(p, 0, 0, 29, 27, "mossy_cobblestone", "gravel");
  // deeper middle
  for (let z = -22; z <= 22; z++) { const w = Math.floor(Math.sqrt(1 - (z / 23) ** 2) * 24); p.box(-w, -4, z, w, -4, z, z % 7 ? "gravel" : "prismarine").box(-w, -3, z, w, -2, z, "water"); }
  // island and causeway along z = 0
  for (let z = -23; z <= 9; z++) for (let x = -11; x <= 11; x++) {
    const d = (x / 10.5) ** 2 + ((z + 7) / 15.5) ** 2 + (noise(x, 60, z) - 0.5) * 0.15;
    if (d <= 1) p.box(x, -4, z, x, -1, z, "dirt").set(x, 0, z, "grass_block").set(x, 1, z, "air");
    else if (d < 1.25) p.box(x, -4, z, x, 0, z, "mossy_cobblestone").set(x, 1, z, "air");
  }
  paving(p, -9, -2, 9, 2);
  p.box(-1, 0, -6, 1, 0, -2, "stone_bricks");
  pagoda(p.at(0, 0, -13), 5, 5, { base: "stone_bricks", wall: "calcite", post: "stripped_dark_oak_log", floor: "spruce_planks", rail: "spruce_fence", glass: "orange_stained_glass", T: TILE.slate, ridge: TILE.slate });
  D.furnish(p.at(0, 0, -13), 4, 4, "shrine");
  for (const [k, end] of [[1, 30], [3, 30]]) bridge(p.at(0, 0, 0, k), 9, end, 3, 2);
  // the great torii over the eastern bridge
  const t = p.at(19, 0, 0, 1);
  both((s) => t.box(s * 9, -4, -4, s * 11, 0, 5, "stone_bricks"));
  torii(t, 9, 15, "red_concrete", TILE.slate, 1);
  // landing stage with boats' moorings
  p.box(-20, 1, 13, -8, 1, 19, "spruce_slab^").box(-20, 0, 13, -8, 0, 19, "water");
  for (const [x, z] of [[-20, 13], [-14, 13], [-8, 13], [-20, 19], [-14, 19], [-8, 19]]) p.box(x, -4, z, x, 2, z, "stripped_spruce_log").set(x, 3, z, "lantern");
  p.box(-15, 1, 20, -13, 1, 28, "spruce_slab^").box(-20, 2, 15, -20, 2, 17, "barrel");
  for (const [x, z, k, d] of [[12, 12, 0, 1], [6, 16, 1, -1], [17, -12, 0, -1], [-17, -9, 1, 1], [-14, 6, 0, 1], [14, 18, 1, 1], [20, 8, 0, 1]]) koi(p, x, z, k, d);
  for (const [x, z] of [[-27, -24], [27, -25], [-26, 26], [28, 25], [8, 28]]) TREE.cherry(p, x, z);
  for (const [x, z] of [[-9, -29], [18, 29], [29, 14], [29, -14]]) toro(p, x, z);
  TREE.cherry(p, 7, -3 - 3);
}

/* ---------- west: raked sand, tea house, four-storey pagoda ---------- */
function rakedSand(p, cx, cz, rx, rz, rocks) {
  for (let z = -rz; z <= rz; z++) for (let x = -rx; x <= rx; x++) {
    const e = (x / (rx + 0.3)) ** 2 + (z / (rz + 0.3)) ** 2 + (noise(cx + (x >> 1), 61, cz + (z >> 1)) - 0.5) * 0.12;
    if (e > 1.16) continue;
    if (e > 1) { p.set(cx + x, 0, cz + z, "polished_andesite"); continue; }
    let d = 99;
    for (const [a, b] of rocks) d = Math.min(d, Math.hypot(x - a, z - b));
    p.set(cx + x, 0, cz + z, Math.round(d) % 2 ? "white_concrete" : "calcite");
  }
  rocks.forEach(([a, b], i) => {
    const x = cx + a, z = cz + b;
    if (i % 2) toro(p, x, z);
    else p.box(x - 1, 1, z, x + 1, 1, z + 1, "andesite").set(x, 2, z, "cobblestone").set(x + 1, 1, z, "mossy_cobblestone").set(x - 1, 0, z - 1, "moss_block").set(x + 1, 0, z - 1, "moss_block");
  });
}
function garden(p) {
  paving(p, -34, -2, 30, 2);
  // moon gate towards the square
  moonGate(p.at(28, 0, 0, 1), 12);
  rakedSand(p, 11, 15, 14, 9, [[-7, -2], [5, 2], [0, -5]]);
  pond(p, -14, 15, 11, 9, "stone_bricks", "gravel");
  for (const [x, z, k, d] of [[-18, 12, 0, 1], [-12, 17, 1, 1], [-16, 19, 0, -1], [-9, 12, 1, -1]]) koi(p, x, z, k, d);
  for (const [x, z] of [[-26, 6], [-3, 6], [-3, 25], [-26, 25], [26, 25]]) toro(p, x, z);
  pagoda(p.at(-17, 0, -17), 5, 4, { base: "stone_bricks", wall: "smooth_quartz", post: "dark_oak_log", floor: "dark_oak_planks", rail: "dark_oak_fence", glass: "light_gray_stained_glass", T: TILE.stone, ridge: TILE.andesite }, "waxed_exposed_copper");
  D.furnish(p.at(-17, 0, -17), 4, 4, "shrine", "dark_oak");
  // tea house: open veranda, paper walls, tatami
  const h = p.at(12, 0, -17);
  h.box(-13, 0, -9, 13, 0, 9, "stone_bricks").box(-12, 1, -8, 12, 1, 8, "spruce_planks").box(-9, 1, -5, 9, 1, 3, "bamboo_mosaic").box(-12, 1, 5, 12, 1, 8, "stripped_spruce_log%x");
  h.box(-12, 2, -8, 12, 8, 8, "air");
  h.walls(-10, 2, -6, 10, 4, 4, "white_stained_glass").walls(-10, 5, -6, 10, 5, 4, "dark_oak_planks").box(-9, 2, -6, 9, 4, -6, "calcite");
  for (let x = -10; x <= 10; x += 4) for (const z of [-6, 4]) h.box(x, 2, z, x, 5, z, "stripped_dark_oak_log");
  for (const x of [-12, -6, 0, 6, 12]) h.box(x, 2, 8, x, 5, 8, "stripped_spruce_log");
  for (const x of [-12, 12]) h.box(x, 2, -8, x, 5, -8, "stripped_spruce_log");
  h.box(-1, 2, 4, 1, 4, 4, "air").box(-12, 5, 8, 12, 5, 8, "stripped_spruce_log%x").box(-12, 6, -8, 12, 6, 8, "spruce_planks");
  h.box(-1, 1, 9, 1, 1, 9, "stone_brick_stairs@n");
  h.box(-1, 2, -1, 1, 2, 0, "spruce_slab").set(0, 2, -4, "flower_pot").box(-8, 2, -5, -7, 3, -5, "bookshelf").box(7, 2, -5, 8, 2, -5, "barrel").set(-5, 5, 0, "lantern~").set(5, 5, 0, "lantern~").set(-6, 5, 6, "lantern~").set(6, 5, 6, "lantern~");
  h.box(-1, 2, 1, 1, 2, 1, "red_carpet").box(-1, 2, -2, 1, 2, -2, "red_carpet");
  // two more places to sit, plants, and berries under the beams
  const tea = h.at(0, 1, 0);
  both((s) => {
    D.rug(tea, Math.min(s * 4, s * 7), -2, Math.max(s * 4, s * 7), 2, "green", "white");
    tea.box(Math.min(s * 5, s * 6), 1, 0, Math.max(s * 5, s * 6), 1, 0, "spruce_slab");
    D.planter(tea, s * 8, 2, s > 0 ? 1 : 0);
    D.berries(tea, s * 9, 4, 0, 1);
    D.berries(tea, s * 3, 4, -4, 2);
  });
  tea.set(-3, 1, -4, "decorated_pot").set(3, 1, -4, "candle").set(-1, 1, -4, "azalea_leaves").set(1, 1, -4, "azalea_leaves_flowered");
  // blossom over the way from the moon gate
  for (const x of [-26, -12, 2, 16]) D.pergola(p.at(x, 0, 0, 1), 3, 5, 0, 5, "stripped_cherry_log", "cherry", "cherry_leaves");
  irimoya(h, -14, -10, 14, 10, 7, TILE.slate, TILE.andesite, "smooth_quartz", 4);
  terraceFountain(p.at(28, 0, 14));
  for (const [x, z] of [[-29, -28], [28, -28], [-30, 20], [22, 27]]) TREE.cherry(p, x, z);
  grove(p, -30, -8, -27, -4, 0.5);
}
/** Green-tiled garden wall with a round opening, `half` blocks to each side. */
function moonGate(q, half) {
  q.box(-half, 1, 0, half, 3, 0, "stone_bricks").box(-half, 4, 0, half, 4, 0, "dark_prismarine").box(-half, 4, -1, half, 4, -1, "dark_prismarine_stairs@s").box(-half, 4, 1, half, 4, 1, "dark_prismarine_stairs@n").box(-half, 5, 0, half, 5, 0, "dark_prismarine_slab");
  for (let x = -half; x <= half; x++) for (let y = 1; y <= 3; y++) if (noise(x, y + 70) < 0.45) q.set(x, y, 0, noise(x, y + 71) < 0.5 ? "andesite" : "cobblestone");
  q.box(-5, 1, -1, 5, 6, 1, "calcite");
  for (const s of [-1, 1]) q.box(s * 6, 1, -1, s * 6, 5, 1, "stripped_spruce_log").set(s * 5, 4, 2, "stone_bricks").set(s * 5, 3, 2, "lantern~").set(s * 5, 4, -2, "stone_bricks").set(s * 5, 3, -2, "lantern~");
  for (let y = 1; y <= 5; y++) { const w = [2, 3, 3, 3, 2][y - 1]; q.box(-w, y, -1, w, y, 1, "air"); }
  for (let i = 0; i < 5; i++) {
    const a = -8 + i * 2, y = 6 + Math.min(i, 3) - (i > 3 ? 0 : 0);
    if (i === 4) q.box(a, y, -1, -a, y, 1, "dark_prismarine");
    else for (const s of [-1, 1]) q.box(s * -a, y, -1, s * (-a - 1), y, 1, "dark_prismarine").box(s * -a, y, 2, s * (-a - 1), y, 2, "dark_prismarine_stairs@n").box(s * -a, y, -2, s * (-a - 1), y, -2, "dark_prismarine_stairs@s");
  }
  q.box(-4, 7, -1, 4, 8, 1, "dark_prismarine").box(-3, 9, 0, 3, 9, 0, "dark_prismarine").box(-4, 10, 0, 4, 10, 0, "dark_prismarine_slab").box(-1, 6, 2, 1, 6, 2, "stripped_dark_oak_log%x").set(0, 9, 0, "gold_block");
}
/** Stepped basins round a cherry; still water in closed bowls. */
function terraceFountain(q) {
  const bowl = (x0, z0, x1, z1, y) => q.box(x0, 1, z0, x1, y, z1, "stone_bricks").box(x0 + 1, y, z0 + 1, x1 - 1, y, z1 - 1, "water").set(x0 + 1, y + 1, z0 + 1, "waterlily");
  q.box(-5, 0, -5, 5, 0, 5, "stone_bricks");
  bowl(-5, -1, -2, 4, 2);
  bowl(-3, 1, 3, 5, 1);
  bowl(1, -3, 5, 2, 3);
  q.box(-2, 1, -4, 2, 6, 0, "stone_bricks").box(-1, 6, -3, 1, 6, -1, "grass_block");
  for (const [x, z] of [[-2, -4], [2, -4], [-2, 0], [2, 0]]) q.set(x, 7, z, "stone_brick_slab");
  miniCherry(q.at(0, 6, -2));
}

/* ---------- south: bamboo walk ---------- */
function bambooWalk(p) {
  const z0 = 36, z1 = 101;
  p.box(-30, 0, z0, 30, 0, z1, "grass_block");
  for (let x = -30; x <= 30; x++) for (let z = z0; z <= z1; z++) { const v = noise(x, 62, z); if (Math.abs(x) > 7 && v < 0.5) p.set(x, 0, z, v < 0.2 ? "podzol" : v < 0.32 ? "coarse_dirt" : "moss_block"); }
  p.box(-7, 0, z0, 7, 0, z1, "stone_bricks");
  paving(p, -5, z0, -3, z1);
  paving(p, 3, z0, 5, z1);
  p.box(-2, -2, z0, 2, 0, z1, "polished_andesite").box(-1, -1, z0 + 1, 1, 0, z1 - 1, "water");
  for (let z = z0 + 4; z < z1; z += 8) p.set(0, -2, z, "sea_lantern");
  for (let z = z0 + 2; z < z1; z += 13) p.set(0, 1, z, "waterlily");
  for (const s of [-1, 1]) {
    p.box(s * 6, 0, z0 + 1, s * 7, 0, z1 - 1, "grass_block").box(s * 6, 1, z0 + 2, s * 7, 1, z1 - 2, "azalea_leaves");
    for (let z = z0 + 4; z < z1; z += 8) p.box(s * 6, 1, z, s * 6, 2, z, "stripped_spruce_log").set(s * 6, 3, z, "lantern").set(s * 7, 2, z + 4, "azalea_leaves_flowered");
  }
  // little bridges across
  for (const z of [52, 68, 84]) {
    p.box(-2, 1, z, 2, 1, z + 2, "spruce_slab");
    if (z !== 68) for (const s of [-2, 2]) p.box(s, 2, z, s, 2, z, "air");
  }
  grove(p, 9, z0 + 1, 29, z1 - 1, 0.34, (x, z) => Math.hypot(x - 20, z - 68) > 7);
  grove(p, -29, z0 + 1, -9, z1 - 1, 0.34, (x, z) => Math.hypot(x + 20, z - 68) > 7);
  // green arches over the walk
  for (const z of [42, 58, 74, 90]) D.pergola(p.at(0, 0, z), 7, 7, 0, 5, "stripped_bamboo_block", "bamboo");
  // clearings with a small shrine each
  both((s) => {
    const x = s * 20;
    p.cyl(x, 68, 6.4, 0, 0, "moss_block").box(Math.min(s * 8, s * 17), 0, 67, Math.max(s * 8, s * 17), 0, 69, "gravel").box(s * 6, 1, 67, s * 7, 2, 69, "air");
    const q = p.at(x, 0, 68, s > 0 ? 1 : 3);
    q.box(-2, 1, -2, 2, 1, 2, "stone_bricks").box(-1, 2, -1, 1, 4, 1, "stripped_mangrove_log").box(-1, 2, 0, 1, 3, 1, "air").set(0, 2, 0, "ochre_froglight");
    eaves(q, -3, -3, 3, 3, 5, TILE.slate, TILE.slate, 4);
    toro(q, -4, 3);
    toro(q, 4, 3);
  });
}

/* ---------- north-west: the village ---------- */
const HALL = { base: "stone_bricks", wall: "calcite", post: "stripped_spruce_log", beam: "spruce_log", glass: "orange_stained_glass", floor: "spruce_planks", T: TILE.wine, ridge: TILE.spruce, trim: TILE.spruce, sill: "spruce_trapdoor", light: "lantern~", carpet: "red_carpet" };
function village(p) {
  p.box(-31, 0, -31, 31, 0, 31, "grass_block");
  p.box(-28, 0, -10, 31, 0, 28, "stone_bricks");
  for (let x = -26; x <= 30; x += 4) for (let z = -8; z <= 26; z += 4) p.box(x - 1, 0, z - 1, x + 1, 0, z + 1, noise(x, 63, z) < 0.2 ? "mossy_cobblestone" : "polished_andesite").set(x, 0, z, "andesite");
  // great hall at the back, lower houses at the sides
  const g = p.at(0, 0, -19);
  house(g, HALL, 9, 7, { floors: 2, h: 5, roof: "asian", jetty: 1, kind: 0 });
  D.furnish(g, 8, 6, "hall");
  const roof = g.at(0, 15, 0);
  roof.box(-4, 0, -3, 4, 4, 3, "calcite").box(-3, 0, -2, 3, 4, 2, "air");
  for (const x of [-4, 4]) for (const z of [-3, 3]) roof.box(x, 0, z, x, 4, z, "stripped_spruce_log");
  for (const x of [-2, 0, 2]) for (const z of [-3, 3]) roof.box(x, 2, z, x, 3, z, "orange_stained_glass");
  irimoya(roof, -6, -5, 6, 5, 5, TILE.wine, TILE.spruce, "calcite", 4);
  g.box(-4, 1, 10, 4, 1, 12, "stone_brick_slab").box(-1, 1, 10, 1, 1, 12, "air");
  house(p.at(-22, 0, 2, 3), HALL, 5, 4, { h: 4, roof: "asian", kind: 1 });
  house(p.at(-22, 0, 19, 3), HALL, 5, 4, { h: 4, roof: "asian", kind: 2 });
  house(p.at(22, 0, -8, 1), HALL, 5, 4, { h: 4, roof: "asian", kind: 2 });
  D.furnish(p.at(-22, 0, 2, 3), 4, 3, "kitchen");
  D.furnish(p.at(-22, 0, 19, 3), 4, 3, "bedroom");
  D.furnish(p.at(22, 0, -8, 1), 4, 3, "bedroom", "dark_oak");
  // market of eight stalls round a well
  const well = p.at(4, 0, 12);
  well.cyl(0, 0, 3.4, 1, 1, "stone_bricks", 2.2).cyl(0, 0, 2.2, -1, -1, "stone_bricks").cyl(0, 0, 2.2, 0, 0, "water").cyl(0, 0, 3.4, 0, 0, "stone_bricks", 2.2);
  for (const x of [-3, 3]) well.box(x, 1, 0, x, 4, 0, "stripped_spruce_log");
  hipRoof(well, 4, 5);
  well.box(0, 4, 0, 0, 4, 0, "iron_chain").set(0, 3, 0, "lantern~");
  NATIONS.forEach((n, i) => {
    const q = p.at(-9 + (i % 4) * 9, 0, i < 4 ? 3 : 23, i < 4 ? 0 : 2), [c, d] = n.color.map((v) => v.replace("_concrete", "_wool"));
    for (const x of [-2, 2]) for (const z of [-1, 1]) q.box(x, 1, z, x, 3, z, "spruce_fence");
    q.box(-1, 1, 1, 1, 1, 1, "barrel").box(-1, 1, -1, 1, 1, -1, ["crafting_table", "loom", "cartography_table", "smithing_table", "stonecutter_block", "ender_chest", "crafting_table", "ender_chest"][i]);
    for (let x = -3; x <= 3; x++) q.box(x, 4, -2, x, 4, 2, x & 1 ? c : d);
    q.box(-2, 5, 0, 2, 5, 0, "spruce_slab").set(0, 3, 0, "lantern~");
  });
  for (const [x, z] of [[-29, -28], [29, -28], [29, 29], [-29, 29]]) TREE.spruce(p, x, z, 14);
  for (const [x, z] of [[27, 8], [27, 20]]) willow(p.at(x, 0, z).cyl(0, 0, 2.4, 0, 0, "grass_block"));
}
const hipRoof = (q, r, y) => A.hip(q, -r, -r, r, r, y, TILE.wine, "");

/* ---------- north-east: the shrine ---------- */
function shrine(p) {
  p.box(-31, 0, -31, 31, 0, 31, "grass_block");
  // pool with stepping stones under a red gate
  p.box(-9, -2, 13, 9, 0, 27, "stone_bricks").box(-8, -1, 14, 8, 0, 26, "water").box(-8, -2, 14, 8, -2, 26, "polished_andesite");
  for (const x of [-7, 7]) for (const z of [15, 25]) p.set(x, -2, z, "sea_lantern");
  for (let z = 14; z <= 26; z += 2) p.box(-1, 0, z, 1, 0, z, "stone_bricks").box(z % 4 ? -1 : 0, 0, z + 1, z % 4 ? 0 : 1, 0, z + 1, "polished_andesite");
  for (const [x, z] of [[-6, 17], [6, 17], [-6, 23], [6, 23]]) { p.box(x - 1, -1, z - 1, x + 1, 1, z + 1, "stone_bricks").set(x, 1, z, "grass_block"); A.bamboo(p, x, z, 9, 1); }
  const g = p.at(0, 0, 20);
  both((s) => g.box(s * 4, 1, -1, s * 4, 1, 1, "polished_blackstone").box(s * 4, 0, -1, s * 4, 0, 1, "stone_bricks").box(s * 4, 2, 0, s * 4, 6, 0, "stripped_mangrove_log").box(s * 4, 5, -1, s * 4, 5, 1, "mangrove_planks").set(s * 3, 6, 0, `mangrove_stairs@${s > 0 ? "e" : "w"}^`).set(s * 2, 7, 0, "mangrove_fence").set(s * 2, 6, 0, "lantern~"));
  g.box(-5, 7, 0, 5, 7, 0, "mangrove_planks").set(-2, 6, 0, "lantern~").set(2, 6, 0, "lantern~");
  A.gable(g, -5, -2, 5, 2, 8, TILE.slate, "mangrove_planks", { over: 1 });
  paving(p, -2, 28, 2, 31);
  // path under a row of torii
  paving(p, -2, -14, 2, 12);
  for (const z of [10, 5, 0]) torii(p.at(0, 0, z), 3, 5);
  // shrine hall
  const s = p.at(0, 0, -20);
  s.box(-8, 0, -7, 8, 0, 7, "stone_bricks").box(-7, 1, -6, 7, 1, 6, "stone_bricks").box(-1, 1, 7, 1, 1, 7, "stone_brick_stairs@n");
  pagoda(s.at(0, 1, 0), 4, 2, { base: "stone_bricks", wall: "red_concrete", post: "stripped_mangrove_log", floor: "spruce_planks", rail: "mangrove_fence", glass: "yellow_stained_glass", T: TILE.dark, ridge: TILE.dark }, "stripped_dark_oak_log");
  s.set(0, 2, -3, "gold_block").set(-1, 2, -3, "lantern").set(1, 2, -3, "lantern").set(-2, 2, 2, "ender_chest").set(2, 2, 2, "ender_chest");
  // koi ponds left and right
  both((k) => {
    const x = k * 19;
    p.box(x - 7, -2, -9, x + 7, 0, 7, "mossy_cobblestone").box(x - 6, -1, -8, x + 6, 0, 6, "water").box(x - 6, -2, -8, x + 6, -2, 6, "gravel").set(x, -2, 3, "sea_lantern").set(x, -2, -5, "sea_lantern");
    for (const [a, b] of [[-6, -8], [6, 6], [-6, 6]]) p.box(x + a, 0, b, x + a, 1, b, "mossy_cobblestone");
    for (const [a, b] of [[-4, -5], [3, -3], [-2, 2], [4, 4], [0, -6]]) p.set(x + a, 1, b, "waterlily");
    [[-3, -3, 0, 1], [2, 0, 1, 1], [-4, 4, 1, 1], [4, -6, 0, -1]].forEach(([a, b, c, d]) => koi(p, x + a, b, c, d));
    toro(p, k * 10, 9);
    toro(p, k * 10, -11);
    for (const [a, b] of [[27, -27], [16, -24], [28, 12], [19, 21], [29, -14], [28, 26]]) if (k < 0 || b < 0) TREE.cherry(p, k * a, b);
  });
  // glass garden on the right, a green walk with swings on the left
  D.conservatory(p.at(21, 0, 21, 1), 7, 8);
  p.box(10, 0, 20, 12, 0, 22, "stone_bricks");
  const green = p.at(-21, 0, 21);
  D.pergola(green, 4, 5, -3, 3);
  both((s) => D.swing(green, s * 2, 5, 0, "cherry"));
}

/* ---------- south-west and south-east: the arenas ---------- */
/** Two ways to the floor (local +-z), two to the seats (+-x). */
function arena(p, soft) {
  const S = soft
    ? { wall: "calcite", dark: "polished_diorite", seat: "smooth_quartz", seat2: "cherry_planks", cap: "cherry_slab", floor: "smooth_sandstone", floor2: "sandstone", ring: "pink_concrete", main: "pink_concrete", light: "sea_lantern", glass: "pink_stained_glass", post: "stripped_cherry_log", T: TILE.quartz }
    : { wall: "polished_blackstone_bricks", dark: "polished_blackstone", seat: "deepslate_tiles", seat2: "mangrove_planks", cap: "polished_blackstone_brick_slab", floor: "deepslate_tiles", floor2: "cracked_deepslate_tiles", ring: "red_concrete", main: "red_concrete", light: "shroomlight", glass: "red_stained_glass", post: "stripped_mangrove_log", T: TILE.black };
  p.cyl(0, 0, 31.4, 0, 0, S.dark);
  for (let i = 0; i <= 7; i++) p.cyl(0, 0, 20.4 + i, 1, 4 + i, i % 2 ? S.seat2 : S.seat, 19.4 + i);
  p.cyl(0, 0, 29.4, 1, 14, S.wall, 27.4).cyl(0, 0, 27.4, 12, 13, "air", 26.4);
  // tiled roof over the outer wall
  p.cyl(0, 0, 31.4, 14, 14, "deepslate_tile_slab^", 28.4).cyl(0, 0, 30.4, 15, 15, "deepslate_tiles", 26.4).cyl(0, 0, 29.4, 16, 16, "deepslate_tile_slab", 27.4);
  p.cyl(0, 0, 19.4, 1, 5, S.wall, 18.4).cyl(0, 0, 19.4, 3, 3, S.main, 18.4).cyl(0, 0, 19.4, 6, 6, S.glass, 18.4);
  ringPoints(24, 29, (x, z, i) => { p.box(x, 1, z, x, 13, z, S.post); if (i % 2) p.set(x, 17, z, S.light).set(x, 16, z, S.dark); }, 0);
  ringPoints(24, 29, (x, z, i) => { p.box(x, 8, z, x, 11, z, S.glass); if (i % 2 === 0) p.box(x, 3, z, x, 5, z, S.main); }, 0.5);
  ringPoints(12, 27, (x, z) => p.set(x, 12, z, S.light), 0.5);
  p.cyl(0, 0, 18.4, 0, 0, S.floor).cyl(0, 0, 16.4, 0, 0, S.ring, 15.4).cyl(0, 0, 9.4, 0, 0, S.dark, 8.4).cyl(0, 0, 4.4, 0, 0, S.ring).cyl(0, 0, 3.4, 0, 0, S.dark).cyl(0, 0, 1.4, 0, 0, S.light);
  for (let x = -18; x <= 18; x++) for (let z = -18; z <= 18; z++) if (noise(x, 12, z) < 0.18) p.box(x, 0, z, x, 0, z, S.floor2, [`minecraft:${S.floor}`]);
  ringPoints(16, 17.6, (x, z) => p.set(x, 0, z, S.light), 0.5);
  ringPoints(4, 12, (x, z) => { p.box(x - 1, 1, z - 1, x + 1, 1, z + 1, S.dark).box(x, 2, z, x, 6, z, S.post).set(x, 7, z, S.light).set(x, 8, z, S.cap); }, 0.5);
  both((s) => p.box(s * 7, 1, -2, s * 7, 2, 2, S.wall).box(s * 7, 3, -1, s * 7, 3, 1, S.cap));
  for (const k of [0, 2]) {
    const q = p.at(0, 0, 0, k);
    q.box(-3, 1, 19, 3, 6, 31, S.wall).box(-2, 1, 18, 2, 4, 32, "air").box(-2, 0, 17, 2, 0, 32, S.dark).box(0, 0, 17, 0, 0, 32, S.main);
    q.box(-5, 1, 29, 5, 10, 31, S.wall).box(-2, 1, 28, 2, 5, 32, "air").box(-4, 7, 31, 4, 8, 31, S.main).box(-1, 7, 31, 1, 8, 31, S.light);
    both((s) => q.box(s * 5, 1, 32, s * 5, 9, 32, S.post).set(s * 5, 10, 32, S.light).set(s * 5, 11, 32, S.cap).set(s * 2, 5, 31, `${S.T.st}@${s > 0 ? "e" : "w"}^`).set(s * 2, 5, 29, `${S.T.st}@${s > 0 ? "e" : "w"}^`));
    q.box(-5, 11, 29, 5, 11, 31, S.cap).set(0, 5, 24, S.light);
    q.sign(-3, 3, 32, "s", soft ? "§l§2أرينا المبتدئين\n§0أغراضك تبقى وياك" : "§l§4أرينا الأقوياء\n§0تموت = تطيح أغراضك").sign(3, 3, 32, "s", soft ? "§l§2كيب انفنتوري\n§0للضعفاء" : "§l§4بدون كيب\n§0للأقوياء");
  }
  for (const k of [1, 3]) {
    const q = p.at(0, 0, 0, k);
    q.box(-2, 1, 21, 2, 9, 30, S.wall).box(-1, 1, 21, 1, 12, 31, "air").box(-2, 10, 21, 2, 12, 26, "air");
    q.box(-1, 1, 21, 1, 4, 26, S.dark);
    for (let i = 0; i < 4; i++) q.box(-1, 1, 27 + (3 - i), 1, i, 27 + (3 - i), S.dark).box(-1, 1 + i, 27 + (3 - i), 1, 1 + i, 27 + (3 - i), `${S.T.st}@n`);
    q.box(-2, 10, 27, 2, 13, 30, S.wall).box(-1, 9, 30, 1, 9, 30, S.main);
    q.sign(-2, 3, 31, "s", "§lالمدرجات\n§0للمتفرجين").sign(2, 3, 31, "s", "§lالمدرجات\n§0منطقة أمان");
  }
}

/* ---------- the wall and its eight gates ---------- */
export function wallAndGates(p) {
  const W = A.WALL.tiled(TILE.prism, "calcite", "stripped_dark_oak_log", "stone_bricks");
  const sides = { s: 0, w: 1, n: 2, e: 3 };
  for (const [side, k] of Object.entries(sides)) {
    const q = p.at(0, 0, 0, k), gates = NATIONS.filter((n) => gateOf(n).side === side).map((n) => { const g = gateOf(n), flip = side === "n" || side === "e" ? -1 : 1; return { n, m: (side === "n" || side === "s" ? g.x : g.z) * flip }; }).sort((a, b) => a.m - b.m);
    let from = -HUB;
    for (const { m } of [...gates, { m: HUB + 8 }]) {
      W.run(q, from, Math.min(m - 8, HUB), HUB);
      from = m + 8;
    }
    W.corner(q, HUB);
    for (const { n, m } of gates) gate(q.at(m, 0, HUB), n);
  }
  drawPortals(p);
}
function gate(q, n) {
  const [c, d] = n.color;
  paving(q, -4, -7, 4, 4);
  q.box(-7, 1, -2, 7, 7, 2, "calcite").box(-4, 1, -2, 4, 6, 2, "air");
  both((s) => {
    for (const z of [-2, 2]) q.box(s * 5, 1, z, s * 5, 7, z, "stripped_dark_oak_log").box(s * 7, 1, z, s * 7, 7, z, "stripped_dark_oak_log");
    q.box(s * 7, 1, -2, s * 5, 1, 2, "stone_bricks").box(s * 6, 3, -2, s * 6, 5, -2, c).set(s * 6, 4, -2, d).box(s * 6, 3, 2, s * 6, 5, 2, c).set(s * 6, 4, 2, d);
    q.set(s * 4, 6, -2, `dark_oak_stairs@${s > 0 ? "e" : "w"}^`).set(s * 4, 6, 2, `dark_oak_stairs@${s > 0 ? "e" : "w"}^`).set(s * 3, 6, 0, "lantern~");
    toro(q, s * 6, -5);
  });
  q.box(-7, 7, -2, 7, 7, 2, "dark_oak_planks");
  irimoya(q, -9, -4, 9, 4, 8, TILE.prism, TILE.prism, "calcite", 3);
  // the flag hangs over the way in and out
  q.box(-3, 8, -5, 3, 12, 5, "air").box(-3, 8, -4, 3, 12, 4, "calcite").box(-4, 8, -4, -4, 12, 4, "stripped_dark_oak_log").box(4, 8, -4, 4, 12, 4, "stripped_dark_oak_log").box(-4, 13, -4, 4, 13, 4, "dark_prismarine").box(-4, 14, -3, 4, 14, 3, "dark_prismarine_slab");
  cloth(q.at(0, 0, 5), -3, 9, 0, n.id);
  cloth(q.at(0, 0, -5, 2), -3, 9, 0, n.id);
  q.sign(-6, 2, -3, "n", `§l${n.name}`).sign(6, 2, -3, "n", `§l${n.name}`);
}

/** Middle of the square: a small stand with a button on each side, see wild.js. */
export function drawButton(p) {
  p.box(-3, 1, -3, 3, 7, 3, "air").cyl(0, 0, 3.4, 0, 0, "prismarine_bricks").cyl(0, 0, 2.4, 1, 1, "smooth_quartz_slab");
  p.box(-2, 1, -2, 2, 1, 2, "air").cyl(0, 0, 2.4, 1, 1, "smooth_quartz_slab");
  both((a) => both((b) => p.set(a * 2, 0, b * 2, "sea_lantern").set(a * 2, 1, b * 2, "quartz_bricks").set(a * 2, 2, b * 2, "cherry_fence").set(a * 2, 3, b * 2, "lantern")));
  p.set(0, 1, 0, "chiseled_quartz_block").set(0, 2, 0, "lodestone").set(0, 3, 0, "smooth_quartz_slab");
  p.set(0, 2, 1, "cherry_button@s").set(0, 2, -1, "cherry_button@n").set(1, 2, 0, "cherry_button@e").set(-1, 2, 0, "cherry_button@w");
}
/** Bright line in the ground where the lobby's protection ends. */
export function drawLimit(p) {
  const L = LOBBY_HALF - 1;
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    q.box(-L, 0, L, L - 1, 0, L, "light_blue_concrete");
    for (let m = -L; m < L; m++) {
      const v = (m + L) % 6;
      if (v === 0) q.set(m, 0, L, "sea_lantern");
      else if (v === 1 || v === 5) q.set(m, 0, L, "white_concrete");
    }
  }
  // on the north side it goes round the towers instead (court.js)
  p.box(COURT.x0 + 1, 0, -L, COURT.x1 - 1, 0, -L, "stone_bricks");
}
/** The two boards of the square: wealth of the nations, and their waves. Text: holo.js. */
export const BOARDS = [[-9, -11], [9, -11]];
export function drawBoards(p) {
  BOARDS.forEach(([x, z], i) => {
    const q = p.at(x, 0, z), [a, b] = i ? ["polished_blackstone_bricks", "red_concrete"] : ["smooth_quartz", "gold_block"];
    q.box(-3, 1, -2, 3, 8, 2, "air").box(-3, 0, -1, 3, 0, 1, a).box(-2, 0, 0, 2, 0, 0, "sea_lantern").box(-2, 1, 0, 2, 1, 0, a).box(-1, 2, 0, 1, 2, 0, b);
    both((s) => q.box(s * 3, 1, 0, s * 3, 2, 0, a).set(s * 3, 3, 0, "lantern").set(s * 2, 2, 0, `${i ? "polished_blackstone" : "quartz"}_stairs@${s > 0 ? "w" : "e"}`));
  });
}

export function drawHub(p) {
  plaza(p);
  village(p.at(-68, 0, -68));
  shrine(p.at(68, 0, -68));
  castle(p.at(0, 0, -68));
  lake(p.at(68, 0, 0));
  garden(p.at(-68, 0, 0));
  bambooWalk(p);
  for (const a of ARENAS) arena(p.at(a.x, 0, a.z), a.soft);
  streets(p);
  wallAndGates(p);
  // walls and bridges went through a few plants
  for (const x of [-26, -14]) p.box(x, 1, 100, x, 16, 100, "air", ["minecraft:bamboo"]);
  for (const [x, z] of [[86, -11], [89, -9], [91, 10]]) p.box(x, 1, z, x, 1, z, "air", ["minecraft:waterlily"]);
  drawEndHall(p);
  drawButton(p);
  drawBoards(p);
  drawLimit(p);
  meadow(p, -HUB + 2, -HUB + 2, HUB - 2, HUB - 2, 0.1);
}
