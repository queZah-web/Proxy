// Loot for chests in generated structures. Each table rolls `rolls`
// times over weighted entries [item, min, max, weight].
import { ItemStack } from "@minecraft/server";
import { makeDataDisk } from "../archives.js";

const B = "belowzero:";

export const LOOT = {
  shelter: {
    rolls: [4, 7],
    disk: 0.35,
    entries: [
      [B + "purified_water_flask", 1, 3, 10],
      [B + "dirty_water_flask", 1, 2, 6],
      ["minecraft:bread", 1, 3, 8],
      [B + "fungal_ration", 1, 2, 6],
      [B + "rad_pills", 1, 2, 6],
      [B + "mask_filter", 1, 2, 5],
      [B + "empty_flask", 1, 3, 6],
      ["minecraft:torch", 2, 6, 8],
      ["minecraft:coal", 2, 8, 8],
      ["minecraft:iron_nugget", 3, 9, 8],
      ["minecraft:string", 2, 5, 6],
      ["minecraft:paper", 1, 3, 4],
      [B + "canned_food", 1, 1, 4],
      [B + "first_aid_kit", 1, 1, 2],
      [B + "oxygen_tank", 1, 1, 1],
      [B + "gas_mask", 1, 1, 1],
    ],
  },
  lab: {
    rolls: [4, 7],
    disk: 0.5,
    entries: [
      [B + "research_data", 1, 2, 6],
      [B + "circuit_board", 1, 3, 8],
      [B + "copper_coil", 1, 3, 8],
      [B + "machine_frame", 1, 1, 4],
      [B + "activated_carbon", 2, 6, 8],
      [B + "rad_pills", 2, 4, 8],
      [B + "mask_filter", 1, 3, 6],
      ["minecraft:redstone", 2, 8, 8],
      ["minecraft:gold_nugget", 2, 6, 6],
      ["minecraft:glass_pane", 2, 6, 5],
      [B + "geiger_counter", 1, 1, 2],
      [B + "hazmat_chest", 1, 1, 1],
      [B + "hazmat_legs", 1, 1, 1],
      [B + "hazmat_boots", 1, 1, 1],
      [B + "nutrient_paste", 1, 2, 4],
    ],
  },
  vault: {
    rolls: [3, 5],
    disk: 0.85,
    entries: [
      [B + "research_data", 1, 3, 8],
      [B + "machine_frame", 1, 2, 6],
      [B + "circuit_board", 2, 4, 6],
      [B + "uranium_chunk", 1, 3, 5],
      [B + "gas_mask", 1, 1, 3],
      [B + "oxygen_tank", 1, 1, 3],
      [B + "hazmat_chest", 1, 1, 2],
      ["minecraft:diamond", 1, 2, 2],
      ["minecraft:golden_apple", 1, 1, 2],
    ],
  },
  metro: {
    rolls: [3, 6],
    disk: 0.2,
    entries: [
      ["minecraft:iron_ingot", 1, 4, 8],
      ["minecraft:copper_ingot", 1, 4, 8],
      ["minecraft:rail", 2, 8, 6],
      ["minecraft:coal", 2, 8, 8],
      ["minecraft:torch", 2, 6, 6],
      ["minecraft:bread", 1, 2, 5],
      ["minecraft:string", 1, 4, 5],
      [B + "dirty_water_flask", 1, 2, 4],
      [B + "mask_filter", 1, 1, 3],
    ],
  },
  ruins: {
    rolls: [3, 5],
    disk: 0.25,
    entries: [
      ["minecraft:wheat_seeds", 1, 3, 8],
      ["minecraft:potato", 1, 2, 3],
      ["minecraft:carrot", 1, 2, 3],
      ["minecraft:beetroot_seeds", 1, 3, 5],
      ["minecraft:brick", 2, 6, 6],
      ["minecraft:iron_nugget", 2, 6, 8],
      ["minecraft:bone", 1, 3, 6],
      ["minecraft:rotten_flesh", 1, 3, 5],
      ["minecraft:paper", 1, 4, 5],
      [B + "dirty_water_flask", 1, 2, 5],
      [B + "mask_filter", 1, 1, 2],
      ["minecraft:apple", 1, 2, 3],
    ],
  },
  radio: {
    rolls: [3, 5],
    disk: 0.85,
    entries: [
      [B + "research_data", 1, 1, 4],
      ["minecraft:redstone", 3, 9, 8],
      ["minecraft:copper_ingot", 2, 6, 8],
      ["minecraft:gold_nugget", 2, 6, 6],
      [B + "circuit_board", 1, 3, 6],
      [B + "copper_coil", 1, 2, 6],
      ["minecraft:compass", 1, 1, 3],
      [B + "rad_pills", 1, 2, 4],
    ],
  },
  apartment: {
    rolls: [2, 5],
    disk: 0.12,
    entries: [
      [B + "canned_food", 1, 2, 8],
      [B + "empty_can", 1, 3, 6],
      [B + "dirty_water_flask", 1, 2, 6],
      ["minecraft:bread", 1, 2, 5],
      ["minecraft:paper", 1, 4, 6],
      ["minecraft:book", 1, 1, 3],
      ["minecraft:string", 1, 4, 5],
      ["minecraft:white_wool", 1, 3, 4],
      ["minecraft:candle", 1, 3, 4],
      ["minecraft:iron_nugget", 2, 6, 6],
      [B + "first_aid_kit", 1, 1, 2],
      [B + "mask_filter", 1, 1, 2],
      ["minecraft:clock", 1, 1, 1],
    ],
  },
  office: {
    rolls: [2, 4],
    disk: 0.3,
    entries: [
      ["minecraft:paper", 2, 6, 10],
      ["minecraft:book", 1, 2, 5],
      ["minecraft:redstone", 1, 4, 6],
      [B + "circuit_board", 1, 2, 4],
      ["minecraft:copper_ingot", 1, 3, 5],
      ["minecraft:glass_pane", 2, 6, 4],
      [B + "research_data", 1, 1, 2],
      [B + "canned_food", 1, 1, 3],
    ],
  },
  hospital: {
    rolls: [3, 6],
    disk: 0.3,
    entries: [
      [B + "first_aid_kit", 1, 2, 10],
      [B + "rad_pills", 1, 3, 10],
      [B + "activated_carbon", 1, 4, 6],
      [B + "purified_water_flask", 1, 2, 6],
      ["minecraft:glass_bottle", 1, 3, 5],
      ["minecraft:white_wool", 1, 3, 4],
      ["minecraft:golden_apple", 1, 1, 1],
      [B + "mask_filter", 1, 2, 4],
      [B + "gas_mask", 1, 1, 1],
    ],
  },
  police: {
    rolls: [3, 5],
    disk: 0.25,
    entries: [
      [B + "lead_pipe", 1, 1, 5],
      [B + "machete", 1, 1, 3],
      ["minecraft:crossbow", 1, 1, 3],
      ["minecraft:arrow", 6, 16, 8],
      ["minecraft:iron_ingot", 1, 3, 6],
      ["minecraft:shield", 1, 1, 2],
      [B + "first_aid_kit", 1, 1, 4],
      [B + "canned_food", 1, 2, 5],
      ["minecraft:iron_chestplate", 1, 1, 1],
    ],
  },
  market: {
    rolls: [4, 7],
    disk: 0.08,
    entries: [
      [B + "canned_food", 1, 3, 12],
      [B + "empty_can", 1, 4, 8],
      ["minecraft:bread", 1, 3, 6],
      ["minecraft:dried_kelp", 2, 6, 6],
      ["minecraft:cookie", 2, 6, 4],
      ["minecraft:honey_bottle", 1, 2, 3],
      [B + "purified_water_flask", 1, 2, 5],
      ["minecraft:sugar", 1, 4, 4],
      ["minecraft:wheat_seeds", 2, 6, 4],
      ["minecraft:potato", 1, 3, 3],
      ["minecraft:carrot", 1, 3, 3],
    ],
  },
  gas: {
    rolls: [2, 4],
    disk: 0.05,
    entries: [
      [B + "fuel_canister", 1, 2, 8],
      ["minecraft:coal", 2, 8, 8],
      ["minecraft:charcoal", 2, 6, 5],
      ["minecraft:iron_ingot", 1, 2, 5],
      [B + "canned_food", 1, 2, 5],
      ["minecraft:bucket", 1, 1, 3],
      ["minecraft:lava_bucket", 1, 1, 1],
    ],
  },
  military: {
    rolls: [3, 6],
    disk: 0.4,
    entries: [
      ["minecraft:arrow", 8, 24, 8],
      ["minecraft:crossbow", 1, 1, 4],
      [B + "military_mask", 1, 1, 2],
      [B + "first_aid_kit", 1, 2, 6],
      [B + "canned_food", 2, 4, 8],
      [B + "fuel_canister", 1, 2, 4],
      ["minecraft:gunpowder", 2, 6, 6],
      ["minecraft:iron_ingot", 2, 5, 6],
      [B + "hazmat_chest", 1, 1, 1],
      [B + "oxygen_tank", 1, 1, 2],
      ["minecraft:tnt", 1, 2, 1],
    ],
  },
};

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** Fill a container (chest block or chest minecart) with loot. */
export function fillContainer(container, tableId) {
  const t = LOOT[tableId];
  if (!container || !t) return;
  const total = t.entries.reduce((a, e) => a + e[3], 0);
  const rolls = rnd(t.rolls[0], t.rolls[1]);
  for (let i = 0; i < rolls; i++) {
    let r = Math.random() * total;
    const e = t.entries.find((en) => (r -= en[3]) < 0) ?? t.entries[0];
    try {
      const stack = new ItemStack(e[0], rnd(e[1], e[2]));
      // Scatter items like a real chest instead of filling slots in order.
      const slot = Math.floor(Math.random() * container.size);
      if (!container.getItem(slot)) container.setItem(slot, stack);
      else container.addItem(stack);
    } catch {
      // unknown item id on this game version: skip it
    }
  }
  if (Math.random() < t.disk) {
    const disk = makeDataDisk();
    if (disk) container.addItem(disk);
  }
}
