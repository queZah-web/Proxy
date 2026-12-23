// The neutral city, the 12 capitals and block-built flags.
import { world, system, BlockVolume } from "@minecraft/server";
import { NATIONS, CAPITAL_RADIUS } from "./config.js";
import { byId, OVERWORLD } from "./geo.js";
import { Plan, execute, withArea } from "./blocks.js";
import { FLAGS, FLAG_BLOCKS } from "./flags.js";
import { MONUMENTS } from "./monuments.js";
import { meta, saveMeta } from "./store.js";

export const SKIRT = 12;
const CAP = CAPITAL_RADIUS - SKIRT; // 44
const HUB = 88;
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
function ground(p, r, floor) {
  p.box(-r, 1, -r, r, CLEAR, r, "air");
  for (let d = 1; d <= SKIRT; d++) {
    const o = r + d;
    for (const [x0, z0, x1, z1] of [[-o, -o, o, -o], [-o, o, o, o], [-o, -o + 1, -o, o - 1], [o, -o + 1, o, o - 1]]) {
      p.box(x0, 1 + d, z0, x1, CLEAR, z1, "air");
      p.box(x0, -d - 10, z0, x1, -d - 1, z1, "dirt", SOFT).box(x0, -d, z0, x1, -d, z1, "grass_block", SOFT);
    }
  }
  p.box(-r, -24, -r, r, -1, r, "stone", SOFT).box(-r, 0, -r, r, 0, r, floor);
}

function lampPost(p, x, z, pal) {
  p.set(x, 1, z, pal.trim).box(x, 2, z, x, 4, z, "stone_brick_wall").set(x, 5, z, pal.lamp);
}

function garden(p, x0, z0, x1, z1) {
  p.walls(x0, 0, z0, x1, 1, z1, "polished_andesite").box(x0 + 1, 0, z0 + 1, x1 - 1, 0, z1 - 1, "grass_block");
  const cx = (x0 + x1) >> 1, cz = (z0 + z1) >> 1;
  p.lathe(cx, cz, 4, [2.3, 2.6, 2, 1], "azalea_leaves", 9).box(cx, 1, cz, cx, 5, cz, "oak_log");
  for (const [i, f] of ["poppy", "dandelion", "cornflower", "oxeye_daisy"].entries()) p.set(x0 + 1 + i, 1, z0 + 1, f).set(x1 - 1 - i, 1, z1 - 1, f);
}

/** Government hall, 21 x 17, door on the west side facing the plaza. */
function hall(p, n) {
  const { wall, trim, roof, lamp, path } = n.pal, [main, accent] = n.color;
  p.box(-10, 1, -8, 10, 1, 8, trim).box(-9, 2, -7, 10, 10, 7, wall).box(-8, 2, -6, 9, 10, 6, "air").box(-8, 1, -6, 9, 1, 6, path);
  for (let z = -8; z <= 8; z += 4) p.box(-10, 2, z, -10, 9, z, "quartz_pillar").box(10, 2, z, 10, 9, z, trim);
  for (let x = -6; x <= 6; x += 4) for (const s of [-7, 7]) p.box(x, 4, s, x + 1, 7, s, "glass_pane").box(x, 8, s, x + 1, 8, s, main);
  p.box(-9, 2, -1, -9, 5, 1, "air").box(-9, 6, -2, -9, 6, 2, main);
  p.box(-11, 10, -9, 11, 10, 9, trim).box(-8, 10, -6, 9, 10, 6, "air");
  for (let i = 0; i < 6; i++) p.box(-11 + i, 11 + i, -9 + i, 11 - i, 11 + i, 9 - i, roof);
  p.box(-5, 11, -4, 5, 14, 4, "air").box(-1, 17, -1, 1, 17, 1, main).box(0, 18, 0, 0, 22, 0, accent).set(0, 23, 0, lamp);
  // inside: carpet, throne, desks
  p.box(-8, 1, -1, 7, 1, 1, main).box(7, 2, -2, 9, 2, 2, trim).box(9, 3, -1, 9, 6, 1, main).set(9, 7, 0, "gold_block").set(8, 3, 0, "gold_block");
  for (const x of [-6, 0, 6]) for (const s of [-1, 1]) p.box(x, 9, s * 4, x, 10, s * 4, lamp);
  ["crafting_table", "cartography_table", "smithing_table", "loom", "stonecutter_block"].forEach((b, i) => p.set(-6 + i * 2, 2, -6, b));
  ["bookshelf", "lectern", "bookshelf", "ender_chest", "bookshelf"].forEach((b, i) => p.set(-6 + i * 2, 2, 6, b));
}

