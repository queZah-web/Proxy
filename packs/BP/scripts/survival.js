// One survival step per second for each player: oxygen, radiation,
// thirst and body temperature, plus the warnings and effects they cause.
import { EquipmentSlot, system } from "@minecraft/server";
import { ITEMS, NUTRITION, OXYGEN, RADIATION, STATS, TEMPERATURE, THIRST } from "./config.js";
import { decay as decayNutrition, weakestGroup } from "./nutrition.js";
import { sampleEnvironment } from "./environment.js";
import { charge, countItem, hasItem, readGear, wear } from "./equipment.js";
import { drawHud, radStage, showWarning } from "./hud.js";
import { clamp, getState, saveState } from "./state.js";
import { hasTech } from "./research.js";

/** Per-player memory that does not need to persist. */
const memory = new Map();

function mem(player) {
  let m = memory.get(player.id);
  if (!m) {
    m = { fog: "", lastAir: "safe", lastRestricted: "", warnedRad: false, warnedFood: false, seconds: 0 };
    memory.set(player.id, m);
  }
  return m;
}

export function forgetMemory(playerId) {
  memory.delete(playerId);
}

function effect(player, id, seconds, amplifier = 0) {
  try {
    player.addEffect(id, seconds * 20, { amplifier, showParticles: false });
  } catch {
    // effect not available: ignore
  }
}

function hurt(player, amount, cause) {
  try {
    player.applyDamage(amount, { cause });
  } catch {
    player.applyDamage(amount);
  }
}

function cmd(player, command) {
  try {
    player.runCommand(command);
  } catch {
    // command failed (e.g. fog id missing); never break the loop
  }
}

// ---------------------------------------------------------------- fog
function setFog(player, m, wanted) {
  if (m.fog === wanted) return;
  if (m.fog) cmd(player, "fog @s remove bz_env");
  if (wanted) cmd(player, `fog @s push ${wanted} bz_env`);
  m.fog = wanted;
}

export function clearFog(player) {
  cmd(player, "fog @s remove bz_env");
  const m = memory.get(player.id);
  if (m) m.fog = "";
}

// ---------------------------------------------------------- warnings
function warn(player, title, subtitle) {
  showWarning(player, title, subtitle);
}

function geigerClicks(player, rate) {
  if (rate <= 0.02) return;
  const clicks = Math.min(10, Math.max(1, Math.round(rate * 2.5)));
  for (let i = 0; i < clicks; i++) {
    const delay = Math.floor(Math.random() * 20);
    system.runTimeout(() => {
      try {
        player.playSound("random.click", { pitch: 1.6 + Math.random() * 0.6, volume: 0.6 });
      } catch {
        // player left
      }
    }, delay);
  }
}

