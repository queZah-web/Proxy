// Inventory helpers for trading and building.
import { ITEMS } from "../lang/names.js";
import { ItemStack } from "@minecraft/server";

/** @param {import("@minecraft/server").Player} player */
function container(player) {
  return player.getComponent("minecraft:inventory")?.container;
}

/** Count items in the main inventory. */
export function count(player, typeId) {
  const inv = container(player);
  let n = 0;
  if (!inv) return 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === typeId) n += it.amount;
  }
  return n;
}

/** Remove `amount` items; returns false (removing nothing) if not enough. */
export function take(player, typeId, amount) {
  const inv = container(player);
  if (!inv || count(player, typeId) < amount) return false;
  let left = amount;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== typeId) continue;
    const n = Math.min(it.amount, left);
    left -= n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return true;
}

/** Check a whole cost list [[typeId, n], ...]. */
export function canAfford(player, cost) {
  return cost.every(([id, n]) => count(player, id) >= n);
}

export function pay(player, cost) {
  if (!canAfford(player, cost)) return false;
  for (const [id, n] of cost) take(player, id, n);
  return true;
}

/** Give items; whatever does not fit drops at the player's feet. */
export function give(player, typeId, amount) {
  const inv = container(player);
  let left = amount;
  while (left > 0) {
    let stack;
    try {
      stack = new ItemStack(typeId, 1);
    } catch {
      return; // unknown item on this version
    }
    const n = Math.min(left, stack.maxAmount);
    stack.amount = n;
    left -= n;
    const rest = inv?.addItem(stack);
    if (rest) player.dimension.spawnItem(rest, player.location);
  }
}

/** Short item name for menus: "minecraft:iron_ingot" -> "Iron Ingot". */
export function prettyName(typeId) {
  if (ITEMS[typeId]) return ITEMS[typeId][0];
  return typeId
    .split(":")[1]
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}
