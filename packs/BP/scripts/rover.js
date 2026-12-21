// Exploration Rover: a sealed vehicle for the surface.
//
// While a fuelled rover is driven, its cabin filters the air, blocks 85%
// of the radiation and keeps a mild temperature (see environment.js).
// Fuel: coal, charcoal, blaze rods, lava, uranium... Use a fuel item while
// driving, or sneak + use the rover for its menu.
import { ItemStack, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { FUELS } from "./power/machines.js";

export const ROVER = "belowzero:rover";
export const ROVER_KIT = "belowzero:rover_kit";
export const FUEL_MAX = 3000;
const REPAIR_KIT = "belowzero:repair_kit";

/** Seconds of driving per item. Uranium is the long-range option. */
export function fuelValue(typeId) {
  if (typeId === "belowzero:uranium_chunk") return 1500;
  if (typeId === "minecraft:lava_bucket") return 1000;
  if (typeId === "belowzero:fuel_canister") return 1200;
  const v = FUELS[typeId];
  return v ? v * 1.5 : 0;
}

export function fuelOf(rover) {
  return Number(rover.getDynamicProperty("bz:fuel") ?? 0);
}

function setFuel(rover, value) {
  const f = Math.max(0, Math.min(FUEL_MAX, value));
  rover.setDynamicProperty("bz:fuel", f);
  const on = f > 0;
  if (rover.getDynamicProperty("bz:fuelOn") !== on) {
    rover.setDynamicProperty("bz:fuelOn", on);
    try {
      rover.triggerEvent(on ? "belowzero:fuel_on" : "belowzero:fuel_off");
    } catch {
      // event missing on an old pack
    }
  }
}

export function spawnRover(dim, loc, fuel = 0) {
  const r = dim.spawnEntity(ROVER, loc);
  r.nameTag = "Exploration Rover";
  setFuel(r, fuel);
  return r;
}

/** The rover a player is driving, if any. */
export function roverOf(player) {
  try {
    const e = player.getComponent("minecraft:riding")?.entityRidingOn;
    return e?.typeId === ROVER ? e : undefined;
  } catch {
    return undefined;
  }
}

export function inRoverCabin(player) {
  const r = roverOf(player);
  return !!r && fuelOf(r) > 0;
}

const pct = (f) => Math.round((f / FUEL_MAX) * 100);

// ------------------------------------------------------------ refuelling
function inventory(player) {
  return player.getComponent("minecraft:inventory")?.container;
}

/** Load fuel from the player's inventory until the tank is full. */
function refuelFromInventory(player, rover) {
  const inv = inventory(player);
  if (!inv) return 0;
  let added = 0;
  let fuel = fuelOf(rover);
  for (let i = 0; i < inv.size && fuel < FUEL_MAX - 50; i++) {
    const it = inv.getItem(i);
    if (!it) continue;
    const v = fuelValue(it.typeId);
    if (!v) continue;
    let n = 0;
    while (n < it.amount && fuel + v <= FUEL_MAX + v * 0.5) {
      fuel += v;
      added += v;
      n++;
      if (fuel >= FUEL_MAX) break;
    }
    if (!n) continue;
    if (it.typeId === "minecraft:lava_bucket") inv.setItem(i, new ItemStack("minecraft:bucket", 1));
    else if (n >= it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  setFuel(rover, fuel);
  return added;
}

// ----------------------------------------------------------------- menu
function roverMenu(player, rover) {
  const hp = rover.getComponent("minecraft:health");
  const fuel = fuelOf(rover);
  new ActionFormData()
    .title("§l§2EXPLORATION ROVER")
    .header("VEHICLE STATUS")
    .label(
      [
        `§7Fuel: ${fuel > 0 ? "§e" : "§c"}${pct(fuel)}%§r §8(${Math.round(fuel / 60)} min of driving)`,
        `§7Hull: §a${Math.round(hp?.currentValue ?? 0)} / ${hp?.effectiveMax ?? 80}`,
        `§7Cabin: ${fuel > 0 ? "§asealed - filtered air, 85% radiation shielding" : "§cno power - not sealed"}`,
        "",
        "§8Fuel: coal, charcoal, blaze rods, lava, uranium (best).",
        "§8Use a fuel item while driving to load it.",
      ].join("\n"),
    )
    .divider()
    .button("§lRefuel from inventory", "textures/ui/bz/btn_power")
    .button("§lRepair hull\n§r§8uses a Repair Kit", "textures/ui/bz/btn_manual")
    .button("§lPack up\n§r§8into a Rover Kit item", "textures/ui/bz/btn_build")
    .button("Close")
    .show(player)
    .then((r) => {
      if (r.canceled || !rover.isValid) return;
      if (r.selection === 0) {
        const added = refuelFromInventory(player, rover);
        player.sendMessage(added ? `§aLoaded ${Math.round(added / 60)} min of fuel. Tank: ${pct(fuelOf(rover))}%` : "§7No fuel in your inventory (or the tank is full).");
      } else if (r.selection === 1) {
        if (!hp || hp.currentValue >= hp.effectiveMax) return player.sendMessage("§7The hull is in good shape.");
        const inv = inventory(player);
        let slot = -1;
        for (let i = 0; inv && i < inv.size; i++) if (inv.getItem(i)?.typeId === REPAIR_KIT) slot = i;
        if (slot < 0 || !inv) return player.sendMessage("§cYou need a Repair Kit.");
        const it = inv.getItem(slot);
        if (it.amount <= 1) inv.setItem(slot, undefined);
        else {
          it.amount -= 1;
          inv.setItem(slot, it);
        }
        hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + 40));
        player.playSound("random.anvil_use", { pitch: 1.2 });
        player.sendMessage("§aHull repaired.");
      } else if (r.selection === 2) {
        if (rover.getComponent("minecraft:rideable")?.getRiders().length) return player.sendMessage("§cSomeone is inside.");
        const kit = new ItemStack(ROVER_KIT, 1);
        kit.setDynamicProperty("bz:fuel", fuelOf(rover));
        kit.setLore([`§7Fuel: ${pct(fuelOf(rover))}%`, "§8Use to deploy the rover."]);
        const left = inventory(player)?.addItem(kit);
        if (left) player.dimension.spawnItem(left, player.location);
        rover.remove();
        player.playSound("random.pop");
      }
    })
    .catch(() => {});
}

/** Deploy a packed rover 3 blocks in front of the player. */
export function deployKit(player, stack, slot) {
  const v = player.getViewDirection();
  const len = Math.hypot(v.x, v.z) || 1;
  const loc = { x: player.location.x + (v.x / len) * 3, y: player.location.y + 0.5, z: player.location.z + (v.z / len) * 3 };
  const fuel = Number(stack.getDynamicProperty("bz:fuel") ?? 0);
  try {
    spawnRover(player.dimension, loc, fuel);
  } catch {
    return player.sendMessage("§cNo room to deploy the rover here.");
  }
  const inv = inventory(player);
  if (inv && slot !== undefined) inv.setItem(slot, undefined);
  player.playSound("random.anvil_land", { volume: 0.5, pitch: 1.3 });
}

// ------------------------------------------------------------ events
export function initRover() {
  world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
    if (e.target.typeId !== ROVER || !e.player.isSneaking) return;
    e.cancel = true;
    const player = e.player;
    const rover = e.target;
    system.run(() => rover.isValid && roverMenu(player, rover));
  });

  world.afterEvents.itemUse.subscribe(({ source: player, itemStack }) => {
    if (itemStack.typeId === ROVER_KIT) {
      deployKit(player, itemStack, player.selectedSlotIndex);
      return;
    }
    const rover = roverOf(player);
    if (!rover) return;
    const v = fuelValue(itemStack.typeId);
    if (!v) return;
    const inv = inventory(player);
    const slot = player.selectedSlotIndex;
    const it = inv?.getItem(slot);
    if (!it || fuelOf(rover) >= FUEL_MAX - v * 0.5) {
      player.onScreenDisplay.setActionBar("§7The rover's tank is full.");
      return;
    }
    setFuel(rover, fuelOf(rover) + v);
    if (it.typeId === "minecraft:lava_bucket") inv.setItem(slot, new ItemStack("minecraft:bucket", 1));
    else if (it.amount <= 1) inv.setItem(slot, undefined);
    else {
      it.amount -= 1;
      inv.setItem(slot, it);
    }
    player.playSound("bucket.fill_lava", { pitch: 1.4, volume: 0.5 });
  });
}

