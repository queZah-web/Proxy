// SURVIVAL SYSTEM — the terminal screen opened with the PDA item.
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS, STATS, TEMPERATURE } from "./config.js";
import { bunkerOf, shelterNumber } from "./bunker.js";
import { sampleEnvironment } from "./environment.js";
import { hasItem, readGear } from "./equipment.js";
import { radLabel, radStage } from "./hud.js";
import { nutritionScore } from "./nutrition.js";
import { gridsNear } from "./power/grid.js";
import { MACHINES } from "./power/machines.js";
import { getFlag, getState, setFlag } from "./state.js";

const pct = (v, max) => `${Math.round((Math.max(0, v) / max) * 100)}%`;

function tempLabel(t) {
  if (t >= TEMPERATURE.hyperDanger) return "§4HEAT STROKE";
  if (t >= TEMPERATURE.hyper) return "§6Overheating";
  if (t <= TEMPERATURE.hypoDanger) return "§4FREEZING";
  if (t <= TEMPERATURE.hypo) return "§3Hypothermia";
  return "§aNormal";
}

const AIR_LABEL = { safe: "§aBreathable", polluted: "§ePolluted", toxic: "§cTOXIC" };

function statusBody(player) {
  const s = getState(player);
  const env = sampleEnvironment(player);
  const geiger = hasItem(player, ITEMS.geiger);
  const hp = player.getComponent("minecraft:health");
  const b = bunkerOf(player);

  const radLine = geiger
    ? `§e${Math.floor(s.rad)} / ${STATS.rad.max} §7(${radLabel(s.rad)})`
    : `§8No dosimeter. §7Symptoms: ${["none", "nausea", "weakness", "severe", "critical"][radStage(s.rad)]}`;

  const lines = [
    "§l§aVITALS§r",
    `§7Health: §f${Math.ceil(hp?.currentValue ?? 0)} / ${hp?.effectiveMax ?? 20}`,
    `§7Oxygen: §b${pct(s.o2, STATS.o2.max)}`,
    `§7Radiation: ${radLine}`,
    `§7Hydration: §9${pct(s.thirst, STATS.thirst.max)}`,
    `§7Body temp: §f${s.temp.toFixed(1)}C ${tempLabel(s.temp)}`,
    `§7Nutrition: §2${Math.round(nutritionScore(s))}% §8(P ${Math.round(s.protein)} / C ${Math.round(s.carbs)} / V ${Math.round(s.vitamins)})`,
    "",
    "§l§aENVIRONMENT§r",
    `§7Altitude: §fY ${env.y} ${env.exposure > 0.2 ? "§c(exposed to sky)" : "§a(shielded)"}`,
    `§7Air: ${AIR_LABEL[env.air]}${env.scrubbed ? " §8(scrubbed)" : ""}`,
    `§7Ambient: §f${env.ambient.toFixed(0)}C`,
    `§7Radiation field: ${geiger ? `§e${env.radRate.toFixed(2)} rad/s` : "§8unknown"}`,
    `§7Sector: ${env.zone.color}${env.zone.name}`,
    `§7Surface weather: ${env.storm ? "§5Toxic storm" : "§7Calm"}`,
  ];
  if (b) {
    const p = player.location;
    const dist = Math.round(Math.hypot(p.x - b.x, p.z - b.z));
    lines.push("", "§l§aSHELTER§r", `§7Shelter #${shelterNumber(b)} §8at §f${b.x}, ${b.y}, ${b.z} §8(${dist} m)`);
  }
  return lines.join("\n");
}

