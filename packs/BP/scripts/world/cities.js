// The dead cities. The overworld is cut into 1024x1024 macro cells; most
// hold one ruined city: a grid of 32x32 lots around a centre, with roads,
// sidewalks and a building on every lot. Towers stand in the centre,
// apartments, hospitals, police stations and markets around them, houses,
// gas stations and military checkpoints on the outskirts, and craters
// where the bombs fell. Lots are built from script, one at a time, as
// players come near, so the city appears around them as they explore.
import { BlockPermutation, BlockVolume, system, world } from "@minecraft/server";
import { fillContainer } from "../structures/loot.js";
import { hash } from "../structures/sites.js";
import { spawnCorpse } from "./corpses.js";
import { mapCell } from "./mapmode.js";

const MACRO = 1024;
const CITY_CHANCE = 0.6;
const LOT = 32;
const BUILD_DISTANCE = 96;
const CLEAR_HEIGHT = 48;

export const CITY_NAMES = [
  "مدينة الرماد",
  "الميناء القديم",
  "بوابة الشمال",
  "حي النخيل",
  "المدينة الصناعية",
  "تل الزجاج",
  "الحي الأخير",
  "مدينة الصدى",
  "الضاحية الشرقية",
  "مركز المدينة",
  "حي الجامعة",
  "مدينة الأبراج",
];

// --------------------------------------------------------------- layout
/** The city of a macro cell, or undefined. The spawn cell always has one. */
export function cityOf(mx, mz) {
  if (mapCell(mx, mz, MACRO)) {
    // The ready-made map: one big city in each quarter, around the spawn.
    const R = 5 + Math.floor(hash(mx, mz, 42) * 3); // 5..7 lots
    const cx = mx * MACRO + MACRO / 2 + Math.floor(hash(mx, mz, 44) * 160) - 80;
    const cz = mz * MACRO + MACRO / 2 + Math.floor(hash(mx, mz, 45) * 160) - 80;
    const quarter = (mx + 1) * 2 + (mz + 1);
    const name = CITY_NAMES[(Math.floor(hash(0, 0, 46) * CITY_NAMES.length) + quarter * 3) % CITY_NAMES.length];
    return { id: `${mx},${mz}`, mx, mz, cx, cz, R, name, map: true };
  }
  const spawn = world.getDefaultSpawnLocation();
  const home = Math.floor(spawn.x / MACRO) === mx && Math.floor(spawn.z / MACRO) === mz;
  if (!home && hash(mx, mz, 41) >= CITY_CHANCE) return undefined;
  const R = 3 + Math.floor(hash(mx, mz, 42) * 4); // 3..6 lots: 200..400 blocks across
  let cx;
  let cz;
  if (home) {
    // Close enough to walk to from any shelter near spawn, never on top of it.
    const a = hash(mx, mz, 43) * Math.PI * 2;
    const d = 260 + R * LOT;
    cx = Math.floor(spawn.x + Math.cos(a) * d);
    cz = Math.floor(spawn.z + Math.sin(a) * d);
  } else {
    const margin = R * LOT + 48;
    cx = mx * MACRO + margin + Math.floor(hash(mx, mz, 44) * (MACRO - margin * 2));
    cz = mz * MACRO + margin + Math.floor(hash(mx, mz, 45) * (MACRO - margin * 2));
  }
  const name = CITY_NAMES[Math.floor(hash(mx, mz, 46) * CITY_NAMES.length)];
  return { id: `${mx},${mz}`, mx, mz, cx, cz, R, name };
}

/** Cities whose cell is this one or a neighbour of the cell containing (x, z). */
function citiesNear(x, z) {
  const mx = Math.floor(x / MACRO);
  const mz = Math.floor(z / MACRO);
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const c = cityOf(mx + dx, mz + dz);
      if (c) out.push(c);
    }
  }
  return out;
}

/** The city covering (x, z) (with an extra margin), if any. */
export function inCity(x, z, margin = 0) {
  return citiesNear(x, z).find((c) => Math.hypot(x - c.cx, z - c.cz) <= (c.R + 0.5) * LOT + margin);
}

/** Cities within range, for the terminal's signal scanner. */
export function citiesWithin(x, z, range) {
  return citiesNear(x, z)
    .map((c) => ({ city: c, dist: Math.hypot(c.cx - x, c.cz - z) }))
    .filter((e) => e.dist <= range + e.city.R * LOT);
}

export const lotInCity = (c, i, j) => Math.hypot(i, j) <= c.R + 0.3;

/**
 * A random spot under one of the cities around (x, z): where a new survivor's
 * shelter goes, so climbing out means climbing into the ruins. Each call picks
 * a different city and lot, so players still start apart.
 */
export function randomCitySpot(x, z, cells = 3) {
  const mx = Math.floor(x / MACRO);
  const mz = Math.floor(z / MACRO);
  const cities = [];
  for (let dx = -cells; dx <= cells; dx++) {
    for (let dz = -cells; dz <= cells; dz++) {
      const c = cityOf(mx + dx, mz + dz);
      if (c) cities.push(c);
    }
  }
  // In the ready-made map, only its own (pre-built) cities.
  if (cities.some((c) => c.map)) cities.splice(0, cities.length, ...cities.filter((c) => c.map));
  if (!cities.length) return undefined;
  const c = cities[Math.floor(Math.random() * cities.length)];
  const reach = Math.max(1, c.R - 1);
  for (let tries = 0; tries < 20; tries++) {
    const i = Math.floor(Math.random() * (reach * 2 + 1)) - reach;
    const j = Math.floor(Math.random() * (reach * 2 + 1)) - reach;
    if (!lotInCity(c, i, j) || Math.hypot(i, j) > reach) continue;
    return {
      x: c.cx + i * LOT + Math.floor(Math.random() * 17) - 8,
      z: c.cz + j * LOT + Math.floor(Math.random() * 17) - 8,
      city: c,
    };
  }
  return { x: c.cx, z: c.cz, city: c };
}