let ticks = 0;

/** Every second: burn fuel for driven rovers and show the dashboard. */
export function roverTick() {
  ticks++;
  for (const player of world.getAllPlayers()) {
    const rover = roverOf(player);
    if (!rover) continue;
    const fuel = fuelOf(rover);
    const vel = rover.getVelocity();
    const moving = Math.hypot(vel.x, vel.z) > 0.03;
    if (fuel > 0) {
      setFuel(rover, fuel - (moving ? 1 : 0.2));
      if (fuel > 60 && fuel - 1 <= 60) player.sendMessage("§e[Rover] Fuel low: about one minute left.");
      if (fuel - (moving ? 1 : 0.2) <= 0) player.sendMessage("§c[Rover] Out of fuel. The cabin is no longer sealed!");
    } else if (rover.getDynamicProperty("bz:fuelOn") !== false) {
      setFuel(rover, 0);
    }
    if (ticks % 2 === 0) {
      const hp = rover.getComponent("minecraft:health");
      const f = fuelOf(rover);
      player.onScreenDisplay.setActionBar(
        `§2ROVER §7fuel ${f > 300 ? "§e" : "§c"}${pct(f)}% §7hull §a${Math.round(hp?.currentValue ?? 0)} §8| ${f > 0 ? "§acabin sealed" : "§cNOT SEALED"}`,
      );
    }
  }
}
