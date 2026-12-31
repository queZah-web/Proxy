// The two arenas: four walls round a lawn, a drawing on the inside of each. White: beginners. Black: the strong.
// Plain blocks only: once it stands, nothing here runs.
import { WHITE, BLACK, MURAL_W, MURAL_H, ink } from "./murals.js";

const R = 30; // the walls: pictures at 30, white cladding at 31, pilasters at 32
const BASE = 6, TOP = BASE + MURAL_H + 1; // the pictures stand on a base, so the doors do not cut into them
const PLANTS = ["short_grass", "pink_petals", "poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy", "allium", "orange_tulip", "white_tulip", "pink_tulip"].map((n) => `minecraft:${n}`);
const LOOK = {
  white: { murals: WHITE, wall: "snow", stone: "smooth_quartz", foot: "quartz_bricks", line: "gray_concrete", slab: "smooth_quartz_slab", kerb: "polished_diorite", post: "quartz_pillar", plinth: "chiseled_quartz_block", lamp: "sea_lantern", door: "black_concrete",
    signs: ["§l§2كيب انفنتوري\n§0للضعفاء", "§l§2أرينا المبتدئين\n§0أغراضك تبقى وياك"] },
  black: { murals: BLACK, wall: "black_concrete", stone: "polished_blackstone", foot: "polished_blackstone_bricks", line: "gold_block", slab: "polished_blackstone_slab", kerb: "polished_blackstone", post: "polished_blackstone_bricks", plinth: "chiseled_polished_blackstone", lamp: "ochre_froglight", door: "red_concrete",
    signs: ["§l§4بدون كيب\n§0للأقوياء", "§l§4أرينا الأقوياء\n§0تموت = تطيح أغراضك"] },
};
const both = (fn) => { for (const s of [-1, 1]) fn(s); };

/** One picture on the wall at -z, seen from +z. Runs that repeat in the next rows become one box. */
function mural(q, picture) {
  let open = new Map();
  const flush = ([x0, x1, c, top], bottom) => q.box(x0 - R + 1, bottom, -R, x1 - R + 1, top, -R, ink(picture, c));
  picture.rows.split(" ").forEach((row, r) => {
    const y = BASE + MURAL_H - r, next = new Map();
    let x = 0;
    for (const [, n, c] of row.matchAll(/(\d*)(\D)/g)) {
      const len = Number(n || 1), k = `${x},${len},${c}`;
      next.set(k, open.get(k) ?? [x, x + len - 1, c, y]);
      open.delete(k);
      x += len;
    }
    if (x !== MURAL_W) throw new Error(`mural row ${r}: ${x}`);
    for (const run of open.values()) flush(run, y + 1);
    open = next;
  });
  for (const run of open.values()) flush(run, BASE + 1);
}

/** Lights nobody sees keep the drawings bright at night. */
function wallLights(q) {
  for (let x = -28; x <= 28; x += 8) for (let y = BASE + 4; y < TOP; y += 9) q.set(x, y, -R + 1, "light_block_15");
}

