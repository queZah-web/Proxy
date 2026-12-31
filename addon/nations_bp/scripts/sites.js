// Puts the lobby, the eight nation spawns, their fences and roads into the
// world, and draws the giant flags players can buy.
import { world, system, BlockVolume } from "@minecraft/server";
import { NATIONS, ARENAS, LOBBY_HALF, TOWERS, COURT, EVENT } from "./config.js";
import { byId, inCourt, OVERWORLD } from "./geo.js";
import { Plan, execute, withArea } from "./blocks.js";
import { FLAGS, FLAG_BLOCKS } from "./flags.js";
import { drawTower } from "./tower.js";
import { drawCourt } from "./court.js";
import { ARRIVE, drawNation, plantRound, drawBoard } from "./nations.js";
import { drawEvent, drawRings, EVENT_ARRIVE } from "./event.js";
import { drawArena, drawRoof } from "./arenas.js";
import { drawEndHall } from "./endhall.js";
import { HUB_ARRIVE, drawHub, drawButton, wallAndGates, drawLimit } from "./lobby.js";
import { route, band, drawWay, drawFence, fenceColumns } from "./roads.js";
import { survey, groundY, ease, ring, key, regrade, smooth, SOFT } from "./terrain.js";
import { TREE, noise } from "./arch.js";
import { meta, saveMeta, players } from "./store.js";

const PAD = LOBBY_HALF, EASE = PAD + 54; // flat ground of the lobby, and where the natural land begins
const SPOT = 9, SPOT_EASE = 62; // the same for a nation's spawn
const CLEAR = 60;
export const FLAG_W = 48, FLAG_H = 32;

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

/** Flat ground of half-size r. */
function flat(p, r) {
  p.box(-r, 1, -r, r, CLEAR, r, "air").box(-r, -24, -r, r, -4, r, "stone", SOFT);
  p.box(-r, 0, -r, r, 0, r, "grass_block").box(-r, -3, -r, r, -1, r, "dirt");
}

/** The buildings alone, on flat ground. */
export function planFor(id, y) {
  const n = byId[id], p = new Plan(n?.x ?? 0, y, n?.z ?? 0, n?.turn ?? 0);
  if (id === "event") {
    const q = p.at(EVENT.x, 0, EVENT.z);
    drawEvent(q);
    return p;
  }
  if (id === "towers") {
    const { x0, x1, z0, z1 } = COURT;
    p.box(x0, 1, z0, x1, 244, z1, "air").box(x0, -24, z0, x1, -4, z1, "stone", SOFT).box(x0, -3, z0, x1, -1, z1, "dirt").box(x0, 0, z0, x1, 0, z1, "grass_block");
    drawCourt(p);
    for (const T of TOWERS) drawTower(p.at(T.x, 0, T.z), T);
    return p;
  }
  flat(p, n ? SPOT : PAD);
  if (n) drawNation(p, id);
  else drawHub(p);
  return p;
}

async function buildHub(y) {
  // the towers have their own ground and slope
  const cols = [...ring(0, 0, PAD, EASE)].filter(([x, z]) => !inCourt(x, z, COURT_EASE)), map = await survey(cols), p = new Plan(0, 0, 0);
  ease(p, map, 0, 0, PAD, EASE, y, (x, z) => !inCourt(x, z, COURT_EASE));
  // a loose belt of trees round the wall, clear of the gates
  const q = p.at(0, 0, 0);
  for (let x = -EASE + 8; x < EASE - 6; x += 9) for (let z = -EASE + 8; z < EASE - 6; z += 9) {
    const X = x + Math.floor(noise(x, 90, z) * 6), Z = z + Math.floor(noise(x, 91, z) * 6), D = Math.max(Math.abs(X), Math.abs(Z));
    if (D < PAD + 6 || D > EASE - 8 || noise(x, 92, z) < 0.35) continue;
    if (Math.abs(X) < 14 || Math.abs(Z) < 14 || (Math.abs(Math.abs(X) - 72) < 20 && Math.abs(Z) > PAD)) continue;
    const g = map.get(key(X, Z))?.[0];
    if (g === undefined || g < 63) continue;
    const kind = noise(x, 93, z);
    TREE[kind < 0.45 ? "cherry" : kind < 0.75 ? "birch" : "oak"](q.at(X, g, Z), 0, 0);
  }
  await execute(p);
  await execute(planFor("hub", y));
}