/** What stands on a lot. Depends on how close it is to the centre. */
export function lotType(c, i, j) {
  const d = Math.hypot(i, j) / (c.R + 0.3);
  const r = hash(c.mx * 64 + i, c.mz * 64 + j, 47);
  if (r < 0.07) return "crater";
  if (d < 0.38) return r < 0.72 ? "tower" : r < 0.86 ? "office" : "park";
  if (d < 0.72) {
    if (r < 0.32) return "apartment";
    if (r < 0.44) return "hospital";
    if (r < 0.56) return "police";
    if (r < 0.7) return "market";
    if (r < 0.82) return "office";
    return "park";
  }
  if (r < 0.4) return "houses";
  if (r < 0.55) return "gas";
  if (r < 0.72) return "military";
  if (r < 0.86) return "apartment";
  return "park";
}

// ------------------------------------------------------------- registry
const status = new Map();
const lotKey = (c, i, j) => `bz:L:${c.id}:${i},${j}`;

function lotStatus(c, i, j) {
  const k = lotKey(c, i, j);
  if (!status.has(k)) status.set(k, world.getDynamicProperty(k));
  return status.get(k);
}

function setLotStatus(c, i, j, v) {
  const k = lotKey(c, i, j);
  status.set(k, v);
  world.setDynamicProperty(k, v);
}

function cityY(c) {
  const v = world.getDynamicProperty(`bz:cy:${c.id}`);
  return typeof v === "number" ? v : undefined;
}

// ------------------------------------------------------------ primitives
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const P = (x, y, z) => ({ x, y, z });

/** Fill a box, split so no single call is too large. Falls back on unknown ids. */
function F(dim, x0, y0, z0, x1, y1, z1, block, fallback = "minecraft:stone_bricks") {
  const [ax, bx] = x0 <= x1 ? [x0, x1] : [x1, x0];
  const [ay, by] = y0 <= y1 ? [y0, y1] : [y1, y0];
  const [az, bz] = z0 <= z1 ? [z0, z1] : [z1, z0];
  const layer = (bx - ax + 1) * (bz - az + 1);
  const step = Math.max(1, Math.floor(30000 / layer));
  for (let y = ay; y <= by; y += step) {
    const vol = new BlockVolume(P(ax, y, az), P(bx, Math.min(by, y + step - 1), bz));
    try {
      dim.fillBlocks(vol, block);
    } catch {
      try {
        dim.fillBlocks(vol, fallback);
      } catch {
        // outside the world or unloaded: skip
      }
    }
  }
}

function S(dim, x, y, z, block, states) {
  try {
    if (states) dim.setBlockPermutation(P(x, y, z), BlockPermutation.resolve(block, states));
    else dim.setBlockType(P(x, y, z), block);
  } catch {
    // unknown id/state on this version
  }
}

function id(dim, x, y, z) {
  try {
    return dim.getBlock(P(x, y, z))?.typeId;
  } catch {
    return undefined;
  }
}

/** Carve a rough sphere of air (blast damage). */
function blast(dim, cx, cy, cz, r) {
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dy * dy + dz * dz > r * r + Math.random() * r) continue;
        if (cy + dy <= cy - r + 1 && Math.random() < 0.5) continue;
        S(dim, cx + dx, cy + dy, cz + dz, "minecraft:air");
      }
    }
  }
}

/** Replace random blocks of a box that match `from` (soot, cracks, rust). */
function weather(dim, x0, y0, z0, x1, y1, z1, count, rules) {
  for (let n = 0; n < count; n++) {
    const x = rnd(x0, x1);
    const y = rnd(y0, y1);
    const z = rnd(z0, z1);
    const to = rules[id(dim, x, y, z)];
    if (to) S(dim, x, y, z, pick(to));
  }
}

/** Put loose blocks on the ground (rubble, ash, cobwebs). */
function litter(dim, x0, z0, x1, z1, y, count, blocks) {
  for (let n = 0; n < count; n++) {
    const x = rnd(x0, x1);
    const z = rnd(z0, z1);
    if (id(dim, x, y, z) !== "minecraft:air") continue;
    const below = id(dim, x, y - 1, z);
    if (!below || below === "minecraft:air") continue;
    S(dim, x, y, z, pick(blocks));
  }
}

function lootChest(dim, x, y, z, table, block = "minecraft:chest") {
  S(dim, x, y, z, block, block === "minecraft:barrel" ? { facing_direction: 1 } : undefined);
  try {
    fillContainer(dim.getBlock(P(x, y, z))?.getComponent("minecraft:inventory")?.container, table);
  } catch {
    // no container: placement failed
  }
}

function corpse(dim, x, y, z, kind) {
  if (id(dim, x, y, z) !== "minecraft:air") return;
  spawnCorpse(dim, P(x, y, z), kind);
}

function ghouls(dim, x, y, z, n) {
  for (let k = 0; k < n; k++) {
    try {
      dim.spawnEntity("belowzero:ghoul", P(x + Math.random() * 4 - 2, y, z + Math.random() * 4 - 2));
    } catch {
      // peaceful or unloaded
    }
  }
}

const SOOT = (wall) => ({ [wall]: ["minecraft:coal_block", "minecraft:blackstone", "minecraft:air", "minecraft:cobblestone"] });
const RUBBLE = ["minecraft:gravel", "minecraft:cobblestone", "belowzero:ash", "minecraft:andesite", "minecraft:coarse_dirt"];

// --------------------------------------------------------- street items
/** Paint jobs of burnt-out cars: [full block, slab, stairs]. Waxed copper
 *  stays rust-green and never weathers further. */
