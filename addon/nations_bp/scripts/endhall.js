// Under the lobby: a wide stair goes down from the arrival square to a round
// hall with the End portal, watched by a dragon. The portal itself (drawSeal)
// is shut with obsidian until an admin opens it in /opr (ender.js).
import * as A from "./arch.js";
import { isOff } from "./settings.js";
const { noise } = A;

/** Middle of the hall, its floor and the level of the portal, from the lobby's middle and ground. */
export const HALL = { x: 0, z: 66, r: 19, floor: -21, portal: -17 };
export const STAIR = { z0: 20, steps: 21, open: 28 }; // from z 28 on there is a ceiling
const DARK = "polished_blackstone_bricks", PALE = "end_bricks", LIGHT = "pearlescent_froglight";
const { floor: F, portal: T } = HALL;

/** Frames and what is between them. */
export function drawSeal(p, open) {
  const q = p.at(HALL.x, 0, HALL.z), eye = open ? "!" : "";
  for (let i = -1; i <= 1; i++) q.set(i, T, -2, `end_portal_frame@s${eye}`).set(i, T, 2, `end_portal_frame@n${eye}`).set(-2, T, i, `end_portal_frame@e${eye}`).set(2, T, i, `end_portal_frame@w${eye}`);
  if (open) return q.box(-1, T, -1, 1, T, 1, "end_portal");
  return q.box(-1, T, -1, 1, T, 1, "obsidian").set(0, T, 0, "crying_obsidian").set(-1, T, -1, "crying_obsidian").set(1, T, 1, "crying_obsidian").set(1, T, -1, "crying_obsidian").set(-1, T, 1, "crying_obsidian");
}

function hall(q) {
  const R = HALL.r, WALL = 9; // the dome starts this high over the floor
  q.cyl(0, 0, R + 4.4, F - 2, -4, "blackstone");
  const roof = (d) => F + WALL + Math.round(7 * Math.sqrt(Math.max(0, 1 - (d / (R + 0.5)) ** 2)));
  // hollow it out layer by layer
  for (let y = F + 1; y <= F + WALL + 6; y++) {
    let r = R + 0.4;
    while (r > 0 && roof(r) <= y) r -= 0.02;
    if (r > 0) q.cyl(0, 0, r, y, y, "air");
  }
  for (let x = -R - 2; x <= R + 2; x++) for (let z = -R - 2; z <= R + 2; z++) {
    const d = Math.hypot(x, z), deg = ((Math.atan2(z, x) * 180) / Math.PI + 360) % 360, part = ((deg % 22.5) + 22.5) % 22.5, off = Math.min(part, 22.5 - part), rib = off * d < 40;
    if (d <= R + 0.4) {
      // the night over the hall: purpur ribs, and stars between them
      const v = noise(x, 71, z), y = roof(d);
      if (d > 2.5 || d < 1.2) q.box(x, y, z, x, Math.min(-4, y + 4), z, rib && d > 5 ? "purpur_block" : v < 0.05 ? LIGHT : v < 0.2 ? "crying_obsidian" : "black_concrete");
      else q.box(x, y, z, x, y + 1, z, LIGHT);
      // floor in rings
      const even = (x + z) & 1, ring = Math.abs(d - 12.5) < 0.5;
      q.set(x, F, z, ring ? (off * d < 60 ? LIGHT : "purpur_block") : d < 12 ? (d > 7.6 && d < 8.6 ? "purpur_block" : even ? PALE : "end_stone") : d > 17.4 ? "obsidian" : d > 16.4 ? "purpur_block" : even ? DARK : "polished_blackstone");
    } else if (d <= R + 1.6) {
      // walls: pillars, lit windows between them, and the dragon's wings
      const south = Math.abs(((deg - 90 + 540) % 360) - 180), mid = off > 8;
      q.box(x, F + 1, z, x, F + WALL, z, PALE).set(x, F + 1, z, DARK).set(x, F + WALL, z, "purpur_block");
      if (rib) q.box(x, F + 1, z, x, F + WALL + 1, z, "purpur_pillar");
      else if (mid && south > 84) { q.box(x, F + 3, z, x, F + 7, z, "purple_stained_glass"); const k = (R + 2.6) / d; q.box(Math.round(x * k), F + 3, Math.round(z * k), Math.round(x * k), F + 7, Math.round(z * k), LIGHT); }
      if (south > 12 && south <= 82) {
        const s = (south - 12) / 70, top = F + 8 - Math.round(3 * s * s), cusp = Math.abs(Math.sin(s * Math.PI * 4)), low = F + 2 + Math.round(2.4 * cusp + 1.5 * s);
        q.box(x, low, z, x, top, z, "black_concrete").set(x, top, z, "obsidian");
        if (cusp < 0.3) q.box(x, low, z, x, top, z, "obsidian");
      }
    }
  }
  // steps up to the portal
  [6.4, 5.4, 4.4].forEach((r, i) => q.cyl(0, 0, r, F + 1 + i, F + 1 + i, i % 2 ? PALE : "purpur_block"));
  for (let k = 0; k < 4; k++) {
    const s = q.at(0, 0, 0, k);
    for (let i = 0; i < 3; i++) s.box(-1, F + 1 + i, -7 + i, 1, F + 1 + i, -7 + i, "purpur_stairs@s");
    // obelisks with a light on top
    const o = q.at(0, 0, 0, k).at(8, 0, 8);
    o.box(-1, F + 1, -1, 1, F + 1, 1, "polished_blackstone_brick_slab").box(0, F + 1, 0, 0, F + 5, 0, "obsidian").set(0, F + 3, 0, "crying_obsidian").set(0, F + 6, 0, LIGHT).set(0, F + 7, 0, "end_rod");
    for (const [x, z, h] of [[13, 7, 3], [14, 5, 2], [7, 13, 3]]) if (k !== 0 && k !== 1 || z < 10) s.set(x, F, z, "end_stone").box(x, F + 1, z, x, F + h, z, "chorus_plant").set(x, F + h + 1, z, "chorus_flower");
  }
}

