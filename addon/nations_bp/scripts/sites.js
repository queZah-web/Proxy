// Puts the neutral city, the 12 capitals and their roads into the world, and
// draws the giant flags players can buy.
import { world, system, BlockVolume } from "@minecraft/server";
import { NATIONS } from "./config.js";
import { byId, OVERWORLD } from "./geo.js";
import { Plan, execute, withArea } from "./blocks.js";
import { FLAGS, FLAG_BLOCKS } from "./flags.js";
import { R, ARRIVE, drawNation } from "./nations.js";
import { HUB, HUB_ARRIVE, drawHub } from "./hub.js";
import { buildRoad } from "./roads.js";
import { meta, saveMeta } from "./store.js";

const SKIRT = 12;
const CAP = R + 4;
const CLEAR = 130;
export const FLAG_W = 48, FLAG_H = 32;
const SOFT = ["air", "water", "flowing_water", "lava", "flowing_lava", "seagrass", "kelp", "short_grass", "tall_grass", "fern", "large_fern", "snow_layer", "bubble_column", "vine"].map((b) => `minecraft:${b}`);

/**
 * Upright flag. dir is where someone reading it is looking.
 * (x, y, z) is the bottom corner with the lowest x/z.
 */
export function drawFlag(p, id, x, y, z, dir, legs = 0) {
  const rows = FLAGS[id];
  const alongX = dir === "north" || dir === "south";
  const flip = dir === "south" || dir === "west";
  const back = dir === "north" || dir === "west" ? -1 : 1;
  const layer = (depth, mirror) => {
    for (let r = 0; r < FLAG_H; r++) {
      const row = rows[r], yy = y + FLAG_H - 1 - r;
      for (let i = 0; i < FLAG_W; ) {
        let j = i;
        while (j + 1 < FLAG_W && row[j + 1] === row[i]) j++;
        const a = mirror ? FLAG_W - 1 - i : i, b = mirror ? FLAG_W - 1 - j : j;
        if (alongX) p.box(x + a, yy, z + depth, x + b, yy, z + depth, FLAG_BLOCKS[row[i]]);
        else p.box(x + depth, yy, z + a, x + depth, yy, z + b, FLAG_BLOCKS[row[i]]);
        i = j + 1;
      }
    }
  };
  layer(0, flip);
  if (id === "iraq") layer(back, !flip); // the text reads correctly from behind too
  for (const e of [-1, FLAG_W]) {
    const px = alongX ? x + e : x, pz = alongX ? z : z + e;
    p.box(px, y - legs, pz, px, y + FLAG_H, pz, "quartz_pillar").set(px, y + FLAG_H + 1, pz, "gold_block");
  }
}

/** Flat ground of half-size r, with a slope down or up to the terrain. */
function ground(p, r) {
  p.box(-r, 1, -r, r, CLEAR, r, "air");
  for (let d = 1; d <= SKIRT; d++) {
    const o = r + d;
    for (const [x0, z0, x1, z1] of [[-o, -o, o, -o], [-o, o, o, o], [-o, -o + 1, -o, o - 1], [o, -o + 1, o, o - 1]]) {
      p.box(x0, 1 + d, z0, x1, CLEAR, z1, "air");
      p.box(x0, -d - 24, z0, x1, -d - 1, z1, "dirt", SOFT).box(x0, -d, z0, x1, -d, z1, "grass_block", SOFT);
    }
  }
  p.box(-r, -24, -r, r, -4, r, "stone", SOFT);
}

const land = (p, r) => p.box(-r, 0, -r, r, 0, r, "grass_block").box(-r, -3, -r, r, -1, r, "dirt");

function capital(n, y) {
  const p = new Plan(n.x, y, n.z, n.turn);
  ground(p, CAP);
  land(p, CAP);
  drawNation(p, n.id);
  return p;
}
function hubPlan(y) {
  const p = new Plan(0, y, 0);
  ground(p, HUB + 4);
  land(p, HUB + 4);
  drawHub(p);
  return p;
}

export const SITES = ["hub", ...NATIONS.map((n) => n.id)];
const centre = (id) => (id === "hub" ? { x: 0, z: 0 } : byId[id]);
export const siteReady = (id) => !!meta.sites[id]?.done;