const CAR_PAINT = [
  ["minecraft:waxed_weathered_cut_copper", "minecraft:waxed_weathered_cut_copper_slab", "minecraft:waxed_weathered_cut_copper_stairs"],
  ["minecraft:waxed_exposed_cut_copper", "minecraft:waxed_exposed_cut_copper_slab", "minecraft:waxed_exposed_cut_copper_stairs"],
  ["minecraft:polished_deepslate", "minecraft:polished_deepslate_slab", "minecraft:polished_deepslate_stairs"],
  ["minecraft:polished_andesite", "minecraft:polished_andesite_slab", "minecraft:polished_andesite_stairs"],
  ["minecraft:polished_blackstone", "minecraft:polished_blackstone_slab", "minecraft:polished_blackstone_stairs"],
];

/** A burnt-out car, 3 wide and 5 long, along the x or z axis: tyres, a low
 *  hood and trunk, a sloped windscreen, a cabin with shattered windows and
 *  a crushed roof. Some are scorched black or still smouldering. */
function car(dim, x, y, z, alongX) {
  const [block, slab, stairs] = pick(CAR_PAINT);
  const burnt = Math.random() < 0.3;
  const flip = Math.random() < 0.5; // which end is the front
  const L = 5;
  const at = (a, b, h, blk, states) => {
    const aa = flip ? L - 1 - a : a;
    if (alongX) S(dim, x + aa, y + h, z + b, blk, states);
    else S(dim, x + b, y + h, z + aa, blk, states);
  };
  // the windscreen rises toward the back of the car
  const toBack = alongX ? (flip ? 1 : 0) : (flip ? 3 : 2);
  const paint = (a, b, h, kind) => {
    const scorch = burnt && Math.random() < 0.45;
    if (kind === "slab") at(a, b, h, scorch ? "minecraft:blackstone_slab" : slab, { "minecraft:vertical_half": "bottom" });
    else if (kind === "stairs") at(a, b, h, scorch ? "minecraft:blackstone_stairs" : stairs, { weirdo_direction: toBack, upside_down_bit: false });
    else at(a, b, h, scorch ? "minecraft:coal_block" : block);
  };
  for (let a = 0; a < L; a++) {
    for (let b = 0; b < 3; b++) {
      const wheel = (a === 1 || a === 3) && b !== 1;
      if (wheel) at(a, b, 0, Math.random() < 0.2 ? "minecraft:coal_block" : "minecraft:polished_blackstone");
      else if (a === 0 || a === 4) paint(a, b, 0, "slab"); // bumpers
      else paint(a, b, 0, "block");
    }
  }
  for (let b = 0; b < 3; b++) {
    paint(1, b, 1, "stairs"); // hood + windscreen frame
    paint(4, b, 1, "slab"); // trunk lid
    // cabin: shattered side windows, open interior
    for (const a of [2, 3]) {
      if (b === 1) at(a, b, 1, "minecraft:air");
      else at(a, b, 1, Math.random() < 0.4 ? "minecraft:glass_pane" : "minecraft:air");
      // roof, partly caved in
      if (Math.random() < 0.8) paint(a, b, 2, "slab");
    }
  }
  if (burnt && Math.random() < 0.5) at(2, 1, 1, "minecraft:campfire");
  else if (Math.random() < 0.3) at(3, 1, 1, "minecraft:web");
}

function streetLamp(dim, x, y, z) {
  const h = Math.random() < 0.25 ? rnd(1, 2) : 5;
  F(dim, x, y, z, x, y + h - 1, z, "minecraft:iron_bars");
  if (h === 5) S(dim, x, y + 5, z, "minecraft:redstone_lamp");
}

// --------------------------------------------------------------- ground
/** Flatten and clear a lot, then lay roads, sidewalks and dead ground. */
function* groundwork(dim, ox, oz, gy) {
  F(dim, ox, gy + 1, oz, ox + 31, gy + CLEAR_HEIGHT, oz + 31, "minecraft:air");
  yield;
  F(dim, ox, gy - 5, oz, ox + 31, gy - 1, oz + 31, "minecraft:stone");
  F(dim, ox, gy, oz, ox + 31, gy, oz + 31, "minecraft:coarse_dirt");
  yield;
  // Roads on the lot's west and north edges join into a grid.
  F(dim, ox, gy, oz, ox + 6, gy, oz + 31, "minecraft:black_concrete");
  F(dim, ox, gy, oz, ox + 31, gy, oz + 6, "minecraft:black_concrete");
  for (let k = 0; k < 32; k++) {
    if (k % 6 < 3 && k > 6) {
      S(dim, ox + 3, gy, oz + k, "minecraft:yellow_concrete");
      S(dim, ox + k, gy, oz + 3, "minecraft:yellow_concrete");
    }
  }
  // Sidewalks around the building area.
  for (const [a, b, c2, d] of [
    [ox + 7, oz + 7, ox + 7, oz + 31],
    [ox + 7, oz + 7, ox + 31, oz + 7],
    [ox + 31, oz + 7, ox + 31, oz + 31],
    [ox + 7, oz + 31, ox + 31, oz + 31],
  ]) {
    F(dim, a, gy, b, c2, gy, d, "minecraft:polished_andesite", "minecraft:smooth_stone");
  }
  yield;
  // Cracks, potholes and ash on the asphalt.
  weather(dim, ox, gy, oz, ox + 31, gy, oz + 31, 140, {
    "minecraft:black_concrete": ["minecraft:blackstone", "minecraft:gravel", "belowzero:ash", "minecraft:cobbled_deepslate"],
    "minecraft:polished_andesite": ["minecraft:andesite", "minecraft:gravel", "minecraft:cracked_stone_bricks"],
    "minecraft:coarse_dirt": ["belowzero:ash", "minecraft:podzol", "minecraft:gravel"],
  });
  streetLamp(dim, ox + 7, gy + 1, oz + 7);
  yield;
}