// ---------------------------------------------------------------- main
export function survivalStep(player) {
  const s = getState(player);
  const m = mem(player);
  m.seconds++;
  const env = sampleEnvironment(player);
  const gear = readGear(player);
  const hasGeiger = hasItem(player, ITEMS.geiger);

  // Creative / spectator players see the HUD but take no harm.
  const gm = player.getGameMode?.();
  const immune = gm === "Creative" || gm === "Spectator" || gm === "creative" || gm === "spectator";

  // ------------------------------------------------------------ oxygen
  let o2Delta = OXYGEN.regenSafe;
  const filterOk = gear.mask && charge(gear.maskFilter) > 0;
  const tankOk = charge(gear.tank) > 0;
  if (env.air === "polluted") {
    if (filterOk) {
      o2Delta = 0.5;
      if (!hasTech("filters") || Math.random() < 0.5) wear(player, EquipmentSlot.Head, 1);
    } else if (tankOk) {
      o2Delta = 1;
      if (!hasTech("filters") || Math.random() < 0.5) wear(player, EquipmentSlot.Offhand, 1);
    } else {
      o2Delta = -OXYGEN.drainPolluted * Math.max(0.4, env.exposure);
    }
  } else if (env.air === "toxic") {
    let drain = OXYGEN.drainToxic;
    if (filterOk) {
      drain *= OXYGEN.maskToxicFactor * (gear.military ? 0.5 : 1);
      wear(player, EquipmentSlot.Head, hasTech("filters") ? 1 : 2);
    }
    if (tankOk) {
      drain = 0;
      if (!hasTech("filters") || Math.random() < 0.5) wear(player, EquipmentSlot.Offhand, 1);
    }
    o2Delta = -drain;
  }
  if (!immune) s.o2 = clamp(s.o2 + o2Delta, 0, STATS.o2.max);
  else s.o2 = STATS.o2.max;

  // --------------------------------------------------------- radiation
  // Uranium in the backpack irradiates you from the inside: no suit helps.
  const carried = countItem(player, ITEMS.uraniumChunk);
  const innerRate = Math.min(1.5, carried * RADIATION.uraniumCarried);
  const protection = gear.suitPieces > 0 && hasTech("suit") ? Math.min(0.95, gear.protection + 0.1) : gear.protection;
  const effectiveRate = env.radRate * (1 - protection) + innerRate;
  if (!immune) {
    s.rad += effectiveRate;
    if (env.radRate > 0.3 && gear.suitPieces > 0 && (!hasTech("suit") || Math.random() < 0.5)) {
      const amount = env.radRate > 3 ? 2 : 1;
      wear(player, EquipmentSlot.Chest, amount, false);
      wear(player, EquipmentSlot.Legs, amount, false);
      wear(player, EquipmentSlot.Feet, amount, false);
    }
    if (env.radRate === 0 && env.air === "safe" && s.rad > RADIATION.decayFloor) {
      s.rad = Math.max(RADIATION.decayFloor, s.rad - RADIATION.undergroundDecay);
    }
    s.rad = clamp(s.rad, 0, STATS.rad.max);
  }

  // ------------------------------------------------------------ thirst
  // Temperature first affects how fast you dehydrate.
  let drain = THIRST.baseDrain;
  if (player.isSprinting) drain *= THIRST.sprintFactor;
  if (s.temp >= TEMPERATURE.hyper) drain *= THIRST.heatFactor;
  if (!immune) s.thirst = clamp(s.thirst - drain, 0, STATS.thirst.max);

  // --------------------------------------------------------- nutrition
  if (!immune) decayNutrition(s, player.isSprinting);

  // ------------------------------------------------------- temperature
  let stress = env.ambient - TEMPERATURE.comfort;
  stress *= 1 - (gear.suitPieces / 3) * TEMPERATURE.hazmatInsulation;
  const target = STATS.temp.normal + stress * TEMPERATURE.stressScale;
  if (!immune) s.temp = clamp(s.temp + (target - s.temp) * TEMPERATURE.bodyRate, 28, 45);
  else s.temp = STATS.temp.normal;

  // ----------------------------------------------- consequences / effects
  if (!immune) applyConsequences(player, s, m);

  // ----------------------------------------------------- feedback & UI
  feedback(player, s, m, env, gear, effectiveRate, hasGeiger);
  drawHud(player, s, env, gear, hasGeiger, effectiveRate);

  if (m.seconds % 5 === 0) saveState(player);
}

