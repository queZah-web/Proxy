// Nutrition: three food groups on top of vanilla hunger. A full stomach is
// not enough; a survivor living on bread alone gets weak.
import { NS, NUTRITION } from "./config.js";
import { clamp } from "./state.js";

// [protein, carbs, vitamins] gained per item eaten.
export const FOOD_VALUES = {
  "minecraft:cooked_beef": [30, 0, 0],
  "minecraft:cooked_porkchop": [30, 0, 0],
  "minecraft:cooked_mutton": [25, 0, 0],
  "minecraft:cooked_chicken": [25, 0, 0],
  "minecraft:cooked_rabbit": [25, 0, 0],
  "minecraft:cooked_cod": [20, 0, 5],
  "minecraft:cooked_salmon": [22, 0, 5],
  "minecraft:beef": [12, 0, 0],
  "minecraft:porkchop": [12, 0, 0],
  "minecraft:mutton": [10, 0, 0],
  "minecraft:chicken": [10, 0, 0],
  "minecraft:rabbit": [10, 0, 0],
  "minecraft:cod": [8, 0, 0],
  "minecraft:salmon": [8, 0, 0],
  "minecraft:rotten_flesh": [5, 0, 0],
  "minecraft:spider_eye": [5, 0, 0],
  "minecraft:rabbit_stew": [30, 10, 15],
  "minecraft:bread": [0, 30, 0],
  "minecraft:baked_potato": [0, 30, 0],
  "minecraft:potato": [0, 10, 0],
  "minecraft:poisonous_potato": [0, 5, 0],
  "minecraft:cookie": [0, 10, 0],
  "minecraft:pumpkin_pie": [5, 25, 10],
  "minecraft:honey_bottle": [0, 15, 5],
  "minecraft:cake": [0, 20, 0],
  "minecraft:apple": [0, 5, 25],
  "minecraft:golden_apple": [0, 10, 40],
  "minecraft:enchanted_golden_apple": [30, 30, 60],
  "minecraft:carrot": [0, 5, 20],
  "minecraft:golden_carrot": [0, 5, 35],
  "minecraft:beetroot": [0, 5, 20],
  "minecraft:beetroot_soup": [0, 10, 35],
  "minecraft:melon_slice": [0, 5, 12],
  "minecraft:sweet_berries": [0, 3, 10],
  "minecraft:glow_berries": [0, 3, 12],
  "minecraft:dried_kelp": [3, 0, 8],
  "minecraft:mushroom_stew": [10, 5, 25],
  "minecraft:suspicious_stew": [5, 5, 20],
  "minecraft:chorus_fruit": [0, 5, 10],
  [`${NS}:fungal_ration`]: [20, 15, 15],
  [`${NS}:nutrient_paste`]: [15, 15, 25],
  [`${NS}:canned_food`]: [25, 10, 5],
};

export const GROUPS = ["protein", "carbs", "vitamins"];

/** Apply a food eaten by the player. Returns true if it was a known food. */
export function eat(s, typeId) {
  const v = FOOD_VALUES[typeId];
  if (!v) return false;
  s.protein = clamp((s.protein ?? NUTRITION.start) + v[0], 0, 100);
  s.carbs = clamp((s.carbs ?? NUTRITION.start) + v[1], 0, 100);
  s.vitamins = clamp((s.vitamins ?? NUTRITION.start) + v[2], 0, 100);
  return true;
}

/** Slow decay each second; working hard burns carbs faster. */
export function decay(s, sprinting) {
  const d = NUTRITION.decayPerSecond;
  s.protein = clamp((s.protein ?? NUTRITION.start) - d, 0, 100);
  s.carbs = clamp((s.carbs ?? NUTRITION.start) - d * (sprinting ? 2 : 1), 0, 100);
  s.vitamins = clamp((s.vitamins ?? NUTRITION.start) - d * 0.8, 0, 100);
}

export function nutritionScore(s) {
  return ((s.protein ?? 0) + (s.carbs ?? 0) + (s.vitamins ?? 0)) / 3;
}

/** Lowest group, used for warnings. */
export function weakestGroup(s) {
  return GROUPS.reduce((a, g) => ((s[g] ?? 0) < (s[a] ?? 0) ? g : a), GROUPS[0]);
}
