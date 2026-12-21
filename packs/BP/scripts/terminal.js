// SURVIVAL SYSTEM — the terminal screen opened with the PDA item.
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS, STATS, TEMPERATURE } from "./config.js";
import { bunkerOf, shelterNumber } from "./bunker.js";
import { sampleEnvironment } from "./environment.js";
import { hasItem, readGear } from "./equipment.js";
import { getLog, logEntryText, SAMPLES } from "./analysis.js";
import { archivesBody } from "./archives.js";
import { colonyOf, colonySummary } from "./colony/colony.js";
import { PROFESSIONS } from "./colony/survivors.js";
import { signalsNear } from "./structures/sites.js";
import { HUD_MODES, hudMode, radLabel, radStage, setHudMode } from "./hud.js";
import { nutritionScore } from "./nutrition.js";
import { gridsNear } from "./power/grid.js";
import { MACHINES } from "./power/machines.js";
import { getState, setFlag } from "./state.js";
import { openResearch } from "./research.js";
import { eventsEnabled } from "./events.js";

const pct = (v, max) => `${Math.round((Math.max(0, v) / max) * 100)}%`;

function tempLabel(t) {
  if (t >= TEMPERATURE.hyperDanger) return "§4HEAT STROKE";
  if (t >= TEMPERATURE.hyper) return "§6Overheating";
  if (t <= TEMPERATURE.hypoDanger) return "§4FREEZING";
  if (t <= TEMPERATURE.hypo) return "§3Hypothermia";
  return "§aNormal";
}

const AIR_LABEL = { safe: "§aBreathable", polluted: "§ePolluted", toxic: "§cTOXIC" };

function vitalsBody(player) {
  const s = getState(player);
  const geiger = hasItem(player, ITEMS.geiger);
  const hp = player.getComponent("minecraft:health");
  const radLine = geiger
    ? `§e${Math.floor(s.rad)} / ${STATS.rad.max} §7(${radLabel(s.rad)})`
    : `§8No dosimeter. §7Symptoms: ${["none", "nausea", "weakness", "severe", "critical"][radStage(s.rad)]}`;
  return [
    `§7Health: §f${Math.ceil(hp?.currentValue ?? 0)} / ${hp?.effectiveMax ?? 20}`,
    `§7Oxygen: §b${pct(s.o2, STATS.o2.max)}`,
    `§7Radiation: ${radLine}`,
    `§7Hydration: §9${pct(s.thirst, STATS.thirst.max)}`,
    `§7Body temp: §f${s.temp.toFixed(1)}C ${tempLabel(s.temp)}`,
    "",
    `§7Nutrition: §2${Math.round(nutritionScore(s))}%`,
    `§8  Protein  §f${Math.round(s.protein)}%`,
    `§8  Carbs    §f${Math.round(s.carbs)}%`,
    `§8  Vitamins §f${Math.round(s.vitamins)}%`,
  ].join("\n");
}

function environmentBody(player) {
  const env = sampleEnvironment(player);
  const geiger = hasItem(player, ITEMS.geiger);
  const b = bunkerOf(player);
  const lines = [
    `§7Altitude: §fY ${env.y} ${env.exposure > 0.2 ? "§c(exposed to sky)" : "§a(shielded)"}`,
    `§7Air: ${AIR_LABEL[env.air]}${env.scrubbed ? " §8(scrubbed)" : ""}`,
    `§7Ambient: §f${env.ambient.toFixed(0)}C`,
    `§7Radiation field: ${geiger ? `§e${env.radRate.toFixed(2)} rad/s` : "§8unknown (no Geiger Counter)"}`,
    `§7Sector: ${env.zone.color}${env.zone.name}`,
    `§7Surface weather: ${env.storm ? "§5Toxic storm" : "§7Calm"}`,
  ];
  if (env.restricted) lines.push(`§4RESTRICTED ZONE: ${env.restricted}`);
  if (env.uranium) lines.push(`§a${env.uranium} uranium deposit(s) within 2 blocks`);
  if (b) {
    const p = player.location;
    const dist = Math.round(Math.hypot(p.x - b.x, p.z - b.z));
    lines.push("", `§7Shelter #${shelterNumber(b)} §8at §f${b.x}, ${b.y}, ${b.z} §8(${dist} m away)`);
  }
  return lines.join("\n");
}