/** Where people arrive, and the yaw that looks at the centre. */
export function siteSpawn(id) {
  const s = meta.sites[id];
  if (!s?.done) return undefined;
  const n = byId[id], turn = n?.turn ?? 0, at = n ? ARRIVE : HUB_ARRIVE;
  const [x, z] = new Plan(n?.x ?? 0, 0, n?.z ?? 0, turn).xz(at.x, at.z);
  return { x: x + 0.5, y: s.y + 1, z: z + 0.5, yaw: [180, -90, 0, 90][turn] };
}

const PLANTS = /:air$|leaves|log|wood|vine|grass$|fern|flower|bamboo|snow_layer|mushroom|water|seagrass|kelp|sapling|cactus|petals|poppy|dandelion|tulip|daisy|bluet|cornflower|allium|bush|litter/;
/** Ground height, ignoring trees and water. */
export function groundY(dim, x, z) {
  let b = dim.getTopmostBlock({ x, z });
  while (b && b.typeId !== "minecraft:grass_block" && PLANTS.test(b.typeId)) b = b.below();
  return b?.y;
}

async function pickHeight(id) {
  const c = centre(id), dim = world.getDimension(OVERWORLD), r = id === "hub" ? 96 : 48;
  const ys = [];
  await withArea(dim, c.x - r, c.z - r, c.x + r, c.z + r, async () => {
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) ys.push(groundY(dim, c.x + Math.round((i * r) / 3), c.z + Math.round((j * r) / 3)) ?? 64);
  });
  ys.sort((a, b) => a - b);
  const y = Math.min(90, Math.max(65, ys[ys.length >> 1]));
  if (id === "hub") return y;
  // stay close enough to the city for a gentle road
  const hub = meta.sites.hub?.y ?? y;
  return Math.max(hub - 28, Math.min(hub + 28, y));
}

export const planFor = (id, y) => (id === "hub" ? hubPlan(y) : capital(byId[id], y));
export let building = "";

/** Build whatever is missing, one site at a time. Safe to stop and resume. */
export async function buildSites(report = (_id, _f) => {}) {
  if (building) return;
  try {
    for (const id of SITES) {
      if (siteReady(id)) continue;
      building = id;
      for (let tries = 0; tries < 3 && !siteReady(id); tries++) {
        try {
          let s = meta.sites[id];
          if (!s) {
            const y = await pickHeight(id);
            s = meta.sites[id] = { y, done: 0 };
            saveMeta();
          }
          await execute(planFor(id, s.y));
          if (id !== "hub") await buildRoad(byId[id], meta.sites.hub.y, s.y);
          s.done = 1;
          saveMeta();
          if (id === "hub") world.setDefaultSpawnLocation({ x: HUB_ARRIVE.x, y: s.y + 1, z: HUB_ARRIVE.z });
          report(id, SITES.filter(siteReady).length);
        } catch (e) {
          console.warn(`[nations] ${id}: ${e}`);
          await system.waitTicks(100);
        }
      }
    }
  } finally {
    building = "";
  }
}

/** Is there open space for a player-built flag? */
export function flagSpot(player) {
  const yaw = player.getRotation().y, l = player.location;
  const dir = Math.abs(yaw) > 135 ? "north" : Math.abs(yaw) <= 45 ? "south" : yaw > 0 ? "west" : "east";
  const x = Math.floor(l.x), y = Math.floor(l.y) + 6, z = Math.floor(l.z), h = FLAG_W / 2, D = 8;
  const o = { north: [x - h, z - D], south: [x - h, z + D], west: [x - D, z - h], east: [x + D, z - h] }[dir];
  const alongX = dir === "north" || dir === "south";
  const from = { x: o[0] - (alongX ? 1 : 1), y, z: o[1] - 1 };
  const to = { x: o[0] + (alongX ? FLAG_W : 1), y: y + FLAG_H + 1, z: o[1] + (alongX ? 1 : FLAG_W) };
  return { dir, x: o[0], y, z: o[1], from, to };
}

export function flagSpotClear(dim, s) {
  return s.to.y < dim.heightRange.max && !dim.containsBlock(new BlockVolume(s.from, s.to), { excludeTypes: ["minecraft:air"] });
}

export async function buildFlag(id, s) {
  const p = new Plan(0, 0, 0);
  drawFlag(p, id, s.x, s.y, s.z, s.dir, 6);
  await execute(p);
}
