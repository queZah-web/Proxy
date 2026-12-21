// The structures of the dead world. Each builder gets the dimension and
// an anchor point (floor centre) and builds itself from script.
import { ItemStack } from "@minecraft/server";
import { wrapLines } from "../lang/text.js";
import { barrel, box, chest, decay, getId, rand, room, scatter, set, spawnMobs, v } from "./builder.js";
import { fillContainer } from "./loot.js";
import { spawnStranded } from "../colony/survivors.js";

const GHOUL = "belowzero:ghoul";
const CRAWLER = "belowzero:crawler";

function logNote(title, lines) {
  const note = new ItemStack("minecraft:paper", 1);
  note.nameTag = `§f${title}`;
  note.setLore(wrapLines(lines.map((l) => `§7${l}`)));
  return note;
}

// ------------------------------------------------------- old shelter
// A sealed family shelter like the player's own, abandoned long ago.
function oldShelter(dim, c) {
  const { x, y, z } = c;
  room(dim, v(x - 5, y - 1, z - 5), v(x + 5, y + 5, z + 5), "minecraft:deepslate_bricks", "minecraft:polished_deepslate");
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) set(dim, v(x + dx, y + 5, z + dz), "minecraft:redstone_lamp");
  chest(dim, v(x - 4, y, z - 4), "shelter");
  barrel(dim, v(x - 3, y, z - 4), "shelter");
  set(dim, v(x + 4, y, z - 4), "minecraft:crafting_table");
  set(dim, v(x + 3, y, z - 4), "minecraft:furnace");
  set(dim, v(x + 4, y, z + 4), "minecraft:cauldron");
  // Bunks
  for (const dz of [2, 3, 4]) {
    set(dim, v(x - 4, y, z + dz), "minecraft:oak_slab");
    set(dim, v(x - 4, y + 2, z + dz), "minecraft:oak_slab");
  }
  // The previous occupant.
  set(dim, v(x + 1, y, z + 1), "minecraft:bone_block");
  const inv = dim.getBlock(v(x - 4, y, z - 4))?.getComponent("minecraft:inventory")?.container;
  inv?.addItem(
    logNote(`سجل الملجأ رقم ${String(rand(1000, 9999))}`, [
      "اليوم 211. انتهى الفلتر.",
      "ماتت الشجرة الشهر الماضي.",
      "أسمعهم يخدشون",
      "الحصى في الخارج.",
      "إن قرأت هذا، انزل أعمق.",
    ]),
  );
  // Collapsed exit tunnel filled with gravel.
  box(dim, v(x + 5, y, z - 1), v(x + 11, y + 1, z + 1), "minecraft:gravel");
  scatter(dim, v(x - 4, y, z - 4), v(x + 4, y + 4, z + 4), 10, "minecraft:web");
  decay(dim, v(x - 5, y - 1, z - 5), v(x + 5, y + 5, z + 5), 70, {
    "minecraft:deepslate_bricks": ["minecraft:cracked_deepslate_bricks", "minecraft:cracked_deepslate_bricks", "minecraft:cobbled_deepslate"],
  });
  if (Math.random() < 0.5) spawnMobs(dim, v(x, y, z), GHOUL, 1);
  // Sometimes the occupant's neighbour is still holding out here.
  if (Math.random() < 0.4) spawnStranded(dim, v(x + 2, y, z + 2));
  return { radius: 6 };
}