/** p: the middle of the arena on the lobby's ground. */
export function drawArena(p, soft) {
  const L = soft ? LOOK.white : LOOK.black;
  // whatever stood here: a round arena, and two trees and lamps at its corners
  p.box(-32, 1, -32, 32, TOP + 3, 32, "air");
  p.box(-35, 4, -35, 35, 16, 35, "air", ["minecraft:cherry_leaves", "minecraft:cherry_log"]);
  p.box(-33, 1, -33, 33, 5, 33, "air", ["minecraft:stone_bricks", "minecraft:stone_brick_wall", "minecraft:ochre_froglight", "minecraft:stone_brick_slab", "minecraft:pink_petals"]);
  p.box(-32, -3, -32, 32, -1, 32, "dirt").box(-32, 0, -32, 32, 0, 32, "grass_block");
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    // base, cladding, crown
    q.box(-R, 0, -R - 1, R + 1, 0, -R, L.stone).box(-R - 1, 1, -R - 1, R, TOP, -R - 1, L.wall).box(-R, 1, -R, R - 1, BASE - 1, -R, L.stone);
    q.box(-R, 1, -R, R - 1, 1, -R, L.foot).box(-R, BASE, -R, R - 1, BASE, -R, L.line);
    q.box(-R, BASE + 1, -R, -R, TOP, -R, L.wall).box(-R, TOP, -R, R - 1, TOP, -R, L.line);
    q.box(-R - 2, TOP + 1, -R - 2, R + 1, TOP + 1, -R, L.stone).box(-R - 1, TOP + 2, -R - 1, R, TOP + 2, -R - 1, L.slab);
    mural(q, L.murals[k]);
    // the lawn has a light kerb with lamps in it
    q.box(-R + 1, 0, -R + 1, R - 2, 0, -R + 1, L.kerb);
    for (let x = -28; x <= 28; x += 8) q.set(x, 0, -R + 1, L.lamp);
    wallLights(q);
    // outside: quiet, with pilasters
    q.box(-R - 1, BASE, -R - 1, R, BASE, -R - 1, L.line).box(-R - 1, TOP - 1, -R - 1, R, TOP - 1, -R - 1, L.line);
    for (const x of [-32, -22, -12, 12, 22]) {
      q.box(x, 0, -R - 2, x, 0, -R - 2, L.stone).box(x, 1, -R - 2, x, TOP, -R - 2, L.post).set(x, 1, -R - 2, L.plinth);
      for (const y of [5, 20, 35, 50]) q.set(x, y, -R - 2, L.lamp);
    }
    // the door
    q.box(-3, 1, -R - 2, 3, BASE, -R, L.stone).box(-2, 1, -R - 2, 2, BASE - 1, -R, L.door).box(-1, 1, -R - 2, 1, BASE - 2, -R, "air");
    q.box(-1, 0, -R - 2, 1, 0, -R + 1, L.kerb).set(0, BASE - 1, -R, L.lamp).set(0, BASE - 1, -R - 2, L.lamp);
    q.box(-3, BASE + 1, -R - 2, 3, BASE + 1, -R - 2, L.slab);
    both((s) => q.sign(s * 4, 3, -R - 2, "n", L.signs[s > 0 ? 1 : 0]));
  }
  lawnLights(p);
  drawRoof(p);
}
/** Over the whole lawn, just above the heads, so its middle is as bright as its edge. */
function lawnLights(p) {
  for (let x = -28; x <= 28; x += 4) for (let z = -28; z <= 28; z += 4) p.set(x, 3, z, "light_block_15");
}
/** An unseen lid from wall to wall: the doors are the only way in and out. */
export const ROOF = TOP + 1;
export const drawRoof = (p) => p.box(-R + 1, ROOF, -R + 1, R - 1, ROOF, R - 1, "barrier");
/** What belongs into the open space of an arena at this place; undefined for walls and ground. */
export function arenaRest(x, y, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (y < 1) return undefined;
  if (Math.max(ax, az) >= R) return Math.min(ax, az) <= 1 && y <= BASE - 2 && Math.max(ax, az) <= R + 2 ? "minecraft:air" : undefined; // the doorways
  if (y >= ROOF) return undefined;
  const lawn = y === 3 && x % 4 === 0 && z % 4 === 0 && Math.max(ax, az) <= 28;
  const wall = y > BASE && y < TOP && (y - BASE - 4) % 9 === 0 && ((az === R - 1 && (x + 28) % 8 === 0) || (ax === R - 1 && (z + 28) % 8 === 0));
  return lawn || wall ? "minecraft:light_block_15" : "minecraft:air";
}
/** The open space as it was built. */
export function clearArena(p) {
  p.box(-R + 1, 1, -R + 1, R - 1, TOP, R - 1, "air");
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    q.box(-1, 1, -R - 2, 1, BASE - 2, -R, "air");
    wallLights(q);
  }
  lawnLights(p);
}
/** Nothing in the way of a fight: called after the lobby's flowers are sown. */
export const mowArena = (p) => p.box(-R + 1, 1, -R + 1, R - 1, 1, R - 1, "air", PLANTS);
