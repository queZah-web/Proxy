// Finds goods that earn money when their ingredients come from the shop: crafting,
// smelting, smithing, stonecutting, breaking blocks, growing with bone meal
// and filling buckets. Needs SAMPLES (Mojang/bedrock-samples).
import { readFileSync, readdirSync } from "node:fs";
import { CATALOG } from "../addon/nations_bp/scripts/catalog.js";
const S = process.env.SAMPLES, WOODS = "oak|spruce|birch|jungle|acacia|dark_oak|pale_oak|cherry|mangrove|crimson|warped";
const re = (s) => new RegExp(`^minecraft:(${s})$`);
export const TAG = {
  planks: re(".*_planks"), logs: re(".*_(log|wood|stem|hyphae)"), logs_that_burn: re(".*_(log|wood)"), wool: re(".*_wool"), coals: re("coal|charcoal"), stone_crafting_materials: re("cobblestone|cobbled_deepslate|blackstone"), stone_tool_materials: re("cobblestone|cobbled_deepslate|blackstone"),
  wooden_slabs: re(`(${WOODS}|bamboo)_slab`), soul_fire_base_blocks: re("soul_(sand|soil)"), egg: re("(brown_|blue_)?egg"), metal_nuggets: re("(iron|gold|copper)_nugget"), crimson_stems: re("(stripped_)?crimson_(stem|hyphae)"), warped_stems: re("(stripped_)?warped_(stem|hyphae)"),
  mushrooms_for_stew: re("(brown|red)_mushroom"), is_pickaxe: re(".*_pickaxe"),
  mangrove_logs: re("(stripped_)?mangrove_(log|wood)"), trim_templates: re(".*_armor_trim_smithing_template"), decorated_pot_sherds: re("brick|.*_pottery_sherd"),
};
export const readJson = (f) => JSON.parse(readFileSync(f, "utf8").replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "$1").replace(/,(\s*[}\]])/g, "$1"));
/** Old names that recipes still use, some with a number behind them. */
const OLD = { appleenchanted: "enchanted_golden_apple", netherstar: "nether_star", fish: "cod", cooked_fish: "cooked_cod", clownfish: "tropical_fish", horsearmorgold: "golden_horse_armor", horsearmoriron: "iron_horse_armor", horsearmordiamond: "diamond_horse_armor", horsearmorleather: "leather_horse_armor", muttonraw: "mutton", muttoncooked: "cooked_mutton", melon: "melon_slice", speckled_melon: "glistering_melon_slice", reeds: "sugar_cane", turtle_shell_piece: "turtle_scute", carpet: "white_carpet", log: "oak_log", log2: "acacia_log", wood: "oak_wood", boat: "oak_boat", fireball: "fire_charge", "skull:1": "wither_skeleton_skull", "bucket:1": "milk_bucket", "bucket:8": "water_bucket", "bucket:10": "lava_bucket", "dye:1": "red_dye", "dye:2": "green_dye", "dye:5": "purple_dye", "dye:6": "cyan_dye", "dye:7": "light_gray_dye", "dye:8": "gray_dye", "dye:9": "pink_dye", "dye:10": "lime_dye", "dye:11": "yellow_dye", "dye:12": "light_blue_dye", "dye:13": "magenta_dye", "dye:14": "orange_dye", "dye:16": "black_dye", "dye:17": "brown_dye", "dye:18": "blue_dye", "dye:19": "white_dye", "boat:1": "spruce_boat", "boat:2": "birch_boat", "boat:3": "jungle_boat", "boat:4": "acacia_boat", "boat:5": "dark_oak_boat", "boat:6": "mangrove_boat", "boat:7": "bamboo_raft", "skull:4": "creeper_head", "dye:4": "lapis_lazuli", "dye:15": "bone_meal", "dye:0": "ink_sac", "dye:3": "cocoa_beans", map: "empty_map", emptymap: "empty_map", map_empty: "empty_map" };
export const id = (s) => { const n = s.toLowerCase().replace("minecraft:", ""), t = n.split(":")[0]; return `minecraft:${OLD[n] ?? OLD[t] ?? t}`; };
export const itemOf = (i) => { const n = typeof i === "string" ? i : i.item ?? i.name ?? ""; return i.data !== undefined && n.split(":").length < 3 ? `${n}:${i.data}` : n; };

/** The price list without the game around it. */
export const shopWares = () => new Map(CATALOG.flatMap((c) => c[3]).map(([n, buy, sell]) => [`minecraft:${n}`, { id: `minecraft:${n}`, buy, sell }]));