function equipmentBody(player) {
  const g = readGear(player);
  const tank = g.tank > 0 ? `§b${Math.max(0, g.tank - 1)} / 599` : "§8none (hold in off-hand)";
  return [
    "§l§aPROTECTIVE GEAR§r",
    `§7Gas mask: ${g.mask ? `§fworn §7- filter ${pct(g.maskFilter - 1, 899)}` : "§8none"}`,
    `§7Oxygen tank: ${tank}`,
    `§7Hazmat pieces: §f${g.suitPieces} / 3`,
    `§7Radiation shielding: §e${Math.round(g.protection * 100)}%`,
    `§7Thermal insulation: §e${Math.round((g.suitPieces / 3) * TEMPERATURE.hazmatInsulation * 100)}%`,
    "",
    "§8Gas mask: filters polluted air (filter wears out).",
    "§8Oxygen tank: off-hand, feeds you in toxic air.",
    "§8  Refill: use it in clean air (hand pump).",
    "§8Hazmat suit: blocks radiation, wears down in the field.",
  ].join("\n");
}

const GUIDE = [
  "§l§aWHAT HAPPENED§r",
  "§7Years ago the bombs fell. The sky turned to poison,",
  "§7the days burn and the nights freeze. Whoever survived",
  "§7went underground. You are one of them.",
  "",
  "§l§aTHE SURFACE§r",
  "§7- §fSky exposure§7 = radiation. The more open sky, the worse.",
  "§7- §fAltitude§7 above Y 40 is irradiated even under cover.",
  "§7- §fSectors§7: Ash Plains < Fallout < Hot Zone < Ground Zero.",
  "§7- §fToxic storms§7 (rain) double radiation and poison the air.",
  "§7- §fDay§7 is scorching, §fnight§7 is freezing.",
  "",
  "§l§aSTAYING ALIVE§r",
  "§7- Water from the ground is contaminated: boil it",
  "§7  (furnace, smoker or campfire) before drinking.",
  "§7- Radiation does not go away by itself above 150.",
  "§7  Take §fAnti-Rad Pills§7.",
  "§7- Deep rock is warm, lava and fire are hot.",
  "§7- Without a §fGeiger Counter§7 you cannot read radiation.",
  "",
  "§l§aNUTRITION§r",
  "§7Three groups: §fProtein§7, §fCarbs§7, §fVitamins§7.",
  "§7Low protein = weakness, low carbs = slowness,",
  "§7low vitamins = mining fatigue. Keep all three",
  "§7above 60% for slow regeneration.",
  "",
  "§l§aENGINEERING§r",
  "§7Machines link without cables when they are within",
  "§78 blocks of each other (Pylons: 24). Generators feed",
  "§7the grid, Battery Banks store energy, machines draw it.",
  "§7When energy is short, life support runs first:",
  "§7Air Scrubber > Oxygen > Shower > Heater > Water > Lamps.",
  "§7Use a machine to interact, §fsneak + use§7 for its menu.",
].join("\n");