// --------------------------------------------------- research lab
function lab(dim, c) {
  const { x, y, z } = c;
  room(dim, v(x - 8, y - 1, z - 6), v(x + 8, y + 5, z + 6), "minecraft:white_concrete", "minecraft:gray_concrete");
  // Ceiling lights (half of them dead)
  for (let dx = -6; dx <= 6; dx += 4) {
    for (const dz of [-3, 3]) set(dim, v(x + dx, y + 5, z + dz), Math.random() < 0.5 ? "minecraft:sea_lantern" : "minecraft:gray_concrete");
  }
  // Glass divider with a doorway
  box(dim, v(x, y, z - 5), v(x, y + 4, z + 5), "minecraft:glass");
  box(dim, v(x, y, z), v(x, y + 1, z + 1), "minecraft:air");
  // West room: benches
  box(dim, v(x - 7, y, z - 5), v(x - 2, y, z - 5), "minecraft:quartz_block");
  set(dim, v(x - 6, y + 1, z - 5), "minecraft:brewing_stand");
  set(dim, v(x - 4, y + 1, z - 5), "minecraft:flower_pot");
  set(dim, v(x - 7, y, z + 5), "minecraft:cauldron");
  set(dim, v(x - 3, y, z + 5), "belowzero:analysis_table");
  set(dim, v(x - 5, y, z + 5), "minecraft:bookshelf");
  set(dim, v(x - 6, y, z + 5), "minecraft:bookshelf");
  chest(dim, v(x - 2, y, z - 4), "lab");
  chest(dim, v(x - 7, y, z + 2), "lab");
  // East room: sealed vault with a uranium sample leaking radiation
  room(dim, v(x + 4, y - 1, z - 6), v(x + 8, y + 4, z - 2), "minecraft:iron_block");
  box(dim, v(x + 5, y, z - 2), v(x + 5, y + 1, z - 2), "minecraft:iron_bars");
  chest(dim, v(x + 7, y, z - 5), "vault");
  set(dim, v(x + 6, y, z - 5), "belowzero:uranium_ore");
  set(dim, v(x + 7, y, z + 4), "minecraft:barrel");
  chest(dim, v(x + 2, y, z + 5), "lab");
  scatter(dim, v(x - 7, y, z - 5), v(x + 3, y + 4, z + 5), 12, "minecraft:web");
  decay(dim, v(x - 8, y - 1, z - 6), v(x + 8, y + 5, z + 6), 60, {
    "minecraft:white_concrete": ["minecraft:light_gray_concrete", "minecraft:cobblestone", "minecraft:air"],
    "minecraft:glass": ["minecraft:air", "minecraft:air"],
  });
  spawnMobs(dim, v(x - 4, y, z), GHOUL, rand(1, 3));
  if (Math.random() < 0.25) spawnStranded(dim, v(x + 5, y, z + 3));
  return { radius: 9 };
}

// ---------------------------------------------------- metro tunnel
function metro(dim, c) {
  const { x, y, z } = c;
  const L = 32;
  box(dim, v(x - L, y - 1, z - 3), v(x + L, y + 4, z + 3), "minecraft:stone_bricks");
  box(dim, v(x - L, y, z - 2), v(x + L, y + 3, z + 2), "minecraft:air");
  box(dim, v(x - L, y - 1, z - 1), v(x + L, y - 1, z + 1), "minecraft:gravel");
  for (let dx = -L; dx <= L; dx++) {
    if (Math.random() < 0.85) set(dim, v(x + dx, y, z), "minecraft:rail", { rail_direction: 1 });
  }
  // Platform
  box(dim, v(x - 6, y, z + 2), v(x + 6, y, z + 2), "minecraft:polished_andesite");
  chest(dim, v(x - 1, y + 1, z + 2), "metro");
  for (let dx = -L + 4; dx <= L; dx += 8) {
    if (Math.random() < 0.6) set(dim, v(x + dx, y + 3, z), "minecraft:lantern", { hanging: true });
  }
  // A cave-in to dig through
  const cave = rand(-L + 8, L - 14);
  box(dim, v(x + cave, y, z - 2), v(x + cave + 5, y + 3, z + 2), "minecraft:gravel");
  // Abandoned chest minecart
  try {
    const cart = dim.spawnEntity("minecraft:chest_minecart", v(x + rand(-L + 2, -10) + 0.5, y, z + 0.5));
    fillContainer(cart.getComponent("minecraft:inventory")?.container, "metro");
  } catch {
    // ignore
  }
  scatter(dim, v(x - L, y, z - 2), v(x + L, y + 3, z + 2), 20, "minecraft:web");
  decay(dim, v(x - L, y - 1, z - 3), v(x + L, y + 4, z + 3), 120, {
    "minecraft:stone_bricks": ["minecraft:cracked_stone_bricks", "minecraft:mossy_stone_bricks", "minecraft:cobblestone"],
  });
  spawnMobs(dim, v(x + 10, y, z), GHOUL, rand(1, 2));
  spawnMobs(dim, v(x - 12, y, z), CRAWLER, rand(0, 2));
  if (Math.random() < 0.3) spawnStranded(dim, v(x + 3, y + 1, z + 2));
  return { radius: L };
}

// ---------------------------------------------------- surface ruins
const RUIN_WALLS = ["minecraft:stone_bricks", "minecraft:cracked_stone_bricks", "minecraft:mossy_stone_bricks", "minecraft:brick_block", "minecraft:cobblestone"];

function groundY(dim, x, z) {
  try {
    const top = dim.getTopmostBlock({ x, z });
    return top ? top.location.y : undefined;
  } catch {
    return undefined;
  }
}