/** Cars, corpses, rubble and fires on the lot's roads. */
function* streets(dim, ox, oz, gy) {
  for (let n = rnd(0, 2); n > 0; n--) {
    if (Math.random() < 0.5) car(dim, ox + rnd(1, 3), gy + 1, oz + rnd(8, 25), false);
    else car(dim, ox + rnd(8, 25), gy + 1, oz + rnd(1, 3), true);
  }
  litter(dim, ox, oz, ox + 31, oz + 31, gy + 1, 30, RUBBLE);
  litter(dim, ox, oz, ox + 31, oz + 31, gy + 1, 4, ["minecraft:deadbush", "minecraft:web"]);
  if (Math.random() < 0.3) S(dim, ox + rnd(1, 5), gy + 1, oz + rnd(10, 28), "minecraft:campfire");
  yield;
  for (let n = rnd(0, 3); n > 0; n--) corpse(dim, ox + rnd(0, 7), gy + 1, oz + rnd(8, 30), pick(["civilian", "civilian", "soldier"]));
  if (Math.random() < 0.3) ghouls(dim, ox + 3, gy + 1, oz + 16, rnd(1, 2));
  yield;
}

// ------------------------------------------------------------ buildings
const WINDOW = ["minecraft:gray_stained_glass_pane", "minecraft:light_blue_stained_glass_pane", "minecraft:glass_pane", "minecraft:black_stained_glass_pane"];

/**
 * A multi-storey block: shell, floors every 4 blocks, window bands,
 * a scaffolding stairwell and a doorway on the north side.
 */
function* storeys(dim, x0, z0, x1, z1, gy, floors, wall, glass, floorBlock, pillarStep = 3) {
  const top = gy + floors * 4;
  F(dim, x0, gy, z0, x1, top, z1, wall);
  F(dim, x0 + 1, gy + 1, z0 + 1, x1 - 1, top - 1, z1 - 1, "minecraft:air");
  yield;
  for (let f = 0; f < floors; f++) {
    const fy = gy + f * 4;
    if (f > 0) F(dim, x0 + 1, fy, z0 + 1, x1 - 1, fy, z1 - 1, floorBlock);
    // window band
    F(dim, x0, fy + 2, z0, x1, fy + 3, z0, glass);
    F(dim, x0, fy + 2, z1, x1, fy + 3, z1, glass);
    F(dim, x0, fy + 2, z0, x0, fy + 3, z1, glass);
    F(dim, x1, fy + 2, z0, x1, fy + 3, z1, glass);
    for (let x = x0; x <= x1; x += pillarStep) {
      F(dim, x, fy + 2, z0, x, fy + 3, z0, wall);
      F(dim, x, fy + 2, z1, x, fy + 3, z1, wall);
    }
    for (let z = z0; z <= z1; z += pillarStep) {
      F(dim, x0, fy + 2, z, x0, fy + 3, z, wall);
      F(dim, x1, fy + 2, z, x1, fy + 3, z, wall);
    }
    if (Math.random() < 0.5) S(dim, Math.floor((x0 + x1) / 2), fy + 4 - 1, Math.floor((z0 + z1) / 2), "minecraft:redstone_lamp");
    if (f % 3 === 2) yield;
  }
  F(dim, x0 + 2, gy + 1, z0 + 2, x0 + 2, top - 1, z0 + 2, "minecraft:scaffolding");
  const mid = Math.floor((x0 + x1) / 2);
  F(dim, mid - 1, gy + 1, z0, mid + 1, gy + 3, z0, "minecraft:air");
  yield;
  return top;
}

/** Bombed: chunks blown out of the facade and the top. */
function* ruin(dim, x0, z0, x1, z1, gy, top, wall, blasts) {
  for (let n = 0; n < blasts; n++) {
    const side = rnd(0, 3);
    const y = rnd(gy + 4, top);
    const x = side === 0 ? x0 : side === 1 ? x1 : rnd(x0, x1);
    const z = side === 2 ? z0 : side === 3 ? z1 : rnd(z0, z1);
    blast(dim, x, y, z, rnd(2, 4));
    if (n % 2 === 1) yield;
  }
  // Collapsed top: one corner sheared off, ragged columns.
  const cut = rnd(4, Math.max(5, Math.floor((top - gy) / 3)));
  const cx = Math.random() < 0.5 ? x0 : x1 - rnd(3, 6);
  const cz = Math.random() < 0.5 ? z0 : z1 - rnd(3, 6);
  F(dim, cx, top - cut, cz, cx + rnd(3, 6), top, cz + rnd(3, 6), "minecraft:air");
  for (let n = 0; n < 14; n++) {
    const x = rnd(x0, x1);
    const z = rnd(z0, z1);
    F(dim, x, top - rnd(0, 4), z, x, top, z, "minecraft:air");
  }
  yield;
  weather(dim, x0, gy, z0, x1, top, z1, 200, SOOT(wall));
  // Rubble heaps at the foot of the walls.
  litter(dim, x0 - 2, z0 - 2, x1 + 2, z1 + 2, gy + 1, 40, RUBBLE);
  yield;
}

/** Furnish floors: loot containers, dead residents, fires. */
function* interiors(dim, x0, z0, x1, z1, gy, floors, table, kinds, perFloor = 1) {
  for (let f = 0; f < floors; f++) {
    const fy = gy + f * 4 + 1;
    for (let n = 0; n < perFloor; n++) {
      if (Math.random() < 0.55) {
        const x = Math.random() < 0.5 ? x0 + 1 : x1 - 1;
        const z = rnd(z0 + 2, z1 - 1);
        if (id(dim, x, fy - 1, z) !== "minecraft:air") lootChest(dim, x, fy, z, table, Math.random() < 0.4 ? "minecraft:barrel" : "minecraft:chest");
      }
    }
    if (Math.random() < 0.35) corpse(dim, rnd(x0 + 2, x1 - 2), fy, rnd(z0 + 2, z1 - 2), pick(kinds));
    if (Math.random() < 0.15) S(dim, rnd(x0 + 3, x1 - 3), fy, rnd(z0 + 3, z1 - 3), "minecraft:campfire");
    litter(dim, x0 + 1, z0 + 1, x1 - 1, z1 - 1, fy, 3, ["minecraft:web", "minecraft:gravel", "belowzero:ash"]);
    if (f % 2 === 1) yield;
  }
}

