// Registers the machine block component and handles everything a player
// does with a machine: feeding fuel, cranking, filling, collecting, menus.
import { EquipmentSlot, ItemStack, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS } from "../config.js";
import { getState, clamp } from "../state.js";
import { gridStatsOf } from "./grid.js";
import { FUELS, MACHINES } from "./machines.js";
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
        "§8Use with coal, charcoal, logs or planks to add fuel.",
      );
      break;
    case "belowzero:solar_panel":
      lines.push(
        `§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7Output now: §a${d.lastOutput ?? 0} E/s §7(max ${def.output})`,
        "§8Needs open sky and daylight. Storms cut output by 75%.",
      );
      break;
    case "belowzero:battery_bank":
      lines.push(`§7Charge: §e${Math.round(m.energy)} / ${def.capacity} E`, bar(m.energy, def.capacity));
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
      lines.push(
        `§7Contaminated: §f${d.input ?? 0} / ${def.maxInput}`,
        `§7Purified: §b${d.output ?? 0} / ${def.maxOutput}`,
        `§7Progress: ${bar(d.progress ?? 0, def.secondsPerFlask, 10)}`,
        "§8Use with Contaminated Water to load it.",
        "§8Use with empty hand to collect.",
      );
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
  if (m.type === "belowzero:water_purifier" && (m.data.output ?? 0) > 0) {
    form.button(`§lCollect ${m.data.output} Purified Water`);
    actions.push("collect");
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
      } else if (a === "collect") {
        collectWater(player, live);
      }
    })
    .catch(() => {});
}

function collectWater(player, m) {
  const n = m.data.output ?? 0;
  if (n <= 0) return false;
  give(player, ITEMS.purifiedWater, n);
  m.data.output = 0;
  markDirty(m);
  player.playSound("bucket.fill_water");
  player.onScreenDisplay.setActionBar(`§bCollected ${n} Purified Water`);
  return true;
}

// ------------------------------------------------------ interaction
function interact(player, m) {
  const def = MACHINES[m.type];
  const held = heldItem(player);
  const sneaking = player.isSneaking;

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

    if (m.type === "belowzero:combustion_generator" && held && FUELS[held.typeId]) {
      const per = FUELS[held.typeId];
      const count = held.typeId === "minecraft:lava_bucket" ? 1 : held.amount;
      m.data.fuel = (m.data.fuel ?? 0) + per * count;
      markDirty(m);
      if (held.typeId === "minecraft:lava_bucket") setHeld(player, new ItemStack("minecraft:bucket", 1));
      else takeFromHand(player, count);
      player.playSound("fire.ignite");
      player.onScreenDisplay.setActionBar(`§6Fuel added: §f${m.data.fuel} s`);
      return;
    }

    if (m.type === "belowzero:water_purifier") {
      if (held?.typeId === ITEMS.dirtyWater) {
        const space = def.maxInput - (m.data.input ?? 0);
        const n = Math.min(space, held.amount);
        if (n <= 0) {
          player.onScreenDisplay.setActionBar("§ePurifier is full");
          return;
        }
        m.data.input = (m.data.input ?? 0) + n;
        markDirty(m);
        takeFromHand(player, n);
        give(player, ITEMS.emptyFlask, n);
        player.playSound("bucket.empty_water");
        player.onScreenDisplay.setActionBar(`§7Loaded ${n} flask(s) of contaminated water`);
        return;
      }
      if (!held && collectWater(player, m)) return;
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
export function registerMachineComponent(startup) {
  startup.blockComponentRegistry.registerCustomComponent("belowzero:machine", {
    onPlace(e) {
      const type = e.block.typeId;
      const dimId = e.dimension.id;
      const loc = e.block.location;
      system.run(() => addMachine(type, dimId, loc));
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