const COURT_EASE = 26;
/** The two towers: flat ground behind the lobby, sloping into the land; the northern roads go on from there. */
async function buildTowers(y) {
  const { x0, x1, z0, z1 } = COURT, E = COURT_EASE, cols = [], road = new Map();
  for (const n of NATIONS) if (n.gz < 0) for (const [k, v] of band(route(n).line.slice(0, 140), 6)) road.set(k, v);
  for (let x = x0 - E; x <= x1 + E; x++) for (let z = z0 - E; z <= z1; z++) if (!inCourt(x, z)) cols.push(/** @type {[number, number]} */ ([x, z]));
  const map = await survey(cols), p = new Plan(0, 0, 0), line = new Map();
  // a lamp or a kerb beside a road is not the ground: take the middle of the road there
  for (const [x, z, d, i] of road.values()) if (d < 1) line.set(i, map.get(key(x, z))?.[0]);
  for (const [x, z] of cols) {
    const dx = Math.max(x0 - x, x - x1, 0), dz = Math.max(z0 - z, 0), t = Math.hypot(dx, dz) / E, r = road.get(key(x, z)), side = r && Math.abs(x) > 40;
    if (t >= 1 || side) continue; // the roads at the sides pass by and keep their height
    const g = (r && line.get(r[3])) ?? map.get(key(x, z))?.[0] ?? y, v = noise(x, 97, z);
    regrade(p, map, x, z, Math.round(y + (g - y) * smooth(t)), r && r[2] <= 3.4 ? (v < 0.2 ? "andesite" : v < 0.4 ? "mossy_stone_bricks" : "stone_bricks") : "", 6);
  }
  await execute(p);
  await execute(planFor("towers", y));
}

const EVENT_EASE = 56;
/** The ground for events: level, sloping into the land outside its fence. */
async function buildEvent(y) {
  const { x, z, half } = EVENT, map = await survey(ring(x, z, half, half + EVENT_EASE)), p = new Plan(0, 0, 0);
  ease(p, map, x, z, half, half + EVENT_EASE, y);
  await execute(p);
  await execute(planFor("event", y));
  meta.rings = 1;
}
/** May it be put there? In a world people already play in only when an admin says so: somebody may live on that land. */
export const eventAllowed = () => !!(meta.sites.event || meta.wantEvent);

async function buildNation(n, y0, y) {
  const way = route(n), cols = new Map();
  const want = (it) => { for (const c of it) cols.set(key(c[0], c[1]), [c[0], c[1]]); };
  want(ring(n.x, n.z, SPOT, SPOT_EASE));
  want(band(way.line).values());
  want(fenceColumns(n));
  const map = await survey(cols.values()), p = new Plan(0, 0, 0);
  ease(p, map, n.x, n.z, SPOT, SPOT_EASE, y);
  // trees before the way, so nothing hangs over it
  const local = new Plan(n.x, y, n.z, n.turn);
  local.ops = p.ops;
  const free = band(way.line, 6);
  plantRound(local, n.id, y, SPOT_EASE - 6, (x, z) => { const [X, Z] = local.xz(x, z), k = key(X, Z); return free.has(k) ? undefined : map.get(k)?.[0]; });
  const h = drawWay(p, n, map, way, y0, y);
  drawFence(p, n, map, Math.floor(h[way.door]));
  await execute(p);
  await execute(planFor(n.id, y));
}

export const SITES = ["hub", ...NATIONS.map((n) => n.id), "towers", "event"];
export const siteName = (id) => (id === "hub" ? "اللوبي" : id === "towers" ? "البرجين" : id === "event" ? "ساحة الفعاليات" : byId[id].name);
const centre = (id) => (id === "hub" ? { x: 0, z: 0 } : byId[id]);
export const siteReady = (id) => !!meta.sites[id]?.done;

