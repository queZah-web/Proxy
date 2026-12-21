// Stage 1: the layout of the map (cities, contamination zones, structures),
// computed by the add-on's own code with the map's fixed seed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUT, loadScripts } from "./jsenv.mjs";

const noop = () => {};
const js = await loadScripts(
  { blockAt: () => "minecraft:air", topAt: () => 64, set: noop, fill: noop, spawn: noop, containers: new Map() },
  { cities: "world/cities.js", sites: "structures/sites.js", env: "environment.js" },
);
const { MAP_MIN: MIN, MAP_MAX: MAX } = js.mapmode;
const cities = [];
for (let mx = MIN / 1024; mx < MAX / 1024; mx++)
  for (let mz = MIN / 1024; mz < MAX / 1024; mz++) {
    const c = js.cities.cityOf(mx, mz);
    if (c) cities.push({ id: c.id, cx: c.cx, cz: c.cz, R: c.R, name: c.name, gy: 66 });
  }
const zones = [];
for (let x = MIN; x < MAX; x += 192)
  for (let z = MIN; z < MAX; z += 192) zones.push({ x: Math.floor(x / 192), z: Math.floor(z / 192), id: js.env.zoneAt(x, z).id });
const sites = [];
for (let rx = Math.floor(MIN / 288) - 1; rx <= Math.floor(MAX / 288); rx++)
  for (let rz = Math.floor(MIN / 288) - 1; rz <= Math.floor(MAX / 288); rz++) {
    const s = js.sites.siteOf(rx, rz);
    if (!s || !js.mapmode.prebuilt(s.x, s.z, s.def.size + 2)) continue;
    sites.push({ id: s.id, rx, rz, type: s.type, kind: s.def.kind, x: s.x, y: s.y ?? null, z: s.z, size: s.def.size, blocked: js.sites.blocked(s) });
  }
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "plan.json"), JSON.stringify({ min: MIN, max: MAX, seed: js.mapmode.MAP_SEED, cities, zones, sites }, null, 1));
console.log(`plan: ${cities.length} cities (${cities.map((c) => `${c.name} R${c.R}`).join(", ")}), ${sites.length} sites (${sites.filter((s) => !s.blocked).length} buildable)`);
