// node finish.mjs <db>: fill everything past the edge with empty chunks, tidy the saved state
import { open, nbt, keyOf } from "./read.mjs"; import { WriteBatch } from "@jsprismarine/leveldb";
const db = await open(process.argv[2]), OUT = 40, E0 = Math.floor(-5000 / 16), E1 = Math.floor(4999 / 16);
const recs = new Map(); let removed = 0;
for (const [k, v] of db.entries()) if (k.length === 9 || k.length === 10) { const cx = k.readInt32LE(0), cz = k.readInt32LE(4); if (cx < E0 || cx > E1 || cz < E0 || cz > E1) { const id = cx + "," + cz; if (!recs.has(id)) recs.set(id, []); recs.get(id).push([k, v]); } }
// a chunk the server itself emptied: finalised, no block entities, only air
let tpl; const { subchunk } = await import("./read.mjs");
const empty = (v) => { const s = subchunk(v); return !s || s.pal.every((p, i) => p.name === "minecraft:air" || !s.idx.includes(i)); };
for (const [id, l] of recs) { const fin = l.find(([k]) => k[8] === 54); if (!fin || fin[1].readInt32LE(0) !== 2) continue; if (!l.filter(([k]) => k.length === 10 && k[8] === 47).every(([, v]) => empty(v))) continue; if (!tpl || l.length < tpl.l.length) tpl = { id, l }; }
if (!tpl) throw new Error("no emptied chunk to copy from " + recs.size);
console.log("template", tpl.id, tpl.l.map(([k, v]) => k[8] + (k.length === 10 ? ":" + k.readInt8(9) : "") + "=" + v.length).join(" "));
const keep = tpl.l.filter(([k]) => [43, 44, 47, 54, 64].includes(k[8])); let n = 0, b = new WriteBatch(), q = 0;
const flush = async () => { if (q) await db.write(b); b = new WriteBatch(); q = 0; };
for (let cx = E0 - OUT; cx <= E1 + OUT; cx++) for (let cz = E0 - OUT; cz <= E1 + OUT; cz++) {
  if (cx >= E0 && cx <= E1 && cz >= E0 && cz <= E1) continue;
  for (const [k] of recs.get(cx + "," + cz) ?? []) b.del(k), q++, removed++;
  for (const [k, v] of keep) { b.put(keyOf(cx, cz, k[8], k.length === 10 ? k.readInt8(9) : undefined), v); q++; }
  n++; if (q > 5000) await flush();
}
// saved state: the ring needs no background job any more
let v = db.get(Buffer.from("DynamicProperties")); const [o] = nbt(v, 0); let meta = Object.values(o)[0].meta;
const m = JSON.parse(meta); m.carve = 100000; m.autoEdge = false; const s = Buffer.from(JSON.stringify(m)), old = Buffer.from(meta), at = v.indexOf(old); const len = Buffer.alloc(2); len.writeUInt16LE(s.length);
v = Buffer.concat([v.subarray(0, at - 2), len, s, v.subarray(at + old.length)]); if (JSON.parse(Object.values(nbt(v, 0)[0])[0].meta).carve !== 100000) throw new Error("state"); b.put(Buffer.from("DynamicProperties"), v); q++;
await flush(); console.log("empty chunks written", n, "old records removed", removed, "sites", Object.keys(m.sites).length, Object.values(m.sites).every((x) => x.done)); await db.close();