/** Where people arrive, and the yaw that looks at the centre. */
export function siteSpawn(id) {
  const s = meta.sites[id];
  if (!s?.done) return undefined;
  const n = byId[id], turn = n?.turn ?? 0, at = id === "event" ? { x: EVENT.x + EVENT_ARRIVE.x, z: EVENT.z + EVENT_ARRIVE.z } : n ? ARRIVE : id === "towers" ? { x: 0, z: -118 } : HUB_ARRIVE;
  const [x, z] = new Plan(n?.x ?? 0, 0, n?.z ?? 0, turn).xz(at.x, at.z);
  return { x: x + 0.5, y: s.y + 1, z: z + 0.5, yaw: [180, -90, 0, 90][turn] };
}

async function pickHeight(id) {
  const c = centre(id), dim = world.getDimension(OVERWORLD), r = id === "hub" ? 105 : 21;
  const ys = [];
  await withArea(dim, c.x - r, c.z - r, c.x + r, c.z + r, async () => {
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) ys.push(groundY(dim, c.x + Math.round((i * r) / 3), c.z + Math.round((j * r) / 3)) ?? 64);
  });
  ys.sort((a, b) => a - b);
  return Math.min(86, Math.max(65, ys[ys.length >> 1]));
}

export let building = "";

/** Build whatever is missing, one site at a time. Safe to stop and resume. */
export async function buildSites(report = (_id, _f) => {}) {
  if (building) return;
  let fresh = false;
  if (!meta.wantEvent && (!meta.sites.hub || !players.size)) { meta.wantEvent = true; saveMeta(); }
  try {
    for (const id of SITES) {
      if (siteReady(id) || (id === "event" && !eventAllowed())) continue;
      building = id;
      for (let tries = 0; tries < 3 && !siteReady(id); tries++) {
        try {
          let s = meta.sites[id];
          if (!s) {
            const y = id === "event" ? EVENT.y : id === "towers" ? meta.sites.hub.y : await pickHeight(id);
            s = meta.sites[id] = { y, done: 0 };
            saveMeta();
          }
          if (id === "hub") {
            await buildHub(s.y);
          }
          else if (id === "towers") await buildTowers(s.y);
          else if (id === "event") await buildEvent(s.y);
          else await buildNation(byId[id], meta.sites.hub.y, s.y);
          s.done = 1;
          saveMeta();
          if (id === "hub") world.setDefaultSpawnLocation({ x: HUB_ARRIVE.x, y: s.y + 1, z: HUB_ARRIVE.z });
          if (id === "hub") fresh = true;
          report(id, SITES.filter(siteReady).length);
        } catch (e) {
          console.warn(`[nations] ${id}: ${e}\n${e?.stack ?? ""}`);
          await system.waitTicks(100);
        }
      }
    }
    if ((meta.extras ?? 0) < 8 && SITES.every((id) => id === "event" || siteReady(id))) {
      // also reaches worlds that were built before the button, the boards, the way to the End or the square arenas existed
      building = "hub";
      const p = new Plan(0, meta.sites.hub.y, 0);
      if (fresh) { wallAndGates(p); drawButton(p); drawLimit(p); } // the roads were cut through the wall; a button falls off while its stone is still missing
      else if (meta.extras === 7) for (const a of ARENAS) drawRoof(p.at(a.x, 0, a.z));
      else if (meta.extras >= 3) {
        // only the arenas are new; whoever is there steps out first
        const at = siteSpawn("hub");
        for (const a of ARENAS) {
          if (a.soft && meta.extras === 6) continue; // the white one is up to date
          drawArena(p.at(a.x, 0, a.z), a.soft);
          for (const v of world.getAllPlayers()) if (v.dimension.id === OVERWORLD && Math.max(Math.abs(v.location.x - a.x), Math.abs(v.location.z - a.z)) < 34) v.teleport(at);
        }
      }
      else drawHub(p); // no clearing: people may stand there
      if ((meta.extras ?? 0) < 2) for (const n of NATIONS) drawBoard(new Plan(n.x, meta.sites[n.id].y, n.z, n.turn, p.ops), n.id);
      await execute(p);
      meta.extras = 8;
      saveMeta();
    }
    if (siteReady("event") && !meta.rings) {
      // the ground was built before there was anything to fight in: it is protected, so nobody owns a block there
      building = "event";
      const p = new Plan(EVENT.x, meta.sites.event.y, EVENT.z);
      drawRings(p);
      await execute(p);
      meta.rings = 1;
      saveMeta();
    }
  } catch (e) {
    console.warn(`[nations] extras: ${e}\n${e?.stack ?? ""}`);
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