/** Scouts in your settlement boost the antenna. */
function scanRange(player) {
  const c = colonyOf(player.id);
  const scouts = c?.members.filter((m) => PROFESSIONS[m.prof].id === "scout") ?? [];
  return Math.min(1500, 600 + scouts.reduce((sum, m) => sum + 150 * m.skill, 0));
}

function signalsBody(player) {
  const range = scanRange(player);
  const sig = signalsNear(player, range, range > 600 ? 8 : 5);
  if (!sig.length) return `§7No unexplored signals within ${range} m.\n\n§8Move to another area and scan again.`;
  const strength = (d) => (d < range * 0.25 ? "§a||||" : d < range * 0.5 ? "§e|||§8|" : d < range * 0.75 ? "§6||§8||" : "§c|§8|||");
  return [
    "§7Unexplored sites detected by the terminal antenna:",
    "",
    ...sig.map(({ site, dist, dir }) => {
      const depth = site.y !== undefined ? `§8underground, around Y ${site.y}` : "§8on the surface";
      return `${strength(dist)} §f${site.def.name}\n§7  ~${Math.round(dist / 10) * 10} m ${dir} ${depth}`;
    }),
    "",
    range > 600 ? `§6Scouts extend your range to ${range} m.` : "§8Scouts in your settlement extend the range.",
    "§8Sites are marked explored once you get within 16 m.",
  ].join("\n");
}

/** One-line overview shown on the main screen. */
function summary(player) {
  const s = getState(player);
  const env = sampleEnvironment(player);
  const warn = [];
  if (s.o2 < 30) warn.push("§cLOW OXYGEN");
  if (radStage(s.rad) >= 2) warn.push("§6RADIATION SICKNESS");
  if (s.thirst < 20) warn.push("§cDEHYDRATED");
  if (nutritionScore(s) < 25) warn.push("§cMALNOURISHED");
  if (s.temp >= TEMPERATURE.hyper) warn.push("§6OVERHEATING");
  if (s.temp <= TEMPERATURE.hypo) warn.push("§3HYPOTHERMIA");
  if (env.air !== "safe") warn.push(env.air === "toxic" ? "§cTOXIC AIR" : "§ePOLLUTED AIR");
  return warn.length ? `§lALERTS:§r ${warn.join("§8, ")}` : "§aAll systems nominal.";
}