function capital(n, y) {
  const p = new Plan(n.x, y, n.z);
  const { path, trim, wall, lamp, roof } = n.pal, [main, accent] = n.color;
  ground(p, CAP, n.pal.floor);
  // roads
  p.box(-4, 0, -CAP, 4, 0, CAP, path).box(-CAP, 0, -4, CAP, 0, 4, path);
  for (const s of [-1, 1]) p.box(s * 5, 0, -CAP, s * 5, 0, CAP, accent).box(-CAP, 0, s * 5, CAP, 0, s * 5, accent);
  // core: a beacon in the nation's colour, inside a ring
  p.cyl(0, 0, 9.5, 0, 0, accent).cyl(0, 0, 8.5, 0, 0, path).cyl(0, 0, 6.5, 0, 0, main, 5.4);
  p.box(-1, 0, -1, 1, 0, 1, "iron_block").set(0, 1, 0, "beacon");
  p.set(0, 2, 0, `${main.replace(/_(concrete|terracotta)$/, "")}_stained_glass`);
  // wall with four gates and corner towers
  const W = CAP - 1;
  p.walls(-W, 1, -W, W, 3, W, wall).walls(-W, 4, -W, W, 4, W, trim);
  for (let i = -W + 2; i < W; i += 4) for (const s of [-W, W]) p.set(i, 5, s, trim).set(s, 5, i, trim);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const a = Math.min(s * W, s * (W - 5)), b = Math.min(t * W, t * (W - 5));
      p.box(a, 1, b, a + 5, 9, b + 5, wall).walls(a, 10, b, a + 5, 10, b + 5, main).box(a + 1, 10, b + 1, a + 4, 10, b + 4, trim);
      for (let i = 0; i < 3; i++) p.box(a + i, 11 + i, b + i, a + 5 - i, 11 + i, b + 5 - i, roof);
      p.box(s * 7, 1, t * W, s * 6, 8, t * (W - 1), wall).box(t * W, 1, s * 7, t * (W - 1), 8, s * 6, wall);
      p.set(s * 6, 9, t * W, lamp).set(t * W, 9, s * 6, lamp);
    }
    p.box(-5, 1, s * W, 5, 5, s * W, "air").box(s * W, 1, -5, s * W, 5, 5, "air");
    p.box(-5, 6, s * W, 5, 7, s * W, main).box(s * W, 6, -5, s * W, 7, 5, main);
  }
  drawFlag(p, n.id, -24, 14, -36, "north", 13);
  hall(p.at(26, 0, 0), n);
  MONUMENTS[n.id](p.at(-26, 0, 0));
  // the monument and hall sit on the east-west road: reopen paths round them
  for (const z of [20, 28, 36]) for (const s of [-1, 1]) lampPost(p, s * 8, z, n.pal);
  for (const z of [-12, -22, -30]) for (const s of [-1, 1]) lampPost(p, s * 8, z, n.pal);
  garden(p, 12, 20, 22, 30);
  garden(p, 26, 20, 36, 30);
  garden(p, -22, 20, -12, 30);
  garden(p, -36, 20, -26, 30);
  return p;
}