function ruins(dim, c) {
  const n = rand(2, 4);
  let chestPlaced = false;
  for (let i = 0; i < n; i++) {
    const bx = c.x + rand(-14, 14);
    const bz = c.z + rand(-14, 14);
    const w = rand(5, 9);
    const d = rand(5, 9);
    const gy = groundY(dim, bx, bz);
    if (gy === undefined) continue;
    const y = gy + 1;
    box(dim, v(bx, y - 1, bz), v(bx + w - 1, y - 1, bz + d - 1), "minecraft:coarse_dirt");
    box(dim, v(bx + 1, y, bz + 1), v(bx + w - 2, y + 5, bz + d - 2), "minecraft:air");
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        const edge = dx === 0 || dz === 0 || dx === w - 1 || dz === d - 1;
        if (!edge || Math.random() < 0.3) continue;
        const h = rand(1, 5);
        for (let dy = 0; dy < h; dy++) {
          const block = dy === 2 && Math.random() < 0.2 ? "minecraft:glass_pane" : RUIN_WALLS[rand(0, RUIN_WALLS.length - 1)];
          set(dim, v(bx + dx, y + dy, bz + dz), block);
        }
      }
    }
    scatter(dim, v(bx + 1, y, bz + 1), v(bx + w - 2, y + 2, bz + d - 2), 4, "minecraft:web", true);
    scatter(dim, v(bx + 1, y, bz + 1), v(bx + w - 2, y, bz + d - 2), 3, "minecraft:gravel", true);
    if (!chestPlaced) {
      chest(dim, v(bx + 1, y, bz + 1), "ruins");
      chestPlaced = true;
    }
  }
  // Dead land around the ruins.
  for (let i = 0; i < 60; i++) {
    const px = c.x + rand(-18, 18);
    const pz = c.z + rand(-18, 18);
    const gy = groundY(dim, px, pz);
    if (gy === undefined) continue;
    const id = getId(dim, v(px, gy, pz));
    if (id === "minecraft:grass_block" || id === "minecraft:dirt") {
      set(dim, v(px, gy, pz), Math.random() < 0.5 ? "minecraft:coarse_dirt" : "minecraft:podzol");
      if (Math.random() < 0.3 && getId(dim, v(px, gy + 1, pz)) === "minecraft:air") set(dim, v(px, gy + 1, pz), "minecraft:deadbush");
    }
  }
  spawnMobs(dim, v(c.x, (groundY(dim, c.x, c.z) ?? c.y) + 1, c.z), GHOUL, rand(1, 3));
  return { radius: 20 };
}

// ------------------------------------------------------ radio tower
function radioTower(dim, c) {
  const gy = groundY(dim, c.x, c.z);
  if (gy === undefined) return { radius: 6 };
  const y = gy + 1;
  const { x, z } = c;
  room(dim, v(x - 2, y - 1, z - 2), v(x + 2, y + 3, z + 2), "minecraft:stone_bricks", "minecraft:polished_andesite");
  box(dim, v(x, y, z - 2), v(x, y + 1, z - 2), "minecraft:air"); // doorway
  box(dim, v(x - 2, y + 3, z - 2), v(x + 2, y + 3, z + 2), "minecraft:stone_brick_slab");
  chest(dim, v(x + 1, y, z + 1), "radio");
  set(dim, v(x - 1, y, z + 1), "minecraft:noteblock");
  set(dim, v(x - 1, y + 1, z + 1), "minecraft:redstone_torch");
  // Lattice mast beside the hut
  const mx = x + 4;
  const H = 22;
  for (let dy = 0; dy < H; dy++) {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) set(dim, v(mx + dx, y + dy, z + dz), "minecraft:iron_bars");
    if (dy % 5 === 4) box(dim, v(mx - 1, y + dy, z - 1), v(mx + 1, y + dy, z + 1), "minecraft:iron_bars");
  }
  set(dim, v(mx, y + H, z), "minecraft:iron_block");
  set(dim, v(mx, y + H + 1, z), "minecraft:lightning_rod");
  decay(dim, v(x - 2, y - 1, z - 2), v(x + 2, y + 3, z + 2), 15, {
    "minecraft:stone_bricks": ["minecraft:cracked_stone_bricks", "minecraft:mossy_stone_bricks"],
  });
  // The radio operator who kept broadcasting.
  if (Math.random() < 0.5) spawnStranded(dim, v(x, y, z));
  return { radius: 6 };
}

/**
 * kind: where the anchor Y comes from.
 *   fixed   — underground at the site's precomputed depth
 *   surface — on top of the terrain
 */
export const STRUCTURES = {
  old_shelter: { name: "ملجأ قديم", weight: 30, kind: "fixed", depth: [-40, -24], size: 12, build: oldShelter },
  lab: { name: "مختبر أبحاث", weight: 15, kind: "fixed", depth: [-30, -16], size: 17, build: lab },
  metro: { name: "نفق مترو", weight: 18, kind: "fixed", depth: [-14, -4], size: 34, build: metro },
  ruins: { name: "أطلال سطحية", weight: 25, kind: "surface", size: 22, build: ruins },
  radio: { name: "برج راديو", weight: 12, kind: "surface", size: 8, build: radioTower },
};
