// Reads the world around a player and turns it into hazards:
// radiation rate, air quality and ambient temperature.
import { world } from "@minecraft/server";
import { OXYGEN, RADIATION, TEMPERATURE } from "./config.js";
import { isStorm, sunHeight } from "./weather.js";
import { machineEffectsAt } from "./power/grid.js";
import { falloutMultiplier, leakNear, surgeActive } from "./events.js";
import { inRoverCabin } from "./rover.js";

export { initWeatherTracking, isStorm } from "./weather.js";

// --------------------------------------------------------------- zones
// The surface is split into 192x192 regions. Each has a contamination
// class, so two trips out of the shelter never feel the same.
const REGION = 192;

export const ZONES = [
  { id: "ash", name: "سهول الرماد", mult: 1.0, color: "§7", upTo: 0.55 },
  { id: "fallout", name: "منطقة الغبار الذري", mult: 1.8, color: "§e", upTo: 0.8 },
  { id: "hot", name: "المنطقة الساخنة", mult: 3.2, color: "§6", upTo: 0.94 },
  { id: "zero", name: "نقطة الصفر", mult: 6.0, color: "§c", upTo: 1.01 },
];

function worldSeed() {
  let s = world.getDynamicProperty("bz:seed");
  if (typeof s !== "number") {
    s = Math.floor(Math.random() * 2147483647);
    world.setDynamicProperty("bz:seed", s);
  }
  return s;
}

function hash01(x, z, seed) {
  let h = (x * 374761393 + z * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function zoneAt(x, z) {
  const v = hash01(Math.floor(x / REGION), Math.floor(z / REGION), worldSeed());
  return ZONES.find((zn) => v < zn.upTo) ?? ZONES[0];
}

// ---------------------------------------------------------- temperature
const HOT_BIOMES = ["desert", "badlands", "mesa", "savanna", "nether"];
const COLD_BIOMES = ["snow", "frozen", "ice", "cold", "grove", "peaks", "taiga"];

function biomeOffset(dimension, loc) {
  try {
    const id = dimension.getBiome(loc)?.id ?? "";
    if (HOT_BIOMES.some((b) => id.includes(b))) return { id, off: 12 };
    if (COLD_BIOMES.some((b) => id.includes(b))) return { id, off: -14 };
    if (id.includes("jungle") || id.includes("swamp")) return { id, off: 5 };
    return { id, off: 0 };
  } catch {
    return { id: "", off: 0 };
  }
}

const HEAT_BLOCKS = {
  "minecraft:lava": 1,
  "minecraft:flowing_lava": 1,
  "minecraft:fire": 0.8,
  "minecraft:soul_fire": 0.8,
  "minecraft:campfire": 0.7,
  "minecraft:soul_campfire": 0.6,
  "minecraft:magma": 0.5,
  "minecraft:lit_furnace": 0.4,
  "minecraft:lit_blast_furnace": 0.4,
  "minecraft:lit_smoker": 0.3,
};

/** Scan the blocks around the player once for heat sources and uranium. */
function scanSurroundings(dimension, loc) {
  let heat = 0;
  let uranium = 0;
  const bx = Math.floor(loc.x);
  const by = Math.floor(loc.y);
  const bz = Math.floor(loc.z);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = -1; dy <= 2; dy++) {
        try {
          const id = dimension.getBlock({ x: bx + dx, y: by + dy, z: bz + dz })?.typeId;
          if (!id) continue;
          const h = HEAT_BLOCKS[id];
          if (h && h > heat) heat = h;
          if (id === "belowzero:uranium_ore") uranium++;
        } catch {
          // unloaded neighbour
        }
      }
    }
  }
  return { heat, uranium };
}

// ------------------------------------------------------------- sampler
/**
 * @returns {{
 *  y:number, exposure:number, zone:object, storm:boolean, night:boolean,
 *  radRate:number, air:"safe"|"polluted"|"toxic", ambient:number, biome:string, heat:number, scrubbed:boolean, restricted:string, uranium:number,
 *  leak:boolean, cabin:boolean, surge:boolean
 * }}
 */
