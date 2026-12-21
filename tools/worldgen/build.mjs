// Stage 3: build the map's cities and structures offline, with the add-on's
// own builders, on top of the terrain from terrain.py. Writes:
//   out/edits.bin    per touched chunk: cx, cz, length, deflated Uint16Array
//                    [x][z][y] of palette ids (0 = untouched)
//   out/edits.json   the palette ([name, states] per id), chests, spawns, sites
import { closeSync, openSync, readFileSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { OUT, loadScripts } from "./jsenv.mjs";

const plan = JSON.parse(readFileSync(join(OUT, "plan.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(OUT, "terrain.json"), "utf8"));
const N = meta.n;
const MIN = meta.min;
const H = new Int16Array(readFileSync(join(OUT, "heights.bin")).buffer.slice(0));
const SURF = new Uint8Array(readFileSync(join(OUT, "surface.bin")));
const WATER = new Int16Array(readFileSync(join(OUT, "water.bin")).buffer.slice(0));
const MIN_Y = -64;
const HEIGHT = 384;

const col = (x, z) => {
  const i = x - MIN;
  const k = z - MIN;
  return i < 0 || k < 0 || i >= N || k >= N ? -1 : i * N + k;
};

function terrainAt(x, y, z) {
  const c = col(x, z);
  if (c < 0) return y <= 64 ? "minecraft:stone" : "minecraft:air";
  const h = H[c];
  if (y > h) return y <= WATER[c] ? "minecraft:water" : "minecraft:air";
  if (y === h) return meta.surface[SURF[c]];
  if (y > h - 4) return "minecraft:dirt";
  return y < 0 ? "minecraft:deepslate" : "minecraft:stone";
}

// ------------------------------------------------------------- edits
const palette = [null]; // id -> [name, states|null]
const palIndex = new Map();
function pid(name, states) {
  const k = states && Object.keys(states).length ? `${name}|${JSON.stringify(states)}` : name;
  let i = palIndex.get(k);
  if (i === undefined) {
    i = palette.length;
    palette.push([name, states && Object.keys(states).length ? states : null]);
    palIndex.set(k, i);
  }
  return i;
}

let chunks = new Map(); // "cx,cz" -> Uint16Array
const fd = openSync(join(OUT, "edits.bin"), "w");
let flushed = 0;

function chunkOf(x, z, create) {
  const cx = Math.floor(x / 16);
  const cz = Math.floor(z / 16);
  const k = `${cx},${cz}`;
  let a = chunks.get(k);
  if (!a && create) {
    a = new Uint16Array(16 * 16 * HEIGHT);
    chunks.set(k, a);
  }
  return a;
}

const idx = (x, y, z) => ((((x % 16) + 16) % 16) * 16 + (((z % 16) + 16) % 16)) * HEIGHT + (y - MIN_Y);

function set(x, y, z, name, states) {
  if (y < MIN_Y || y >= MIN_Y + HEIGHT) return;
  chunkOf(x, z, true)[idx(x, y, z)] = pid(name, states);
  if (name !== "minecraft:chest" && name !== "minecraft:barrel" && name !== "minecraft:trapped_chest") containers.delete(`${x},${y},${z}`);
}

function fill(x0, y0, z0, x1, y1, z1, name, states) {
  const id = pid(name, states);
  const ya = Math.max(y0, MIN_Y);
  const yb = Math.min(y1, MIN_Y + HEIGHT - 1);
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) {
      const a = chunkOf(x, z, true);
      const base = idx(x, MIN_Y, z);
      for (let y = ya; y <= yb; y++) a[base + y - MIN_Y] = id;
    }
}

function blockAt(x, y, z) {
  const a = chunkOf(x, z, false);
  if (a) {
    const v = a[idx(x, y, z)];
    if (v) return palette[v][0];
  }
  return terrainAt(x, y, z);
}

function topAt(x, z) {
  const c = col(x, z);
  if (c < 0) return 64;
  return Math.max(H[c], WATER[c]);
}

function flush() {
  for (const [k, a] of chunks) {
    const [cx, cz] = k.split(",").map(Number);
    const data = deflateSync(Buffer.from(a.buffer), { level: 6 });
    const head = Buffer.alloc(12);
    head.writeInt32LE(cx, 0);
    head.writeInt32LE(cz, 4);
    head.writeUInt32LE(data.length, 8);
    writeSync(fd, head);
    writeSync(fd, data);
    flushed++;
  }
  chunks = new Map();
}

const spawns = [];
const chests = [];
const containers = new Map();
globalThis.bzOffline = {
  spawn(kind, p) {
    spawns.push([kind, Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)]);
    return undefined;
  },
};

const js = await loadScripts(
  { blockAt, topAt, set, fill, containers, spawn: (type, p) => globalThis.bzOffline.spawn(type, p) },
  { cities: "world/cities.js", sites: "structures/sites.js" },
);
const { world } = js.server;

// -------------------------------------------------------------- cities
const t0 = Date.now();
let lots = 0;
for (const pc of plan.cities) {
  const [mx, mz] = pc.id.split(",").map(Number);
  const c = js.cities.cityOf(mx, mz);
  world.setDynamicProperty(`bz:cy:${c.id}`, pc.gy);
  for (let i = -c.R; i <= c.R; i++)
    for (let j = -c.R; j <= c.R; j++) {
      if (!js.cities.lotInCity(c, i, j)) continue;
      for (const _ of js.cities.buildLot(world.getDimension("overworld"), c, i, j, pc.gy));
      lots++;
    }
  console.log(`  ${c.name}: R${c.R}, ${lots} lots so far, ${chunks.size} chunks, ${spawns.length} spawns`);
  flushContainers();
  flush();
}

// --------------------------------------------------------------- sites
const builtSites = [];
for (const ps of plan.sites) {
  if (ps.blocked) continue;
  const s = js.sites.siteOf(ps.rx, ps.rz);
  js.sites.build(world.getDimension("overworld"), s);
  if (world.getDynamicProperty(`bz:s:${s.id}`) === s.type) builtSites.push(s.id);
}
flushContainers();
flush();
closeSync(fd);

// ------------------------------------------------------------- outputs
function flushContainers() {
  for (const [k, c] of containers) {
    const [x, y, z] = k.split(",").map(Number);
    const items = [];
    c.slots.forEach((it, slot) => {
      if (it) items.push({ slot, id: it.typeId, count: it.amount, name: it.nameTag ?? null, lore: it.lore ?? [] });
    });
    chests.push({ x, y, z, block: blockAt(x, y, z), items });
  }
  containers.clear();
}


writeFileSync(join(OUT, "edits.json"), JSON.stringify({ palette, chests, spawns, sites: builtSites }));
console.log(
  `build: ${lots} lots, ${builtSites.length} sites, ${flushed} chunk records, ${palette.length - 1} block states, ` +
    `${chests.length} chests, ${spawns.length} spawns in ${((Date.now() - t0) / 1000).toFixed(0)}s`,
);
