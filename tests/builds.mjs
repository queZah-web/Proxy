// node --import ./tests/mock/hooks.mjs tests/builds.mjs [site...]
// Looks at every block of the city plans: known ids and states, nothing that
// would pop off or flow away, and no light left hanging in the air.
import assert from "node:assert/strict";
import { BlockPermutation } from "@minecraft/server";
const { gateOf } = await import("../addon/nations_bp/scripts/lobby.js");
const S = "../addon/nations_bp/scripts/";
const { planFor, SITES } = await import(S + "sites.js"), geo = await import(S + "geo.js"), { Plan } = await import(S + "blocks.js"), { NATIONS, EVENT } = await import(S + "config.js");
let bad = 0;
for (const id of process.argv.length > 2 ? process.argv.slice(2) : SITES) {
  const p = planFor(id, 0), ids = [], num = new Map(), m = new Map(), K = (x, y, z) => ((x + 2000) * 4000 + z + 2000) * 320 + y + 40;
  for (const o of p.ops) {
    let k = num.get(o.t.key);
    if (k === undefined) { BlockPermutation.resolve(o.t.id, o.t.states); num.set(o.t.key, (k = ids.length)); ids.push(o.t); }
    const air = o.t.id === "minecraft:air";
    if (air && (o.b[0] - o.a[0]) * (o.b[2] - o.a[2]) > 4000) continue;
    if (o.a[1] < -30) continue;
    for (let x = o.a[0]; x <= o.b[0]; x++) for (let z = o.a[2]; z <= o.b[2]; z++) for (let y = o.a[1]; y <= o.b[1]; y++) {
      const c = K(x, y, z);
      if (o.only) { const cur = m.get(c); if (!o.only.includes(cur === undefined ? "minecraft:air" : ids[cur].id)) continue; }
      air ? m.delete(c) : m.set(c, k);
    }
  }
  const at = (x, y, z) => { const k = m.get(K(x, y, z)); return k === undefined ? undefined : ids[k]; };
  const firm = (b) => b && !/water|_carpet|petals|tulip|poppy|dandelion|daisy|bluet|cornflower|allium|orchid|short_grass|lantern$/.test(b.id.replace("sea_lantern", "x"));
  const problems = new Map(), say = (what, x, y, z) => { const l = problems.get(what) ?? []; l.push(`${x},${y},${z}`); problems.set(what, l); };
  for (const [c, k] of m) {
    const y = (c % 320) - 40, r = Math.floor(c / 320), z = (r % 4000) - 2000, x = Math.floor(r / 4000) - 2000, b = ids[k], n = b.id.slice(b.id.indexOf(":") + 1);
    const below = at(x, y - 1, z), above = at(x, y + 1, z);
    if (/lantern$/.test(n) && n !== "sea_lantern") { if (b.states.hanging ? !firm(above) || /_slab|leaves|petals|glass$/.test(above.id) : !firm(below)) say(`${n} under ${above?.id} on ${below?.id}`, x, y, z); }
    else if (/_carpet$|^campfire$|^flower_pot$|^bell$/.test(n)) { if (!below) say(`${n} on air`, x, y, z); }
    else if (/tulip|poppy|dandelion|daisy|bluet|cornflower|allium|orchid|short_grass|petals/.test(n)) { if (!below || !/grass_block|moss_block|podzol|dirt/.test(below.id)) say(`${n} on ${below?.id}`, x, y, z); }
    else if (/^(azalea|flowering_azalea|fern)$/.test(n)) { if (!below || !/grass_block|moss_block|podzol|dirt|clay/.test(below.id)) say(`${n} on ${below?.id}`, x, y, z); }
    else if (n === "bamboo") { if (!below || !/bamboo|grass_block|moss_block|podzol|dirt|gravel|sand/.test(below.id)) say(`bamboo on ${below?.id}`, x, y, z); }
    else if (/^cave_vines/.test(n)) { if (!above || /_leaves|_slab|_stairs|glass|water|fence|petals/.test(above.id)) say(`berries under ${above?.id}`, x, y, z); }
    else if (n === "waterlily") { if (!below || below.id !== "minecraft:water") say(`lily on ${below?.id}`, x, y, z); }
    else if (n === "water") { for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!at(x + a, y, z + d)) say("water can flow away", x, y, z); if (!below) say("water can fall", x, y, z); }
    else if (/^(sea_lantern|ochre_froglight|shroomlight|glowstone)$/.test(n)) { if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, h, d]) => at(x + a, y + h, z + d))) say(`${n} floats`, x, y, z); }
    else if (/wall_sign$/.test(n)) { const [a, d] = { 2: [0, 1], 3: [0, -1], 4: [1, 0], 5: [-1, 0] }[b.states.facing_direction]; if (!firm(at(x + a, y, z + d))) say("sign without wall", x, y, z); }
  }
  // can a player really walk from the arrival point to every important place?
  {
    const nat = geo.byId[id] ?? (id === "event" ? EVENT : undefined), q = new Plan(nat?.x ?? 0, 0, nat?.z ?? 0, nat?.turn ?? 0);
    const OPEN = /carpet$|petals|tulip|poppy|dandelion|daisy|bluet|cornflower|allium|orchid|short_grass|wall_sign|panel_|waterlily|trapdoor|lantern$/;
    const top = (x, y, z) => { const b = at(x, y, z); if (!b || (OPEN.test(b.id) && !b.id.endsWith("sea_lantern"))) return 0; if (/_slab$/.test(b.id) && b.states["minecraft:vertical_half"] === "bottom") return 0.5; return /_wall$|_fence$/.test(b.id) ? 1.5 : /:water$/.test(b.id) ? 0.4 : 1; };
    const stand = (x, z, from) => { for (let y = Math.floor(from + 1.25); y > from - 4; y--) { const h = top(x, y, z); if (!h || y + h > from + 1.25) { if (h) return undefined; continue; } const feet = y + h; for (let v = Math.ceil(feet); v < feet + 1.8; v++) if (top(x, v, z) && v !== y) return undefined; return feet; } };
    const lim = id === "hub" ? 114 : id === "towers" ? 190 : id === "event" ? 196 : 9, seen = new Map(), a0 = id === "hub" ? [0, 8] : id === "towers" ? [0, -118] : id === "event" ? [0, 182] : [0, 1], todo = [[...a0, 1]];
    seen.set(a0.join(), 1);
    while (todo.length) { const [x, z, h] = todo.pop(); for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Z = z + d, k = X + "," + Z; if (Math.abs(X) > lim || Math.abs(Z) > lim) continue; const w = q.xz(X, Z), g = stand(w[0], w[1], h); if (g === undefined || (seen.has(k) && seen.get(k) >= g)) continue; seen.set(k, g); todo.push([X, Z, g]); } }
    const goals = id === "hub" ? { "white lawn": [-60, 78], "hard floor": [68, 70], "hard seats": [44, 68], "seats far side": [68, 44], "white arena, far corner": [-97, 97], keep: [0, -64], "castle pagoda": [-19, -55], "lake pagoda": [68, -11], "torii bridge": [90, 0], "tea house": [-56, -17], "garden pagoda": [-85, -14], "village hall": [-68, -86], well: [-60, -56], shrine: [68, -85], "bamboo shrine": [20, 72], ...Object.fromEntries(NATIONS.map((n) => { const g = gateOf(n); return ["gate " + n.id, [g.x + Math.sign(g.x) * (n.gz ? 0 : 3), g.z + n.gz * 3]]; })) } : id === "towers" ? { "light door": [-33, -136], "dark door": [33, -136], "light stand": [-33, -123], "avenue end": [0, -188] } : id === "event" ? { field: [0, 60], "small ring": [-66, 92], "big ring": [60, 107], "far gate": [0, -190] } : { "way in": [0, 9], back: [-2, -8], "table side": [6, 3] };
    for (const [name, [x, z]] of Object.entries(goals)) if (!seen.has(x + "," + z)) say(`cannot walk to ${name}`, x, 0, z);
    if (id === "hub") { const h = seen.get("68,44"); if (!(h >= 7)) say(`seats are at height ${h}`, 0, 0, 0); if (process.env.WALK) console.log(Object.entries(goals).map(([k, v]) => k + "=" + seen.get(v.join())).join(" ")); }
  }
  if (id === "hub") { // down the stair to the portal; the lid on it and the shell hold
    const seen = new Set(["0,18,0,1"]), todo = [[0, 18, 1]], air = (x, y, z) => { const b = at(x, y, z); return !b || /lantern$|chorus|end_rod|slab$|carpet$/.test(b.id); }, h = (x, y, z) => { const b = at(x, y, z); return !b ? 0 : /_slab$/.test(b.id) ? 0.5 : 1; };
    let down = false;
    while (todo.length) { const [x, z, y] = todo.pop(); if (Math.abs(x) <= 2 && z === 63 && y === -17) down = true; for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const u of [1, 0, -1]) { const X = x + a, Z = z + d, Y = y + u, k = `${X},${Z},0,${Y}`; if (seen.has(k) || Z < 17 || Z > 88 || Math.abs(X) > 24 || (Z < 20 && Y !== 1) || h(X, Y - 1, Z) < 1 || !air(X, Y, Z) || !air(X, Y + 1, Z)) continue; seen.add(k); todo.push([X, Z, Y]); } }
    if (!down) say("cannot walk down to the End portal", 0, -17, 63);
    for (let x = -1; x <= 1; x++) for (let z = 65; z <= 67; z++) if (!/obsidian/.test(at(x, -17, z)?.id)) say("the portal is not shut", x, -17, z);
    for (let x = -21; x <= 21; x++) for (let z = 45; z <= 87; z++) if (Math.hypot(x, z - 66) < 21.5 && (!at(x, -4, z) || !at(x, -22, z))) say("hole in the hall", x, -4, z);
  }
  for (const [w, l] of problems) { bad += l.length; console.log(`${id}: ${w} x${l.length}: ${l.slice(0, 6).join(" ")}`); }
  console.log(`ok - ${id}: ${m.size} blocks, ${ids.length} kinds, ${p.ops.length} steps`);
}
assert.equal(bad, 0);
process.exit(0);