/** Every way to turn things into one other thing. @returns {{how: string, need: [any, number][], out: string, n: number}[]} */
export function ways(wares) {
  const all = [], add = (how, need, out, n = 1) => all.push({ how, need, out: id(out), n });
  for (const f of readdirSync(`${S}/behavior_pack/recipes`)) for (const [k, r] of Object.entries(readJson(`${S}/behavior_pack/recipes/${f}`))) {
    if (!k.startsWith("minecraft:recipe") || k.includes("brewing") || k.includes("trim")) continue;
    const need = r.pattern ? r.pattern.flatMap((row) => [...row]).filter((c) => r.key[c]).map((c) => [r.key[c], r.key[c].count ?? 1]) : r.ingredients ? r.ingredients.map((i) => [i, i.count ?? 1]) : r.input ? [[r.input, 1]] : r.base ? [[r.template, 1], [r.base, 1], [r.addition, 1]] : undefined;
    const o = [r.result ?? r.output].flat()[0];
    if (!need || !o) throw new Error(`recipe ${f}`);
    add(f.replace(".json", ""), need, itemOf(o), o.count ?? 1);
  }
  // breaking, with the average of Fortune III where it counts
  for (const [b, d, n] of [["diamond_ore", "diamond", 2.2], ["emerald_ore", "emerald", 2.2], ["coal_ore", "coal", 2.2], ["iron_ore", "raw_iron", 2.2], ["gold_ore", "raw_gold", 2.2], ["copper_ore", "raw_copper", 7.7], ["lapis_ore", "lapis_lazuli", 14.3], ["redstone_ore", "redstone", 6], ["quartz_ore", "quartz", 2.2], ["nether_gold_ore", "gold_nugget", 8.8], ["amethyst_cluster", "amethyst_shard", 8.8], ["glowstone", "glowstone_dust", 4], ["sea_lantern", "prismarine_crystals", 5], ["melon_block", "melon_slice", 9], ["clay", "clay_ball", 4], ["snow", "snowball", 4], ["gravel", "flint", 1], ["bookshelf", "book", 3], ["ender_chest", "obsidian", 8], ["gilded_blackstone", "gold_nugget", 5], ["web", "string", 1], ["deadbush", "stick", 2], ["creaking_heart", "resin_clump", 6], ["grass_block", "dirt", 1], ["mycelium", "dirt", 1], ["podzol", "dirt", 1], ["stone", "cobblestone", 1], ["deepslate", "cobbled_deepslate", 1], ["campfire", "charcoal", 2], ["soul_campfire", "soul_soil", 1], ["turtle_egg", "turtle_scute", 1], ["oak_leaves", "apple", 0.04], ["brown_mushroom_block", "brown_mushroom", 2], ["red_mushroom_block", "red_mushroom", 2], ["hay_block", "wheat", 9], ["wheat_seeds", "wheat", 1], ["beetroot_seeds", "beetroot", 1], ["pumpkin", "carved_pumpkin", 1], ["wet_sponge", "sponge", 1], ["chorus_plant", "chorus_fruit", 1]])
    for (const x of [b, `deepslate_${b}`]) if (wares.has(`minecraft:${x}`)) add("break", [[x, 1]], d, n);
  // water, lava, milk, snow and fish cost nothing but the bucket
  for (const b of ["water", "lava", "milk", "powder_snow", "cod", "salmon", "tropical_fish", "pufferfish", "axolotl", "tadpole"]) add("fill", [["bucket", 1]], `${b}_bucket`);
  // one bone meal, and the plant stays or doubles
  for (const p of ["sunflower", "lilac", "rose_bush", "peony", "sugar_cane", "kelp", "bamboo", "seagrass", "twisting_vines", "weeping_vines", "brown_mushroom", "red_mushroom", "mangrove_propagule", "small_dripleaf_block", "big_dripleaf", "pink_petals", "wildflowers", "firefly_bush", "bush", "short_grass", "tall_grass", "fern", "large_fern", "poppy", "dandelion", "cornflower", "allium", "azure_bluet", "orange_tulip", "red_tulip", "white_tulip", "pink_tulip", "oxeye_daisy", "lily_of_the_valley", "blue_orchid", "azalea", "flowering_azalea", "crimson_roots", "warped_roots", "crimson_fungus", "warped_fungus", "closed_eyeblossom", "open_eyeblossom", "cactus_flower"]) add("bone meal", [["bone_meal", 1]], p, 2);
  for (const [p, n] of [["glow_berries", 1], ["cocoa_beans", 1.5], ["sweet_berries", 1.5], ["sea_pickle", 8], ["moss_block", 40], ["pale_moss_block", 40], ["nether_wart_block", 12], ["warped_wart_block", 12]]) add("bone meal", [["bone_meal", 1]], p, n);
  for (const [i] of wares) {
    const n = i.slice(10), to = (how, t, more = []) => wares.has(`minecraft:${t}`) && add(how, [[i, 1], ...more], t);
    if (n.endsWith("_concrete_powder")) to("water", n.slice(0, -7));
    if (/_(log|wood|stem|hyphae)$|^bamboo_block$/.test(n) && !n.startsWith("stripped_")) to("strip", `stripped_${n}`);
    if (/copper/.test(n)) {
      if (n.startsWith("waxed_")) to("scrape", n.slice(6));
      else if (n.startsWith("exposed_")) { to("age", n.replace("exposed_", "weathered_")); to("scrape", n.slice(8)); to("scrape", n === "exposed_copper" ? "copper_block" : n.slice(8)); }
      else if (n.startsWith("weathered_")) { to("age", n.replace("weathered_", "oxidized_")); to("scrape", n.replace("weathered_", "exposed_")); }
      else if (n.startsWith("oxidized_")) to("scrape", n.replace("oxidized_", "weathered_"));
      else to("age", n === "copper_block" ? "exposed_copper" : `exposed_${n}`);
    }
  }
  if (all.length < 1500) throw new Error("recipes not found");
  return all;
}

