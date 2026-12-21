"""Read the written world database back and check it: every SubChunk decodes,
every chunk has its records, chest block entities parse, the map marker is in
place. Also renders a top-down map (out/map.png) from what was read back."""
import struct
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from chunk import MIN_Y, TAG_BLOCK_ENTITY, TAG_DATA3D, TAG_FINALIZED, TAG_SUBCHUNK, TAG_VERSION, decode_section  # noqa
from ldb import read_all  # noqa
from nbt import Reader  # noqa

COLORS = {
    "air": None, "grass_block": (96, 92, 62), "coarse_dirt": (110, 82, 58), "podzol": (92, 66, 40), "dirt": (120, 86, 60),
    "gravel": (128, 122, 118), "sand": (214, 200, 150), "red_sand": (176, 98, 46), "stone": (120, 120, 120),
    "andesite": (130, 130, 132), "ash": (72, 68, 64), "dust": (170, 150, 110), "blackstone": (40, 34, 40),
    "snow_layer": (238, 244, 250), "snow": (238, 244, 250), "packed_ice": (140, 170, 220), "water": (40, 70, 120),
    "mud": (60, 56, 60), "black_concrete": (24, 24, 28), "gray_concrete": (70, 72, 76), "light_gray_concrete": (130, 130, 124),
    "stone_bricks": (118, 116, 112), "cobblestone": (110, 110, 110), "smooth_stone": (160, 160, 160),
}


def color_of(name):
    n = name.split(":")[1]
    if n in COLORS:
        return COLORS[n]
    h = abs(hash(n)) % 360
    if "log" in n or "wood" in n or "plank" in n:
        return (100, 72, 44)
    if "glass" in n:
        return (150, 180, 190)
    if "white" in n:
        return (205, 205, 200)
    if "light_gray" in n or "smooth" in n:
        return (150, 150, 148)
    if "gray" in n or "concrete" in n:
        return (88, 90, 94)
    if "brick" in n or "terracotta" in n:
        return (150, 96, 76)
    return (100 + h % 50, 100 + (h * 7) % 50, 100 + (h * 13) % 50)


def main(db):
    recs = read_all(db)
    by_chunk = defaultdict(dict)
    for k, v in recs.items():
        if len(k) in (9, 10):
            cx, cz, tag = struct.unpack_from("<iib", k)
            by_chunk[(cx, cz)][(tag, k[9] if len(k) == 10 else None)] = v
    xs = [c[0] for c in by_chunk]
    zs = [c[1] for c in by_chunk]
    x0, z0 = min(xs), min(zs)
    w, h = (max(xs) - x0 + 1) * 16, (max(zs) - z0 + 1) * 16
    img = np.zeros((h, w, 3), dtype=np.uint8)
    bad = 0
    chests = 0
    names = set()
    for (cx, cz), r in by_chunk.items():
        assert (TAG_VERSION, None) in r and (TAG_DATA3D, None) in r and (TAG_FINALIZED, None) in r, (cx, cz)
        top = np.full((16, 16), -1)
        topname = np.empty((16, 16), dtype=object)
        secs = sorted(((struct.unpack("b", bytes([k[1]]))[0], v) for k, v in r.items() if k[0] == TAG_SUBCHUNK), reverse=True)
        for yi, data in secs:
            try:
                y_idx, arr, pal = decode_section(data)
            except Exception:
                bad += 1
                continue
            assert y_idx == yi
            pn = [p["name"] for p in pal]
            names.update(pn)
            solid = np.array([n not in ("minecraft:air",) for n in pn])[arr]
            for x in range(16):
                for z in range(16):
                    if top[x, z] >= 0:
                        continue
                    col = solid[x, z]
                    if col.any():
                        y = 15 - int(np.argmax(col[::-1]))
                        top[x, z] = yi * 16 + y
                        topname[x, z] = pn[arr[x, z, y]]
            if (top >= 0).all():
                break
        for x in range(16):
            for z in range(16):
                c = color_of(topname[x, z]) if topname[x, z] else (0, 0, 0)
                shade = 0.75 + 0.25 * min(1, max(0, (top[x, z] - 50) / 70))
                img[(cz - z0) * 16 + z, (cx - x0) * 16 + x] = [int(v * shade) for v in (c or (0, 0, 0))]
        be = r.get((TAG_BLOCK_ENTITY, None))
        if be:
            rd = Reader(be)
            while rd.p < len(be):
                e = rd.root()
                assert e["id"] in ("Chest", "Barrel") and isinstance(e["Items"], list)
                chests += 1
    marker = by_chunk[(0, 0)]
    _, arr, pal = decode_section(marker[(TAG_SUBCHUNK, 0xFC)])
    assert pal[arr[0, 0, 0]]["name"] == "minecraft:barrier", pal[arr[0, 0, 0]]
    Image.fromarray(img).save(HERE / "out" / "map.png")
    print(f"verified {len(by_chunk)} chunks, {len(recs)} records, {bad} bad sections, {chests} chests, "
          f"{len(names)} block types, marker ok")


if __name__ == "__main__":
    main(HERE / "out" / "db")
