// Keeps somebody's own things safe while they play an event with other things: two
// barrels full, saved with the world as a structure, so everything comes back
// exactly as it was, also after leaving or after the server stopped halfway.
import { world, StructureSaveMode } from "@minecraft/server";
import { OVERWORLD } from "./geo.js";
import { MENU_ITEM } from "./protect.js";
import { invOf, giveStack } from "./items.js";

const nameOf = (player) => `nations:bag_${player.id.replace(/[^0-9a-z]/gi, "n")}`;
const WORN = /** @type {any[]} */ (["Head", "Chest", "Legs", "Feet", "Offhand"]);
const wornBy = (player) => player.getComponent("minecraft:equippable");
export const hasBag = (player) => !!world.structureManager.get(nameOf(player));

/** Two empty blocks far above the player, used for a moment within one tick. */
function shelf(player) {
  const dim = world.getDimension(OVERWORLD), x = Math.floor(player.location.x), z = Math.floor(player.location.z);
  if (player.dimension.id !== OVERWORLD || !dim.isChunkLoaded({ x, y: 0, z })) return undefined;
  for (let y = dim.heightRange.max - 3; y > 250; y -= 2) {
    const two = [0, 1].map((d) => dim.getBlock({ x, y: y + d, z }));
    if (two.every((b) => b?.typeId === "minecraft:air")) return { dim, two };
  }
  return undefined;
}
const inside = (b) => b.getComponent("minecraft:inventory").container;
function putAway({ two }) {
  for (const b of two) {
    try {
      inside(b)?.clearAll();
    } catch {} // no barrel there yet
    b.setType("minecraft:air");
  }
}
/** Takes everything but the passport off the player. */
export function strip(player) {
  const inv = invOf(player), worn = wornBy(player);
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i) && inv.getItem(i).typeId !== MENU_ITEM) inv.setItem(i, undefined);
  for (const s of WORN) if (worn?.getEquipment(s)) worn.setEquipment(s, undefined);
  player.getComponent("minecraft:cursor_inventory")?.clear();
}
/** True: everything is saved, and the player's hands are empty. Otherwise nothing was touched. */
export function keepBag(player) {
  if (hasBag(player)) return false;
  const s = shelf(player);
  if (!s) return false;
  try {
    const held = player.getComponent("minecraft:cursor_inventory");
    if (held?.item) {
      giveStack(player, held.item);
      held.clear();
    }
    for (const b of s.two) b.setType("minecraft:barrel");
    const [a, b] = s.two.map(inside), inv = invOf(player), worn = wornBy(player);
    for (let i = 0; i < 36; i++) {
      const it = inv.getItem(i);
      if (it && it.typeId !== MENU_ITEM) (i < 27 ? a : b).setItem(i % 27, it);
    }
    WORN.forEach((w, i) => b.setItem(9 + i, worn?.getEquipment(w)));
    world.structureManager.createFromWorld(nameOf(player), s.dim, s.two[0].location, s.two[1].location, { includeBlocks: true, includeEntities: false, saveMode: StructureSaveMode.World });
    if (!hasBag(player)) return false;
    strip(player); // only now
    return true;
  } catch (e) {
    console.warn(`[nations] bag of ${player.id} not kept: ${e}`);
    return hasBag(player); // once saved it counts: whatever was not taken off goes when they come back
  } finally {
    putAway(s);
  }
}
/** Everything back into its own slots. False: not possible just now, it is still safe. */
export function returnBag(player) {
  if (!hasBag(player)) return true;
  const s = shelf(player);
  if (!s) return false;
  try {
    world.structureManager.place(nameOf(player), s.dim, s.two[0].location, { includeEntities: false });
    const [a, b] = s.two.map(inside), inv = invOf(player), worn = wornBy(player), rest = [];
    for (let i = 0; i < 36; i++) {
      const it = (i < 27 ? a : b).getItem(i % 27);
      if (it && inv.getItem(i)) rest.push(it);
      else if (it) inv.setItem(i, it);
    }
    WORN.forEach((w, i) => {
      const it = b.getItem(9 + i);
      if (it && worn.getEquipment(w)) rest.push(it);
      else if (it) worn.setEquipment(w, it);
    });
    world.structureManager.delete(nameOf(player));
    for (const it of rest) giveStack(player, it);
    return true;
  } catch (e) {
    console.warn(`[nations] bag of ${player.id} not returned: ${e}`);
    return false;
  } finally {
    putAway(s);
  }
}