function* tower(dim, ax, az, gy, c, i, j) {
  const d = Math.hypot(i, j) / (c.R + 0.3);
  const w = rnd(13, 19);
  const x0 = ax + Math.floor((21 - w) / 2);
  const z0 = az + Math.floor((21 - w) / 2);
  const x1 = x0 + w - 1;
  const z1 = z0 + w - 1;
  const floors = Math.min(11, Math.max(6, Math.round((1 - d) * 9 + rnd(1, 3))));
  const wall = pick(["minecraft:light_gray_concrete", "minecraft:gray_concrete", "minecraft:white_concrete", "minecraft:cyan_terracotta"]);
  const top = yield* storeys(dim, x0, z0, x1, z1, gy, floors, wall, pick(WINDOW), "minecraft:smooth_stone", 3);
  yield* interiors(dim, x0, z0, x1, z1, gy, floors, "office", ["civilian", "scientist", "civilian"]);
  yield* ruin(dim, x0, z0, x1, z1, gy, top, wall, rnd(4, 8));
}

function* office(dim, ax, az, gy) {
  const x0 = ax + 1;
  const z0 = az + 2;
  const x1 = ax + 19;
  const z1 = az + 16;
  const floors = rnd(3, 5);
  const wall = pick(["minecraft:stone_bricks", "minecraft:light_gray_concrete", "minecraft:smooth_stone"]);
  const top = yield* storeys(dim, x0, z0, x1, z1, gy, floors, wall, pick(WINDOW), "minecraft:polished_andesite", 4);
  yield* interiors(dim, x0, z0, x1, z1, gy, floors, "office", ["civilian", "scientist"], 2);
  yield* ruin(dim, x0, z0, x1, z1, gy, top, wall, rnd(2, 5));
}

function* apartment(dim, ax, az, gy) {
  const x0 = ax + rnd(1, 3);
  const z0 = az + rnd(1, 3);
  const x1 = x0 + rnd(11, 15);
  const z1 = z0 + rnd(9, 13);
  const floors = rnd(3, 5);
  const wall = pick(["minecraft:brick_block", "minecraft:white_terracotta", "minecraft:light_gray_terracotta", "minecraft:sandstone"]);
  const top = yield* storeys(dim, x0, z0, x1, z1, gy, floors, wall, "minecraft:glass_pane", "minecraft:spruce_planks", 2);
  // Balconies on the street side.
  for (let f = 1; f < floors; f++) {
    for (let x = x0 + 2; x < x1 - 1; x += 4) {
      F(dim, x, gy + f * 4, z0 - 1, x + 1, gy + f * 4, z0 - 1, "minecraft:smooth_stone");
      F(dim, x, gy + f * 4 + 1, z0 - 1, x + 1, gy + f * 4 + 1, z0 - 1, "minecraft:iron_bars");
    }
  }
  yield;
  yield* interiors(dim, x0, z0, x1, z1, gy, floors, "apartment", ["civilian"], 2);
  yield* ruin(dim, x0, z0, x1, z1, gy, top, wall, rnd(2, 4));
}

function* hospital(dim, ax, az, gy) {
  const x0 = ax;
  const z0 = az + 2;
  const x1 = ax + 20;
  const z1 = az + 16;
  const floors = 3;
  const top = yield* storeys(dim, x0, z0, x1, z1, gy, floors, "minecraft:white_concrete", "minecraft:light_blue_stained_glass_pane", "minecraft:white_concrete", 3);
  // Red cross over the entrance.
  const mx = Math.floor((x0 + x1) / 2);
  F(dim, mx - 2, top - 2, z0, mx + 2, top - 2, z0, "minecraft:red_concrete");
  F(dim, mx, top - 4, z0, mx, top, z0, "minecraft:red_concrete");
  // Wards: beds of wool with blankets.
  for (let f = 0; f < floors; f++) {
    const fy = gy + f * 4 + 1;
    for (let x = x0 + 3; x < x1 - 2; x += 3) {
      S(dim, x, fy, z1 - 2, "minecraft:white_wool");
      S(dim, x, fy, z1 - 3, "minecraft:white_wool");
      if (Math.random() < 0.3) corpse(dim, x, fy, z1 - 4, pick(["civilian", "hazmat", "scientist"]));
    }
    S(dim, x0 + 2, fy, z0 + 2 + rnd(1, 3), "minecraft:cauldron");
    S(dim, x1 - 2, fy, z0 + 2, "minecraft:brewing_stand");
  }
  yield;
  yield* interiors(dim, x0, z0, x1, z1, gy, floors, "hospital", ["hazmat", "scientist"], 2);
  yield* ruin(dim, x0, z0, x1, z1, gy, top, "minecraft:white_concrete", rnd(2, 4));
}

function* police(dim, ax, az, gy) {
  const x0 = ax + 2;
  const z0 = az + 2;
  const x1 = ax + 16;
  const z1 = az + 14;
  const top = yield* storeys(dim, x0, z0, x1, z1, gy, 2, "minecraft:light_gray_concrete", "minecraft:iron_bars", "minecraft:polished_andesite", 2);
  F(dim, x0, top, z0, x1, top, z1, "minecraft:blue_concrete");
  // Holding cells along the back wall.
  for (let x = x0 + 2; x < x1 - 2; x += 4) F(dim, x, gy + 1, z1 - 4, x, gy + 3, z1 - 1, "minecraft:iron_bars");
  yield;
  yield* interiors(dim, x0, z0, x1, z1, gy, 2, "police", ["soldier", "civilian"], 2);
  yield* ruin(dim, x0, z0, x1, z1, gy, top, "minecraft:light_gray_concrete", rnd(1, 3));
}

