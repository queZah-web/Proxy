// Survival HUD drawn on the action bar.
import { RADIATION, STATS, TEMPERATURE } from "./config.js";
import { nutritionScore } from "./nutrition.js";
import { gridNear } from "./power/grid.js";
import { getFlag } from "./state.js";

function bar(value, max, segments, color) {
  const filled = Math.round((Math.max(0, value) / max) * segments);
  return `${color}${"|".repeat(filled)}§8${"|".repeat(segments - filled)}`;
}

function o2Color(v) {
  return v > 50 ? "§b" : v > 25 ? "§e" : "§c";
}

function thirstColor(v) {
  return v > 40 ? "§9" : v > 20 ? "§e" : "§c";
}

export function radStage(dose) {
  let stage = 0;
  for (const t of RADIATION.stages) if (dose >= t) stage++;
  return stage;
}

export function radLabel(dose) {
  return ["Clean", "Exposed", "Sick", "Severe", "Lethal"][radStage(dose)];
}

function radColor(dose) {
  return ["§a", "§e", "§6", "§c", "§4"][radStage(dose)];
}

function tempColor(t) {
  if (t >= TEMPERATURE.hyperDanger || t <= TEMPERATURE.hypoDanger) return "§4";
  if (t >= TEMPERATURE.hyper) return "§6";
  if (t <= TEMPERATURE.hypo) return "§3";
  return "§a";
}

const AIR_TEXT = {
  safe: "",
  polluted: "§e! POLLUTED AIR",
  toxic: "§c!! TOXIC AIR",
};

/**
 * @param {import("@minecraft/server").Player} player
 * @param {{o2:number, rad:number, thirst:number, temp:number}} s
 * @param {ReturnType<import("./environment.js").sampleEnvironment>} env
 * @param {ReturnType<import("./equipment.js").readGear>} gear
 * @param {boolean} hasGeiger
 */
export function drawHud(player, s, env, gear, hasGeiger, effectiveRate) {
  if (getFlag(player, "hud", true) === false) return;

  // Without a geiger counter you only feel the radiation, you cannot read it.
  const rad = hasGeiger
    ? `${radColor(s.rad)}RAD §f${Math.floor(s.rad)}${effectiveRate > 0.01 ? ` §7+${effectiveRate.toFixed(1)}/s` : ""}`
    : `${radColor(s.rad)}RAD §8???`;

  const food = nutritionScore(s);
  const line1 = [
    `§bO2 ${bar(s.o2, STATS.o2.max, 8, o2Color(s.o2))}`,
    rad,
    `§9H2O ${bar(s.thirst, STATS.thirst.max, 8, thirstColor(s.thirst))}`,
    `§2FOOD ${bar(food, 100, 8, food > 40 ? "§2" : food > 20 ? "§e" : "§c")}`,
    `§6TEMP ${tempColor(s.temp)}${s.temp.toFixed(1)}C`,
  ].join(" §8| ");

  const parts = [];
  const grid = gridNear(player.dimension.id, player.location);
  if (grid) {
    const pct = grid.capacity > 0 ? Math.round((grid.energy / grid.capacity) * 100) : 0;
    const net = grid.production - grid.demand;
    parts.push(`§eENERGY §f${pct}% ${net >= 0 ? "§a+" : "§c"}${net.toFixed(0)}E/s${grid.unpowered ? " §c!LOW POWER" : ""}`);
  }
  if (env.air !== "safe") parts.push(AIR_TEXT[env.air]);
  if (env.exposure > 0.2) parts.push(`${env.zone.color}${env.zone.name}`);
  if (env.storm && env.exposure > 0.2) parts.push("§5TOXIC STORM");
  if (gear.mask) {
    const pct = Math.round((Math.max(0, gear.maskFilter - 1) / 899) * 100);
    parts.push(`§7Filter ${pct > 15 ? "§f" : "§c"}${pct}%`);
  }
  if (gear.tank > 0) parts.push(`§7Tank §f${Math.max(0, gear.tank - 1)}`);

  const text = parts.length ? `${line1}\n${parts.join(" §8- ")}` : line1;
  player.onScreenDisplay.setActionBar(text);
}
