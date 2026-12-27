// The beginners' arena: four white walls round a lawn, a drawing on the inside of each.
// Plain blocks only: once it stands, nothing here runs.
import { MURALS, MURAL_W, MURAL_H, INK } from "./murals.js";

const R = 30; // the walls: pictures at 30, white cladding at 31, pilasters at 32
const BASE = 6, TOP = BASE + MURAL_H + 1; // the pictures stand on a base, so the doors do not cut into them
const PLANTS = ["short_grass", "pink_petals", "poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy", "allium", "orange_tulip", "white_tulip", "pink_tulip"].map((n) => `minecraft:${n}`);
const both = (fn) => { for (const s of [-1, 1]) fn(s); };

/** One picture on the wall at -z, seen from +z. Runs that repeat in the next rows become one box. */
function mural(q, rows) {
  let open = new Map();
  const flush = ([x0, x1, c, top], bottom) => q.box(x0 - R + 1, bottom, -R, x1 - R + 1, top, -R, INK[c]);
  rows.split(" ").forEach((row, r) => {
    const y = BASE + MURAL_H - r, next = new Map();
    let x = 0;
    for (const [, n, c] of row.matchAll(/(\d*)([a-z])/g)) {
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

/** p: the middle of the arena on the lobby's ground. */
export function drawWhiteArena(p) {
  // whatever stood here: the round arena, and two trees and lamps at its corners
  p.box(-32, 1, -32, 32, TOP + 3, 32, "air");
  p.box(-35, 4, -35, 35, 16, 35, "air", ["minecraft:cherry_leaves", "minecraft:cherry_log"]);
  p.box(-33, 1, -33, 33, 5, 33, "air", ["minecraft:stone_bricks", "minecraft:stone_brick_wall", "minecraft:ochre_froglight", "minecraft:stone_brick_slab", "minecraft:pink_petals"]);
  p.box(-32, -3, -32, 32, -1, 32, "dirt").box(-32, 0, -32, 32, 0, 32, "grass_block");
  for (let k = 0; k < 4; k++) {
    const q = p.at(0, 0, 0, k);
    // base, cladding, crown
    q.box(-R, 0, -R - 1, R + 1, 0, -R, "smooth_quartz").box(-R - 1, 1, -R - 1, R, TOP, -R - 1, "snow").box(-R, 1, -R, R - 1, BASE - 1, -R, "smooth_quartz");
    q.box(-R, 1, -R, R - 1, 1, -R, "quartz_bricks").box(-R, BASE, -R, R - 1, BASE, -R, "gray_concrete");
    q.box(-R, BASE + 1, -R, -R, TOP, -R, "snow").box(-R, TOP, -R, R - 1, TOP, -R, "gray_concrete");
    q.box(-R - 2, TOP + 1, -R - 2, R + 1, TOP + 1, -R, "smooth_quartz").box(-R - 1, TOP + 2, -R - 1, R, TOP + 2, -R - 1, "smooth_quartz_slab");
    mural(q, MURALS[k]);
    // the lawn has a light kerb with lamps in it
    q.box(-R + 1, 0, -R + 1, R - 2, 0, -R + 1, "polished_diorite");
    for (let x = -28; x <= 28; x += 8) q.set(x, 0, -R + 1, "sea_lantern");
    // lights nobody sees keep the drawings bright at night
    for (let x = -28; x <= 28; x += 8) for (let y = BASE + 4; y < TOP; y += 9) q.set(x, y, -R + 1, "light_block_15");
    // outside: quiet white with pilasters
    q.box(-R - 1, BASE, -R - 1, R, BASE, -R - 1, "gray_concrete").box(-R - 1, TOP - 1, -R - 1, R, TOP - 1, -R - 1, "gray_concrete");
    for (const x of [-32, -22, -12, 12, 22]) {
      q.box(x, 0, -R - 2, x, 0, -R - 2, "smooth_quartz").box(x, 1, -R - 2, x, TOP, -R - 2, "quartz_pillar").set(x, 1, -R - 2, "chiseled_quartz_block");
      for (const y of [5, 20, 35, 50]) q.set(x, y, -R - 2, "sea_lantern");
    }
    // the door
    q.box(-3, 1, -R - 2, 3, BASE, -R, "smooth_quartz").box(-2, 1, -R - 2, 2, BASE - 1, -R, "black_concrete").box(-1, 1, -R - 2, 1, BASE - 2, -R, "air");
    q.box(-1, 0, -R - 2, 1, 0, -R + 1, "polished_diorite").set(0, BASE - 1, -R, "sea_lantern").set(0, BASE - 1, -R - 2, "sea_lantern");
    q.box(-3, BASE + 1, -R - 2, 3, BASE + 1, -R - 2, "smooth_quartz_slab");
    both((s) => q.sign(s * 4, 3, -R - 2, "n", s > 0 ? "§l§2أرينا المبتدئين\n§0أغراضك تبقى وياك" : "§l§2كيب انفنتوري\n§0للضعفاء"));
  }
}
/** Nothing in the way of a fight: called after the lobby's flowers are sown. */
export const mowArena = (p) => p.box(-R + 1, 1, -R + 1, R - 1, 1, R - 1, "air", PLANTS);