function* market(dim, ax, az, gy) {
  const x0 = ax;
  const z0 = az + 2;
  const x1 = ax + 20;
  const z1 = az + 18;
  F(dim, x0, gy, z0, x1, gy + 6, z1, "minecraft:light_gray_concrete");
  F(dim, x0 + 1, gy + 1, z0 + 1, x1 - 1, gy + 5, z1 - 1, "minecraft:air");
  F(dim, x0 + 1, gy, z0 + 1, x1 - 1, gy, z1 - 1, "minecraft:white_concrete");
  // Shattered shop front.
  F(dim, x0 + 1, gy + 1, z0, x1 - 1, gy + 4, z0, "minecraft:air");
  for (let x = x0 + 1; x < x1; x++) if (Math.random() < 0.3) S(dim, x, gy + rnd(1, 4), z0, "minecraft:glass_pane");
  yield;
  // Aisles of shelves; some still hold something.
  for (let x = x0 + 3; x < x1 - 2; x += 4) {
    for (let z = z0 + 4; z < z1 - 2; z++) {
      if (Math.random() < 0.12) continue;
      if (Math.random() < 0.15) lootChest(dim, x, gy + 1, z, "market", "minecraft:barrel");
      else S(dim, x, gy + 1, z, Math.random() < 0.5 ? "minecraft:barrel" : "minecraft:bookshelf", undefined);
      if (Math.random() < 0.6) S(dim, x, gy + 2, z, "minecraft:barrel");
    }
  }
  yield;
  // The roof caved in.
  for (let n = 0; n < rnd(2, 4); n++) blast(dim, rnd(x0 + 3, x1 - 3), gy + 6, rnd(z0 + 3, z1 - 3), rnd(2, 4));
  litter(dim, x0 + 1, z0 + 1, x1 - 1, z1 - 1, gy + 1, 25, RUBBLE);
  for (let n = rnd(1, 3); n > 0; n--) corpse(dim, rnd(x0 + 2, x1 - 2), gy + 1, rnd(z0 + 2, z1 - 2), "civilian");
  weather(dim, x0, gy, z0, x1, gy + 6, z1, 60, SOOT("minecraft:light_gray_concrete"));
  yield;
}

function* gas(dim, ax, az, gy) {
  // Canopy over the pumps.
  const x0 = ax + 2;
  const z0 = az + 2;
  for (const [x, z] of [[x0, z0], [x0 + 10, z0], [x0, z0 + 8], [x0 + 10, z0 + 8]]) F(dim, x, gy + 1, z, x, gy + 5, z, "minecraft:smooth_stone");
  F(dim, x0, gy + 6, z0, x0 + 10, gy + 6, z0 + 8, "minecraft:white_concrete");
  F(dim, x0, gy + 6, z0 + 4, x0 + 10, gy + 6, z0 + 4, "minecraft:red_concrete");
  for (const x of [x0 + 3, x0 + 7]) {
    S(dim, x, gy + 1, z0 + 4, "minecraft:iron_block");
    S(dim, x, gy + 2, z0 + 4, "minecraft:polished_blackstone");
  }
  yield;
  // The little shop behind.
  const sx = ax + 4;
  const sz = az + 13;
  F(dim, sx, gy, sz, sx + 10, gy + 4, sz + 6, "minecraft:white_terracotta");
  F(dim, sx + 1, gy + 1, sz + 1, sx + 9, gy + 3, sz + 5, "minecraft:air");
  F(dim, sx + 4, gy + 1, sz, sx + 5, gy + 2, sz, "minecraft:air");
  lootChest(dim, sx + 1, gy + 1, sz + 5, "gas", "minecraft:barrel");
  lootChest(dim, sx + 9, gy + 1, sz + 5, "gas", "minecraft:barrel");
  yield;
  // It burned.
  blast(dim, x0 + rnd(2, 8), gy + 6, z0 + rnd(2, 6), 3);
  S(dim, x0 + 3, gy + 1, z0 + 6, "minecraft:campfire");
  if (Math.random() < 0.6) car(dim, x0 + 4, gy + 1, z0 + 1, true);
  weather(dim, ax, gy, az, ax + 21, gy + 6, az + 21, 60, { "minecraft:white_concrete": ["minecraft:coal_block", "minecraft:air"], "minecraft:white_terracotta": ["minecraft:blackstone"] });
  corpse(dim, x0 + 5, gy + 1, z0 + 6, "civilian");
  yield;
}

function* military(dim, ax, az, gy) {
  // Sandbag ring with barbed wire and a gap facing the road.
  const x0 = ax + 1;
  const z0 = az + 1;
  const x1 = ax + 19;
  const z1 = az + 19;
  for (const [a, b, c2, d] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
    F(dim, a, gy + 1, b, c2, gy + 2, d, "minecraft:mud_bricks", "minecraft:packed_mud");
    F(dim, a, gy + 3, b, c2, gy + 3, d, "minecraft:web");
  }
  F(dim, x0 + 8, gy + 1, z0, x0 + 10, gy + 3, z0, "minecraft:air");
  yield;
  // Tents.
  for (const [tx, tz] of [[x0 + 3, z0 + 4], [x0 + 11, z0 + 4], [x0 + 3, z0 + 12]]) {
    F(dim, tx, gy + 1, tz, tx + 4, gy + 2, tz + 4, "minecraft:green_wool");
    F(dim, tx + 1, gy + 3, tz, tx + 3, gy + 3, tz + 4, "minecraft:green_wool");
    F(dim, tx + 1, gy + 1, tz + 1, tx + 3, gy + 2, tz + 3, "minecraft:air");
    F(dim, tx + 2, gy + 1, tz, tx + 2, gy + 2, tz, "minecraft:air");
    lootChest(dim, tx + 1, gy + 1, tz + 3, "military", "minecraft:barrel");
  }
  yield;
  // Watchtower and a floodlight.
  const wx = x1 - 4;
  const wz = z1 - 4;
  for (const [dx, dz] of [[0, 0], [2, 0], [0, 2], [2, 2]]) F(dim, wx + dx, gy + 1, wz + dz, wx + dx, gy + 6, wz + dz, "minecraft:spruce_log");
  F(dim, wx - 1, gy + 7, wz - 1, wx + 3, gy + 7, wz + 3, "minecraft:spruce_planks");
  F(dim, wx + 1, gy + 1, wz + 1, wx + 1, gy + 6, wz + 1, "minecraft:scaffolding");
  S(dim, wx + 1, gy + 8, wz + 1, "minecraft:redstone_lamp");
  lootChest(dim, wx + 2, gy + 8, wz + 2, "military");
  for (let n = rnd(2, 4); n > 0; n--) corpse(dim, rnd(x0 + 2, x1 - 2), gy + 1, rnd(z0 + 2, z1 - 2), "soldier");
  // Concrete barriers on the road outside.
  for (let z = az - 1; z > az - 8; z -= 3) S(dim, ax + rnd(-6, -2), gy + 1, z, "minecraft:smooth_stone");
  litter(dim, x0, z0, x1, z1, gy + 1, 15, ["minecraft:gravel", "belowzero:ash"]);
  yield;
}

