// Sieve drop tables, shared by the hand sieves and the Mechanical Sieve.
// Each entry: [item, chance per sift, amount]. A wooden sieve rolls every
// entry once; the iron sieve rolls with 1.5x the chance, the mechanical
// sieve with 1.25x.
import { ItemStack } from "@minecraft/server";

/** Block typeId -> index used by the sieve block's `belowzero:content` state. */
export const SIFTABLE = {
  "minecraft:dirt": 1,
  "minecraft:coarse_dirt": 1,
  "minecraft:gravel": 2,
  "minecraft:sand": 3,
  "belowzero:dust": 4,
  "belowzero:ash": 5,
  "minecraft:red_sand": 6,
  "minecraft:soul_sand": 7,
  "minecraft:soul_soil": 7,
};

/** content index -> drop table */
export const SIFT_DROPS = {
  1: [
    ["minecraft:wheat_seeds", 0.14, 1],
    ["minecraft:beetroot_seeds", 0.06, 1],
    ["minecraft:pumpkin_seeds", 0.05, 1],
    ["minecraft:melon_seeds", 0.05, 1],
    ["minecraft:potato", 0.05, 1],
    ["minecraft:carrot", 0.05, 1],
    ["minecraft:sugar_cane", 0.04, 1],
    ["minecraft:oak_sapling", 0.04, 1],
    ["minecraft:spruce_sapling", 0.03, 1],
    ["minecraft:birch_sapling", 0.03, 1],
    ["minecraft:brown_mushroom", 0.03, 1],
    ["minecraft:red_mushroom", 0.03, 1],
    ["minecraft:bone", 0.08, 1],
    ["minecraft:stick", 0.1, 1],
    ["minecraft:small_dripleaf", 0.015, 1],
  ],
  2: [
    ["minecraft:flint", 0.25, 1],
    ["minecraft:coal", 0.12, 1],
    ["minecraft:iron_nugget", 0.2, 2],
    ["minecraft:raw_copper", 0.08, 1],
    ["minecraft:raw_iron", 0.05, 1],
    ["minecraft:gold_nugget", 0.07, 1],
    ["minecraft:lapis_lazuli", 0.04, 1],
    ["minecraft:amethyst_shard", 0.03, 1],
    ["minecraft:emerald", 0.01, 1],
    ["minecraft:diamond", 0.006, 1],
    ["belowzero:uranium_chunk", 0.008, 1],
  ],
  3: [
    ["minecraft:gold_nugget", 0.1, 1],
    ["minecraft:iron_nugget", 0.1, 1],
    ["minecraft:quartz", 0.05, 1],
    ["minecraft:redstone", 0.07, 1],
    ["minecraft:glowstone_dust", 0.02, 1],
    ["minecraft:cactus", 0.03, 1],
    ["minecraft:cocoa_beans", 0.02, 1],
    ["minecraft:prismarine_shard", 0.01, 1],
  ],
  4: [
    ["minecraft:redstone", 0.14, 1],
    ["minecraft:bone_meal", 0.2, 1],
    ["minecraft:glowstone_dust", 0.06, 1],
    ["minecraft:gunpowder", 0.05, 1],
    ["minecraft:blaze_powder", 0.005, 1],
  ],
  5: [
    ["minecraft:charcoal", 0.2, 1],
    ["minecraft:coal", 0.08, 1],
    ["minecraft:bone_meal", 0.25, 1],
    ["minecraft:iron_nugget", 0.12, 1],
    ["minecraft:gunpowder", 0.06, 1],
    ["minecraft:copper_ingot", 0.02, 1],
    ["belowzero:empty_can", 0.03, 1],
  ],
  6: [
    ["minecraft:gold_nugget", 0.2, 2],
    ["minecraft:redstone", 0.1, 1],
    ["minecraft:raw_copper", 0.08, 1],
    ["minecraft:dead_bush", 0.04, 1],
  ],
  7: [
    ["minecraft:quartz", 0.2, 1],
    ["minecraft:bone", 0.15, 1],
    ["minecraft:nether_wart", 0.05, 1],
    ["minecraft:gold_nugget", 0.08, 1],
    ["minecraft:ghast_tear", 0.008, 1],
  ],
};

/** Roll one sift. Returns {typeId: amount}. */
export function rollSift(content, mult = 1) {
  const out = {};
  for (const [item, chance, n] of SIFT_DROPS[content] ?? []) {
    if (Math.random() < Math.min(0.95, chance * mult)) out[item] = (out[item] ?? 0) + n;
  }
  return out;
}

/** Items made from a result map, ready to spawn or insert. */
export function stacksOf(result) {
  const stacks = [];
  for (const [id, n] of Object.entries(result)) {
    try {
      stacks.push(new ItemStack(id, n));
    } catch {
      // unknown item on this version: skip it
    }
  }
  return stacks;
}

/** Hammer crushing chain: what a block turns into when hit by a hammer. */
export const CRUSH = {
  "minecraft:stone": "minecraft:gravel",
  "minecraft:cobblestone": "minecraft:gravel",
  "minecraft:deepslate": "minecraft:gravel",
  "minecraft:cobbled_deepslate": "minecraft:gravel",
  "minecraft:andesite": "minecraft:gravel",
  "minecraft:diorite": "minecraft:gravel",
  "minecraft:granite": "minecraft:gravel",
  "minecraft:tuff": "minecraft:gravel",
  "minecraft:blackstone": "minecraft:gravel",
  "minecraft:gravel": "minecraft:sand",
  "minecraft:sand": "belowzero:dust",
  "minecraft:red_sand": "belowzero:dust",
  "minecraft:calcite": "belowzero:dust",
  "minecraft:netherrack": "minecraft:soul_sand",
};
