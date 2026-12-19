// Every new survivor wakes up alone in their own sealed shelter, deep
// under a random spot of the dead world.
import { BlockPermutation, BlockVolume, ItemStack, system, world } from "@minecraft/server";
import { BUNKER, ITEMS } from "./config.js";
import { lockTitle } from "./hud.js";
import { registerBunker } from "./structures/sites.js";
import { getFlag, setFlag } from "./state.js";

const pending = new Set();

export function bunkerOf(player) {
  const b = getFlag(player, "bunker");
  return b && typeof b === "object" ? b : undefined;
}

export function shelterNumber(b) {
  return String(Math.abs((b.x * 73856093) ^ (b.z * 19349663)) % 10000).padStart(4, "0");
}

function pickLocation() {
  const origin = world.getDefaultSpawnLocation();
  const angle = Math.random() * Math.PI * 2;
  const dist = BUNKER.minDistance + Math.random() * (BUNKER.maxDistance - BUNKER.minDistance);
  return {
    x: Math.round(origin.x + Math.cos(angle) * dist),
    y: BUNKER.floorY,
    z: Math.round(origin.z + Math.sin(angle) * dist),
  };
}

/** Start the first-join sequence if this player has no shelter yet. */
export function ensureBunker(player) {
  if (bunkerOf(player) || pending.has(player.id)) return;
  pending.add(player.id);

  const c = pickLocation();
  const dim = world.getDimension("overworld");

  // Black screen and full protection while the chunk loads.
  try {
    player.camera.fade({
      fadeColor: { red: 0, green: 0, blue: 0 },
      fadeTime: { fadeInTime: 0.2, holdTime: 4, fadeOutTime: 2 },
    });
  } catch {
    // camera API unavailable: the player just sees the build happen
  }
  player.addEffect("resistance", 20 * 30, { amplifier: 4, showParticles: false });
  player.addEffect("blindness", 20 * 5, { amplifier: 0, showParticles: false });
  player.teleport({ x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 }, { dimension: dim });

  const r = BUNKER.innerRadius + BUNKER.shell;
  const corners = [
    { x: c.x - r, y: c.y, z: c.z - r },
    { x: c.x + r, y: c.y, z: c.z + r },
    { x: c.x - r, y: c.y, z: c.z + r },
    { x: c.x + r, y: c.y, z: c.z - r },
  ];

  let tries = 0;
  const handle = system.runInterval(() => {
    tries++;
    if (!player.isValid) {
      system.clearRun(handle);
      pending.delete(player.id);
      return;
    }
    let loaded = false;
    try {
      loaded = corners.every((p) => dim.isChunkLoaded(p));
    } catch {
      loaded = false;
    }
    if (!loaded) {
      if (tries > 60) {
        // ~30 s without loading: give up, try again next join.
        system.clearRun(handle);
        pending.delete(player.id);
        player.sendMessage("§cShelter signal lost. Rejoin the world to retry.");
      }
      return;
    }
    system.clearRun(handle);
    try {
      buildShelter(dim, c);
      arrive(player, dim, c);
    } catch (err) {
      console.warn(`[BELOW ZERO] shelter build failed: ${err}`);
      player.sendMessage("§cShelter construction failed. Rejoin the world to retry.");
    }
    pending.delete(player.id);
  }, 10);
}

