// The ready-made map stores blocks and chest loot, but not entities: corpses,
// mutants and stranded survivors are listed in map_data.js and appear the
// first time a player comes within reach. Each one appears only once.
import { system, world } from "@minecraft/server";
import { spawnStranded } from "../colony/survivors.js";
import { fillContainer } from "../structures/loot.js";
import { spawnCorpse } from "./corpses.js";
import { MAP_SPAWNS } from "./map_data.js";
import { isMap } from "./mapmode.js";

const CELL = 32;
const REACH = 40;
const PAGE = 8000;

/** cell key -> spawn indices */
const grid = new Map();
for (let i = 0; i < MAP_SPAWNS.length; i++) {
  const [, x, , z] = MAP_SPAWNS[i];
  const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(i);
}

let done; // array of "0"/"1" pages

function loadDone() {
  if (done) return;
  done = [];
  for (let p = 0; p * PAGE < MAP_SPAWNS.length; p++) {
    const v = world.getDynamicProperty(`bz:ms:${p}`);
    done.push(typeof v === "string" ? v.split("") : []);
  }
}

const isDone = (i) => done[Math.floor(i / PAGE)][i % PAGE] === "1";

function markDone(i) {
  const p = Math.floor(i / PAGE);
  const page = done[p];
  while (page.length <= i % PAGE) page.push("0");
  page[i % PAGE] = "1";
  world.setDynamicProperty(`bz:ms:${p}`, page.join(""));
}

function spawn(dim, [kind, x, y, z]) {
  const pos = { x, y, z };
  if (kind.startsWith("corpse:")) return spawnCorpse(dim, pos, kind.slice(7));
  if (kind === "stranded") return spawnStranded(dim, pos);
  if (kind === "minecraft:chest_minecart") {
    const cart = dim.spawnEntity(kind, { x: x + 0.5, y, z: z + 0.5 });
    fillContainer(cart.getComponent("minecraft:inventory")?.container, "metro");
    return cart;
  }
  return dim.spawnEntity(kind, { x: x + 0.5, y, z: z + 0.5 });
}

/** Called every couple of seconds. */
export function mapSpawnTick() {
  if (!MAP_SPAWNS.length || !isMap()) return;
  loadDone();
  const dim = world.getDimension("overworld");
  for (const p of world.getAllPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    const { x, y, z } = p.location;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (const i of grid.get(`${cx + dx},${cz + dz}`) ?? []) {
          if (isDone(i)) continue;
          const s = MAP_SPAWNS[i];
          if (Math.hypot(s[1] - x, s[2] - y, s[3] - z) > REACH) continue;
          try {
            if (!dim.isChunkLoaded({ x: s[1], y: s[2], z: s[3] })) continue;
            spawn(dim, s);
          } catch {
            // peaceful difficulty or a blocked spot: drop it
          }
          markDone(i);
        }
      }
    }
  }
}

export function initMapSpawns() {
  system.runInterval(mapSpawnTick, 40);
}