function hubPlan(y) {
  const p = new Plan(0, y, 0);
  const pal = { trim: "polished_andesite", lamp: "sea_lantern" };
  ground(p, HUB, "smooth_stone");
  p.cyl(0, 0, 78, 0, 0, "polished_diorite").cyl(0, 0, 60, 0, 0, "light_blue_concrete", 58.5);
  p.box(-6, 0, -HUB, 6, 0, HUB, "polished_andesite").box(-HUB, 0, -6, HUB, 0, 6, "polished_andesite");
  // pool and globe
  p.cyl(0, 0, 26, 0, 0, "smooth_quartz").cyl(0, 0, 22, 1, 1, "smooth_quartz", 20.5).cyl(0, 0, 20, 0, 0, "sea_lantern").cyl(0, 0, 19, 0, 1, "water");
  p.cyl(0, 0, 19, -1, -1, "prismarine_bricks").cyl(0, 0, 5, 0, 5, "smooth_quartz").cyl(0, 0, 3, 6, 9, "gold_block");
  const R = 14, cy = 23;
  for (let v = -R; v <= R; v++)
    for (let w = -R; w <= R; w++) {
      let run = null, start = 0;
      for (let u = -R; u <= R + 1; u++) {
        const d = Math.sqrt(u * u + v * v + w * w);
        let t = null;
        if (d <= R + 0.3 && d > R - 1.6) {
          const lat = v / R, lon = Math.atan2(w, u);
          const land = Math.sin(lon * 2 + lat * 2.1) + Math.sin(lon * 3 - lat * 4 + 1) * 0.7 + Math.cos(lat * 5 + lon) * 0.5;
          t = Math.abs(lat) > 0.88 ? "white_concrete" : land > 0.55 ? (land > 1.3 ? "lime_concrete" : "green_concrete") : land > 0.42 ? "sandstone" : "blue_concrete";
        }
        if (t !== run) {
          if (run) p.box(start, cy + v, w, u - 1, cy + v, w, run);
          run = t;
          start = u;
        }
      }
    }
  // flags of the world: three per side, all facing the middle
  const slots = [-76, -24, 28];
  const side = { north: [], east: [], south: [], west: [] };
  NATIONS.forEach((n, i) => side[["north", "east", "south", "west"][Math.floor(i / 3)]].push(n));
  for (const [dir, list] of Object.entries(side))
    list.forEach((n, i) => {
      const s = slots[i], far = dir === "north" || dir === "west" ? -82 : 82;
      if (dir === "north" || dir === "south") drawFlag(p, n.id, s, 10, far, dir, 9);
      else drawFlag(p, n.id, far, 10, s, dir, 9);
    });
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * Math.PI) / 12;
    lampPost(p, Math.round(34 * Math.cos(a)), Math.round(34 * Math.sin(a)), pal);
    lampPost(p, Math.round(64 * Math.cos(a)), Math.round(64 * Math.sin(a)), pal);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) garden(p, Math.min(sx * 36, sx * 48), Math.min(sz * 36, sz * 48), Math.max(sx * 36, sx * 48), Math.max(sz * 36, sz * 48));
  return p;
}

export const SITES = ["hub", ...NATIONS.map((n) => n.id)];
const centre = (id) => (id === "hub" ? { x: 0, z: 0 } : byId[id]);
export const siteReady = (id) => !!meta.sites[id]?.done;

/** Where people arrive, looking north at the flag / globe. */
export function siteSpawn(id) {
  const s = meta.sites[id];
  if (!s?.done) return undefined;
  const c = centre(id);
  return { x: c.x + 0.5, y: s.y + 1, z: c.z + (id === "hub" ? 40.5 : 16.5) };
}

const PLANTS = /:air$|leaves|log|wood|vine|grass$|fern|flower|bamboo|snow_layer|mushroom|water|seagrass|kelp|sapling|cactus/;
/** Ground height, ignoring trees and water. */
export function groundY(dim, x, z) {
  let b = dim.getTopmostBlock({ x, z });
  while (b && b.typeId !== "minecraft:grass_block" && PLANTS.test(b.typeId)) b = b.below();
  return b?.y;
}

async function pickHeight(id) {
  const c = centre(id), dim = world.getDimension(OVERWORLD), r = 32;
  return withArea(dim, c.x - r, c.z - r, c.x + r, c.z + r, async () => {
    const ys = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) ys.push(groundY(dim, c.x + i * 16, c.z + j * 16) ?? 64);
    ys.sort((a, b) => a - b);
    return Math.min(110, Math.max(64, ys[12]));
  });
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
            s = meta.sites[id] = { y: await pickHeight(id), done: 0 };
            saveMeta();
          }
          await execute(planFor(id, s.y));
          s.done = 1;
          saveMeta();
          if (id === "hub") world.setDefaultSpawnLocation({ x: 0, y: s.y + 1, z: 40 });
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
