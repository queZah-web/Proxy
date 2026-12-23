// The little spawn in the middle of every nation: 15 x 15, open on all sides,
// one small landmark at the back, the flag, four lamps. Gate side is +z.
import { byId } from "./geo.js";
import { SPAWN_HALF as R } from "./config.js";
import * as A from "./arch.js";
const { TILE, TREE, noise, torii } = A;
const both = (fn) => { for (const s of [-1, 1]) fn(s); };

/** Stand of the board with wealth and waves; its text floats over it, see holo.js. */
export const BOARD = { x: 5, z: -1 };
/** Where people arrive, looking at the landmark. */
export const ARRIVE = { x: 0, z: 3 };

/**
 * floor/floor2: chequered stone, edge: rim, post/light: the four lamps,
 * wall/rail/cap: the nation's border fence, tree/soil: what grows round about.
 */
export const STYLE = {
  iraq: { floor: "smooth_sandstone", floor2: "cut_sandstone", edge: "blue_glazed_terracotta", ring: "lapis_block", post: "cut_sandstone", rail: "acacia_fence", wall: "sandstone_wall", base: "smooth_sandstone", slab: "smooth_sandstone_slab", tree: "palm" },
  egypt: { floor: "smooth_sandstone", floor2: "chiseled_sandstone", edge: "cut_sandstone", ring: "gold_block", post: "chiseled_sandstone", rail: "birch_fence", wall: "sandstone_wall", base: "cut_sandstone", slab: "cut_sandstone_slab", tree: "palm" },
  turkey: { floor: "polished_diorite", floor2: "smooth_quartz", edge: "light_blue_glazed_terracotta", ring: "prismarine_bricks", post: "chiseled_quartz_block", rail: "pale_oak_fence", wall: "diorite_wall", base: "polished_diorite", slab: "polished_diorite_slab", tree: "cypress" },
  germany: { floor: "stone_bricks", floor2: "polished_andesite", edge: "dark_oak_planks", ring: "black_concrete", post: "stripped_dark_oak_log", rail: "dark_oak_fence", wall: "stone_brick_wall", base: "stone_bricks", slab: "stone_brick_slab", tree: "birch" },
  russia: { floor: "red_nether_brick", floor2: "polished_granite", edge: "smooth_quartz", ring: "white_concrete", post: "red_nether_brick", rail: "spruce_fence", wall: "brick_wall", base: "stone_bricks", slab: "stone_brick_slab", tree: "spruce" },
  mongolia: { floor: "spruce_planks", floor2: "stripped_spruce_log", edge: "stripped_oak_log", ring: "light_blue_concrete", post: "stripped_spruce_log", rail: "spruce_fence", wall: "cobblestone_wall", base: "cobblestone", slab: "cobblestone_slab", tree: "birch" },
  china: { floor: "polished_blackstone_bricks", floor2: "polished_blackstone", edge: "red_concrete", ring: "gold_block", post: "stripped_mangrove_log", rail: "crimson_fence", wall: "polished_blackstone_wall", base: "polished_blackstone_bricks", slab: "polished_blackstone_brick_slab", tree: "bamboo" },
  japan: { floor: "polished_andesite", floor2: "stone_bricks", edge: "cherry_planks", ring: "pink_concrete", post: "stripped_cherry_log", rail: "cherry_fence", wall: "stone_brick_wall", base: "stone_bricks", slab: "stone_brick_slab", tree: "cherry" },
};

