// node terrain.mjs <db> [chunks]: replaces the land of the nations inside a new world by gentle green ground.
//
// The game does not decorate chunks it did not make itself, so trees, flowers, grass,
// caves and ores are written here too (land.mjs says where).
// The belt outside needs the natural chunks in the db already (made with tools/world/belt).
import { open, keyOf, subchunk } from "./read.mjs"; import { WriteBatch } from "@jsprismarine/leveldb";
import { height, biome, beach, noise, smooth, hash, trees, grow, ores, MEADOW, SEA, EDGE, EASE } from "./land.mjs";
const db = await open(process.argv[2]), C1 = Number(process.argv[3] ?? (EDGE + EASE) / 16), STATE = process.env.STATE ?? "2", META = Buffer.from("480f9069c81e11c3", "hex");
const NAT = /:air$|leaves|log|wood|vine|short_grass|tall_grass|fern|flower|bamboo|snow_layer|mushroom|water|seagrass|kelp|sapling|cactus|petals|poppy|dandelion|tulip|daisy|bluet|cornflower|allium|bush|litter|bee_nest|cocoa|lily|reeds|orchid|lilac|peony|pumpkin|melon|roots$|ice$/;
let version = 0;
/** Ground height, top block and biome of a natural chunk. */
function natural(cx, cz) {
  const g = new Int16Array(256).fill(-99), top = Array(256).fill("minecraft:grass_block"), bio = new Uint16Array(256).fill(1);
  let left = 256;
  for (let sy = 19; sy >= -4 && left; sy--) {
    const raw = db.get(keyOf(cx, cz, 47, sy)); if (!raw) continue;
    const s = subchunk(raw); if (!s) continue; version ||= s.pal[0].version;
    const soft = s.pal.map((p) => NAT.test(p.name)); if (soft.every(Boolean)) continue;
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) { const c = x * 16 + z; if (g[c] !== -99) continue; for (let y = 15; y >= 0; y--) { const i = s.idx[x << 8 | z << 4 | y]; if (!soft[i]) { g[c] = sy * 16 + y; top[c] = s.pal[i].name; left--; break; } } }
  }
  if (left) throw new Error(`no natural chunk at ${cx},${cz}`);
  const d = db.get(keyOf(cx, cz, 43)); // biomes at the surface
  const secs = []; let o = 512; while (o < d.length && secs.length < 24) { const hd = d[o++]; if (hd === 255) { secs.push(secs.at(-1)); continue; } const bits = hd >> 1, idx = new Uint16Array(4096); if (bits) { const per = Math.floor(32 / bits), w = Math.ceil(4096 / per), m = (1 << bits) - 1; for (let k = 0, i = 0; k < w; k++) { const v = d.readUInt32LE(o); o += 4; for (let q = 0; q < per && i < 4096; q++, i++) idx[i] = (v >>> (q * bits)) & m; } } let n = 1; if (bits) { n = d.readInt32LE(o); o += 4; } const pal = []; for (let i = 0; i < n; i++) { pal.push(d.readInt32LE(o)); o += 4; } secs.push({ idx, pal }); }
  for (let c = 0; c < 256; c++) { const y = g[c], s = secs[Math.min(23, (y >> 4) + 4)]; bio[c] = s.pal[s.idx[c << 4 | (y & 15)]]; }
  return { g, top, bio };
}
/* ---------- writing ---------- */
const str = (s) => { const b = Buffer.alloc(2 + s.length); b.writeUInt16LE(s.length); b.write(s, 2); return b; };
const entries = new Map();
const entry = (name) => { let e = entries.get(name); if (!e) { const v = Buffer.alloc(4); v.writeInt32LE(version); const [plain, axis] = name.split("%"), S = (k, v) => Buffer.concat([Buffer.from([8]), str(k), str(v)]), I = (k, v = 0) => { const n = Buffer.alloc(4); n.writeInt32LE(v); return Buffer.concat([Buffer.from([3]), str(k), n]); }, O = (k, v = 0) => Buffer.concat([Buffer.from([1]), str(k), Buffer.from([v])]);
    const st = plain === "minecraft:deepslate" || /_log$/.test(plain) ? S("pillar_axis", axis ?? "y") : plain === "minecraft:bedrock" ? O("infiniburn_bit") : /water$|lava$/.test(plain) ? I("liquid_depth") : /_leaves$/.test(plain) ? Buffer.concat([O("persistent_bit"), O("update_bit")]) : plain === "minecraft:pink_petals" ? Buffer.concat([I("growth", 3), S("minecraft:cardinal_direction", "south")]) : Buffer.alloc(0); e = Buffer.concat([Buffer.from([10]), str(""), Buffer.from([8]), str("name"), str(plain), Buffer.from([10]), str("states"), st, Buffer.from([0, 3]), str("version"), v, Buffer.from([0])]); entries.set(name, e); } return e; };
