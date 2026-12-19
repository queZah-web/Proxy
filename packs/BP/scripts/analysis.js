// Analysis Table: breaks samples down into useful by-products, keeps a
// per-player log of what has been analysed, and runs geological surveys
// that count ores and liquids around the table.
import { system } from "@minecraft/server";
import { getFlag, setFlag } from "./state.js";
import { hasTech } from "./research.js";

/**
 * Sample -> list of [item, chance 0..1, count]. Each line rolls on its own.
 * `note` is shown in the Analysis Log the first time you analyse it.
 */
export const SAMPLES = {
  "minecraft:cobblestone": {
    name: "Cobblestone",
    note: "Crushed bedrock of the old world. Traces of metal.",
    yields: [["minecraft:iron_nugget", 0.3, 1], ["minecraft:copper_nugget", 0.2, 1], ["minecraft:gold_nugget", 0.05, 1], ["minecraft:redstone", 0.05, 1]],
  },
  "minecraft:stone": {
    name: "Stone",
    note: "Dense rock. Same traces as cobblestone, slightly richer.",
    yields: [["minecraft:iron_nugget", 0.35, 1], ["minecraft:copper_nugget", 0.25, 1], ["minecraft:gold_nugget", 0.06, 1], ["minecraft:redstone", 0.06, 1]],
  },
  "minecraft:cobbled_deepslate": {
    name: "Cobbled Deepslate",
    note: "Deep rock under high pressure. Heavier metals appear.",
    yields: [["minecraft:iron_nugget", 0.35, 1], ["minecraft:gold_nugget", 0.1, 1], ["minecraft:redstone", 0.12, 1], ["minecraft:lapis_lazuli", 0.05, 1], ["minecraft:diamond", 0.003, 1]],
  },
  "minecraft:tuff": {
    name: "Tuff",
    note: "Volcanic ash rock. Rich in copper and iron.",
    yields: [["minecraft:iron_nugget", 0.4, 1], ["minecraft:copper_nugget", 0.4, 2]],
  },
  "minecraft:granite": {
    name: "Granite",
    note: "Contains quartz crystals.",
    yields: [["minecraft:quartz", 0.08, 1], ["minecraft:iron_nugget", 0.2, 1]],
  },
  "minecraft:diorite": {
    name: "Diorite",
    note: "Contains quartz and traces of gold.",
    yields: [["minecraft:quartz", 0.1, 1], ["minecraft:gold_nugget", 0.08, 1]],
  },
  "minecraft:andesite": {
    name: "Andesite",
    note: "Iron-rich volcanic rock.",
    yields: [["minecraft:iron_nugget", 0.35, 1], ["minecraft:quartz", 0.04, 1]],
  },
  "minecraft:calcite": {
    name: "Calcite",
    note: "Mineral calcium. Ground into fertiliser.",
    yields: [["minecraft:bone_meal", 0.6, 2]],
  },
  "minecraft:gravel": {
    name: "Gravel",
    note: "Loose stones. Flint and heavy metal grains.",
    yields: [["minecraft:flint", 0.5, 1], ["minecraft:iron_nugget", 0.25, 1], ["minecraft:gold_nugget", 0.08, 1]],
  },
  "minecraft:sand": {
    name: "Sand",
    note: "Surface sand, irradiated. Fine metal dust.",
    yields: [["minecraft:gold_nugget", 0.12, 1], ["minecraft:iron_nugget", 0.15, 1]],
  },
  "minecraft:dirt": {
    name: "Dirt",
    note: "Old topsoil. Dormant seeds survived in it!",
    yields: [["minecraft:bone_meal", 0.25, 1], ["minecraft:wheat_seeds", 0.12, 1], ["minecraft:beetroot_seeds", 0.06, 1],
      ["minecraft:pumpkin_seeds", 0.03, 1], ["minecraft:melon_seeds", 0.03, 1], ["minecraft:potato", 0.02, 1], ["minecraft:carrot", 0.02, 1]],
  },
  "minecraft:clay_ball": {
    name: "Clay",
    note: "Sediment from old rivers. Organic remains.",
    yields: [["minecraft:bone_meal", 0.3, 1], ["minecraft:sugar_cane", 0.04, 1]],
  },
  "minecraft:rotten_flesh": {
    name: "Rotten Flesh",
    note: "Mutated tissue. The skin can be treated into leather.",
    yields: [["minecraft:leather", 0.25, 1], ["minecraft:bone_meal", 0.2, 1]],
  },
  "minecraft:bone": {
    name: "Bone",
    note: "Calcium. Fully converts to bone meal.",
    yields: [["minecraft:bone_meal", 1, 4]],
  },
  "minecraft:raw_iron": {
    name: "Raw Iron",
    note: "Ore refining: more metal than smelting alone.",
    yields: [["minecraft:iron_nugget", 1, 3], ["minecraft:raw_iron", 0.25, 1]],
  },
  "minecraft:raw_copper": {
    name: "Raw Copper",
    note: "Ore refining: more metal than smelting alone.",
    yields: [["minecraft:copper_nugget", 1, 4], ["minecraft:raw_copper", 0.25, 1]],
  },
  "minecraft:raw_gold": {
    name: "Raw Gold",
    note: "Ore refining: more metal than smelting alone.",
    yields: [["minecraft:gold_nugget", 1, 3], ["minecraft:raw_gold", 0.25, 1]],
  },
  "minecraft:glow_berries": {
    name: "Glow Berries",
    note: "Bioluminescent plant. Seeds can be extracted.",
    yields: [["minecraft:glow_berries", 0.5, 1], ["minecraft:glowstone_dust", 0.1, 1]],
  },
  "minecraft:moss_block": {
    name: "Moss",
    note: "Living moss from lush caves. Full of spores.",
    yields: [["minecraft:brown_mushroom", 0.15, 1], ["minecraft:red_mushroom", 0.1, 1], ["minecraft:wheat_seeds", 0.1, 1]],
  },
};

