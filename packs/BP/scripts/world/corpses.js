// The dead of the old world. A corpse is an entity lying where the person
// fell: tap it to search its pockets (a real inventory screen), hit it to
// bury it and its remaining belongings spill out.
import { ItemStack } from "@minecraft/server";
import { makeDataDisk } from "../archives.js";

export const CORPSE = "belowzero:corpse";
const B = "belowzero:";

// skin index = profession * 2 + look (see colony/survivors.js PROFESSIONS)
const SKINS = {
  civilian: [0, 1, 12, 13, 16, 17, 18, 19, 20, 21, 4, 5],
  soldier: [10, 11],
  hazmat: [2, 3, 4, 5],
  scientist: [14, 15, 6, 7],
};

/** kind -> [item, min, max, chance] @type {Record<string, [string, number, number, number][]>} */
export const POCKETS = {
  civilian: [
    ["minecraft:bread", 1, 2, 0.3],
    [B + "canned_food", 1, 1, 0.25],
    [B + "empty_can", 1, 2, 0.2],
    [B + "dirty_water_flask", 1, 1, 0.3],
    ["minecraft:paper", 1, 3, 0.3],
    ["minecraft:iron_nugget", 1, 4, 0.4],
    ["minecraft:string", 1, 2, 0.2],
    ["minecraft:emerald", 1, 1, 0.05],
    [B + "mask_filter", 1, 1, 0.1],
    ["minecraft:clock", 1, 1, 0.05],
  ],
  soldier: [
    ["minecraft:arrow", 4, 12, 0.6],
    ["minecraft:crossbow", 1, 1, 0.15],
    [B + "canned_food", 1, 2, 0.4],
    [B + "first_aid_kit", 1, 1, 0.3],
    ["minecraft:iron_ingot", 1, 2, 0.3],
    ["minecraft:gunpowder", 1, 3, 0.3],
    [B + "military_mask", 1, 1, 0.06],
    [B + "machete", 1, 1, 0.1],
    [B + "fuel_canister", 1, 1, 0.1],
  ],
  hazmat: [
    [B + "mask_filter", 1, 2, 0.5],
    [B + "rad_pills", 1, 2, 0.4],
    [B + "activated_carbon", 1, 4, 0.4],
    [B + "hazmat_fabric", 1, 3, 0.4],
    [B + "geiger_counter", 1, 1, 0.08],
    [B + "hazmat_boots", 1, 1, 0.06],
    [B + "oxygen_tank", 1, 1, 0.06],
  ],
  scientist: [
    [B + "research_data", 1, 2, 0.45],
    ["minecraft:paper", 1, 4, 0.5],
    ["minecraft:glass_bottle", 1, 2, 0.3],
    ["minecraft:redstone", 1, 4, 0.3],
    [B + "circuit_board", 1, 1, 0.2],
    [B + "rad_pills", 1, 1, 0.3],
  ],
};

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/**
 * Lay a corpse at `pos`.
 * @param {import("@minecraft/server").Dimension} dim
 * @param {{x:number,y:number,z:number}} pos block position (feet)
 * @param {"civilian"|"soldier"|"hazmat"|"scientist"} kind
 */
export function spawnCorpse(dim, pos, kind = "civilian") {
  if (globalThis["bzOffline"]) return globalThis["bzOffline"].spawn(`corpse:${kind}`, pos);
  let e;
  try {
    e = dim.spawnEntity(CORPSE, { x: pos.x + 0.5, y: pos.y, z: pos.z + 0.5 });
  } catch {
    return undefined;
  }
  const skins = SKINS[kind] ?? SKINS.civilian;
  try {
    e.setProperty("belowzero:skin", skins[Math.floor(Math.random() * skins.length)]);
    e.setRotation({ x: 0, y: Math.random() * 360 });
  } catch {
    // property missing on an old pack version
  }
  const inv = e.getComponent("minecraft:inventory")?.container;
  if (inv) {
    let slot = 0;
    for (const [id, lo, hi, chance] of POCKETS[kind] ?? POCKETS.civilian) {
      if (Math.random() >= chance) continue;
      try {
        inv.setItem(slot++, new ItemStack(id, rnd(lo, hi)));
      } catch {
        // unknown item on this version
      }
    }
    if (kind === "scientist" ? Math.random() < 0.4 : Math.random() < 0.08) {
      const disk = makeDataDisk();
      if (disk) inv.setItem(slot++, disk);
    }
  }
  return e;
}