/** Its head comes out of the south wall and looks down at the portal. */
function dragon(q) {
  const B = "black_concrete", g = q.at(0, F, 0);
  g.box(-2, 6, 15, 2, 9, 20, B).box(-3, 6, 11, 3, 10, 15, B).box(-2, 11, 12, 2, 11, 15, B); // neck and skull
  g.box(-2, 6, 7, 2, 7, 10, B).set(-1, 8, 7, B).set(1, 8, 7, B).box(-1, 8, 9, 1, 8, 10, B); // snout
  g.box(-2, 3, 8, 2, 3, 11, B).box(-2, 3, 12, 2, 5, 13, B).box(-1, 4, 9, 1, 4, 11, "magenta_concrete"); // jaw and tongue
  for (const s of [-1, 1]) {
    for (const z of [7, 9]) g.set(s * 2, 5, z, "smooth_quartz_slab^");
    g.set(s * 2, 4, 8, "smooth_quartz_slab").set(s * 2, 4, 10, "smooth_quartz_slab");
    g.set(s * 2, 9, 11, LIGHT).set(s * 3, 9, 11, "magenta_stained_glass").set(s * 2, 10, 10, B).set(s * 3, 10, 10, B); // eyes under a brow
    g.box(s * 3, 11, 14, s * 3, 11, 15, "gray_concrete").box(s * 3, 12, 15, s * 3, 12, 17, "gray_concrete"); // horns
  }
  for (const z of [12, 14]) g.set(0, 12, z, "gray_concrete");
}

function stair(p) {
  const last = STAIR.z0 + STAIR.steps - 1, end = HALL.z - HALL.r + 1;
  for (let z = STAIR.z0; z <= end; z++) {
    const i = Math.min(z - STAIR.z0, -F), covered = z >= STAIR.open, up = covered ? Math.min(-4, -i + 6) : 0, k = (z - STAIR.z0) % 4;
    p.box(-5, -i - 2, z, 5, covered && z > 34 ? up + 2 : -1, z, "blackstone");
    if (!covered) p.box(-5, 0, z, -4, 0, z, "polished_blackstone").box(4, 0, z, 5, 0, z, "polished_blackstone");
    p.box(-3, -i + 1, z, 3, up, z, "air");
    if (z <= last) p.box(-3, -i, z, 3, -i, z, "polished_blackstone_brick_stairs@n").box(-1, -i, z, 1, -i, z, "purpur_stairs@n");
    else p.box(-3, F, z, 3, F, z, DARK).box(-1, F, z, 1, F, z, "purpur_block");
    for (const s of [-4, 4]) {
      p.box(s, -i, z, s, up, z, k === 0 ? "purpur_pillar" : DARK);
      if (k === 2 && i > 1) p.set(s, -i + 3 > up ? up : -i + 3, z, LIGHT);
    }
    if (covered) {
      p.box(-3, up + 1, z, 3, up + 1, z, k === 0 ? "purpur_block" : DARK);
      if (k === 0) p.set(0, up, z, "soul_lantern~");
    }
  }
}

/** On the square: a low wall round the opening and an eye of ender over it. */
function eye(p) {
  const { z0, open } = STAIR;
  for (const s of [-1, 1]) {
    p.box(s * 4, 1, z0, s * 4, 1, open, "polished_blackstone_brick_wall");
    for (const z of [z0, z0 + 4]) p.box(s * 4, 1, z, s * 4, 2, z, "purpur_pillar").set(s * 4, 3, z, "soul_lantern");
  }
  for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
    const d = Math.hypot(x, y);
    if (d > 5.3) continue;
    const t = d > 4.3 ? "obsidian" : Math.abs(x) + Math.abs(y) * 0.32 < 1.35 && Math.abs(y) < 4 ? "black_concrete" : d > 3.4 ? "dark_prismarine" : d > 2.3 ? "warped_wart_block" : LIGHT.replace("pearlescent", "verdant");
    if (y > -5) p.box(x, 5 + y, open, x, 5 + y, open + 1, t);
  }
}

export function drawEndHall(p) {
  hall(p.at(HALL.x, 0, HALL.z));
  stair(p);
  dragon(p.at(HALL.x, 0, HALL.z));
  eye(p);
  drawSeal(p, !isOff("end"));
}
