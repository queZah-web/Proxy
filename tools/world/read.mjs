// helpers to read a Bedrock world
import { Database } from "@jsprismarine/leveldb";
export const open = (p) => Database.open(p);
export function nbt(buf, o) { // little-endian NBT, returns [value, offset]
  const str = () => { const n = buf.readUInt16LE(o); o += 2; const s = buf.toString("utf8", o, o + n); o += n; return s; };
  const val = (t) => { let v; switch (t) { case 1: v = buf.readInt8(o); o += 1; return v; case 2: v = buf.readInt16LE(o); o += 2; return v; case 3: v = buf.readInt32LE(o); o += 4; return v; case 4: v = buf.readBigInt64LE(o); o += 8; return v; case 5: v = buf.readFloatLE(o); o += 4; return v; case 6: v = buf.readDoubleLE(o); o += 8; return v; case 7: { const n = buf.readInt32LE(o); o += 4; v = buf.subarray(o, o + n); o += n; return v; } case 8: return str(); case 9: { const t2 = buf[o++], n = buf.readInt32LE(o); o += 4; v = []; for (let i = 0; i < n; i++) v.push(val(t2)); return v; } case 10: { v = {}; for (;;) { const k = buf[o++]; if (!k) return v; const nm = str(); v[nm] = val(k); } } default: throw new Error("tag " + t + " at " + o); } };
  const t = buf[o++]; str(); return [val(t), o];
}
export function subchunk(b) { // -> {pal:[{name,states}], idx:Uint16Array(4096) order x,z,y}
  let o = 0; const ver = b[o++]; let layers = 1; if (ver >= 8) layers = b[o++]; if (ver >= 9) o++;
  if (!layers) return null; const bits = b[o++] >> 1; const idx = new Uint16Array(4096);
  if (bits) { const per = Math.floor(32 / bits), words = Math.ceil(4096 / per), mask = (1 << bits) - 1; for (let w = 0, i = 0; w < words; w++) { const v = b.readUInt32LE(o); o += 4; for (let k = 0; k < per && i < 4096; k++, i++) idx[i] = (v >>> (k * bits)) & mask; } }
  let n = 1; if (bits) { n = b.readInt32LE(o); o += 4; } const pal = []; for (let i = 0; i < n; i++) { const [v, e] = nbt(b, o); o = e; pal.push(v); } return { pal, idx };
}
export function keyOf(cx, cz, tag, sy) { const k = Buffer.alloc(sy === undefined ? 9 : 10); k.writeInt32LE(cx, 0); k.writeInt32LE(cz, 4); k[8] = tag; if (sy !== undefined) k.writeInt8(sy, 9); return k; }