/**
 * Villager trades. They are kept apart: a villager only sells a few of each a
 * day, so this is about how much one trade earns, not about endless money.
 * @param {number} [cured] how far a cured villager goes down (0 = normal price)
 */
export function trades(cured = 0, dir = `${S}/behavior_pack/trading/economy_trades`) {
  const all = [];
  for (const f of readdirSync(dir)) {
    const walk = (o) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== "object") return;
      if (!o.wants || !o.gives) return Object.values(o).forEach(walk);
      const many = (q) => (typeof q === "object" ? q.min : q) ?? 1, choice = (g) => g.choice ?? [g], most = (q) => (typeof q === "object" ? q.max : q) ?? 1;
      const mult = Math.max(...o.wants.flatMap(choice).map((w) => w.price_multiplier ?? 0));
      const wants = o.wants.map((w, i) => choice(w).map((c) => [c, i ? many(c.quantity) : Math.max(1, many(c.quantity) - Math.floor(cured * mult))]));
      for (const g of o.gives.flatMap(choice)) for (const w of wants[0]) all.push({ how: `villager ${f.replace("_trades.json", "")}`, need: [w, ...wants.slice(1).map((l) => l[0])], out: id(g.item), n: most(g.quantity), uses: o.max_uses ?? 12 });
    };
    walk(readJson(`${dir}/${f}`));
  }
  return all;
}

/** Ingredients the shop has never sold. */
const UNSOLD = /copper_golem_statue$|shelf_mushroom$|:(filled_map|potion|bundle)$/;
const BACK = { "minecraft:milk_bucket": "minecraft:bucket", "minecraft:honey_bottle": "minecraft:glass_bottle", "minecraft:dragon_breath": "minecraft:glass_bottle", "minecraft:water_bucket": "minecraft:bucket", "minecraft:lava_bucket": "minecraft:bucket" };
/** Cheapest way to own each thing. Unknown tags throw, so nothing is skipped in silence. */
export function cheapest(wares, all = ways(wares)) {
  const cost = new Map([...wares].map(([i, w]) => [i, w.buy])), via = new Map(), lists = new Map();
  const price = (i, back = true) => {
    if (Array.isArray(i)) return Math.min(...i.map((v) => price(v, back)));
    if (i.tag) {
      const t = i.tag.replace("minecraft:", "");
      if (!TAG[t]) throw new Error(`tag ${i.tag}`);
      if (!lists.has(t)) lists.set(t, [...wares.keys()].filter((k) => TAG[t].test(k)));
      return Math.min(...lists.get(t).map((k) => cost.get(k)));
    }
    const k = id(itemOf(i)), c = cost.get(k) ?? Infinity;
    if (c === Infinity && !all.some((r) => r.out === k) && !UNSOLD.test(k)) throw new Error(`what is ${k}?`);
    return back && BACK[k] ? Math.max(0, c - cost.get(BACK[k])) : c;
  };
  for (let changed = true, pass = 0; changed && pass < 60; pass++) {
    changed = false;
    for (const r of all) { const c = r.need.reduce((s, [i, n]) => s + price(i) * n, 0) / r.n; if (c < (cost.get(r.out) ?? Infinity) - 1e-9) { cost.set(r.out, c); via.set(r.out, r.how); changed = true; } }
  }
  return { cost, via, price };
}
/** Everything that sells for more than `part` of its cheapest cost. */
export function loops(wares, part = 1) {
  const { cost, via } = cheapest(wares);
  return [...wares.values()].filter((w) => w.sell && w.sell >= cost.get(w.id) * part).map((w) => `${w.id} sells ${w.sell}, costs ${cost.get(w.id).toFixed(1)} (${via.get(w.id) ?? "shop"})`);
}
/** Trades that give more than they cost, with emeralds at their cheapest. */
export function badTrades(wares, dir) {
  const { price } = cheapest(wares), all = trades(125, dir), sum = (t, e) => t.need.reduce((s, [i, n]) => s + (id(itemOf(i)) === "minecraft:emerald" ? e : price(i, false)) * n, 0);
  const emerald = Math.min(price("minecraft:emerald"), ...all.filter((t) => t.out === "minecraft:emerald").map((t) => sum(t, Infinity) / t.n));
  const gain = (t) => (wares.get(t.out)?.sell ?? 0) * t.n;
  return { emerald, bad: all.filter((t) => gain(t) > sum(t, t.out === "minecraft:emerald" ? Infinity : emerald)).map((t) => `${t.how} ${t.out} x${t.n} sells ${gain(t)} costs ${sum(t, emerald)}`) };
}
