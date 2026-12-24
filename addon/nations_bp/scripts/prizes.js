// What a cleared wave pays, once for every player and wave. The table is fixed,
// so nothing about it has to be saved.
import { TOWER_LOOT_PCT } from "./config.js";

/** @typedef {[string, number, Record<string, number>?]} Prize */
/** Ten rows of nine waves; the tenth of each row is in BOSS. @type {Prize[][]} */
const ROWS = [
  [["bread", 8], ["iron_ingot", 6], ["arrow", 32], ["torch", 32], ["cooked_beef", 12], ["coal", 24], ["shield", 1], ["iron_ingot", 10], ["golden_apple", 1]],
  [["cooked_beef", 16], ["iron_ingot", 12], ["gold_ingot", 8], ["arrow", 48], ["ender_pearl", 2], ["lapis_lazuli", 16], ["experience_bottle", 8], ["golden_apple", 2], ["diamond", 2]],
  [["golden_carrot", 8], ["diamond", 2], ["experience_bottle", 12], ["gold_ingot", 16], ["arrow", 64], ["ender_pearl", 4], ["emerald", 8], ["golden_apple", 2], ["diamond", 3]],
  [["golden_carrot", 16], ["diamond", 3], ["experience_bottle", 16], ["redstone", 32], ["ender_pearl", 8], ["emerald", 12], ["golden_apple", 3], ["obsidian", 16], ["diamond", 4]],
  [["golden_carrot", 16], ["diamond", 4], ["experience_bottle", 24], ["arrow", 64], ["emerald", 16], ["ender_pearl", 8], ["golden_apple", 4], ["blaze_rod", 8], ["diamond", 5]],
  [["golden_carrot", 24], ["diamond", 5], ["experience_bottle", 24], ["wind_charge", 16], ["emerald", 20], ["ender_pearl", 12], ["golden_apple", 4], ["obsidian", 32], ["diamond", 6]],
  [["golden_carrot", 24], ["diamond", 6], ["experience_bottle", 32], ["wind_charge", 24], ["emerald", 24], ["ender_pearl", 16], ["golden_apple", 5], ["end_crystal", 2], ["netherite_scrap", 1]],
  [["golden_carrot", 32], ["diamond", 7], ["experience_bottle", 32], ["wind_charge", 32], ["emerald", 28], ["ender_pearl", 16], ["golden_apple", 6], ["end_crystal", 3], ["netherite_scrap", 1]],
  [["golden_carrot", 32], ["diamond", 8], ["experience_bottle", 48], ["wind_charge", 32], ["emerald", 32], ["totem_of_undying", 1], ["golden_apple", 7], ["end_crystal", 4], ["netherite_scrap", 2]],
  [["golden_carrot", 48], ["diamond", 10], ["experience_bottle", 64], ["wind_charge", 48], ["emerald", 40], ["totem_of_undying", 1], ["golden_apple", 8], ["end_crystal", 4], ["netherite_scrap", 2]],
];
/** Every tenth wave: [tower of light, tower of dark]. @type {[Prize[], Prize[]][]} */
const BOSS = [
  [[["iron_sword", 1, { sharpness: 2, unbreaking: 2 }]], [["iron_sword", 1, { sharpness: 3, unbreaking: 3 }], ["iron_chestplate", 1, { protection: 3 }]]],
  [[["bow", 1, { power: 2, unbreaking: 2 }]], [["bow", 1, { power: 4, unbreaking: 3 }], ["diamond", 4]]],
  [[["diamond_sword", 1, { sharpness: 3 }]], [["diamond_sword", 1, { sharpness: 4, looting: 2, unbreaking: 3 }]]],
  [[["diamond_pickaxe", 1, { efficiency: 4, unbreaking: 3 }]], [["diamond_pickaxe", 1, { efficiency: 5, fortune: 3, unbreaking: 3 }]]],
  [[["diamond_boots", 1, { protection: 4, feather_falling: 4 }]], [["diamond_helmet", 1, { protection: 4, unbreaking: 3 }], ["diamond_boots", 1, { protection: 4, feather_falling: 4, unbreaking: 3 }]]],
  [[["diamond_chestplate", 1, { protection: 4, unbreaking: 3 }]], [["diamond_chestplate", 1, { protection: 4, unbreaking: 3, mending: 1 }], ["diamond_leggings", 1, { protection: 4, unbreaking: 3, mending: 1 }]]],
  [[["totem_of_undying", 1], ["netherite_scrap", 2]], [["totem_of_undying", 2], ["netherite_ingot", 1]]],
  [[["netherite_ingot", 1], ["netherite_upgrade_smithing_template", 1]], [["netherite_ingot", 2], ["netherite_upgrade_smithing_template", 2]]],
  [[["enchanted_golden_apple", 1], ["netherite_ingot", 2]], [["enchanted_golden_apple", 3], ["netherite_ingot", 3]]],
  [[["netherite_sword", 1, { sharpness: 5, looting: 3, unbreaking: 3, mending: 1 }], ["nether_star", 1]], [["elytra", 1, { unbreaking: 3, mending: 1 }], ["netherite_chestplate", 1, { protection: 4, unbreaking: 3, mending: 1 }], ["nether_star", 2]]],
];
/** Little money: $50 or $100 for a wave, $1,000 for every tenth. The things are what counts; the tower without keeping gives double. @returns {{money: number, items: Prize[]}} */
export function prizeOf(T, wave) {
  const row = Math.floor((wave - 1) / 10), k = (wave - 1) % 10, boss = k === 9;
  const money = Math.round(((boss ? 1000 : T.soft ? 50 : 100) * TOWER_LOOT_PCT) / 100);
  if (boss) return { money, items: BOSS[row][T.soft ? 0 : 1] };
  const [id, n, e] = ROWS[row][k];
  return { money, items: [[id, n > 1 && !T.soft ? n * 2 : n, e]] };
}
