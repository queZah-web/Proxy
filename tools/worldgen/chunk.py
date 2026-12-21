"""Bedrock chunk records: block palette, SubChunk (version 9), Data3D, keys.

A chunk column is a numpy array `blocks[x, z, y]` (16 x 16 x 384, y from -64)
of indices into a world-wide palette of block states. Each 16-block-tall
section becomes one SubChunkPrefix record with its own local palette.
"""
import json
import struct
from pathlib import Path

import numpy as np

from nbt import Byte, Reader, payload, root

HERE = Path(__file__).resolve().parent
MIN_Y, HEIGHT = -64, 384
SECTIONS = HEIGHT // 16  # 24, indices -4..19
CHUNK_VERSION = 40
TAG_DATA3D, TAG_VERSION, TAG_SUBCHUNK, TAG_BLOCK_ENTITY, TAG_FINALIZED = 0x2B, 0x2C, 0x2F, 0x31, 0x36

BIOMES = {"plains": 1, "desert": 2, "taiga": 5, "ice_plains": 12, "savanna": 35, "mesa": 37}

_STATES = json.loads((HERE / "block_states.json").read_text())
BLOCK_VERSION = _STATES["version"]
VANILLA = _STATES["blocks"]


def custom_blocks(bp_blocks_dir):
    """Default states of the add-on's own blocks (first listed value)."""
    out = {}
    for f in Path(bp_blocks_dir).glob("*.json"):
        d = json.loads(f.read_text())["minecraft:block"]["description"]
        st = {}
        for k, vals in (d.get("states") or {}).items():
            v = vals[0] if isinstance(vals, list) else vals.get("values", {}).get("min", 0)
            st[k] = ["byte", int(v)] if isinstance(v, bool) else ["int", v] if isinstance(v, int) else ["string", v]
        for trait in (d.get("traits") or {}).values():
            for s in trait.get("enabled_states", []):
                st[s] = ["string", "south"] if s == "minecraft:cardinal_direction" else ["string", "down"]
        out[d["identifier"]] = {"d": st, "v": {}}
    return out


class Palette:
    """World-wide list of block states; index 0 is air."""

    def __init__(self, custom=None):
        self.known = dict(VANILLA)
        self.known.update(custom or {})
        self.states = []
        self.index = {}
        self.nbt = []
        self.get("minecraft:air")

    def valid(self, name):
        return name in self.known

    def get(self, name, states=None):
        if name not in self.known:
            raise KeyError(f"unknown block {name}")
        st = {k: list(v) for k, v in self.known[name]["d"].items()}
        for k, v in (states or {}).items():
            if k not in st:
                continue  # state not on this block in 1.26.70: drop it
            typ = st[k][0]
            st[k] = [typ, int(v) if typ in ("int", "byte") else str(v)]
        key = (name, tuple(sorted((k, v[1]) for k, v in st.items())))
        i = self.index.get(key)
        if i is None:
            i = len(self.states)
            self.index[key] = i
            self.states.append(key)
            nbt_states = {k: (Byte(v[1]) if v[0] == "byte" else int(v[1]) if v[0] == "int" else str(v[1])) for k, v in st.items()}
            self.nbt.append(root({"name": name, "states": nbt_states, "version": BLOCK_VERSION}))
        return i

    def name(self, i):
        return self.states[i][0]


def chunk_key(cx, cz, tag, extra=None):
    k = struct.pack("<iib", cx, cz, tag)
    if extra is not None:
        k += struct.pack("<b", extra)
    return k


_BITS = (1, 2, 3, 4, 5, 6, 8, 16)


