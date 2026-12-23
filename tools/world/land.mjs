// The land of the nations: gentle green ground, eased into the natural land outside.
// height(x, z) and biome(x, z) are pure functions; land.mjs is used by terrain.mjs.
import { readFileSync } from "node:fs";
export const SEA = 62;
export const EDGE = 1232, EASE = 96; // the made land, and the belt in which it turns into the natural one
const cfg = readFileSync(new URL(process.env.CONFIG ?? "../../addon/nations_bp/scripts/config.js", import.meta.url), "utf8");
const STEP = Number(/NATION_STEP = (\d+)/.exec(cfg)[1]);
/** ground biome, biome of its woods, how much is wood (0..1) */
const LOOK = {
  germany: [1, 4, 0.42], russia: [1, 5, 0.42], mongolia: [186, 1, 0.5], turkey: [1, 27, 0.36],
  china: [1, 132, 0.45], egypt: [1, 4, 0.3], iraq: [1, 132, 0.36], japan: [1, 192, 0.42],
};
export const NATIONS = [...cfg.matchAll(/id: "(\w+)",.*?gx: (-?\d), gz: (-?\d)/g)].map(([, id, gx, gz]) => ({ id, gx: +gx, gz: +gz, x: gx * STEP, z: gz * STEP, look: LOOK[id] }));
if (NATIONS.length !== 8 || NATIONS.some((n) => !n.look)) throw new Error("nations");