function* houses(dim, ax, az, gy) {
  for (const [hx, hz] of [[ax + 1, az + 1], [ax + 11, az + 11]]) {
    const wall = pick(["minecraft:spruce_planks", "minecraft:brick_block", "minecraft:birch_planks", "minecraft:stone_bricks"]);
    F(dim, hx, gy, hz, hx + 8, gy + 7, hz + 8, wall);
    F(dim, hx + 1, gy + 1, hz + 1, hx + 7, gy + 6, hz + 7, "minecraft:air");
    F(dim, hx + 1, gy + 4, hz + 1, hx + 7, gy + 4, hz + 7, "minecraft:oak_planks");
    // windows and door
    for (const fy of [gy + 2, gy + 6]) {
      F(dim, hx + 2, fy, hz, hx + 3, fy, hz, "minecraft:glass_pane");
      F(dim, hx + 5, fy, hz + 8, hx + 6, fy, hz + 8, "minecraft:glass_pane");
    }
    F(dim, hx + 5, gy + 1, hz, hx + 5, gy + 2, hz, "minecraft:air");
    S(dim, hx + 2, gy + 5, hz + 2, "minecraft:scaffolding");
    S(dim, hx + 2, gy + 4, hz + 2, "minecraft:scaffolding");
    S(dim, hx + 2, gy + 3, hz + 2, "minecraft:scaffolding");
    S(dim, hx + 2, gy + 2, hz + 2, "minecraft:scaffolding");
    S(dim, hx + 2, gy + 1, hz + 2, "minecraft:scaffolding");
    // stepped roof
    for (let k = 0; k < 3; k++) F(dim, hx + k, gy + 8 + k, hz + k, hx + 8 - k, gy + 8 + k, hz + 8 - k, "minecraft:deepslate_tiles", "minecraft:cobbled_deepslate");
    lootChest(dim, hx + 7, gy + 1, hz + 7, "apartment");
    if (Math.random() < 0.5) corpse(dim, hx + 4, gy + 5, hz + 4, "civilian");
    yield;
    blast(dim, hx + rnd(0, 8), gy + rnd(4, 9), hz + rnd(0, 8), rnd(2, 4));
    weather(dim, hx, gy, hz, hx + 8, gy + 10, hz + 8, 50, SOOT(wall));
    yield;
  }
  // Dead garden.
  for (let n = 0; n < 3; n++) {
    const tx = ax + rnd(12, 19);
    const tz = az + rnd(1, 8);
    F(dim, tx, gy + 1, tz, tx, gy + rnd(3, 5), tz, "minecraft:dark_oak_log");
  }
}

function* park(dim, ax, az, gy) {
  F(dim, ax, gy, az, ax + 20, gy, az + 20, "minecraft:podzol");
  weather(dim, ax, gy, az, ax + 20, gy, az + 20, 120, { "minecraft:podzol": ["belowzero:ash", "minecraft:coarse_dirt", "minecraft:gravel"] });
  yield;
  // Dead trees: bare trunks with a few branches.
  for (let n = rnd(4, 7); n > 0; n--) {
    const tx = ax + rnd(2, 18);
    const tz = az + rnd(2, 18);
    const h = rnd(4, 8);
    F(dim, tx, gy + 1, tz, tx, gy + h, tz, pick(["minecraft:dark_oak_log", "minecraft:oak_log", "minecraft:mangrove_log"]));
    for (let b = 0; b < 3; b++) {
      const dx = rnd(-1, 1);
      const dz = dx === 0 ? pick([-1, 1]) : 0;
      S(dim, tx + dx, gy + rnd(3, h), tz + dz, "minecraft:dark_oak_fence");
    }
  }
  litter(dim, ax, az, ax + 20, az + 20, gy + 1, 20, ["minecraft:deadbush", "minecraft:deadbush", "minecraft:bone_block", "minecraft:gravel"]);
  yield;
  // A fountain that no longer runs.
  const fx = ax + 10;
  const fz = az + 10;
  F(dim, fx - 2, gy, fz - 2, fx + 2, gy + 1, fz + 2, "minecraft:stone_bricks");
  F(dim, fx - 1, gy + 1, fz - 1, fx + 1, gy + 1, fz + 1, "belowzero:ash");
  for (let n = rnd(1, 3); n > 0; n--) corpse(dim, ax + rnd(2, 18), gy + 1, az + rnd(2, 18), "civilian");
  yield;
}

