"""Write the BELOW ZERO world (.mcworld): level.dat plus both packs, enabled.

The world has no chunk database, so Minecraft generates the terrain on first
load from the seed below; the behaviour pack then builds the shelters, ruins
and cities as players explore.
"""
import io
import json
import struct
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

WORLD_NAME = "BELOW ZERO - World Zero"
SEED = 7031945  # fixed so everyone's world has the same layout


# --- little-endian NBT -------------------------------------------------------
END, BYTE, INT, LONG, FLOAT, STRING, LIST, COMPOUND = 0, 1, 3, 4, 5, 8, 9, 10


class Byte(int): pass
class Long(int): pass


def _name(s):
    b = s.encode("utf-8")
    return struct.pack("<H", len(b)) + b


def _tag_of(v):
    if isinstance(v, Byte) or isinstance(v, bool): return BYTE
    if isinstance(v, Long): return LONG
    if isinstance(v, int): return INT
    if isinstance(v, float): return FLOAT
    if isinstance(v, str): return STRING
    if isinstance(v, list): return LIST
    if isinstance(v, dict): return COMPOUND
    raise TypeError(type(v))


def _payload(v):
    t = _tag_of(v)
    if t == BYTE: return struct.pack("<b", int(v))
    if t == INT: return struct.pack("<i", v)
    if t == LONG: return struct.pack("<q", v)
    if t == FLOAT: return struct.pack("<f", v)
    if t == STRING: return _name(v)
    if t == LIST:
        et = _tag_of(v[0]) if v else END
        return struct.pack("<bi", et, len(v)) + b"".join(_payload(x) for x in v)
    out = b""
    for k, x in v.items():
        out += struct.pack("<b", _tag_of(x)) + _name(k) + _payload(x)
    return out + b"\x00"


def level_dat():
    rules = {
        "commandblockoutput": Byte(1), "dodaylightcycle": Byte(1), "doentitydrops": Byte(1),
        "dofiretick": Byte(1), "doinsomnia": Byte(0), "domobloot": Byte(1),
        "domobspawning": Byte(1), "dotiledrops": Byte(1), "doweathercycle": Byte(1),
        "keepinventory": Byte(0), "naturalregeneration": Byte(1), "showcoordinates": Byte(1),
        "showdaysplayed": Byte(1), "spawnradius": 0, "playerssleepingpercentage": 100,
    }
    level = {
        "LevelName": WORLD_NAME,
        "RandomSeed": Long(SEED),
        "GameType": 0,              # survival
        "Difficulty": 2,            # normal
        "Generator": 1,             # infinite
        "StorageVersion": 10,
        "NetworkVersion": 0,
        "Platform": 2,
        "SpawnX": 0, "SpawnY": 32767, "SpawnZ": 0,
        "Time": Long(1000),
        "commandsEnabled": Byte(1),
        "cheatsEnabled": Byte(0),
        "hasBeenLoadedInCreative": Byte(0),
        "MultiplayerGame": Byte(1), "LANBroadcast": Byte(1),
        "XBLBroadcastIntent": 3, "PlatformBroadcastIntent": 3,
        "lastOpenedWithVersion": [1, 26, 70, 0, 0],
        "MinimumCompatibleClientVersion": [1, 26, 70, 0, 0],
        "rainLevel": 0.0, "lightningLevel": 0.0,
        **rules,
    }
    body = struct.pack("<b", COMPOUND) + _name("") + _payload(level)
    return struct.pack("<ii", 10, len(body)) + body


def world_icon():
    """A 256x144 thumbnail: a dead skyline under a poisoned sky."""
    w, h = 256, 144
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=(int(70 + 60 * t), int(80 + 40 * t), int(40 + 10 * t)))
    import random
    rnd = random.Random(SEED)
    x = 0
    while x < w:
        bw, bh = rnd.randint(10, 26), rnd.randint(30, 95)
        d.rectangle([x, h - bh, x + bw, h], fill=(28, 28, 26))
        if rnd.random() < 0.5:  # broken top
            d.polygon([(x, h - bh), (x + bw, h - bh), (x + bw // 2, h - bh + rnd.randint(6, 18))], fill=(95, 105, 55))
        for wy in range(h - bh + 6, h - 8, 7):
            for wx in range(x + 3, x + bw - 3, 5):
                if rnd.random() < 0.08:
                    d.point((wx, wy), fill=(200, 170, 60))
        x += bw + rnd.randint(1, 6)
    d.ellipse([170, 18, 214, 62], fill=(210, 200, 120))
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    d = ImageDraw.Draw(img)
    d.text((8, 6), "BELOW ZERO", fill=(230, 220, 120))
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=88)
    return buf.getvalue()


def write_world(out: Path, packs: dict, manifests: dict):
    """packs: {"BelowZero_BP": folder, ...}; manifests: same keys -> parsed manifest."""
    bp = manifests["BelowZero_BP"]["header"]
    rp = manifests["BelowZero_RP"]["header"]
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("level.dat", level_dat())
        z.writestr("levelname.txt", WORLD_NAME)
        z.writestr("world_icon.jpeg", world_icon())
        z.writestr("world_behavior_packs.json", json.dumps([{"pack_id": bp["uuid"], "version": bp["version"]}], indent=2))
        z.writestr("world_resource_packs.json", json.dumps([{"pack_id": rp["uuid"], "version": rp["version"]}], indent=2))
        # the ready-made map (tools/worldgen): every city, structure and
        # filled chest of the 2048x2048 centre is already in the save
        db = Path(__file__).resolve().parent / "worldgen" / "out" / "db"
        if (db / "CURRENT").exists():
            for f in sorted(db.iterdir()):
                if f.is_file() and f.name != "LOCK":
                    z.write(f, f"db/{f.name}", compress_type=zipfile.ZIP_STORED if f.suffix == ".ldb" else zipfile.ZIP_DEFLATED)
        else:
            print("warning: no prebuilt map (run tools/worldgen/run.sh); the world will build at runtime")
        for name, folder in packs.items():
            sub = "behavior_packs" if name.endswith("_BP") else "resource_packs"
            for f in sorted(folder.rglob("*")):
                if f.is_file():
                    z.write(f, f"{sub}/{name}/{f.relative_to(folder).as_posix()}")
