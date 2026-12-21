// The ready-made world (BelowZero_World.mcworld) ships with its cities and
// structures already in the map: nothing has to be built while playing.
// It is recognised by a barrier block under the world spawn, written by
// tools/worldgen. Inside the map region the layout comes from a fixed seed
// that matches what was generated; outside it the world grows from script
// as in any other world.
import { world } from "@minecraft/server";

export const MAP_SEED = 1945082;
export const MAP_MIN = -1024;
export const MAP_MAX = 1024;
const MARKER = { x: 0, y: -64, z: 0 };

let cached;

/** True in the ready-made world. Decided once, on the first player spawn. */
export function isMap() {
  if (cached !== undefined) return cached;
  const stored = world.getDynamicProperty("bz:map");
  if (typeof stored === "boolean") return (cached = stored);
  let block;
  try {
    block = world.getDimension("overworld").getBlock(MARKER);
  } catch {
    return false;
  }
  if (!block) return false; // spawn chunk not loaded yet: ask again later
  cached = block.typeId === "minecraft:barrier";
  world.setDynamicProperty("bz:map", cached);
  if (cached) world.setDynamicProperty("bz:seed", MAP_SEED);
  return cached;
}

/** Is the whole box (x, z) +- r inside the pre-generated region of the map? */
export function prebuilt(x, z, r = 0) {
  return isMap() && x - r >= MAP_MIN && x + r < MAP_MAX && z - r >= MAP_MIN && z + r < MAP_MAX;
}

/** Macro cells (1024 wide) covered by the map. */
export function mapCell(mx, mz, size) {
  return isMap() && mx * size >= MAP_MIN && (mx + 1) * size <= MAP_MAX && mz * size >= MAP_MIN && (mz + 1) * size <= MAP_MAX;
}