def encode_section(sec, palette, y_index):
    """sec: (16,16,16) array [x,z,y] of world palette ids -> SubChunk v9 bytes."""
    flat = sec.reshape(-1)  # x*256 + z*16 + y, the order Bedrock uses
    local, inv = np.unique(flat, return_inverse=True)
    bits = next(b for b in _BITS if (1 << b) >= max(2, len(local)))
    per = 32 // bits
    words = -(-4096 // per)
    pad = np.zeros(words * per, dtype=np.uint32)
    pad[:4096] = inv
    shifts = (np.arange(per, dtype=np.uint32) * bits)[None, :]
    packed = np.bitwise_or.reduce(pad.reshape(words, per) << shifts, axis=1).astype("<u4")
    out = bytearray(struct.pack("<bbb", 9, 1, y_index))
    out += struct.pack("<B", bits << 1)
    out += packed.tobytes()
    out += struct.pack("<i", len(local))
    for p in local:
        out += palette.nbt[int(p)]
    return bytes(out)


def encode_data3d(heights, biome_ids):
    """heights: (16,16) top y; biome_ids: (16,16) numeric biome per column."""
    hm = np.clip(heights.astype(np.int32) - MIN_Y + 1, 0, HEIGHT).astype("<i2")
    out = bytearray(hm.T.reshape(-1).tobytes())  # index z*16 + x
    uniq = np.unique(biome_ids)
    for s in range(SECTIONS):
        if s > 0:
            out += b"\xff"  # same as the section below
            continue
        if len(uniq) == 1:
            out += struct.pack("<B", 1) + struct.pack("<i", int(uniq[0]))
            continue
        bits = next(b for b in _BITS if (1 << b) >= len(uniq))
        per = 32 // bits
        words = -(-4096 // per)
        idx = np.searchsorted(uniq, biome_ids)  # [x,z]
        full = np.repeat(idx[:, :, None], 16, axis=2).reshape(-1)
        pad = np.zeros(words * per, dtype=np.uint32)
        pad[:4096] = full
        shifts = (np.arange(per, dtype=np.uint32) * bits)[None, :]
        packed = np.bitwise_or.reduce(pad.reshape(words, per) << shifts, axis=1).astype("<u4")
        out += struct.pack("<B", (bits << 1) | 1) + packed.tobytes()
        out += struct.pack("<i", len(uniq)) + b"".join(struct.pack("<i", int(u)) for u in uniq)
    return bytes(out)


def chunk_records(cx, cz, blocks, palette, biome_ids, block_entities=()):
    """All database records of one chunk column."""
    recs = [(chunk_key(cx, cz, TAG_VERSION), bytes([CHUNK_VERSION]))]
    solid = blocks != 0
    any_solid = solid.any(axis=2)
    top = np.where(any_solid, HEIGHT - 1 - np.argmax(solid[:, :, ::-1], axis=2), -1) + MIN_Y
    recs.append((chunk_key(cx, cz, TAG_DATA3D), encode_data3d(top, biome_ids)))
    for s in range(SECTIONS):
        sec = blocks[:, :, s * 16:(s + 1) * 16]
        if not sec.any():
            continue
        yi = s + MIN_Y // 16
        recs.append((chunk_key(cx, cz, TAG_SUBCHUNK, yi), encode_section(sec, palette, yi)))
    if block_entities:
        recs.append((chunk_key(cx, cz, TAG_BLOCK_ENTITY), b"".join(root(be) for be in block_entities)))
    recs.append((chunk_key(cx, cz, TAG_FINALIZED), struct.pack("<i", 2)))
    return recs


# --------------------------------------------------------------- decoding
def decode_section(data):
    """SubChunk v9 bytes -> (y_index, (16,16,16) array of local ids, palette list)."""
    ver, n, yi = struct.unpack("<bbb", data[:3])
    assert ver == 9 and n >= 1, (ver, n)
    p = 3
    header = data[p]; p += 1
    bits = header >> 1
    assert header & 1 == 0
    per = 32 // bits
    words = -(-4096 // per)
    w = np.frombuffer(data[p:p + 4 * words], dtype="<u4"); p += 4 * words
    mask = (1 << bits) - 1
    shifts = np.arange(per, dtype=np.uint32) * bits
    vals = ((w[:, None] >> shifts[None, :]) & mask).reshape(-1)[:4096]
    (count,) = struct.unpack("<i", data[p:p + 4]); p += 4
    r = Reader(data, p)
    pal = [r.root() for _ in range(count)]
    return yi, vals.reshape(16, 16, 16), pal


def bp_blocks_dir():
    return HERE.parent.parent / "packs" / "BP" / "blocks"


if __name__ == "__main__":
    pal = Palette(custom_blocks(bp_blocks_dir()))
    b = np.zeros((16, 16, HEIGHT), dtype=np.uint16)
    b[:, :, 0] = pal.get("minecraft:bedrock")
    b[:, :, 1:70] = pal.get("minecraft:stone")
    b[3, 4, 50] = pal.get("minecraft:diamond_ore")
    b[:, :, 70] = pal.get("minecraft:grass_block")
    b[5, 5, 71] = pal.get("minecraft:chest", {"minecraft:cardinal_direction": "east"})
    b[6, 5, 71] = pal.get("belowzero:ash")
    recs = chunk_records(0, 0, b, pal, np.full((16, 16), 1))
    for k, v in recs:
        if k[8] == TAG_SUBCHUNK:
            yi, arr, lp = decode_section(v)
            s = yi - MIN_Y // 16
            orig = b[:, :, s * 16:(s + 1) * 16]
            names = np.array([x["name"] for x in lp])[arr]
            want = np.array([pal.name(i) for i in range(len(pal.states))])[orig]
            assert (names == want).all(), yi
    print("round trip ok:", len(recs), "records", Reader(pal.nbt[4]).root())
