// Registers the machine block component and handles everything a player
// does with a machine: feeding fuel, cranking, filling, collecting, menus.
import { EquipmentSlot, ItemStack, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS } from "../config.js";
import { getState, clamp } from "../state.js";
import { runSurvey, SURVEY_COST, surveyText } from "../analysis.js";
import { capOf, drawEnergy, gridStatsOf } from "./grid.js";
import { initContainers } from "./containers.js";
import { hasTech } from "../research.js";
import { MACHINES } from "./machines.js";
import { addMachine, getMachine, keyOf, markDirty, removeMachine } from "./registry.js";

const crankCooldown = new Map();

function heldItem(player) {
  return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
}

function setHeld(player, item) {
  player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item);
}

function takeFromHand(player, count) {
  const item = heldItem(player);
  if (!item) return;
  if (item.amount <= count) setHeld(player, undefined);
  else {
    item.amount -= count;
    setHeld(player, item);
  }
}

function give(player, typeId, count) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  let left = count;
  while (left > 0) {
    const n = Math.min(left, 16);
    const rest = inv?.addItem(new ItemStack(typeId, n));
    if (rest) player.dimension.spawnItem(rest, player.location);
    left -= n;
  }
}

function bar(v, max, n = 20) {
  const f = max > 0 ? Math.round((Math.max(0, v) / max) * n) : 0;
  return `§a${"|".repeat(f)}§8${"|".repeat(n - f)}`;
}

function gridLines(m) {
  const g = gridStatsOf(m.key);
  if (!g) return ["§8Grid: connecting..."];
  const pct = g.capacity > 0 ? Math.round((g.energy / g.capacity) * 100) : 0;
  return [
    "§l§aPOWER GRID§r",
    `§7Stored: §e${g.energy} / ${g.capacity} E §7(${pct}%)`,
    `${bar(g.energy, g.capacity)}`,
    `§7Production: §a+${g.production} E/s §7| Demand: §c-${g.demand} E/s`,
    `§7Nodes linked: §f${g.nodes.length}${g.unpowered ? ` §c| ${g.unpowered} machine(s) without power` : ""}`,
  ];
}

function machineBody(m) {
  const def = MACHINES[m.type];
  const d = m.data;
  const lines = [];
  switch (m.type) {
    case "belowzero:hand_crank_generator":
      lines.push(`§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`, "§8Use the block repeatedly to crank it.", "§8Cranking makes you thirsty.");
      break;
    case "belowzero:combustion_generator":
      lines.push(
        `§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7Fuel: §f${d.fuel ?? 0} s §7(${(d.fuel ?? 0) > 0 ? "§6burning" : "§8cold"}§7)`,
        "§8Tap it and put coal, charcoal, logs or planks in the fuel slots.",
      );
      break;
    case "belowzero:solar_panel":
      lines.push(
        `§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7Output now: §a${d.lastOutput ?? 0} E/s §7(max ${def.output})`,
        "§8Needs open sky and daylight. Storms cut output by 75%.",
      );
      break;
    case "belowzero:rtg_generator":
      lines.push(
        `§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7Fuel: §a${Math.floor((d.fuel ?? 0) / 60)} min §7(${def.output} E/s, day and night)`,
        "§8Tap it and put Uranium Chunks in the fuel slots.",
        `§c! Emits radiation within ${def.effectRadius} blocks while fuelled.`,
      );
      break;
    case "belowzero:battery_bank":
      lines.push(`§7Charge: §e${Math.round(m.energy)} / ${capOf(m)} E`, bar(m.energy, capOf(m)));
      break;
    case "belowzero:power_pylon":
      lines.push(`§7Links machines up to §f${def.range}§7 blocks away.`);
      break;
    case "belowzero:air_scrubber":
      lines.push(`§7Keeps the air breathable within §f${def.effectRadius}§7 blocks.`, "§8Useful for surface outposts. Does not stop radiation.");
      break;
    case "belowzero:oxygen_generator":
      lines.push(`§7Stored oxygen: §b${d.o2 ?? 0} / ${def.o2Max}`, bar(d.o2 ?? 0, def.o2Max), "§8Use with an Oxygen Tank in hand to refill it.");
      break;
    case "belowzero:decon_shower":
      lines.push(`§7Stand on it to remove §f${def.radPerSecond}§7 rad/s.`, "§8Draws power only while in use.");
      break;
    case "belowzero:heater":
      lines.push(`§7Warms everyone within §f${def.effectRadius}§7 blocks.`);
      break;
    case "belowzero:water_purifier":
      lines.push("§7Turns Contaminated Water into Purified Water.", "§8Tap it: put flasks on the left, take clean ones on the right.");
      break;
    case "belowzero:analysis_table":
      lines.push("§7Breaks samples (stone, gravel, raw ore...) into what they contain.", "§8Tap it: samples on the left, results on the right.");
      break;
    case "belowzero:mechanical_sieve":
      lines.push("§7Sifts dirt, gravel, sand, dust and ash on its own.", "§8Tap it: blocks on the left, finds on the right.");
      break;
    case "belowzero:grow_lamp":
      lines.push(`§7Speeds up crops below it (radius §f${def.effectRadius}§7).`, "§8Hang it from the ceiling above your farm.");
      break;
  }
  if (def.role === "consumer") {
    lines.push(`§7Draw: §c${def.draw} E/s §7| Status: ${!m.enabled ? "§8OFF" : d.powered ? "§aRUNNING" : "§eIDLE / NO POWER"}`);
  }
  return [...lines, "", ...gridLines(m)].join("\n");
}

