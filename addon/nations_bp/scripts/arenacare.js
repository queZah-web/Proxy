// What an admin does to the two arenas: building there takes a switch of its
// own (/opr, for oneself only), and what is put down can vanish by itself.
// Nothing runs here until such a block stands.
import { world, system, BlockVolume } from "@minecraft/server";
import { ARENAS } from "./config.js";
import { meta, saveMeta } from "./store.js";
import { OVERWORLD } from "./geo.js";
import { Plan, execute } from "./blocks.js";
import { arenaRest, clearArena, ROOF } from "./arenas.js";

/** The arena whose lawn, walls or doors stand in this column. */
export const shellAt = (x, z, dim = OVERWORLD) => (dim === OVERWORLD ? ARENAS.find((a) => Math.max(Math.abs(x - a.x), Math.abs(z - a.z)) <= 32) : undefined);

/** Admins who switched building in the arenas on. Off again when they leave. */
const builders = new Set();
export const buildsInArena = (id) => builders.has(id);
export const toggleBuilder = (id) => (builders.has(id) ? builders.delete(id) : builders.add(id));
export const forgetBuilder = (id) => builders.delete(id);

/* ---------- blocks that go away again ---------- */
export const WIPES = [0, 10, 30, 60];
const KEY = "nations:arena_temp", MOST = 2000;
/** "x,y,z" -> what was put there and when. @type {Map<string, {t: number, type: string}>} */
const temp = new Map();
let timer, changed = false;
const wet = "wet";
const WET = ["water", "flowing_water", "lava", "flowing_lava", "fire", "soul_fire", "obsidian", "cobblestone", "stone", "powder_snow"].map((n) => `minecraft:${n}`);
/** Blocks of more than one part. */
const PARTS = /door$|(^|:)bed$|sunflower|lilac|rose_bush|peony|tall_grass|large_fern|pitcher_plant/;

const keep = () => world.setDynamicProperty(KEY, temp.size ? [...temp.keys()].slice(-MOST).join(";") : undefined);
function start() {
  timer ??= system.runInterval(sweep, 20);
}
export function setWipe(sec) {
  meta.arenaWipe = sec;
  saveMeta();
  if (!sec) temp.clear(); // what stands now stays
  changed = true;
  start();
}
/** A block (or a liquid) was put into an arena. */
export function arenaPlaced(x, y, z, type, dim = OVERWORLD) {
  const a = meta.arenaWipe && shellAt(x, z, dim), g = meta.sites.hub?.y;
  if (!a || g === undefined || arenaRest(x - a.x, y - g, z - a.z) === undefined) return; // walls and ground: that is repair work
  const k = `${x},${y},${z}`;
  temp.delete(k); // the newest go to the end of the line
  temp.set(k, { t: Date.now(), type });
  changed = true;
  start();
}
export const arenaWet = (x, y, z, dim) => arenaPlaced(x, y, z, wet, dim);

function put(dim, x, y, z) {
  const a = shellAt(x, z), rest = a && arenaRest(x - a.x, y - meta.sites.hub.y, z - a.z);
  if (rest) dim.getBlock({ x, y, z })?.setType(rest);
}
function sweep() {
  const dim = world.getDimension(OVERWORLD), now = Date.now(), g = meta.sites.hub?.y;
  let n = 0;
  if (g !== undefined) for (const [k, { t, type }] of temp) {
    if (now - t < (meta.arenaWipe || 0) * 1000 || ++n > 250) break; // the oldest come first
    const [x, y, z] = k.split(",").map(Number);
    if (!dim.isChunkLoaded({ x, y, z })) continue; // next time somebody is near
    try {
      temp.delete(k);
      changed = true;
      if (type === wet) {
        const a = /** @type {any} */ (shellAt(x, z)), cut = (v, m) => Math.max(m - 32, Math.min(m + 32, v));
        dim.fillBlocks(new BlockVolume({ x: cut(x - 9, a.x), y: g + 1, z: cut(z - 9, a.z) }, { x: cut(x + 9, a.x), y: Math.min(y + 1, g + ROOF - 1), z: cut(z + 9, a.z) }), "minecraft:air", { blockFilter: { includeTypes: WET }, ignoreChunkBoundErrors: true });
        continue;
      }
      const b = dim.getBlock({ x, y, z }), was = b?.typeId ?? "";
      if (!type || was === type || !b?.isAir) {
        put(dim, x, y, z);
        if (PARTS.test(was)) for (const [dx, dy, dz] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) if (dim.getBlock({ x: x + dx, y: y + dy, z: z + dz })?.typeId === was) put(dim, x + dx, y + dy, z + dz);
      } else {
        // sand and the like fell down
        put(dim, x, y, z);
        for (let yy = y - 1; yy > g; yy--) if (dim.getBlock({ x, y: yy, z })?.typeId === type) {
          put(dim, x, yy, z);
          break;
        }
      }
    } catch (e) {
      console.warn(`[nations] arena wipe: ${e}`);
    }
  }
  if (changed) keep();
  changed = false;
  if (temp.size) return;
  system.clearRun(timer);
  timer = undefined;
}
/** After a restart: what was meant to go still goes. */
export function loadTemp() {
  const s = world.getDynamicProperty(KEY);
  if (typeof s !== "string" || !s) return;
  for (const k of s.split(";")) temp.set(k, { t: 0, type: "" });
  start();
}
/** Everything that is not part of the arenas, at once. */
export async function clearArenas() {
  temp.clear();
  changed = true;
  start();
  const p = new Plan(0, meta.sites.hub.y, 0);
  for (const a of ARENAS) clearArena(p.at(a.x, 0, a.z));
  await execute(p);
}
