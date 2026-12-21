// Definitions of every powered block. Energy is measured in E.
//
// role:
//   generator — produces E each second into its own small buffer
//   storage   — holds E for the grid (battery)
//   relay     — only extends the grid's reach
//   consumer  — draws E each second while it has work to do
// range: how far (blocks) this node links to other nodes of the grid.
// priority: lower runs first when energy is short (life support first).
import { NS } from "../config.js";

export const MACHINES = {
  [`${NS}:hand_crank_generator`]: {
    key: "hand_crank_generator",
    name: "Hand Crank Generator",
    role: "generator",
    capacity: 300,
    range: 8,
    crank: 15, // E per crank
  },
  [`${NS}:combustion_generator`]: {
    key: "combustion_generator",
    name: "Combustion Generator",
    role: "generator",
    capacity: 800,
    range: 8,
    output: 30, // E/s while burning
  },
  [`${NS}:solar_panel`]: {
    key: "solar_panel",
    name: "Solar Panel",
    role: "generator",
    capacity: 400,
    range: 8,
    output: 14, // E/s in full sun under open sky
  },
  [`${NS}:rtg_generator`]: {
    key: "rtg_generator",
    name: "RTG Generator",
    role: "generator",
    capacity: 600,
    range: 8,
    output: 10, // E/s while fuelled, day and night
    fuelPerChunk: 1200, // seconds of power per uranium chunk
    effectRadius: 4,
    radiation: 0.8, // rad/s at the generator, fading with distance
  },
  [`${NS}:battery_bank`]: {
    key: "battery_bank",
    name: "Battery Bank",
    role: "storage",
    capacity: 20000,
    range: 8,
  },
  [`${NS}:power_pylon`]: {
    key: "power_pylon",
    name: "Power Pylon",
    role: "relay",
    capacity: 0,
    range: 24,
  },
  [`${NS}:air_scrubber`]: {
    key: "air_scrubber",
    name: "Air Scrubber",
    role: "consumer",
    draw: 25,
    priority: 0,
    range: 8,
    effectRadius: 8,
  },
  [`${NS}:oxygen_generator`]: {
    key: "oxygen_generator",
    name: "Oxygen Generator",
    role: "consumer",
    draw: 15,
    priority: 1,
    range: 8,
    o2Max: 1200,
    o2PerSecond: 4,
  },
  [`${NS}:decon_shower`]: {
    key: "decon_shower",
    name: "Decontamination Shower",
    role: "consumer",
    draw: 30,
    priority: 2,
    range: 8,
    radPerSecond: 6,
  },
  [`${NS}:heater`]: {
    key: "heater",
    name: "Electric Heater",
    role: "consumer",
    draw: 15,
    priority: 3,
    range: 8,
    effectRadius: 5,
  },
  [`${NS}:water_purifier`]: {
    key: "water_purifier",
    name: "Water Purifier",
    role: "consumer",
    draw: 10,
    priority: 4,
    range: 8,
    secondsPerFlask: 8,
    maxInput: 16,
    maxOutput: 16,
  },
  [`${NS}:analysis_table`]: {
    key: "analysis_table",
    name: "Analysis Table",
    role: "consumer",
    draw: 20,
    priority: 6,
    range: 8,
    secondsPerSample: 4,
    maxInput: 64,
    maxOutput: 256,
  },
  [`${NS}:mechanical_sieve`]: {
    key: "mechanical_sieve",
    name: "Mechanical Sieve",
    role: "consumer",
    draw: 20,
    priority: 7,
    range: 8,
    secondsPerBlock: 2,
  },
  [`${NS}:grow_lamp`]: {
    key: "grow_lamp",
    name: "Grow Lamp",
    role: "consumer",
    draw: 5,
    priority: 5,
    range: 8,
    effectRadius: 4,
  },
};

/** Burn time in seconds for each fuel the combustion generator accepts. */
export const FUELS = {
  "minecraft:coal": 80,
  "minecraft:charcoal": 80,
  "minecraft:coal_block": 800,
  "minecraft:blaze_rod": 120,
  "minecraft:lava_bucket": 1000,
  "minecraft:dried_kelp_block": 200,
  "minecraft:oak_log": 15,
  "minecraft:spruce_log": 15,
  "minecraft:birch_log": 15,
  "minecraft:jungle_log": 15,
  "minecraft:acacia_log": 15,
  "minecraft:dark_oak_log": 15,
  "minecraft:mangrove_log": 15,
  "minecraft:cherry_log": 15,
  "minecraft:oak_planks": 4,
  "minecraft:spruce_planks": 4,
  "minecraft:birch_planks": 4,
  "minecraft:stick": 1,
  "belowzero:fuel_canister": 400,
};

export const isMachine = (typeId) => typeId in MACHINES;
