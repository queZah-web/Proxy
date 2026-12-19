// Small helpers to build structures block by block from script.
import { BlockPermutation, BlockVolume } from "@minecraft/server";
import { fillContainer } from "./loot.js";

export const v = (x, y, z) => ({ x, y, z });

export function box(dim, a, b, block) {
  dim.fillBlocks(new BlockVolume(a, b), block);
}

/** Solid box of `wall`, hollowed out with air (1-block shell). */
export function room(dim, a, b, wall, floor) {
  box(dim, a, b, wall);
  box(dim, v(a.x + 1, a.y + 1, a.z + 1), v(b.x - 1, b.y - 1, b.z - 1), "minecraft:air");
  if (floor) box(dim, v(a.x + 1, a.y, a.z + 1), v(b.x - 1, a.y, b.z - 1), floor);
}

export function set(dim, p, block, states) {
  try {
    if (states) dim.setBlockPermutation(p, BlockPermutation.resolve(block, states));
    else dim.setBlockType(p, block);
  } catch {
    // unknown block/state on this version: skip
  }
}

export function getId(dim, p) {
  try {
    return dim.getBlock(p)?.typeId;
  } catch {
    return undefined;
  }
}

export function chest(dim, p, table) {
  set(dim, p, "minecraft:chest");
  const inv = dim.getBlock(p)?.getComponent("minecraft:inventory")?.container;
  fillContainer(inv, table);
}

export function barrel(dim, p, table) {
  set(dim, p, "minecraft:barrel", { facing_direction: 1 });
  const inv = dim.getBlock(p)?.getComponent("minecraft:inventory")?.container;
  fillContainer(inv, table);
}

const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/**
 * Age a structure: `count` random positions inside the box; if the block
 * there is in `rules`, replace it with one of the listed results.
 * rules: { "minecraft:stone_bricks": ["minecraft:cracked_stone_bricks", "minecraft:air"] }
 */
export function decay(dim, a, b, count, rules) {
  for (let i = 0; i < count; i++) {
    const p = v(rand(a.x, b.x), rand(a.y, b.y), rand(a.z, b.z));
    const id = getId(dim, p);
    const options = id && rules[id];
    if (options) set(dim, p, options[Math.floor(Math.random() * options.length)]);
  }
}

/** Scatter `block` on air positions inside a box (cobwebs, debris). */
export function scatter(dim, a, b, count, block, needFloor = false) {
  for (let i = 0; i < count; i++) {
    const p = v(rand(a.x, b.x), rand(a.y, b.y), rand(a.z, b.z));
    if (getId(dim, p) !== "minecraft:air") continue;
    if (needFloor) {
      const below = getId(dim, v(p.x, p.y - 1, p.z));
      if (!below || below === "minecraft:air") continue;
    }
    set(dim, p, block);
  }
}

export function spawnMobs(dim, p, type, count) {
  for (let i = 0; i < count; i++) {
    try {
      dim.spawnEntity(type, v(p.x + 0.5 + Math.random() - 0.5, p.y, p.z + 0.5 + Math.random() - 0.5));
    } catch {
      // spawning can fail in peaceful or unloaded areas
    }
  }
}

export { rand };
