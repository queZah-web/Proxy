// node finish.mjs <db>: writes empty, finished chunks all round the world's edge, so the game
// neither generates land there nor ever has to erase any. The first empty column carries an
// invisible barrier wall: nobody falls off by accident and the sea stays where it is.
import { open, keyOf, subchunk, nbt } from "./read.mjs"; import { WriteBatch } from "@jsprismarine/leveldb"; import { readFileSync } from "node:fs";
const geo = readFileSync(new URL("../../addon/nations_bp/scripts/config.js", import.meta.url), "utf8"), N = Number(/WORLD_CHUNKS = (\d+)/.exec(geo)[1]);
const LO = -Math.floor(N / 2), HI = LO + N - 1, NLO = Math.floor(LO / 8), NHI = Math.ceil((HI + 1) / 8) - 1; // chunks, inclusive; the Nether is 8 times smaller
const db = await open(process.argv[2]);
const NAMES = { finished: 54, version: 44, biomes: 43, flags: 64, blocks: 47 };
/** Records of a chunk without any block: `n` biome sections holding one biome. */
const plain = (sections, biome) => { const s = Buffer.alloc(5); s[0] = 1; s.writeInt32LE(biome, 1); const fin = Buffer.alloc(4); fin.writeInt32LE(2); return [[NAMES.biomes, Buffer.concat([Buffer.alloc(512), ...Array(sections).fill(s)])], [NAMES.version, Buffer.from([42])], [NAMES.finished, fin], [NAMES.flags, Buffer.from([0, 12])]]; };
const version = (() => { for (let y = -4; y < 6; y++) { const v = db.get(keyOf(0, 0, 47, y)); if (v) return subchunk(v).pal[0].version; } throw new Error("no lobby in this world"); })();
const str = (s) => { const b = Buffer.alloc(2 + s.length); b.writeUInt16LE(s.length); b.write(s, 2); return b; };
const entry = (name) => { const v = Buffer.alloc(4); v.writeInt32LE(version); return Buffer.concat([Buffer.from([10]), str(""), Buffer.from([8]), str("name"), str(name), Buffer.from([10]), str("states"), Buffer.from([0]), Buffer.from([3]), str("version"), v, Buffer.from([0])]); };
/** One 16-high section with barriers where on(x, z). */
const encode = (y, on) => { const words = Buffer.alloc(512); for (let i = 0; i < 4096; i++) if (on(i >> 8, (i >> 4) & 15)) words[i >> 3] |= 1 << (i & 7); const n = Buffer.alloc(4); n.writeInt32LE(2); return Buffer.concat([Buffer.from([9, 1, y & 255, 2]), words, n, entry("minecraft:air"), entry("minecraft:barrier")]); };
const walls = new Map(), wall = (y, ax, az) => { const k = `${y},${ax},${az}`; if (!walls.has(k)) walls.set(k, encode(y, (x, z) => (ax < 0 || x === ax) && (az < 0 || z === az))); return walls.get(k); };
{ const t = subchunk(wall(0, 15, -1)); if (t.pal[1].name !== "minecraft:barrier" || t.idx[15 * 256 + 7] !== 1 || t.idx[14 * 256] !== 0) throw new Error("wall encoding"); }
let b = new WriteBatch(), q = 0, removed = 0, made = 0;
const flush = async () => { if (q) await db.write(b); b = new WriteBatch(); q = 0; };
const key = (cx, cz, dim, tag, sy) => { const k = keyOf(cx, cz, tag, sy); if (!dim) return k; const d = Buffer.alloc(4); d.writeInt32LE(dim); return Buffer.concat([k.subarray(0, 8), d, k.subarray(8)]); };
const inside = (cx, cz, dim) => (dim ? cx >= NLO && cx <= NHI && cz >= NLO && cz <= NHI : cx >= LO && cx <= HI && cz >= LO && cz <= HI);
for (const [k] of db.entries()) { // whatever the server already made out there
  const dim = k.length === 13 || k.length === 14 ? k.readInt32LE(8) : k.length === 9 || k.length === 10 ? 0 : -1; if (dim < 0 || dim > 1 || inside(k.readInt32LE(0), k.readInt32LE(4), dim)) continue;
  b.del(k); removed++; if (++q > 5000) await flush();
}
await flush();
for (const [dim, lo, hi, out, recs, bottom, top] of [[0, LO, HI, 40, plain(24, 2), -4, 11], [1, NLO, NHI, 24, plain(8, 8), 0, 7]])
  for (let cx = lo - out; cx <= hi + out; cx++) for (let cz = lo - out; cz <= hi + out; cz++) {
    if (inside(cx, cz, dim)) continue;
    for (const [tag, v] of recs) b.put(key(cx, cz, dim, tag), v), q++;
    const ax = cx === hi + 1 ? 0 : cx === lo - 1 ? 15 : -1, az = cz === hi + 1 ? 0 : cz === lo - 1 ? 15 : -1;
    if ((ax >= 0 || az >= 0) && cx >= lo - 1 && cx <= hi + 1 && cz >= lo - 1 && cz <= hi + 1) for (let y = bottom; y <= top; y++) b.put(key(cx, cz, dim, 47, y), wall(y, ax, az)), q++;
    made++; if (q > 5000) await flush();
  }
await flush();
const [o] = nbt(db.get(Buffer.from("DynamicProperties")), 0), sites = JSON.parse(Object.values(o)[0].meta).sites;
console.log("empty chunks written", made, "old records removed", removed, "sites", Object.keys(sites).length, "all built", Object.values(sites).every((x) => x.done)); await db.close();
