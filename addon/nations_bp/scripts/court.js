// The square of the two towers behind the north wall of the lobby: two gates in
// the wall, an avenue under blossom between the towers, and the bright line where
// the protection ends. Coordinates are those of the world, y from the lobby's ground.
import { TOWERS, COURT, HUB_RADIUS } from "./config.js";
import { TREE, TILE, noise, toro, bench } from "./arch.js";
import * as D from "./decor.js";

const both = (fn) => { for (const s of [-1, 1]) fn(s); };
const { x0, x1, z0, z1 } = COURT;

/** Opening in the north wall in front of a tower; q stands in the wall, +z leads out. */
export function drawPortal(q, soft) {
  const [post, cap, line, light] = soft ? ["quartz_pillar", "smooth_quartz", "light_blue_concrete", "sea_lantern"] : ["polished_blackstone", "polished_blackstone_bricks", "red_concrete", "shroomlight"];
  q.box(-6, 1, -4, 6, 11, 4, "air").box(-4, 0, -4, 4, 0, 6, "stone_bricks").box(-1, 0, -4, 1, 0, 6, cap).box(0, 0, -4, 0, 0, 6, line);
  both((s) => {
    q.box(s * 5, 1, -2, s * 6, 8, 2, cap).box(s * 5, 1, 3, s * 5, 7, 3, post).box(s * 5, 1, -3, s * 5, 7, -3, post).box(s * 6, 3, -3, s * 6, 6, -3, line).box(s * 6, 3, 3, s * 6, 6, 3, line);
    q.set(s * 5, 8, 3, light).set(s * 5, 8, -3, light).box(s * 5, 9, -2, s * 6, 10, 2, cap).set(s * 5, 11, 0, light);
    q.box(s * 4, 7, -2, s * 4, 7, 2, cap).set(s * 3, 7, 0, "lantern~");
  });
  q.box(-4, 8, -2, 4, 9, 2, cap).box(-4, 8, 3, 4, 8, 3, line).box(-4, 8, -3, 4, 8, -3, line).box(-2, 10, -1, 2, 10, 1, cap).box(-1, 11, 0, 1, 11, 0, line).set(0, 12, 0, light);
}
export const drawPortals = (p) => { for (const T of TOWERS) drawPortal(p.at(T.x, 0, -HUB_RADIUS, 2), T.soft); };

export function drawCourt(p) {
  // paving: the square in front, the avenue through the middle, a way round each tower
  const stone = (x, z) => { const v = noise(x, 98, z); return v < 0.16 ? "polished_andesite" : v < 0.3 ? "andesite" : v < 0.38 ? "cracked_stone_bricks" : v < 0.46 ? "mossy_stone_bricks" : "stone_bricks"; };
  const pave = (a, b, c, d) => { for (let x = a; x <= c; x++) for (let z = b; z <= d; z++) p.set(x, 0, z, stone(x, z)); };
  pave(x0 + 2, -122, x1 - 2, z1);
  pave(-4, z0, 4, -123);
  p.box(x0 + 2, 0, -122, x1 - 2, 0, -122, "polished_andesite");
  // the bright line of the lobby goes round here
  const mark = (x, z, i) => p.set(x, 0, z, i % 6 === 0 ? "sea_lantern" : i % 6 === 1 || i % 6 === 5 ? "white_concrete" : "light_blue_concrete");
  for (let x = x0; x <= x1; x++) mark(x, z0, x - x0);
  for (let z = z0; z <= z1; z++) both((s) => mark(s * x1, z, z - z0));
  // hedges with lanterns, open where the ways go
  both((s) => {
    p.box(s * 61, 1, z0 + 2, s * 61, 2, -125, "azalea_leaves").box(s * 6, 1, z0 + 2, s * 60, 2, z0 + 2, "azalea_leaves");
    for (let z = z0 + 2; z <= -125; z += 9) p.box(s * 61, 1, z, s * 61, 2, z, "stone_bricks").set(s * 61, 3, z, "lantern");
    for (let x = 6; x <= 60; x += 9) p.box(s * x, 1, z0 + 2, s * x, 2, z0 + 2, "stone_bricks").set(s * x, 3, z0 + 2, "lantern");
    // the square: a tree in a bed, benches, planters, stone lanterns
    p.box(s * 9, 1, -121, s * 15, 1, -118, "stone_bricks").box(s * 10, 1, -120, s * 14, 1, -119, "grass_block");
    TREE.cherry(p.at(s * 12, 1, -120), 0, 0);
    bench(p, s * 19, -119, "n", TILE.dark);
    D.planter(p, s * 22, -118, s > 0 ? 4 : 5);
    D.planter(p, s * 44, -118, s > 0 ? 2 : 0);
    bench(p, s * 47, -119, "n", TILE.dark);
    p.box(s * 51, 1, -121, s * 57, 1, -118, "stone_bricks").box(s * 52, 1, -120, s * 56, 1, -119, "grass_block");
    TREE.cherry(p.at(s * 54, 1, -120), 0, 0);
    toro(p, s * 6, -118);
    toro(p, s * 60, -118);
  });
  // blossom and lanterns over the avenue
  for (let z = -184; z <= -130; z += 12) D.pergola(p.at(0, 0, z), 5, 6, 0, 6);
  both((s) => { for (let z = -175; z <= -133; z += 12) p.box(s * 5, 1, z, s * 5, 1, z, "stone_bricks").set(s * 5, 2, z, "lantern"); });
}