function openMachineMenu(player, m) {
  const def = MACHINES[m.type];
  const form = new ActionFormData().title(`§l§2${def.name.toUpperCase()}`).body(machineBody(m));
  const actions = [];
  if (def.role === "consumer" || m.type === "belowzero:combustion_generator") {
    form.button(m.enabled ? "§lTurn §4OFF" : "§lTurn §2ON");
    actions.push("toggle");
  }
  if (m.type === "belowzero:analysis_table") {
    form.button(`§lGeological Survey §8(${SURVEY_COST} E)`);
    actions.push("survey");
  }
  form.button("§lClose");
  actions.push("close");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      const live = getMachine(m.dim, m);
      if (!live) return;
      const a = actions[r.selection];
      if (a === "toggle") {
        live.enabled = !live.enabled;
        markDirty(live);
        player.playSound("random.click");
      } else if (a === "survey") {
        startSurvey(player, live);
      }
    })
    .catch(() => {});
}

function startSurvey(player, m) {
  if (!drawEnergy(m.key, SURVEY_COST)) {
    player.onScreenDisplay.setActionBar(`§cNot enough stored energy (${SURVEY_COST} E needed)`);
    return;
  }
  player.playSound("beacon.activate", { pitch: 1.6, volume: 0.6 });
  player.onScreenDisplay.setActionBar("§eScanning the rock... §7(a few seconds)");
  const dim = player.dimension;
  runSurvey(dim, { x: m.x, y: m.y, z: m.z }, (report) => {
    if (!player.isValid) return;
    player.playSound("random.orb", { pitch: 1.2 });
    new ActionFormData()
      .title("§l§2GEOLOGICAL SURVEY")
      .body(surveyText(report))
      .button("§lClose")
      .show(player)
      .catch(() => {});
  });
}

// ------------------------------------------------------ interaction
function repair(player, m) {
  m.data.broken = false;
  markDirty(m);
  // Field Repairs research: every kit is good for two jobs.
  if (!hasTech("repair") || Math.random() < 0.5) takeFromHand(player, 1);
  player.playSound("random.anvil_use", { pitch: 1.4, volume: 0.6 });
  player.onScreenDisplay.setActionBar(`§a${MACHINES[m.type].name} repaired.`);
}

function interact(player, m) {
  const def = MACHINES[m.type];
  const held = heldItem(player);
  const sneaking = player.isSneaking;

  // Broken machines (random event) need a Repair Kit first.
  if (m.data.broken) {
    if (held?.typeId === ITEMS.repairKit) {
      repair(player, m);
    } else {
      player.onScreenDisplay.setActionBar(`§c${def.name} is BROKEN §7- use a §fRepair Kit§7 on it.`);
      player.playSound("note.bass", { pitch: 0.6 });
    }
    return;
  }

  // Sneak + use always opens the menu.
  if (!sneaking) {
    if (m.type === "belowzero:hand_crank_generator") {
      const now = Date.now();
      if ((crankCooldown.get(player.id) ?? 0) > now) return;
      crankCooldown.set(player.id, now + 250);
      if (m.energy >= def.capacity) {
        player.onScreenDisplay.setActionBar("§eBuffer full - link a Battery Bank");
        return;
      }
      m.energy = Math.min(def.capacity, m.energy + def.crank);
      markDirty(m);
      const s = getState(player);
      s.thirst = clamp(s.thirst - 0.3, 0, 100);
      player.playSound("block.grindstone.use", { pitch: 1.3, volume: 0.5 });
      player.onScreenDisplay.setActionBar(`§eCranking... §f${Math.round(m.energy)} / ${def.capacity} E`);
      return;
    }

    if (m.type === "belowzero:oxygen_generator" && held?.typeId === ITEMS.oxygenTank) {
      const d = held.getComponent("minecraft:durability");
      const stored = m.data.o2 ?? 0;
      if (!d || d.damage === 0) {
        player.onScreenDisplay.setActionBar("§bThe tank is already full");
        return;
      }
      const move = Math.min(d.damage, stored);
      if (move <= 0) {
        player.onScreenDisplay.setActionBar("§cNo oxygen stored yet - the generator needs power");
        return;
      }
      d.damage -= move;
      setHeld(player, held);
      m.data.o2 = stored - move;
      markDirty(m);
      player.playSound("random.fizz", { pitch: 0.8 });
      player.onScreenDisplay.setActionBar(`§bTank refilled §7(+${move})`);
      return;
    }
  }

  openMachineMenu(player, m);
}

// ------------------------------------------------------ registration
export function initMachineInteraction() {
  initContainers(openMachineMenu, repair);
}

export function registerMachineComponent(startup) {
  startup.blockComponentRegistry.registerCustomComponent("belowzero:machine", {
    onPlace(e) {
      const type = e.block.typeId;
      const dimId = e.dimension.id;
      const loc = e.block.location;
      system.run(() => addMachine(type, dimId, loc));
      // container machines get their storage entity on the next grid tick
    },
    onBreak(e) {
      const key = keyOf(e.dimension.id, e.block.location);
      system.run(() => removeMachine(key));
    },
    onPlayerInteract(e) {
      const player = e.player;
      if (!player) return;
      const block = e.block;
      const dimId = e.dimension.id;
      const loc = block.location;
      const type = block.typeId;
      system.run(() => {
        const m = getMachine(dimId, loc) ?? addMachine(type, dimId, loc);
        interact(player, m);
      });
    },
  });
}