export const hash = (x, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/** Gradient noise, about -1..1. */
export function noise(x, z, s) {
  const X = Math.floor(x), Z = Math.floor(z), fx = x - X, fz = z - Z;
  const g = (i, j) => { const a = hash(X + i, Z + j, s) * Math.PI * 2; return Math.cos(a) * (fx - i) + Math.sin(a) * (fz - j); };
  const u = fade(fx), v = fade(fz), a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Two ponds a nation, on the side away from the lobby and its road. */
const LAKES = NATIONS.flatMap((n, i) => {
  const out = [n.gx || 0, n.gz || 0], len = Math.hypot(...out), [ox, oz] = out.map((v) => v / len), k = i % 2 ? 1 : -1;
  return [[215, 90 * k, 34], [120, -235 * k, 26]].map(([a, b, r]) => ({ x: n.x + ox * a - oz * b, z: n.z + oz * a + ox * b, r }));
});
export function height(x, z) {
  let h = 70 + 6.5 * noise(x / 230, z / 230, 1) + 2.4 * noise(x / 85, z / 85, 2) + 0.5 * noise(x / 26, z / 26, 3);
  for (const n of NATIONS) { // calmer round each spawn
    const d = Math.hypot(x - n.x, z - n.z);
    if (d < 170) h = 69.5 + (h - 69.5) * (0.25 + 0.75 * smooth((d - 40) / 130));
  }
  h = Math.max(64.6, Math.min(80, h));
  for (const l of LAKES) {
    const dx = x - l.x, dz = z - l.z; if (Math.abs(dx) > 90 || Math.abs(dz) > 90) continue;
    const d = Math.hypot(dx, dz) + 9 * noise(x / 24, z / 24, 7) + 8 * noise(x / 50, z / 50, 8), t = smooth((d - l.r * 0.45) / (l.r * 1.5));
    h = 56.5 + (h - 56.5) * t;
  }
  return h;
}
export const beach = (x, z) => LAKES.some((l) => Math.hypot(x - l.x, z - l.z) < l.r + 26);
export function biome(x, z) {
  // borders of the squares waver a little, so no straight line shows in the grass
  const X = x + 14 * noise(x / 60, z / 60, 21), Z = z + 14 * noise(x / 60, z / 60, 22);
  let best = null, bd = 1e9;
  for (const n of NATIONS) { const d = Math.max(Math.abs(X - n.x), Math.abs(Z - n.z)); if (d < bd) bd = d, best = n; }
  if (bd > STEP / 2 || !best) return 1; // the ground round the lobby
  const [ground, wood, part] = best.look, d = Math.hypot(x - best.x, z - best.z);
  if (d < 75) return ground;
  // woods in patches with open fields between them
  const v = noise(x / 95, z / 95, 11) + 0.35 * noise(x / 35, z / 35, 12);
  return v > 0.62 - part * 1.25 ? wood : ground;
}

/* ---------- what grows ---------- */
/** Woods of a biome: chance that a 5 x 5 cell carries a tree, and which kinds. */
const WOODS = { 1: [0.008, ["oak"]], 186: [0.004, ["oak"]], 4: [0.42, ["oak", "oak", "birch"]], 27: [0.42, ["birch"]], 5: [0.42, ["spruce"]], 132: [0.22, ["oak", "birch"]], 192: [0.24, ["cherry"]] };
/** Flowers of a biome and how thick the grass stands. */
export const MEADOW = {
  1: { grass: 0.13, flower: 0.012, kinds: ["poppy", "dandelion", "cornflower", "azure_bluet", "oxeye_daisy"] },
  186: { grass: 0.16, flower: 0.035, kinds: ["dandelion", "cornflower", "azure_bluet", "oxeye_daisy", "allium", "poppy"] },
  4: { grass: 0.1, flower: 0.008, kinds: ["poppy", "lily_of_the_valley", "dandelion"] },
  27: { grass: 0.1, flower: 0.012, kinds: ["lily_of_the_valley", "dandelion", "poppy"] },
  5: { grass: 0.05, flower: 0.004, kinds: ["poppy", "dandelion"], fern: 0.12 },
  132: { grass: 0.1, flower: 0.09, kinds: ["red_tulip", "orange_tulip", "white_tulip", "pink_tulip", "allium", "cornflower", "poppy", "azure_bluet"] },
  192: { grass: 0.08, flower: 0.12, kinds: ["pink_petals"] },
};
const CELL = 5;
/** Trees whose crown may reach into the chunk: {x, y, z, kind, r}. */
export function trees(cx, cz) {
  const out = [], a = Math.floor((cx * 16 - 5) / CELL), b = Math.floor((cx * 16 + 20) / CELL), c = Math.floor((cz * 16 - 5) / CELL), d = Math.floor((cz * 16 + 20) / CELL);
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
    const roll = hash(i, j, 61), x = i * CELL + 1 + Math.floor(hash(i, j, 62) * 3), z = j * CELL + 1 + Math.floor(hash(i, j, 63) * 3);
    if (roll > 0.42) continue;
    const bi = biome(x, z), w = WOODS[bi]; if (!w || roll > w[0]) continue;
    if (Math.max(Math.abs(x), Math.abs(z)) < 172) continue; // the lobby has its own trees
    if (NATIONS.some((n) => { const m = Math.max(Math.abs(x - n.x), Math.abs(z - n.z)); return m < 66 || Math.abs(m - 400) < 9; })) continue;
    const y = Math.round(height(x, z)); if (y <= SEA + 1) continue;
    out.push({ x, y, z, kind: w[1][Math.floor(hash(i, j, 64) * w[1].length)], r: hash(i, j, 65) });
  }
  return out;
}
/** Blocks of a tree: put(x, y, z, block, soft). soft = only into air. */
export function grow({ x, y, z, kind, r }, put) {
  const log = `${kind}_log`, leaf = `${kind}_leaves`, h = kind === "spruce" ? 7 + Math.floor(r * 4) : kind === "birch" ? 5 + Math.floor(r * 3) : kind === "cherry" ? 5 + Math.floor(r * 3) : 4 + Math.floor(r * 3);
  const disc = (cx, cy, cz, rad, cut) => { for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) if (!(Math.abs(i) === rad && Math.abs(j) === rad && (cut === 1 || hash(cx + i, cz + j, cy + 70) < 0.5))) put(cx + i, cy, cz + j, leaf, true); };
  put(x, y, z, "dirt", false);
  if (kind === "spruce") {
    put(x, y + h + 1, z, leaf, true);
    for (let k = h, rad = 0; k >= 3; k--) { if (rad) disc(x, y + k, z, rad, 1); else put(x + 1, y + k, z, leaf, true), put(x - 1, y + k, z, leaf, true), put(x, y + k, z + 1, leaf, true), put(x, y + k, z - 1, leaf, true); rad = rad === 0 ? 2 : rad === 2 ? 1 : (h - k) > 5 ? 3 : 2; if (k === 3) break; }
  } else if (kind === "cherry") {
    const s = hash(x, z, 66) < 0.5 ? 1 : -1, ax = hash(x, z, 67) < 0.5, tips = [[0, h]];
    for (const [side, len, up] of [[s, 3, h - 1], [-s, 2, h - 2]]) { for (let k = 1; k <= len; k++) put(x + (ax ? side * k : 0), y + up - 1, z + (ax ? 0 : side * k), `${log}%${ax ? "x" : "z"}`, false); put(x + (ax ? side * len : 0), y + up, z + (ax ? 0 : side * len), log, false); tips.push([side * len, up]); }
    for (const [o, up] of tips) for (const [dy, rad] of [[0, 2], [1, 2], [2, 1]]) disc(x + (ax ? o : 0), y + up + dy, z + (ax ? 0 : o), rad, dy === 2 ? 0 : 1);
  } else for (const [dy, rad, cut] of [[-2, 2, 0], [-1, 2, 0], [0, 1, 0], [1, 1, 1]]) disc(x, y + h + dy, z, rad, cut);
  for (let k = 1; k <= h; k++) put(x, y + k, z, log, false);
}
/** [ore, veins in a chunk, blocks in a vein, lowest y, highest y] */
const ORES = [["coal", 13, 9, 0, 78], ["iron", 11, 6, -40, 66], ["copper", 8, 8, -10, 60], ["gold", 2, 7, -60, 26], ["redstone", 5, 6, -62, 8], ["lapis", 1, 7, -50, 30], ["diamond", 1, 6, -62, 4], ["#gravel", 2, 26, -40, 60], ["#andesite", 1, 40, 0, 60], ["#granite", 1, 40, 0, 60]];
/** Veins that begin in this chunk: put(x, y, z, name) with x, z inside it. */
export function ores(cx, cz, put) {
  let q = Math.floor(hash(cx, cz, 81) * 4294967296) >>> 0; const rnd = () => { q = (q + 0x6d2b79f5) >>> 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const [name, n, size, lo, hi] of ORES) for (let i = 0; i < n; i++) {
    let x = rnd() * 16, y = lo + rnd() * (hi - lo), z = rnd() * 16; const dx = rnd() - 0.5, dy = (rnd() - 0.5) * 0.7, dz = rnd() - 0.5, m = Math.ceil(size * (0.5 + rnd() * 0.5)), wide = name[0] === "#" ? 3 : 2;
    for (let k = 0; k < m; k += wide * wide) { for (let a = 0; a < wide; a++) for (let b = 0; b < wide; b++) if (k + a * wide + b < m) put(Math.max(0, Math.min(15, Math.floor(x + a))), Math.floor(y + (b & 1)), Math.max(0, Math.min(15, Math.floor(z + (b >> 1) + (a ^ b & 1)))), name); x += dx * 2; y += dy * 2; z += dz * 2; }
  }
}