/** Landmarks: x -4..4, z -6..-4, at most 9 high. */
const MARK = {
  // Ishtar gate in small
  iraq(p) {
    both((s) => {
      p.box(s * 2, 1, -6, s * 4, 7, -4, "blue_concrete").box(s * 2, 1, -6, s * 4, 1, -4, "cut_sandstone").box(s * 2, 5, -6, s * 4, 5, -4, "yellow_terracotta").set(s * 3, 3, -4, "gold_block").set(s * 3, 3, -6, "gold_block");
      for (const x of [2, 4]) for (const z of [-6, -4]) p.set(s * x, 8, z, "lapis_block");
    });
    p.box(-1, 5, -6, 1, 6, -4, "blue_concrete").box(-1, 6, -6, 1, 6, -4, "yellow_terracotta").set(0, 7, -5, "lapis_block").set(-1, 4, -5, "blue_concrete").set(1, 4, -5, "blue_concrete").set(0, 4, -5, "lantern~");
  },
  egypt(p) {
    for (let i = 0; i < 3; i++) p.box(-2 + i, 1 + i, -6 + (i === 2 ? 1 : 0), 2 - i, 1 + i, -4 - (i === 2 ? 1 : 0), i === 2 ? "gold_block" : "smooth_sandstone");
    p.box(-1, 1, -4, 1, 1, -4, "cut_sandstone").set(0, 1, -4, "ochre_froglight");
    both((s) => p.box(s * 4, 1, -5, s * 4, 5, -5, "chiseled_sandstone").set(s * 4, 1, -5, "cut_sandstone").set(s * 4, 6, -5, "gold_block").set(s * 4, 7, -5, "smooth_sandstone_slab"));
  },
  // small domed fountain house
  turkey(p) {
    both((s) => { for (const z of [-6, -4]) p.box(s * 2, 1, z, s * 2, 4, z, "quartz_pillar"); });
    p.box(-2, 5, -6, 2, 5, -4, "smooth_quartz").walls(-3, 5, -7, 3, 5, -3, "smooth_quartz_slab").box(-1, 6, -6, 1, 6, -4, "dark_prismarine").set(0, 7, -5, "dark_prismarine").set(0, 8, -5, "gold_block");
    p.box(-1, 1, -6, 1, 1, -4, "smooth_quartz").set(0, 1, -5, "water").box(-1, 2, -6, 1, 4, -6, "light_blue_glazed_terracotta").set(0, 4, -5, "lantern~");
    both((s) => p.box(s * 5, 1, -5, s * 5, 6, -5, "smooth_quartz").set(s * 5, 5, -5, "polished_diorite").set(s * 5, 7, -5, "dark_prismarine").set(s * 5, 8, -5, "lightning_rod"));
  },
  // Brandenburg gate in small
  germany(p) {
    p.box(-4, 1, -6, 4, 1, -4, "smooth_sandstone_slab").box(-1, 1, -6, 1, 1, -4, "air");
    for (const x of [-4, -2, 2, 4]) for (const z of [-6, -4]) p.box(x, 1, z, x, 5, z, "quartz_pillar");
    p.box(-4, 6, -6, 4, 6, -4, "smooth_sandstone").box(-3, 7, -6, 3, 7, -4, "cut_sandstone").box(-4, 7, -6, -4, 7, -4, "smooth_sandstone_slab").box(4, 7, -6, 4, 7, -4, "smooth_sandstone_slab");
    p.box(-1, 8, -5, 1, 8, -5, "waxed_oxidized_copper").set(0, 9, -5, "waxed_oxidized_copper").set(0, 5, -5, "lantern~");
  },
  // three painted onion domes
  russia(p) {
    p.box(-4, 1, -6, 4, 2, -4, "red_nether_brick").box(-4, 3, -6, 4, 3, -4, "smooth_quartz").box(-1, 4, -6, 1, 5, -4, "red_nether_brick").set(0, 2, -4, "yellow_stained_glass").set(0, 1, -5, "sea_lantern").box(-3, 2, -4, -3, 2, -4, "yellow_stained_glass").set(3, 2, -4, "yellow_stained_glass");
    for (const [x, y, a, b] of /** @type {[number, number, string, string][]} */ ([[-3, 4, "blue_concrete", "white_concrete"], [3, 4, "lime_concrete", "yellow_concrete"], [0, 6, "red_concrete", "white_concrete"]])) {
      p.set(x, y, -5, "smooth_quartz").box(x - 1, y + 1, -5, x + 1, y + 1, -5, a).box(x, y + 1, -6, x, y + 1, -4, b).set(x, y + 2, -5, a).set(x, y + 3, -5, "gold_block");
    }
  },
  // white ger with a red door
  mongolia(p) {
    p.cyl(0, -4, 3.4, 1, 2, "white_wool", 2.4).cyl(0, -4, 3.4, 3, 3, "orange_wool", 2.4).cyl(0, -4, 2.4, 4, 4, "white_wool").cyl(0, -4, 1.4, 5, 5, "light_blue_wool").set(0, 5, -4, "sea_lantern");
    p.cyl(0, -4, 2.4, 0, 0, "red_wool").box(0, 1, -1, 0, 2, -1, "air").set(-1, 1, -1, "red_concrete").set(1, 1, -1, "red_concrete").set(-1, 2, -1, "red_concrete").set(1, 2, -1, "red_concrete").set(0, 3, -1, "red_concrete");
  },
  // red paifang
  china(p) {
    for (const x of [-4, -2, 2, 4]) p.set(x, 1, -5, "polished_blackstone").box(x, 2, -5, x, 5, -5, "stripped_mangrove_log");
    p.box(-4, 5, -5, 4, 5, -5, "red_concrete").box(-1, 6, -5, 1, 6, -5, "gold_block").box(-4, 6, -5, -2, 6, -5, "red_concrete").box(2, 6, -5, 4, 6, -5, "red_concrete");
    p.box(-5, 7, -5, 5, 7, -5, TILE.wine.bl).box(-5, 7, -4, 5, 7, -4, `${TILE.wine.st}@n`).box(-5, 7, -6, 5, 7, -6, `${TILE.wine.st}@s`).box(-3, 8, -5, 3, 8, -5, TILE.wine.sl);
    for (const x of [-3, 3]) p.set(x, 4, -5, "lantern~");
    both((s) => p.set(s * 6, 7, -5, `${TILE.wine.st}@${s > 0 ? "w" : "e"}^`));
  },
  japan(p) {
    torii(p.at(0, 0, -5), 3, 5, "red_concrete", TILE.slate);
  },
};