function equipmentBody(player) {
  const g = readGear(player);
  const tank = g.tank > 0 ? `§b${Math.max(0, g.tank - 1)} / 599` : "§8none (hold in off-hand)";
  return [
    "§l§aPROTECTIVE GEAR§r",
    `§7Gas mask: ${g.mask ? `§fworn §7- filter ${pct(g.maskFilter - 1, g.maskMax)}` : "§8none"}`,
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
  "",
  "§l§aANALYSIS§r",
  "§7The §fAnalysis Table§7 breaks samples into by-products:",
  "§7metal nuggets from rock, seeds from old dirt, extra",
  "§7metal from raw ores. Every new sample is logged.",
  "§7Its §fGeological Survey§7 (300 E) scans 14 blocks around",
  "§7the table for ores, water and lava.",
  "",
  "§l§aEXPLORATION§r",
  "§7The §fSignal Scanner§7 points to old shelters, labs, metro",
  "§7tunnels, surface ruins and radio towers. They hold loot",
  "§7and §fData Disks§7: use one to read its archive entry.",
  "§7Watch out for §cGhouls§7 (contaminate on hit) and",
  "§cTunnel Crawlers§7 (poison) in the dark.",
  "§7Green §fUranium Ore§7 lies below Y -16. It irradiates",
  "§7everything near it, even in your backpack.",
  "§7The §fDeep Dark§7 is a restricted zone: radioactive sculk.",
  "",
  "§l§aRECONSTRUCTION§r",
  "§7Place a §fColony Core§7 to found your settlement.",
  "§7Stranded §fsurvivors§7 wait in ruins: talk to them and invite",
  "§7them. Each has a profession and a skill level (1-3).",
  "§7Every day the settlement eats 1 meal and drinks 1 water",
  "§7per person: store food and clean water at the core.",
  "§7Beds near the core, power and guards raise §fmorale§7;",
  "§7hunger and thirst crush it. Below 15 a settler leaves.",
  "§7A §fTrader§7 opens the §fMarket§7: sell scrap for §eTrade Chips§7.",
  "§7The §fBuilder Tablet§7 builds whole rooms at once.",
  "",
  "§l§aEVENTS & RESEARCH§r",
  "§7Things go wrong: §fpower surges§7 drain batteries, machines",
  "§fbreak down§7 (fix with a §fRepair Kit§7), §fhull breaches§7 leak",
  "§7gas (seal with a Repair Kit near the green smoke), §ftremors",
  "§7drop rubble, §ffallout surges§7 double surface radiation and",
  "§7mutants §fraid§7 settlements. Turn events off in Settings.",
  "§7Spend §bResearch Data§7 (scientists, labs, analysis) on",
  "§7technologies in §fResearch§7. Knowledge is shared by all.",
  "§fRover Engineering§7 unlocks the §fExploration Rover§7: a sealed",
  "§7vehicle that protects you on the surface while fuelled.",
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
  "§fAnalysis Table§7: 2 Glass Pane + Circuit + 2 Copper + Frame + 3 Iron",
  "§fRTG Generator§7: 4 Iron Block + 2 Uranium + Frame + Circuit + Coil",
  "",
  "§l§aRECONSTRUCTION§r",
  "§fColony Core§7: 2 Copper + Circuit + 2 Data Disks + Frame + 3 Iron Block",
  "§fBuilder Tablet§7: 6 Copper + Glass + Circuit + Redstone",
  "§8Trade Chips cannot be crafted: earn them by trading.",
  "",
  "§l§aEVENTS & VEHICLES§r",
  "§fRepair Kit§7 x2: Iron Ingot + 4 Nuggets + 2 Coil + Copper + String",
  "§fExploration Rover§7: Builder Tablet, after Rover Engineering",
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

function analysisBody(player) {
  const log = getLog(player).filter((t) => SAMPLES[t]);
  if (!log.length) {
    return "§7No samples analysed yet.\n\n§8Build an Analysis Table, power it, and load it\n§8with stone, gravel, dirt, raw ores, bones...";
  }
  const total = Object.keys(SAMPLES).length;
  return [`§7Discovered: §f${log.length} / ${total}`, "", ...log.map((t) => logEntryText(t) + "\n")].join("\n");
}

function colonyBody(player) {
  const c = colonyOf(player.id);
  if (!c?.core) {
    return "§7You have no settlement.\n\n§8Craft and place a Colony Core, then find\n§8survivors in old shelters, labs, metro tunnels\n§8and radio towers.";
  }
  const lines = [`§7Core at §f${c.core.x}, ${c.core.y}, ${c.core.z}`, "", colonySummary(c), ""];
  for (const m of c.members) {
    const p = PROFESSIONS[m.prof];
    lines.push(`${p.color}${m.name}§r §8${p.name} ${"*".repeat(m.skill)} §7morale ${Math.round(m.morale)}`);
  }
  if (c.log.length) lines.push("", "§l§aLATEST§r", ...c.log.slice(0, 4));
  return lines.join("\n");
}

const ICON = (n) => `textures/ui/bz/btn_${n}`;

function page(player, title, header, body) {
  new ActionFormData()
    .title(title)
    .header(header)
    .divider()
    .label(body)
    .divider()
    .button("§l< Back")
    .show(player)
    .then((r) => {
      if (!r.canceled) openTerminal(player);
    })
    .catch(() => {});
}

function settings(player) {
  const mode = hudMode(player);
  const desc = {
    advanced: "Graphical panel (top-left). Needs the BELOW ZERO resource pack.",
    classic: "Text on the action bar. Works with any resource pack.",
    off: "No HUD. Use the terminal to check your vitals.",
  };
  const form = new ActionFormData()
    .title("§l§2SETTINGS")
    .header("HUD STYLE")
    .label(`§7Current: §f${mode.toUpperCase()}\n§8${desc[mode]}`)
    .divider();
  for (const m of HUD_MODES) form.button(`${m === mode ? "§2> " : ""}§l${m.toUpperCase()}`);
  form.divider().label("§7Random events: power surges, breakdowns, leaks, tremors, raids...");
  form.button(`§lRandom events: ${eventsEnabled(player) ? "§2ON" : "§cOFF"}`);
  form.button("§l< Back");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection < HUD_MODES.length) {
        setHudMode(player, HUD_MODES[r.selection]);
        player.playSound("random.click");
        settings(player);
      } else if (r.selection === HUD_MODES.length) {
        setFlag(player, "events", !eventsEnabled(player));
        player.playSound("random.click");
        settings(player);
      } else {
        openTerminal(player);
      }
    })
    .catch(() => {});
}

