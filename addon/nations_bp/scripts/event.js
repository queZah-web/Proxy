// The ground for events, north of Russia's land: a wide level meadow behind a low
// fence with a gate on every side, a square where people arrive, and two closed
// rings to fight in (duel.js). Reached with /events.
import { EVENT, NATIONS } from "./config.js";
import { TREE, TILE, noise, toro, bench, flagpole } from "./arch.js";
import { SOFT, smooth } from "./terrain.js";
import { cloth } from "./lobby.js";
import * as D from "./decor.js";

const H = EVENT.half, both = (fn) => { for (const s of [-1, 1]) fn(s); };
/** The arrival square, and where people stand, from the middle of the ground. */
const YARD = { x: 40, z0: 163, z1: 195 };
export const EVENT_ARRIVE = { x: 0, z: 182 };
export const EVENT_TEXT = { x: 0, z: 169 };
const PLANTS = ["poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy", "allium"];

/** Low waves of the ground near the fence only: the field in the middle is level. */
function rise(x, z) {
  const far = Math.max(Math.abs(x), Math.abs(z));
  if (far < 142 || far > 193 || (Math.abs(x) < 20 && far === Math.abs(z)) || (Math.abs(z) < 20 && far === Math.abs(x)) || (z > 140 && Math.abs(x) < 60)) return 0;
  const edge = smooth(Math.min(far - 142, 193 - far) / 16), wave = Math.sin(x / 17 + 1) * Math.cos(z / 21) + 0.6 * Math.sin((x + z) / 33 + 2);
  return Math.max(0, Math.round(edge * (1 + 1.6 * wave)));
}

function ground(p) {
  p.box(-H, 1, -H, H, 130, H, "air").box(-H, -28, -H, H, -4, H, "stone", SOFT).box(-H, -3, -H, H, -1, H, "dirt").box(-H, 0, -H, H, 0, H, "grass_block");
  for (let x = -H; x <= H; x++) for (let z = -H, from = z, h = 0; z <= H + 1; z++) {
    const next = z > H ? 0 : rise(x, z);
    if (next === h && z <= H) continue;
    if (h) p.box(x, 0, from, x, h - 1, z - 1, "dirt").box(x, h, from, x, h, z - 1, "grass_block");
    from = z;
    h = next;
  }
  for (let x = 4 - H; x <= H - 4; x++) for (let z = 4 - H; z <= H - 4; z++) {
    const v = noise(x, 101, z);
    // paved later: the rings and the ways to them
    if (Object.values(RINGS).some((r) => Math.max(Math.abs(x - r.x), Math.abs(z - r.z)) <= r.half + 2 || (Math.abs(x - r.x) <= 3 && z > r.z && z < 113))) continue;
    if ((Math.abs(x) <= 3 && z > 107) || (z > 107 && z < 113 && x >= RINGS.small.x - 3 && x <= RINGS.big.x + 3)) continue;
    if (v < 0.03 && !(z >= YARD.z0 - 1 && Math.abs(x) <= YARD.x + 1)) p.set(x, rise(x, z) + 1, z, v < 0.022 ? "short_grass" : PLANTS[Math.floor(noise(x, 102, z) * PLANTS.length)]);
  }
  // a loose belt of trees inside the fence
  for (let k = 0; k < 4; k++) for (let m = -176; m <= 176; m += 16) {
    if (Math.abs(m) < 24 || (k === 0 && Math.abs(m) < 60) || noise(m, 103, k) < 0.2) continue;
    const q = p.at(0, 0, 0, k), a = m + Math.floor(noise(m, 104, k) * 7) - 3, b = 172 + Math.floor(noise(m, 105, k) * 14), kind = noise(m, 106, k);
    const [x, z] = [[a, b], [-b, a], [-a, -b], [b, -a]][k];
    TREE[kind < 0.4 ? "cherry" : kind < 0.7 ? "birch" : "oak"](q.at(a, rise(x, z), b), 0, 0);
  }
}