export function drawBoard(p, id) {
  const S = STYLE[id], { x, z } = BOARD, [c, d] = byId[id].color;
  p.box(x - 1, 0, z - 1, x + 1, 0, z + 1, S.ring).box(x, 1, z, x, 1, z, S.post).set(x, 2, z, c).set(x, 3, z, S.slab);
  for (const [a, b, t] of /** @type {[number, number, string][]} */ ([[0, 1, "s"], [0, -1, "n"], [1, 0, "e"], [-1, 0, "w"]])) p.set(x + a, 0, z + b, d).set(x + a, 1, z + b, `dark_oak_trapdoor@${t}!`);
}

export function drawNation(p, id) {
  const S = STYLE[id], n = byId[id];
  p.box(-R, 0, -R, R, 0, R, S.edge);
  for (let x = -R + 1; x < R; x++) for (let z = -R + 1; z < R; z++) p.set(x, 0, z, (x + z) & 1 ? S.floor : S.floor2);
  p.cyl(0, 1, 4.4, 0, 0, S.ring, 3.4).cyl(0, 1, 3.4, 0, 0, S.floor2).cyl(0, 1, 1.4, 0, 0, n.color[0]).set(0, 0, 1, "sea_lantern");
  for (const z of [-3, 5]) for (const x of [-4, 4]) p.set(x, 0, z, "sea_lantern");
  MARK[id](p);
  // lamps at the corners, a flag behind the left shoulder of the landmark
  for (const x of [-R, R]) for (const z of [-R, R]) p.box(x, 1, z, x, 3, z, S.wall).set(x, 1, z, S.post).set(x, 4, z, S.post).set(x, 5, z, "lantern");
  p.box(-R, 1, -3, -R, 7, -3, S.post).set(-R, 8, -3, "gold_block");
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.at(-R, 0, -3, 1).set(-6 + c, 7 - r, 0, `nations:panel_${id}@s#${c},${r}`);
  drawBoard(p, id);
  p.set(R, 1, -1, "crafting_table").set(R, 1, 1, "ender_chest").set(R, 1, 0, S.slab);
}

/** Trees round the spawn, loosely spread up to `far`; h(x, z) = ground height, undefined = keep clear. */
export function plantRound(p, id, y0, far, h) {
  const kind = STYLE[id].tree;
  const COUNT = 58;
  for (let i = 0; i < COUNT; i++) {
    // sunflower spacing: even, but never in rows
    const a = i * 2.39996, r = Math.sqrt(16 ** 2 + ((far ** 2 - 16 ** 2) * i) / COUNT) + noise(i, 80, id.length) * 3, x = Math.round(r * Math.cos(a)), z = Math.round(r * Math.sin(a));
    const y = h(x, z);
    if (y === undefined || y < 63) continue;
    const q = p.at(x, y - y0, z);
    if (kind === "bamboo") { for (const [dx, dz] of [[0, 0], [1, 1], [-1, 1], [0, 2], [2, 0]]) { const yy = h(x + dx, z + dz); if (yy !== undefined) A.bamboo(p, x + dx, z + dz, 8 + ((i + dx) % 4), yy - y0); } }
    else TREE[kind](q, 0, 0);
  }
}