const PAGES = [
  { label: "Vitals", icon: "vitals", open: (p) => page(p, "§l§2VITALS", "BODY STATUS", vitalsBody(p)) },
  { label: "Environment", icon: "environment", open: (p) => page(p, "§l§2ENVIRONMENT", "SENSOR READINGS", environmentBody(p)) },
  { label: "Equipment", icon: "equipment", open: (p) => page(p, "§l§2EQUIPMENT", "PROTECTIVE GEAR", equipmentBody(p)) },
  { label: "Power Grid", icon: "power", open: (p) => page(p, "§l§2POWER GRID", "GRIDS WITHIN 64 M", powerBody(p)) },
  { label: "Signal Scanner", icon: "signals", open: (p) => page(p, "§l§2SIGNAL SCANNER", "UNEXPLORED SITES", signalsBody(p)) },
  { label: "Research", icon: "research", open: (p) => openResearch(p, openTerminal) },
  { label: "Settlement", icon: "colony", open: (p) => page(p, "§l§2SETTLEMENT", "COLONY STATUS", colonyBody(p)) },
  { label: "Archives", icon: "archives", open: (p) => page(p, "§l§2ARCHIVES", "RECOVERED DATA", archivesBody(p)) },
  { label: "Analysis Log", icon: "analysis", open: (p) => page(p, "§l§2ANALYSIS LOG", "SAMPLES", analysisBody(p)) },
  { label: "Field Guide", icon: "guide", open: (p) => page(p, "§l§2FIELD GUIDE", "SURVIVOR HANDBOOK", GUIDE) },
  { label: "Field Manual", icon: "manual", open: (p) => page(p, "§l§2FIELD MANUAL", "RECIPES", CRAFTING) },
  { label: "Settings", icon: "settings", open: settings },
];

export function openTerminal(player) {
  const s = getState(player);
  const form = new ActionFormData()
    .title("§l§2SURVIVAL SYSTEM")
    .header("STATUS")
    .label(
      `§bO2 ${pct(s.o2, STATS.o2.max)}  §9H2O ${pct(s.thirst, STATS.thirst.max)}  §2FOOD ${Math.round(nutritionScore(s))}%  §6${s.temp.toFixed(1)}C\n${summary(player)}`,
    )
    .divider();
  for (const pg of PAGES) form.button(`§l${pg.label}`, ICON(pg.icon));
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined) return;
      PAGES[r.selection]?.open(player);
    })
    .catch(() => {});
}