const WIDTHS = [1, 2, 3, 4, 5, 6, 8];
function pack(idx, n, flag = 0) { // palette storage: header, words, count; flag 1 for biomes (plain numbers)
  if (n === 1) return Buffer.from([flag]);
  const bits = WIDTHS.find((b) => 1 << b >= n), per = Math.floor(32 / bits), words = Math.ceil(4096 / per), out = Buffer.alloc(1 + words * 4 + 4); out[0] = bits << 1 | flag;
  for (let w = 0, i = 0; w < words; w++) { let v = 0; for (let k = 0; k < per && i < 4096; k++, i++) v |= idx[i] << (k * bits); out.writeUInt32LE(v >>> 0, 1 + w * 4); }
  out.writeInt32LE(n, 1 + words * 4); return out;
}
const N = { air: 0 }, NAMES = ["minecraft:air"];
const id = (name) => (N[name] ??= NAMES.push(name.includes(":") ? name : `minecraft:${name}`) - 1);
const AIR = 0, STONE = id("stone"), DEEP = id("deepslate"), DIRT = id("dirt"), GRASS = id("grass_block"), SAND = id("sand"), WATER = id("water"), LAVA = id("lava"), BED = id("bedrock"), CLAY = id("clay"), GRAVEL = id("gravel"); void GRAVEL;
/* caves: where two smooth fields are both near zero there is a winding tunnel */
const h3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 1103515245) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const fade = (t) => t * t * (3 - 2 * t);
function value3(x, y, z, s) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), w = fade(z - Z); const l = (a, b, t) => a + (b - a) * t; const e = (j, k) => l(h3(X, Y + j, Z + k, s), h3(X + 1, Y + j, Z + k, s), u); return l(l(e(0, 0), e(1, 0), v), l(e(0, 1), e(1, 1), v), w); }
const A = new Float32Array(5 * 5 * 40), B = new Float32Array(5 * 5 * 40), D = new Float32Array(5 * 5 * 40);
function caves(cx, cz) { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 40; k++) { const x = cx * 16 + i * 4, z = cz * 16 + j * 4, y = -64 + k * 4, o = (i * 5 + j) * 40 + k; A[o] = value3(x / 44, y / 26, z / 44, 31); B[o] = value3(x / 44, y / 26, z / 44, 32); D[o] = value3(x / 70, y / 30, z / 70, 33); } }
const blocks = new Uint8Array(16 * 16 * 384), ORE = /stone$|deepslate$/;
let b = new WriteBatch(), q = 0; const t0 = Date.now(); let made = 0, belt = 0, bytes = 0;
const natChunks = new Map();
for (let cx = -C1; cx < C1; cx++) for (let cz = -C1; cz < C1; cz++) if (Math.max(cx < 0 ? -cx - 1 : cx, cz < 0 ? -cz - 1 : cz) >= EDGE / 16) natChunks.set(`${cx},${cz}`, natural(cx, cz));
if (!version) version = subchunk(db.get(keyOf(0, 0, 47, 0)) ?? db.get(keyOf(0, 0, 47, -1))).pal[0].version;
// whatever was generated there goes away
for (const [k] of db.entries({ values: false })) { if (![9, 10].includes(k.length)) continue; const x = k.readInt32LE(0), z = k.readInt32LE(4); if (x >= -C1 && x < C1 && z >= -C1 && z < C1) { b.del(k); if (++q > 5000) { await db.write(b); b = new WriteBatch(); q = 0; } } }
for (let cx = -C1; cx < C1; cx++) for (let cz = -C1; cz < C1; cz++) {
  const nat = natChunks.get(`${cx},${cz}`); caves(cx, cz); blocks.fill(0); let max = SEA;
  const hm = Buffer.alloc(512), bio = new Uint16Array(4096), bpal = [], cols = new Uint8Array(256);
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
    const X = cx * 16 + x, Z = cz * 16 + z, c = x * 16 + z; let h = height(X, Z), bi = biome(X, Z), top = GRASS;
    const far = Math.max(X < 0 ? -X - 1 : X, Z < 0 ? -Z - 1 : Z) - EDGE;
    if (nat) { const t = smooth((far + 1) / EASE), r = t + 0.22 * noise(X / 14, Z / 14, 41); h += (nat.g[c] - h) * t; if (r > 0.5) { bi = nat.bio[c]; if (nat.g[c] >= SEA) top = id(nat.top[c]); } }
    const y1 = Math.round(h), wet = y1 < SEA; if (wet) top = nat && far > EASE * 0.5 ? id(nat.top[c]) : noise(X / 9, Z / 9, 51) > 0.45 ? CLAY : SAND; else if (y1 <= SEA + 1 && beach(X, Z)) top = SAND;
    const base = c * 384, under = top === GRASS ? DIRT : top === SAND || top === CLAY ? SAND : top === STONE ? STONE : DIRT;
    for (let y = -64; y <= y1; y++) blocks[base + y + 64] = y === -64 ? BED : y === y1 ? top : y > y1 - 4 ? under : y < 0 ? DEEP : STONE;
    if (wet) for (let y = y1 + 1; y <= SEA; y++) blocks[base + y + 64] = WATER;
    const roof = y1 - 9, i = x >> 2, j = z >> 2, u = (x & 3) / 4, w = (z & 3) / 4;
    for (let y = -62; y < roof; y++) { const k = (y + 64) >> 2, v = ((y + 64) & 3) / 4, at = (F) => { const g = (a, d) => { const o = ((i + a) * 5 + j + d) * 40 + k; return F[o] + (F[o + 1] - F[o]) * v; }; const p = g(0, 0) + (g(1, 0) - g(0, 0)) * u, r = g(0, 1) + (g(1, 1) - g(0, 1)) * u; return p + (r - p) * w; }; const a = at(A); if (a > 0.11 || a < -0.11) { if (y < 30 && at(D) > 0.62) blocks[base + y + 64] = y < -54 ? LAVA : AIR; continue; } const e = at(B); if (e < 0.11 && e > -0.11) blocks[base + y + 64] = y < -54 ? LAVA : AIR; }
    hm.writeInt16LE(Math.max(y1, wet ? SEA : y1) + 65, c * 2); max = Math.max(max, y1);
    let p = bpal.indexOf(bi); if (p < 0) p = bpal.push(bi) - 1; cols[c] = p;
  }
  /* ores, then trees and what grows between them */
  ores(cx, cz, (x, y, z, name) => { const o = (x * 16 + z) * 384 + y + 64, was = blocks[o]; if (was === STONE) blocks[o] = id(name[0] === "#" ? name.slice(1) : `${name}_ore`); else if (was === DEEP) blocks[o] = id(name[0] === "#" ? (name === "#gravel" ? "gravel" : "tuff") : `deepslate_${name}_ore`); });
  {
    for (const t of trees(cx, cz)) { if (Math.max(Math.abs(t.x), Math.abs(t.z)) > EDGE - 4) continue; grow(t, (x, y, z, name, soft) => { const i = x - cx * 16, j = z - cz * 16; if (i < 0 || j < 0 || i > 15 || j > 15) return; const o = (i * 16 + j) * 384 + y + 64; if (soft && blocks[o] !== AIR) return; blocks[o] = id(name); if (y > max) max = y; hm.writeInt16LE(Math.max(hm.readInt16LE((i * 16 + j) * 2), y + 65), (i * 16 + j) * 2); }); }
    for (let c = 0; c < 256; c++) {
      const X = cx * 16 + (c >> 4), Z = cz * 16 + (c & 15), k = MEADOW[bpal[cols[c]]]; if (!k) continue;
      let y = 90; while (blocks[c * 384 + y + 64] !== GRASS && y > SEA) y--;
      const o = c * 384 + y + 65; if (y <= SEA || blocks[o] !== AIR) continue;
      const v = hash(X, Z, 71), patch = noise(X / 17, Z / 17, 72);
      if (v < k.flower * (patch > 0.1 ? 2.2 : 0.15)) blocks[o] = id(k.kinds[Math.min(k.kinds.length - 1, Math.floor((noise(X / 40, Z / 40, 73) * 0.7 + 0.5 + (hash(X, Z, 74) - 0.5) * 0.4) * k.kinds.length)) ] ?? k.kinds[0]);
      else if (v > 1 - k.grass * (patch > 0 ? 1.6 : 0.6)) blocks[o] = id(k.fern && hash(X, Z, 75) < 0.6 ? "fern" : "short_grass");
      else continue;
      if (y + 1 > max) max = y + 1;
    }
  }
  for (let c = 0; c < 256; c++) bio.fill(cols[c], c * 16, c * 16 + 16);
  const pal = Buffer.alloc(bpal.length * 4); bpal.forEach((v, i) => pal.writeInt32LE(v, i * 4)); const sec = Buffer.concat([pack(bio, bpal.length, 1), pal]);
  const put = (tag, v, sy) => { b.put(keyOf(cx, cz, tag, sy), v); bytes += v.length; q++; };
  put(43, Buffer.concat([hm, ...Array(24).fill(sec)])); put(44, Buffer.from([42])); if (STATE !== "none") { const fin = Buffer.alloc(4); fin.writeInt32LE(+STATE); put(54, fin); } if (process.env.HASH) put(63, META); put(64, Buffer.from([0, 12]));
  for (let sy = -4; sy * 16 <= max; sy++) {
    const idx = new Uint16Array(4096), map = new Map(); let i = 0;
    for (let c = 0; c < 256; c++) for (let y = 0, o = c * 384 + (sy + 4) * 16; y < 16; y++, o++) { let p = map.get(blocks[o]); if (p === undefined) map.set(blocks[o], (p = map.size)); idx[i++] = p; }
    put(47, Buffer.concat([Buffer.from([9, 1, sy & 255]), pack(idx, map.size), ...[...map.keys()].map((k) => entry(NAMES[k]))]), sy);
  }
  made++; if (nat) belt++; if (q > 4000) { await db.write(b); b = new WriteBatch(); q = 0; }
}
await db.write(b); console.log(`${made} chunks (${belt} in the belt), ${Math.round(bytes / 1e6)} MB raw, ${Math.round((Date.now() - t0) / 1000)} s`); await db.close();
