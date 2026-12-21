// Reads the protective gear a player wears and wears it down.
import { EquipmentSlot } from "@minecraft/server";
import { ITEMS, PROTECTION } from "./config.js";

function equippable(player) {
  return player.getComponent("minecraft:equippable");
}

/** Remaining uses of a durability item, 0 if missing or broken. */
function remaining(item) {
  if (!item) return 0;
  const d = item.getComponent("minecraft:durability");
  if (!d) return 1;
  return d.maxDurability - d.damage;
}

export function readGear(player) {
  const eq = equippable(player);
  const get = (slot) => {
    try {
      return eq?.getEquipment(slot);
    } catch {
      return undefined;
    }
  };
  const head = get(EquipmentSlot.Head);
  const chest = get(EquipmentSlot.Chest);
  const legs = get(EquipmentSlot.Legs);
  const feet = get(EquipmentSlot.Feet);
  const offhand = get(EquipmentSlot.Offhand);
  const mainhand = get(EquipmentSlot.Mainhand);

  const military = head?.typeId === ITEMS.militaryMask;
  const mask = head?.typeId === ITEMS.gasMask || military;
  const maskFilter = mask ? remaining(head) : 0;
  const maskMax = military ? 1799 : 899;
  const tank = offhand?.typeId === ITEMS.oxygenTank ? remaining(offhand) : 0;

  let protection = 0;
  if (mask) protection += PROTECTION.head * (military ? 1.5 : 1);
  if (chest?.typeId === ITEMS.hazmatChest) protection += PROTECTION.chest;
  if (legs?.typeId === ITEMS.hazmatLegs) protection += PROTECTION.legs;
  if (feet?.typeId === ITEMS.hazmatBoots) protection += PROTECTION.feet;
  protection = Math.min(0.95, protection);

  const suitPieces = [
    chest?.typeId === ITEMS.hazmatChest,
    legs?.typeId === ITEMS.hazmatLegs,
    feet?.typeId === ITEMS.hazmatBoots,
  ].filter(Boolean).length;

  const holdsGeiger = mainhand?.typeId === ITEMS.geiger || offhand?.typeId === ITEMS.geiger;

  return { mask, military, maskMax, maskFilter, tank, protection, suitPieces, holdsGeiger, head, offhand };
}

/** True when the geiger counter is anywhere in the inventory or hands. */
export function hasItem(player, typeId) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (inv) {
    for (let i = 0; i < inv.size; i++) {
      if (inv.getItem(i)?.typeId === typeId) return true;
    }
  }
  const off = equippable(player)?.getEquipment(EquipmentSlot.Offhand);
  return off?.typeId === typeId;
}

/**
 * Damage the item in a slot by `amount`. When it runs out, gas masks
 * and tanks stay (empty) instead of breaking; suits break.
 * @returns {boolean} true if the item still works afterwards
 */
export function wear(player, slot, amount, keepWhenEmpty = true) {
  const eq = equippable(player);
  const item = eq?.getEquipment(slot);
  if (!item) return false;
  const d = item.getComponent("minecraft:durability");
  if (!d) return true;
  const next = d.damage + amount;
  if (next >= d.maxDurability) {
    if (keepWhenEmpty) {
      d.damage = d.maxDurability - 1; // leave 1 point: "empty" but visible
      eq.setEquipment(slot, item);
      return false;
    }
    eq.setEquipment(slot, undefined);
    player.playSound("random.break");
    return false;
  }
  d.damage = next;
  eq.setEquipment(slot, item);
  return true;
}

/** Restore durability of the item in a slot by `amount`. */
export function refill(player, slot, amount) {
  const eq = equippable(player);
  const item = eq?.getEquipment(slot);
  const d = item?.getComponent("minecraft:durability");
  if (!d) return false;
  if (d.damage === 0) return false;
  d.damage = Math.max(0, d.damage - amount);
  eq.setEquipment(slot, item);
  return true;
}

/** Usable charge counting the "empty" reserve point as nothing. */
export const charge = (n) => Math.max(0, n - 1);

/** How many of an item the player carries (inventory + off-hand). */
export function countItem(player, typeId) {
  let n = 0;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (inv) {
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (it?.typeId === typeId) n += it.amount;
    }
  }
  const off = equippable(player)?.getEquipment(EquipmentSlot.Offhand);
  if (off?.typeId === typeId) n += off.amount;
  return n;
}