/** Two high like the fences of the nations; every post wears the colour of another nation. */
function fence(p) {
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    q.box(-H, 0, H, H - 1, 0, H, "polished_andesite").box(-H, 1, H, H - 1, 1, H, "stone_brick_wall").box(-H, 2, H, H - 1, 2, H, "dark_oak_fence");
    q.box(1 - H, 0, H - 1, H - 1, 0, H - 1, "stone_bricks");
    for (let m = -H; m < H; m += 8) {
      const n = NATIONS[(((m + H) / 8) | 0) % NATIONS.length];
      q.box(m, 1, H, m, 3, H, "polished_andesite").set(m, 2, H, n.color[0]).set(m, 4, H, "lantern");
      if (m > -H) q.box(m, 1, H - 1, Math.min(m + 3, H - 1), 1, H - 1, "purple_carpet").box(m + 4, 1, H - 1, Math.min(m + 7, H - 1), 1, H - 1, "yellow_carpet");
    }
    gate(q.at(0, 0, H), NATIONS[k], NATIONS[k + 4]);
  }
}
function gate(q, out, inside) {
  q.box(-6, 0, -3, 6, 0, 2, "stone_bricks").box(-3, 0, -3, 3, 0, 2, "polished_andesite").box(-6, 1, -2, 6, 14, 2, "air");
  both((s) => {
    q.box(s * 4, 1, -1, s * 6, 8, 1, "stone_bricks").box(s * 5, 1, -2, s * 5, 7, -2, "purpur_pillar").box(s * 5, 1, 2, s * 5, 7, 2, "purpur_pillar");
    q.box(s * 4, 9, -1, s * 6, 9, 1, "gold_block").box(s * 4, 10, -1, s * 6, 10, 1, "dark_oak_slab").set(s * 5, 10, 0, "sea_lantern").set(s * 5, 11, 0, "dark_oak_slab");
    q.set(s * 3, 6, 0, "lantern~").set(s * 5, 8, 2, "sea_lantern").set(s * 5, 8, -2, "sea_lantern");
  });
  q.box(-3, 7, -1, 3, 7, 1, "stripped_dark_oak_log%x").box(-3, 8, 0, 3, 12, 0, "stripped_dark_oak_log").box(-4, 13, -1, 4, 13, 1, "dark_oak_slab");
  cloth(q.at(0, 0, 1), -3, 8, 0, out.id);
  cloth(q.at(0, 0, -1, 2), -3, 8, 0, inside.id);
}

function yard(p) {
  const { x: W, z0, z1 } = YARD, Z = EVENT_ARRIVE.z;
  for (let x = -W; x <= W; x++) for (let z = z0; z <= z1; z++) {
    const v = noise(x, 107, z), rim = Math.abs(x) === W || z === z0 || z === z1;
    p.set(x, 0, z, rim ? ((x + z) % 6 ? "purple_concrete" : "sea_lantern") : v < 0.16 ? "polished_andesite" : v < 0.3 ? "andesite" : v < 0.38 ? "cracked_stone_bricks" : "stone_bricks");
  }
  p.box(-3, 0, z1, 3, 0, H - 3, "polished_andesite");
  // a star in a ring where people arrive
  p.cyl(0, Z, 9.4, 0, 0, "smooth_quartz").cyl(0, Z, 9.4, 0, 0, "purple_concrete", 8.4);
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
    const d = Math.hypot(x, z), wide = 8.2 * Math.abs(Math.cos(Math.atan2(z, x) * 2)) ** 2.2;
    if (d <= Math.max(2.4, wide)) p.set(x, 0, Z + z, d < 1.5 ? "sea_lantern" : d < 3 ? "gold_block" : (x > 0) === (z > 0) ? "yellow_concrete" : "orange_concrete");
  }
  // the eight flags look at whoever arrives; between them the way onto the field
  NATIONS.forEach((n, i) => flagpole(p, i < 4 ? -38 + i * 9 : 5 + (i - 4) * 9, z0 + 3, n.id, 10));
  both((s) => {
    for (const x of [16, 30]) {
      p.box(s * (x - 2), 1, 178, s * (x + 2), 1, 182, "stone_bricks").box(s * (x - 1), 1, 179, s * (x + 1), 1, 181, "grass_block");
      TREE.cherry(p.at(s * x, 1, 180), 0, 0);
      bench(p, s * x, 185, "n", TILE.dark);
      D.planter(p, s * x, 191, x > 20 ? 4 : 2);
    }
    toro(p, s * 23, 180);
    toro(p, s * 37, 180);
    toro(p, s * 11, 192);
    toro(p, s * 37, 192);
  });
}