const CRAFTING = [
  "§l§aFIELD MANUAL - RECIPES§r",
  "§fActivated Carbon§7: smelt Charcoal",
  "§fPurified Water§7: cook Contaminated Water",
  "§fEmpty Flask§7 x2: 3 Glass + Iron Nugget",
  "§fMask Filter§7: 4 Iron Nugget + Activated Carbon",
  "§fGas Mask§7: 3 Iron + 2 Glass Pane + Filter + 2 String",
  "§fHazmat Fabric§7 x2: 3 String + Activated Carbon + Copper",
  "§fHazmat Suit / Trousers / Boots§7: Hazmat Fabric (armor shapes)",
  "§fGeiger Counter§7: Copper, Glass Pane, Redstone, Iron",
  "§fOxygen Tank§7: 7 Iron + Iron Nugget",
  "§fAnti-Rad Pills§7 x2: 2 Activated Carbon + Bone Meal + Red Mushroom",
  "§fEmergency Light§7 x2: 6 Iron Nugget + 2 Glass Pane + Torch",
  "§fTerminal§7: 7 Copper + Glass Pane + Redstone",
  "",
  "§l§aFOOD§r",
  "§fFungal Ration§7 x2: 2 Brown + 1 Red Mushroom + Bowl",
  "§fNutrient Paste§7: Bowl + Glow Berries + Brown Mushroom + Bone Meal",
  "",
  "§l§aENGINEERING - PARTS§r",
  "§fCopper Coil§7 x2: 8 Copper around 1 Iron",
  "§fCircuit Board§7 x2: Redstone, Gold Nugget, Copper",
  "§fMachine Frame§7 x2: 4 Iron + 4 Copper + Redstone",
  "",
  "§l§aENGINEERING - POWER§r",
  "§fHand Crank Generator§7: Lever + 2 Coil + Frame",
  "§fCombustion Generator§7: 2 Coil + Frame + Furnace + 2 Iron",
  "§fSolar Panel§7: 3 Glass + 2 Lapis + Circuit + Frame + 2 Iron",
  "§fBattery Bank§7: 4 Copper + 2 Circuit + 2 Redstone + Frame",
  "§fPower Pylon§7: Coil + 4 Iron",
  "",
  "§l§aENGINEERING - MACHINES§r",
  "§fWater Purifier§7: Bucket + 2 Glass + Frame + Circuit + 4 Iron",
  "§fOxygen Generator§7: Tank + 2 Coil + Frame + Circuit + 4 Iron",
  "§fAir Scrubber§7: 3 Filters + 2 Coil + Frame + Circuit + 2 Iron",
  "§fDecon Shower§7: Bucket + 2 Iron Bars + Frame + Circuit + 4 Iron",
  "§fElectric Heater§7: 3 Coil + Frame + Circuit + 4 Iron",
  "§fGrow Lamp§7: Emergency Light + 2 Glass Pane + Circuit + 2 Iron",
].join("\n");

function powerBody(player) {
  const grids = gridsNear(player.dimension.id, player.location);
  if (!grids.length) return "§7No power grid within 64 blocks.\n\n§8Build a generator and machines near each other:\n§8nodes link automatically within 8 blocks,\n§8Power Pylons link up to 24 blocks.";
  const lines = [];
  grids.forEach((g, i) => {
    const pct = g.capacity > 0 ? Math.round((g.energy / g.capacity) * 100) : 0;
    const counts = {};
    for (const m of g.nodes) counts[MACHINES[m.type].name] = (counts[MACHINES[m.type].name] ?? 0) + 1;
    lines.push(
      `§l§aGRID ${i + 1}§r §7(${g.nodes.length} nodes)`,
      `§7Stored: §e${g.energy} / ${g.capacity} E §7(${pct}%)`,
      `§7Production: §a+${g.production} E/s §7| Demand: §c-${g.demand} E/s`,
      ...(g.unpowered ? [`§c${g.unpowered} machine(s) without power!`] : []),
      ...Object.entries(counts).map(([n, c]) => `§8- ${c}x ${n}`),
      "",
    );
  });
  return lines.join("\n");
}

function page(player, title, body) {
  new ActionFormData()
    .title(title)
    .body(body)
    .button("§l< Back")
    .show(player)
    .then((r) => {
      if (!r.canceled) openTerminal(player);
    });
}

export function openTerminal(player) {
  const hudOn = getFlag(player, "hud", true) !== false;
  new ActionFormData()
    .title("§l§2SURVIVAL SYSTEM")
    .body(statusBody(player))
    .button("§lEquipment")
    .button("§lPower Grid")
    .button("§lField Guide")
    .button("§lField Manual")
    .button(`§lHUD: ${hudOn ? "§2ON" : "§4OFF"}`)
    .button("§lClose")
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      switch (r.selection) {
        case 0:
          page(player, "§l§2EQUIPMENT", equipmentBody(player));
          break;
        case 1:
          page(player, "§l§2POWER GRID", powerBody(player));
          break;
        case 2:
          page(player, "§l§2FIELD GUIDE", GUIDE);
          break;
        case 3:
          page(player, "§l§2FIELD MANUAL", CRAFTING);
          break;
        case 4:
          setFlag(player, "hud", !hudOn);
          openTerminal(player);
          break;
      }
    })
    .catch(() => {});
}