function buildShelter(dim, c) {
  const ir = BUNKER.innerRadius;
  const h = BUNKER.innerHeight;
  const sh = BUNKER.shell;
  const { x, y, z } = c;

  // Solid stone block, then hollow it out.
  dim.fillBlocks(new BlockVolume({ x: x - ir - sh, y: y - sh, z: z - ir - sh }, { x: x + ir + sh, y: y + h - 1 + sh, z: z + ir + sh }), "minecraft:stone");
  dim.fillBlocks(new BlockVolume({ x: x - ir, y, z: z - ir }, { x: x + ir, y: y + h - 1, z: z + ir }), "minecraft:air");

  // Soil patch with the last living tree.
  dim.fillBlocks(new BlockVolume({ x: x - 1, y: y - 1, z: z - 1 }, { x: x + 1, y: y - 1, z: z + 1 }), "minecraft:dirt");
  const leaves = BlockPermutation.resolve("minecraft:oak_leaves", { persistent_bit: true });
  const leaf = (lx, ly, lz) => {
    const b = dim.getBlock({ x: lx, y: ly, z: lz });
    if (b && b.typeId === "minecraft:air") b.setPermutation(leaves);
  };
  for (let i = 0; i < 4; i++) dim.setBlockType({ x, y: y + i, z }, "minecraft:oak_log");
  for (const ly of [y + 3, y + 4]) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
        leaf(x + dx, ly, z + dz);
      }
    }
  }
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) leaf(x + dx, y + 5, z + dz);
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) leaf(x + dx, y + 6, z + dz);

  // Two water blocks = an infinite (but contaminated) source.
  dim.setBlockType({ x: x - ir, y: y - 1, z: z + ir - 1 }, "minecraft:water");
  dim.setBlockType({ x: x - ir, y: y - 1, z: z + ir }, "minecraft:water");

  // Emergency lights in the ceiling: enough light for the tree to grow.
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    dim.setBlockType({ x: x + dx, y: y + h, z: z + dz }, ITEMS.emergencyLight);
  }

  // Supply crate.
  const chestPos = { x: x + ir, y, z: z - ir };
  dim.setBlockType(chestPos, "minecraft:chest");
  const inv = dim.getBlock(chestPos)?.getComponent("minecraft:inventory")?.container;
  if (inv) {
    const note = new ItemStack("minecraft:paper", 1);
    note.nameTag = `§fShelter Log #${shelterNumber(c)}`;
    note.setLore([
      "§7Day 0. The sirens stopped.",
      "§7The surface is dead: fallout, poison air,",
      "§7burning days and freezing nights.",
      "§7Boil the water. Grow the tree.",
      "§7Do not go up without a mask.",
    ]);
    const supplies = [
      new ItemStack(ITEMS.pda, 1),
      note,
      new ItemStack("minecraft:dirt", 6),
      new ItemStack("minecraft:bone_meal", 8),
      new ItemStack("minecraft:oak_sapling", 2),
      new ItemStack("minecraft:bread", 3),
      new ItemStack(ITEMS.purifiedWater, 2),
      new ItemStack(ITEMS.emptyFlask, 2),
    ];
    for (const it of supplies) inv.addItem(it);
  }
}

function arrive(player, dim, c) {
  const spawn = { x: c.x - 2 + 0.5, y: c.y, z: c.z - 1 + 0.5 };
  player.teleport(spawn, { dimension: dim, facingLocation: { x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 } });
  player.setSpawnPoint({ dimension: dim, x: Math.floor(spawn.x), y: spawn.y, z: Math.floor(spawn.z) });
  setFlag(player, "bunker", c);
  registerBunker(c);

  const num = shelterNumber(c);
  system.runTimeout(() => {
    if (!player.isValid) return;
    lockTitle(player, 7);
    player.onScreenDisplay.setTitle("§lBELOW ZERO", {
      subtitle: `§7Shelter #${num} - Day 1`,
      fadeInDuration: 20,
      stayDuration: 80,
      fadeOutDuration: 30,
    });
    player.playSound("ambient.cave", { volume: 1 });
    player.sendMessage("§8----------------------------------------");
    player.sendMessage("§eYou wake up in a sealed shelter, far below a dead world.");
    player.sendMessage("§7The surface air is poison. Radiation rises the higher you go.");
    player.sendMessage("§7Check the supply crate. Use the §fSurvival System Terminal§7 for help.");
    player.sendMessage("§8----------------------------------------");
  }, 40);
}