/**
 * Where people fight. half: the free ground inside the fence reaches from -half to half,
 * so 37 is 75 x 75. Nothing gets over the fence: invisible walls and a roof close it.
 */
export const RINGS = {
  small: { x: -66, z: 50, half: 37, name: "حلبة 75×75" },
  big: { x: 60, z: 50, half: 52, name: "الحلبة الكبيرة 105×105" },
};
export const ROOF = 24;
/** Nobody builds this close to the middle, where the totem comes down. */
export const MIDDLE = 7;
/** Ground, middle and empty air of one ring: put back before and after every fight. */
export function drawInside(p, h) {
  p.box(-h, 1, -h, h, ROOF - 1, h, "air").box(-h, 0, -h, h, 0, h, "stone_bricks");
  for (let i = -h; i <= h; i += 5) for (let j = -h; j <= h; j += 5) if (((i + j + 2 * h) / 5) % 2 === 0) p.box(i, 0, j, Math.min(i + 4, h), 0, Math.min(j + 4, h), "polished_andesite");
  for (const s of [-h, h]) p.box(-h, 0, s, h, 0, s, "purple_concrete").box(s, 0, -h, s, 0, h, "purple_concrete");
  // a low round stand with a golden stone, between four pillars
  p.cyl(0, 0, 6.4, 0, 0, "smooth_quartz").cyl(0, 0, 6.4, 0, 0, "purple_concrete", 5.4);
  p.cyl(0, 0, 3.4, 1, 1, "polished_blackstone_brick_slab").cyl(0, 0, 2.4, 1, 1, "polished_blackstone_bricks").box(-1, 1, -1, 1, 1, 1, "sea_lantern").set(0, 1, 0, "gold_block");
  both((a) => both((b) => p.box(a * 4, 1, b * 4, a * 4, 3, b * 4, "purpur_pillar").set(a * 4, 4, b * 4, "sea_lantern").set(a * 4, 5, b * 4, "dark_oak_slab")));
}
function ring(p, r) {
  const h = r.half + 1;
  drawInside(p, r.half);
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    q.box(-h, 0, h, h - 1, 0, h, "polished_andesite").box(-h, 1, h, h - 1, 1, h, "stone_brick_wall").box(-h, 2, h, h - 1, 2, h, "dark_oak_fence").box(-h, 3, h, h - 1, ROOF, h, "barrier");
    q.box(-h, 1, h + 1, h, 2, h + 1, "barrier"); // or things would slip out between the posts
    for (let m = -h, i = 0; m < h; m += h / 4, i++) q.box(Math.round(m), 1, h, Math.round(m), 3, h, "polished_andesite").set(Math.round(m), 2, h, i % 2 ? "yellow_concrete" : "purple_concrete").set(Math.round(m), 4, h, "lantern");
  }
  p.box(-h, ROOF, -h, h, ROOF, h, "barrier");
}
/** Both rings and the way to them from the square. */
export function drawRings(p) {
  p.box(-3, 0, 112, 3, 0, YARD.z0 - 1, "polished_andesite").box(RINGS.small.x - 3, 0, 108, RINGS.big.x + 3, 0, 112, "polished_andesite");
  for (const r of Object.values(RINGS)) {
    p.box(r.x - 3, 0, r.z + r.half + 2, r.x + 3, 0, 108, "polished_andesite");
    ring(p.at(r.x, 0, r.z), r);
  }
  for (const x of [-48, -28, -8, 8, 28, 48]) toro(p, x, 115);
}

export function drawEvent(p) {
  ground(p);
  fence(p);
  yard(p);
  drawRings(p);
}