function* crater(dim, ox, oz, gy) {
  const cx = ox + 16;
  const cz = oz + 16;
  const r = rnd(10, 14);
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > r) continue;
      const depth = Math.round(Math.sqrt(r * r - d * d) * 0.55);
      F(dim, cx + dx, gy - depth + 1, cz + dz, cx + dx, gy + 4, cz + dz, "minecraft:air");
      const floor = depth > r * 0.4 ? pick(["minecraft:blackstone", "belowzero:ash", "minecraft:basalt", "minecraft:magma"]) : pick(["belowzero:ash", "minecraft:gravel", "minecraft:coarse_dirt"]);
      S(dim, cx + dx, gy - depth, cz + dz, floor);
    }
    if (dx % 4 === 0) yield;
  }
  // Raised rim of thrown-out rock.
  for (let a = 0; a < 360; a += 6) {
    const x = cx + Math.round(Math.cos((a * Math.PI) / 180) * (r + 1));
    const z = cz + Math.round(Math.sin((a * Math.PI) / 180) * (r + 1));
    F(dim, x, gy + 1, z, x, gy + rnd(0, 2), z, pick(RUBBLE));
  }
  // The core still glows: a radiation hotspot.
  const deep = gy - Math.round(r * 0.55);
  S(dim, cx, deep, cz, "belowzero:uranium_ore");
  S(dim, cx + 1, deep, cz, "belowzero:uranium_ore");
  for (let n = rnd(1, 3); n > 0; n--) corpse(dim, cx + rnd(-r + 3, r - 3), gy + 1, cz + rnd(-r + 3, r - 3), "civilian");
  yield;
}

const BUILDINGS = { tower, office, apartment, hospital, police, market, gas, military, houses, park };

/** Build one lot: ground, roads, building, street life. */
/** Exported for tools/worldgen, which builds the map cities offline. */
export function* buildLot(dim, c, i, j, gy) {
  const ox = c.cx + i * LOT - LOT / 2;
  const oz = c.cz + j * LOT - LOT / 2;
  const type = lotType(c, i, j);
  yield* groundwork(dim, ox, oz, gy);
  if (type === "crater") yield* crater(dim, ox, oz, gy);
  else yield* BUILDINGS[type](dim, ox + 9, oz + 9, gy, c, i, j);
  yield* streets(dim, ox, oz, gy);
}

// ------------------------------------------------------------------ tick
let job;

function groundAt(dim, x, z) {
  let top;
  try {
    top = dim.getTopmostBlock({ x, z });
  } catch {
    return undefined;
  }
  if (!top) return undefined;
  let y = top.location.y;
  for (let n = 0; n < 40; n++, y--) {
    const t = id(dim, x, y, z) ?? "";
    if (t.includes("water") || t.includes("lava")) return { y, wet: true };
    if (t === "minecraft:air" || /leaves|log|wood|grass$|short_grass|tall_grass|fern|flower|vine|snow_layer|bush|mushroom|sapling|azalea|dripleaf|_rose|tulip|dandelion|poppy|orchid|allium|cornflower|lily|daisy|bluet|kelp|seagrass|bamboo|sugar_cane|cactus|pumpkin|melon/.test(t)) continue;
    return { y, wet: false };
  }
  return { y, wet: false };
}

function chunksLoaded(dim, ox, oz, y) {
  try {
    return [P(ox, y, oz), P(ox + 31, y, oz + 31), P(ox, y, oz + 31), P(ox + 31, y, oz)].every((p) => dim.isChunkLoaded(p));
  } catch {
    return false;
  }
}

function startLot(dim, c, i, j) {
  const ox = c.cx + i * LOT - LOT / 2;
  const oz = c.cz + j * LOT - LOT / 2;
  if (!chunksLoaded(dim, ox, oz, 64)) return false;
  let gy = cityY(c);
  const g = groundAt(dim, ox + 16, oz + 16);
  if (!g) return false;
  if (g.wet && Math.abs((gy ?? g.y) - g.y) < 3) {
    setLotStatus(c, i, j, "water");
    return true;
  }
  if (gy === undefined) {
    gy = Math.max(52, Math.min(110, g.y));
    world.setDynamicProperty(`bz:cy:${c.id}`, gy);
  }
  setLotStatus(c, i, j, "building");
  const it = buildLot(dim, c, i, j, gy);
  job = system.runJob(
    (function* () {
      try {
        yield* it;
        setLotStatus(c, i, j, "built");
      } catch (err) {
        console.warn(`[BELOW ZERO] city lot ${c.id} ${i},${j} failed: ${err}`);
        setLotStatus(c, i, j, "failed");
      }
      job = undefined;
    })(),
  );
  return true;
}

function announce(player, c) {
  const k = `bz:city:${c.id}`;
  if (player.getDynamicProperty(k)) return;
  player.setDynamicProperty(k, true);
  player.onScreenDisplay.setTitle(`§7${c.name}`, { subtitle: "§8مدينة ميتة - ابحث بحذر", fadeInDuration: 20, stayDuration: 60, fadeOutDuration: 30 });
  player.playSound("ambient.cave", { volume: 0.8, pitch: 0.7 });
}

/** Called every couple of seconds: grow the cities around players. */
export function cityTick() {
  const dim = world.getDimension("overworld");
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    const { x, z } = p.location;
    for (const c of citiesNear(x, z)) {
      const dc = Math.hypot(x - c.cx, z - c.cz);
      if (dc > (c.R + 1) * LOT + BUILD_DISTANCE) continue;
      if (dc < (c.R + 0.5) * LOT && p.location.y > 40) announce(p, c);
      if (job || c.map) continue; // map cities are already in the world
      // Nearest unbuilt lot within reach.
      let best;
      let bestD = BUILD_DISTANCE;
      for (let i = -c.R; i <= c.R; i++) {
        for (let j = -c.R; j <= c.R; j++) {
          if (!lotInCity(c, i, j)) continue;
          const lx = c.cx + i * LOT;
          const lz = c.cz + j * LOT;
          const d = Math.hypot(x - lx, z - lz);
          if (d > bestD) continue;
          const st = lotStatus(c, i, j);
          if (st === "built" || st === "water" || st === "failed") continue;
          if (st === "building" && job) continue;
          best = [i, j];
          bestD = d;
        }
      }
      if (best) startLot(dim, c, best[0], best[1]);
    }
  }
}
