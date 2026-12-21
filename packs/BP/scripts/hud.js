// Survival HUD. Three modes, chosen in the terminal settings:
//  advanced — graphical panel (RP ui/hud_screen.json) fed by a "bz:" title
//  classic  — text on the action bar (works with any resource pack)
//  off      — nothing
import { system } from "@minecraft/server";
import { RADIATION, STATS, TEMPERATURE } from "./config.js";
import { nutritionScore } from "./nutrition.js";
import { gridNear } from "./power/grid.js";
import { getFlag, setFlag } from "./state.js";

export const HUD_MODES = ["advanced", "classic", "off"];

export function hudMode(player) {
  const m = getFlag(player, "hudmode");
  if (HUD_MODES.includes(m)) return m;
  return getFlag(player, "hud", true) === false ? "off" : "advanced"; // v0.1/0.2 setting
}

export function setHudMode(player, mode) {
  setFlag(player, "hudmode", mode);
  if (mode !== "advanced") player.onScreenDisplay.setTitle(" ", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
}

// ------------------------------------------------- title lock & warnings
const memo = new Map();

function mem(player) {
  let m = memo.get(player.id);
  if (!m) {
    m = { lockUntil: 0, warning: "", warningUntil: 0 };
    memo.set(player.id, m);
  }
  return m;
}

export function forgetHud(playerId) {
  memo.delete(playerId);
}

/** Stop the HUD from using the title for a while (story titles). */
export function lockTitle(player, seconds) {
  mem(player).lockUntil = system.currentTick + seconds * 20;
}

/** Big on-screen warning that works with every HUD mode. */
export function showWarning(player, title, detail) {
  if (hudMode(player) === "advanced") {
    const m = mem(player);
    m.warning = title;
    m.warningUntil = system.currentTick + 60;
    if (detail) player.onScreenDisplay.setActionBar(detail);
  } else {
    player.onScreenDisplay.setTitle(title, {
      subtitle: detail,
      fadeInDuration: 5,
      stayDuration: 40,
      fadeOutDuration: 15,
    });
  }
}

// --------------------------------------------------------------- shared
export function radStage(dose) {
  let stage = 0;
  for (const t of RADIATION.stages) if (dose >= t) stage++;
  return stage;
}

export function radLabel(dose) {
  return ["Clean", "Exposed", "Sick", "Severe", "Lethal"][radStage(dose)];
}

function tempState(t) {
  if (t <= TEMPERATURE.hypoDanger) return 0;
  if (t <= TEMPERATURE.hypo) return 1;
  if (t >= TEMPERATURE.hyperDanger) return 4;
  if (t >= TEMPERATURE.hyper) return 3;
  return 2;
}

const LEVELS = "0123456789a";
const level = (v, max) => LEVELS[Math.max(0, Math.min(10, Math.round((v / max) * 10)))];

function hazardParts(env, gear) {
  const parts = [];
  if (env.restricted) parts.push(`§4RESTRICTED: ${env.restricted}`);
  if (env.air === "polluted") parts.push("§e! POLLUTED AIR");
  if (env.air === "toxic") parts.push("§c!! TOXIC AIR");
  if (env.exposure > 0.2) parts.push(`${env.zone.color}${env.zone.name}`);
  if (env.storm && env.exposure > 0.2) parts.push("§5TOXIC STORM");
  if (gear.mask) {
    const pct = Math.round((Math.max(0, gear.maskFilter - 1) / gear.maskMax) * 100);
    parts.push(`§7Filter ${pct > 15 ? "§f" : "§c"}${pct}%`);
  }
  if (gear.tank > 0) parts.push(`§7Tank §f${Math.max(0, gear.tank - 1)}`);
  return parts;
}

// ------------------------------------------------------------- advanced
function drawAdvanced(player, s, env, gear, hasGeiger) {
  const m = mem(player);
  const now = system.currentTick;

  const grid = gridNear(player.dimension.id, player.location);
  const energy = grid ? level(grid.energy, Math.max(1, grid.capacity)) : "-";
  const radText = hasGeiger ? String(Math.min(9999, Math.floor(s.rad))).padStart(4, " ") : " ???";
  const tempText = `${s.temp.toFixed(1)}C`.padStart(5, " ").slice(-5);

  const data =
    "bz:" +
    level(s.o2, STATS.o2.max) +
    level(s.thirst, STATS.thirst.max) +
    level(nutritionScore(s), 100) +
    (hasGeiger ? String(radStage(s.rad)) : "q") +
    String(tempState(s.temp)) +
    energy +
    env.air[0] +
    radText +
    tempText;

  if (now >= m.lockUntil) {
    const opts = { fadeInDuration: 0, stayDuration: 60, fadeOutDuration: 0 };
    if (m.warning && now < m.warningUntil) opts.subtitle = m.warning;
    player.onScreenDisplay.setTitle(data, opts);
  }

  // Details that do not fit the panel go to the action bar, only when relevant.
  const parts = hazardParts(env, gear);
  if (grid && grid.unpowered) parts.push("§c! LOW POWER");
  if (parts.length) player.onScreenDisplay.setActionBar(parts.join(" §8- "));
}

// -------------------------------------------------------------- classic
function bar(value, max, segments, color) {
  const filled = Math.round((Math.max(0, value) / max) * segments);
  return `${color}${"|".repeat(filled)}§8${"|".repeat(segments - filled)}`;
}

const o2Color = (v) => (v > 50 ? "§b" : v > 25 ? "§e" : "§c");
const thirstColor = (v) => (v > 40 ? "§9" : v > 20 ? "§e" : "§c");
const radColor = (dose) => ["§a", "§e", "§6", "§c", "§4"][radStage(dose)];
const tempColor = (t) => ["§4", "§3", "§a", "§6", "§4"][tempState(t)];

function drawClassic(player, s, env, gear, hasGeiger, effectiveRate) {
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
  parts.push(...hazardParts(env, gear));
  player.onScreenDisplay.setActionBar(parts.length ? `${line1}\n${parts.join(" §8- ")}` : line1);
}

/**
 * @param {import("@minecraft/server").Player} player
 * @param {any} s survival state
 * @param {any} env sampled environment
 * @param {any} gear worn gear
 */
export function drawHud(player, s, env, gear, hasGeiger, effectiveRate) {
  const mode = hudMode(player);
  if (mode === "advanced") drawAdvanced(player, s, env, gear, hasGeiger);
  else if (mode === "classic") drawClassic(player, s, env, gear, hasGeiger, effectiveRate);
}