export const canAnalyse = (typeId) => typeId in SAMPLES;

/** Roll the by-products of one sample. */
export function rollYields(typeId) {
  const out = {};
  for (const [item, chance, count] of SAMPLES[typeId]?.yields ?? []) {
    if (Math.random() < chance) out[item] = (out[item] ?? 0) + count;
  }
  // Every sample adds a little to science.
  if (Math.random() < 0.04) out["belowzero:research_data"] = (out["belowzero:research_data"] ?? 0) + 1;
  return out;
}

// ------------------------------------------------------------------ log
export function getLog(player) {
  const raw = getFlag(player, "analysis_log", "[]");
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** @returns true when this is a new discovery. */
export function logSample(player, typeId) {
  const log = getLog(player);
  if (log.includes(typeId)) return false;
  log.push(typeId);
  setFlag(player, "analysis_log", JSON.stringify(log));
  return true;
}

export function logEntryText(typeId) {
  const s = SAMPLES[typeId];
  const lines = [`§l§a${s.name}§r`, `§7${s.note}`];
  for (const [item, chance, count] of s.yields) {
    const name = item.replace("minecraft:", "").replace(/_/g, " ");
    lines.push(`§8- §f${count}x ${name} §8(${Math.round(chance * 1000) / 10}%)`);
  }
  return lines.join("\n");
}

// --------------------------------------------------------------- survey
const ORES = {
  coal: ["minecraft:coal_ore", "minecraft:deepslate_coal_ore"],
  iron: ["minecraft:iron_ore", "minecraft:deepslate_iron_ore"],
  copper: ["minecraft:copper_ore", "minecraft:deepslate_copper_ore"],
  gold: ["minecraft:gold_ore", "minecraft:deepslate_gold_ore"],
  redstone: ["minecraft:redstone_ore", "minecraft:deepslate_redstone_ore", "minecraft:lit_redstone_ore", "minecraft:lit_deepslate_redstone_ore"],
  lapis: ["minecraft:lapis_ore", "minecraft:deepslate_lapis_ore"],
  diamond: ["minecraft:diamond_ore", "minecraft:deepslate_diamond_ore"],
  emerald: ["minecraft:emerald_ore", "minecraft:deepslate_emerald_ore"],
  water: ["minecraft:water"],
  lava: ["minecraft:lava"],
};
const LOOKUP = {};
for (const [k, ids] of Object.entries(ORES)) for (const id of ids) LOOKUP[id] = k;

export const SURVEY_RADIUS = 14;
export const SURVEY_COST = 300;

function direction(dx, dy, dz) {
  const parts = [];
  if (dy > 2) parts.push("above");
  if (dy < -2) parts.push("below");
  if (Math.abs(dz) > 2) parts.push(dz < 0 ? "north" : "south");
  if (Math.abs(dx) > 2) parts.push(dx < 0 ? "west" : "east");
  return parts.length ? parts.join("-") : "right here";
}

/**
 * Scan a cube around `center` without freezing the game: the work is split
 * across ticks with system.runJob. Calls `done(report)` at the end.
 */
export function runSurvey(dimension, center, done) {
  const r = hasTech("geology") ? 22 : SURVEY_RADIUS;
  const counts = {};
  const nearest = {};
  function* job() {
    let n = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          let id;
          try {
            id = dimension.getBlock({ x: center.x + dx, y: center.y + dy, z: center.z + dz })?.typeId;
          } catch {
            id = undefined;
          }
          const k = id && LOOKUP[id];
          if (k) {
            counts[k] = (counts[k] ?? 0) + 1;
            const d = Math.hypot(dx, dy, dz);
            if (!nearest[k] || d < nearest[k].d) nearest[k] = { d, dx, dy, dz };
          }
          if (++n % 400 === 0) yield;
        }
      }
    }
    done({ counts, nearest, radius: r });
  }
  system.runJob(job());
}

export function surveyText(report) {
  const lines = [`§7Scan radius: §f${report.radius} blocks`, ""];
  const order = ["diamond", "emerald", "gold", "lapis", "redstone", "iron", "copper", "coal", "water", "lava"];
  let any = false;
  for (const k of order) {
    const c = report.counts[k];
    if (!c) continue;
    any = true;
    const n = report.nearest[k];
    const unit = k === "water" || k === "lava" ? "blocks" : "ore blocks";
    lines.push(`§f${k.toUpperCase()} §7${c} ${unit} §8- nearest ${Math.round(n.d)} m ${direction(n.dx, n.dy, n.dz)}`);
  }
  if (!any) lines.push("§8Nothing of value detected. Try another depth.");
  return lines.join("\n");
}
