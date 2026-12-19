// SURVIVAL SYSTEM — the terminal screen opened with the PDA item.
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS, STATS, TEMPERATURE } from "./config.js";
import { bunkerOf, shelterNumber } from "./bunker.js";
import { sampleEnvironment } from "./environment.js";
import { hasItem, readGear } from "./equipment.js";
import { radLabel, radStage } from "./hud.js";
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
    "",
    "§l§aENVIRONMENT§r",
    `§7Altitude: §fY ${env.y} ${env.exposure > 0.2 ? "§c(exposed to sky)" : "§a(shielded)"}`,
    `§7Air: ${AIR_LABEL[env.air]}`,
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
].join("\n");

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
          page(player, "§l§2FIELD GUIDE", GUIDE);
          break;
        case 2:
          page(player, "§l§2FIELD MANUAL", CRAFTING);
          break;
        case 3:
          setFlag(player, "hud", !hudOn);
          openTerminal(player);
          break;
      }
    })
    .catch(() => {});
}