function applyConsequences(player, s, m) {
  // Oxygen
  if (s.o2 <= 0) {
    hurt(player, OXYGEN.damageWhenEmpty, "suffocation");
    effect(player, "slowness", 3, 1);
  } else if (s.o2 < 25) {
    effect(player, "slowness", 3, 0);
  }

  // Radiation stages
  const stage = radStage(s.rad);
  if (stage >= 1 && m.seconds % 12 === 0) effect(player, "hunger", 5, 0);
  if (stage >= 2) {
    effect(player, "weakness", 3, 0);
    if (Math.random() < 0.04) effect(player, "nausea", 7, 0);
  }
  if (stage >= 3) {
    effect(player, "mining_fatigue", 3, 0);
    if (m.seconds % 6 === 0) hurt(player, 1, "magic");
    if (Math.random() < 0.05) cmd(player, "camerashake add @s 0.15 1.5 positional");
  }
  if (stage >= 4) {
    effect(player, "wither", 3, 0);
    effect(player, "weakness", 3, 1);
  }
  if (s.rad >= STATS.rad.max) {
    player.sendMessage("§4Your body could not take any more radiation.");
    player.kill();
    return;
  }

  // Thirst
  if (s.thirst <= 0) {
    if (m.seconds % THIRST.damageEvery === 0) hurt(player, 1, "starve");
    effect(player, "slowness", 3, 0);
  } else if (s.thirst < 20) {
    if (m.seconds % 20 === 0) effect(player, "slowness", 6, 0);
  }

  // Nutrition deficiencies
  if (s.protein < NUTRITION.low) effect(player, "weakness", 3, 0);
  if (s.carbs < NUTRITION.low) effect(player, "slowness", 3, 0);
  if (s.vitamins < NUTRITION.low) effect(player, "mining_fatigue", 3, 0);
  if (s.protein < 5 && s.carbs < 5 && s.vitamins < 5 && m.seconds % 10 === 0) hurt(player, 1, "starve");
  if (s.protein > NUTRITION.wellFed && s.carbs > NUTRITION.wellFed && s.vitamins > NUTRITION.wellFed && m.seconds % 30 === 0) {
    effect(player, "regeneration", 3, 0);
  }
  const weakest = weakestGroup(s);
  if (s[weakest] < NUTRITION.low && !m.warnedFood) {
    m.warnedFood = true;
    const hint = { protein: "meat, fish or Fungal Rations", carbs: "bread or potatoes", vitamins: "vegetables, berries or Nutrient Paste" }[weakest];
    player.sendMessage(`§eYour body lacks ${weakest}. §7Eat ${hint}.`);
  } else if (s[weakest] >= NUTRITION.low + 10) {
    m.warnedFood = false;
  }

  // Temperature
  if (s.temp >= TEMPERATURE.hyperDanger) {
    if (m.seconds % 3 === 0) hurt(player, 1, "fire");
    effect(player, "nausea", 4, 0);
    effect(player, "slowness", 3, 0);
  } else if (s.temp >= TEMPERATURE.hyper) {
    effect(player, "slowness", 3, 0);
  }
  if (s.temp <= TEMPERATURE.hypoDanger) {
    if (m.seconds % 3 === 0) hurt(player, 1, "freezing");
    effect(player, "slowness", 3, 1);
    effect(player, "mining_fatigue", 3, 1);
  } else if (s.temp <= TEMPERATURE.hypo) {
    effect(player, "slowness", 3, 0);
    effect(player, "mining_fatigue", 3, 0);
  }
}

function feedback(player, s, m, env, gear, effectiveRate, hasGeiger) {
  // Fog grows with the hazard.
  let fog = "";
  if (env.exposure > 0.2 && env.air !== "safe") {
    fog = env.storm || env.air === "toxic" ? "belowzero:storm_fog" : "belowzero:toxic_fog";
  }
  setFog(player, m, fog);

  // Entering a restricted zone.
  if (env.restricted !== m.lastRestricted) {
    if (env.restricted) warn(player, `§4RESTRICTED: ${env.restricted}`, "§7Extreme contamination - full hazmat protection required");
    m.lastRestricted = env.restricted;
  }

  // Entering dangerous air: a clear, one-off warning.
  if (env.air !== m.lastAir) {
    if (env.air === "toxic") warn(player, "§c!! TOXIC AIR !!", "§7Oxygen draining fast - get underground or wear a tank");
    else if (env.air === "polluted" && m.lastAir === "safe")
      warn(player, "§e! POLLUTED AIR", gear.mask ? "§7Gas mask filtering..." : "§7You need a gas mask");
    else if (env.air === "safe" && m.lastAir !== "safe") player.onScreenDisplay.setActionBar("§aBreathable air");
    m.lastAir = env.air;
  }

  // Alarm beeps while unprotected in a hazard.
  const danger = effectiveRate > 0.5 || (env.air !== "safe" && s.o2 < 60) || s.o2 < 25;
  if (danger && m.seconds % 2 === 0) {
    player.playSound("note.bass", { pitch: 0.7, volume: 0.8 });
  }

  // Geiger counter clicks whenever it is carried.
  if (hasGeiger) geigerClicks(player, env.radRate);

  // First time radiation sickness kicks in, tell the player what is going on.
  if (radStage(s.rad) >= 1 && !m.warnedRad) {
    m.warnedRad = true;
    player.sendMessage("§eYou feel nauseous... radiation is building up in your body. §7(Anti-Rad Pills reduce it)");
  } else if (radStage(s.rad) === 0) {
    m.warnedRad = false;
  }
}