export function sampleEnvironment(player) {
  const dim = player.dimension;
  const loc = player.location;
  const head = { x: loc.x, y: loc.y + 1.6, z: loc.z };
  const y = Math.floor(loc.y);

  // Not in the overworld: the Nether/End are their own hell, keep it simple.
  const overworld = dim.id === "minecraft:overworld";

  let sky = 0;
  try {
    sky = dim.getSkyLightLevel(head);
  } catch {
    sky = 0;
  }
  const exposure = overworld ? sky / 15 : 0;
  const zone = zoneAt(loc.x, loc.z);
  const storm = overworld && isStorm();

  const sun = sunHeight();
  const night = sun < -0.05;

  // --- radiation
  let radRate = 0;
  if (overworld) {
    radRate += RADIATION.surfaceBase * Math.pow(exposure, 1.5) * zone.mult;
    if (y > RADIATION.altitudeStart) {
      radRate += (y - RADIATION.altitudeStart) * RADIATION.altitudePerBlock * zone.mult;
    }
    if (storm && exposure > 0.2) radRate *= RADIATION.stormMultiplier;
    if (exposure > 0.2) radRate *= falloutMultiplier();
  }

  // --- air
  /** @type {"safe"|"polluted"|"toxic"} */
  let air = "safe";
  if (exposure >= OXYGEN.pollutedFrom || (overworld && y > 62)) {
    air = storm || zone.mult >= 3 ? "toxic" : "polluted";
  }

  // --- ambient temperature
  const { id: biome, off } = biomeOffset(dim, loc);
  const underground = TEMPERATURE.undergroundBase + Math.max(0, -y) * TEMPERATURE.depthWarmPerBlock;
  const mid = (TEMPERATURE.surfaceDay + TEMPERATURE.surfaceNight) / 2;
  const amp = (TEMPERATURE.surfaceDay - TEMPERATURE.surfaceNight) / 2;
  let surface = mid + amp * sun + off;
  if (storm) surface -= 8;
  let ambient = underground + (surface - underground) * exposure;
  if (dim.id === "minecraft:nether") ambient = 70;
  // Restricted zones: the craters on the surface and the sculk-infested
  // deep dark, which is radioactive even far underground.
  let restricted = "";
  if (overworld && biome.includes("deep_dark")) {
    restricted = "تلوث السكالك";
    radRate += RADIATION.deepDark;
    if (air === "safe") air = "polluted";
  } else if (zone.id === "zero" && exposure > 0.2) {
    restricted = "نقطة الصفر";
  }

  // Uranium ore and RTG generators irradiate everything nearby, cover or not.
  const around = scanSurroundings(dim, loc);
  radRate += around.uranium * RADIATION.uraniumOre;

  // Powered machines nearby: air scrubbers clean the air, heaters warm.
  const fx = machineEffectsAt(dim.id, loc);
  radRate += fx.rad;
  if (fx.scrubbed && air !== "safe") air = "safe";
  // A hull breach (random event) floods the area with gas, scrubbers or not.
  const leak = leakNear(dim.id, loc);
  if (leak && air === "safe") air = "polluted";
  const heat = Math.max(around.heat, fx.heat);
  ambient += heat * TEMPERATURE.heatSourceBonus;

  // Inside a sealed, fuelled rover cabin: filtered air, shielding, climate.
  const cabin = inRoverCabin(player);
  if (cabin) {
    radRate *= 0.15;
    air = "safe";
    ambient = 22 + (ambient - 22) * 0.25;
  }

  return {
    y, exposure, zone, storm, night, radRate, air, ambient, biome, heat,
    scrubbed: fx.scrubbed, restricted, uranium: around.uranium, leak, cabin, surge: surgeActive(),
  };
}
