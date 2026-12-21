"""The exploration rover: an open-top armoured buggy with a roll cage, so the
driver stays visible. Geometry and texture come from the same list of parts:
each cube gets a box-UV slot in the atlas and its faces are painted for the
material it is made of (olive armour, steel frame, tyres with round hubs...).
Bone names match the drive animation (chassis, antenna, wheel_*)."""
import json
import math
import random
from pathlib import Path

from PIL import Image

from pix import col, mix

ROOT = Path(__file__).resolve().parent.parent.parent
RP = ROOT / "packs" / "RP"
TW, TH = 256, 256

# bone -> list of (material, origin, size)
PARTS = {
    "chassis": [
        ("frame", [-12, 4, -20], [24, 4, 40]),
        ("armor", [-14, 7, -15], [3, 8, 31]),
        ("armor", [11, 7, -15], [3, 8, 31]),
        ("hood", [-11, 8, -22], [22, 6, 13]),
        ("bumper", [-13, 5, -25], [26, 4, 3]),
        ("light", [-10, 9, -23], [5, 3, 1]),
        ("light", [5, 9, -23], [5, 3, 1]),
        ("floor", [-11, 8, -9], [22, 2, 16]),
        ("seat", [-5, 10, -3], [10, 3, 7]),
        ("seat", [-5, 13, 3], [10, 9, 2]),
        ("dash", [-10, 13, -10], [20, 3, 3]),
        ("glass", [-10, 16, -10], [20, 8, 1]),
        ("cage", [-12, 14, -10], [2, 14, 2]),
        ("cage", [10, 14, -10], [2, 14, 2]),
        ("cage", [-12, 14, 6], [2, 14, 2]),
        ("cage", [10, 14, 6], [2, 14, 2]),
        ("cage", [-12, 28, -10], [24, 2, 2]),
        ("cage", [-12, 28, 6], [24, 2, 2]),
        ("cage", [-12, 28, -8], [2, 2, 14]),
        ("cage", [10, 28, -8], [2, 2, 14]),
        ("cargo", [-11, 8, 7], [22, 6, 14]),
        ("can", [-9, 14, 15], [4, 7, 4]),
        ("can", [-4, 14, 15], [4, 7, 4]),
        ("crate", [2, 14, 9], [8, 6, 9]),
        ("pipe", [9, 14, 18], [2, 10, 2]),
        ("tire", [-6, 6, 21], [12, 12, 3]),
    ],
    "antenna": [("antenna", [-10, 14, 18], [1, 20, 1])],
}
WHEELS = {"wheel_fl": (-19, -19), "wheel_fr": (14, -19), "wheel_bl": (-19, 6), "wheel_br": (14, 6)}
WHEEL_SIZE = [5, 12, 12]


# ----------------------------------------------------------- UV packing
def pack(sizes):
    """Shelf-pack box-UV footprints; returns uv per cube."""
    out, x, y, row = [None] * len(sizes), 0, 0, 0
    order = sorted(range(len(sizes)), key=lambda i: -(sizes[i][1] + sizes[i][2]))
    for i in order:
        w, h, d = sizes[i]
        fw, fh = 2 * (w + d), d + h
        if x + fw > TW:
            x, y, row = 0, y + row, 0
        out[i] = [x, y]
        x += fw
        row = max(row, fh)
    assert y + row <= TH, f"atlas too small: {y + row}"
    return out


def faces(u, v, w, h, d):
    """Box-UV face rectangles (x, y, width, height) by face name."""
    return {
        "up": (u + d, v, w, d), "down": (u + d + w, v, w, d),
        "east": (u, v + d, d, h), "north": (u + d, v + d, w, h),
        "west": (u + d + w, v + d, d, h), "south": (u + 2 * d + w, v + d, w, h),
    }


# -------------------------------------------------------------- painting
class Painter:
    def __init__(self):
        self.img = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
        self.px = self.img.load()
        self.r = random.Random(7)

    def set(self, x, y, c, a=255):
        self.px[x, y] = (*(col(c) if isinstance(c, str) else c), a)

    def clear(self, x, y):
        self.px[x, y] = (0, 0, 0, 0)

    def face(self, mat, name, rect):
        x0, y0, w, h = rect
        getattr(self, "m_" + mat)(name, x0, y0, w, h)

    # helpers
    def noise(self, x0, y0, w, h, ramp, idxs, weights=None):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, f"{ramp}{self.r.choices(idxs, weights)[0]}")

    def edge(self, x0, y0, w, h, light, dark):
        for x in range(x0, x0 + w):
            self.set(x, y0, light)
            self.set(x, y0 + h - 1, dark)
        for y in range(y0, y0 + h):
            self.set(x0, y, light)
            self.set(x0 + w - 1, y, dark)

    def dirt(self, x0, y0, w, h, amount=0.25):
        for y in range(y0, y0 + h):
            frac = (y - y0) / max(1, h - 1)
            for x in range(x0, x0 + w):
                if self.r.random() < amount * frac:
                    c = self.px[x, y][:3]
                    self.set(x, y, mix(c, col("dust1"), 0.55))

    # materials
    def m_armor(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "olive", [2, 3, 3, 3, 4])
        if f in ("east", "west"):
            for x in range(x0, x0 + w, 8):
                for y in range(y0, y0 + h):
                    self.set(x, y, "olive1")
            for y in range(y0 + h - 2, y0 + h):
                for x in range(x0, x0 + w):
                    self.set(x, y, "hazmat4" if ((x + y) // 2) % 2 else "rubber1")
            for x in range(x0 + 2, x0 + w, 8):
                self.set(x, y0 + 1, "olive5")
            self.dirt(x0, y0, w, h - 2, 0.5)
        else:
            self.edge(x0, y0, w, h, "olive5", "olive1")

    def m_frame(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "steel", [1, 2, 2, 3])
        for x in range(x0 + 1, x0 + w, 5):
            self.set(x, y0 + h // 2, "steel5")

    def m_hood(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "olive", [3, 3, 4, 4, 2])
        self.edge(x0, y0, w, h, "olive5", "olive1")
        if f == "up":
            for y in range(y0 + 3, y0 + h - 3, 2):
                for x in range(x0 + 5, x0 + w - 5):
                    self.set(x, y, "olive1")
            self.set(x0 + 2, y0 + 2, "steel6")
            self.set(x0 + w - 3, y0 + 2, "steel6")
        if f == "north":
            for y in range(y0 + 1, y0 + h - 1):
                for x in range(x0 + 6, x0 + w - 6):
                    self.set(x, y, "steel1" if x % 2 else "steel4")

    def m_bumper(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, "hazmat4" if f == "north" and ((x + y) // 2) % 2 else "rubber2")
        self.edge(x0, y0, w, h, "rubber4", "rubber0")

    def m_light(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, "hazmat5" if f == "north" else "steel3")
        if f == "north":
            self.set(x0, y0, "white5")

    def m_floor(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, "steel4" if (x + 2 * y) % 4 == 0 else "steel2")

    def m_seat(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "leather", [2, 3, 3, 4])
        for x in range(x0 + 2, x0 + w - 1, 3):
            for y in range(y0, y0 + h):
                self.set(x, y, "leather1")
        self.edge(x0, y0, w, h, "leather4", "leather0")

    def m_dash(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "rubber", [1, 2, 2])
        if f in ("south", "up"):
            for x in range(x0 + 2, x0 + w - 2, 4):
                self.set(x, y0 + h // 2, "screen4")
                self.set(x + 1, y0 + h // 2, "red4" if x % 8 else "hazmat4")

    def m_glass(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                border = x in (x0, x0 + w - 1) or y in (y0, y0 + h - 1)
                if border or f not in ("north", "south"):
                    self.set(x, y, "steel3")
                elif (x - x0 + y - y0) % 7 in (0, 1) and y - y0 < h - 2:
                    self.set(x, y, "glass5" if (x - x0 + y - y0) % 7 == 0 else "glass3")
                else:
                    self.clear(x, y)

    def m_cage(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                along = (y - y0) if h > w else (x - x0)
                self.set(x, y, "hazmat4" if along % 6 < 1 else "steel4" if (x + y) % 2 else "steel3")

    def m_cargo(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                if f == "up":
                    self.set(x, y, "steel5" if (x + y) % 3 == 0 and (x - y) % 3 == 0 else "steel3")
                else:
                    self.set(x, y, "olive3" if (y - y0) % 4 else "olive1")
        self.edge(x0, y0, w, h, "olive5", "olive1")
        if f != "up":
            self.dirt(x0, y0, w, h, 0.4)

    def m_can(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "red", [2, 3, 3, 4])
        if f in ("north", "south", "east", "west") and h > 4:
            for k in range(min(w, h)):
                self.set(x0 + k, y0 + 1 + k * (h - 2) // max(1, w), "red1")
        if f == "up":
            self.set(x0, y0, "steel5")

    def m_crate(self, f, x0, y0, w, h):
        self.noise(x0, y0, w, h, "olive", [2, 3, 3])
        self.edge(x0, y0, w, h, "steel5", "steel1")
        if f in ("north", "south", "east", "west"):
            for x in range(x0 + 2, x0 + w - 2):
                self.set(x, y0 + h // 2, "hazmat4")

    def m_pipe(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, "rust3" if (x + y) % 3 else "rust4")
        if f == "up":
            for x in range(x0, x0 + w):
                self.set(x, y0, "rubber0")

    def m_antenna(self, f, x0, y0, w, h):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, "steel5")
        self.set(x0, y0, "red5")

    def m_tire(self, f, x0, y0, w, h):
        round_face = (w == h and w >= 10)
        cx, cy = x0 + (w - 1) / 2, y0 + (h - 1) / 2
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                if round_face:
                    d = math.hypot(x - cx, y - cy)
                    if d > w / 2 + 0.1:
                        self.clear(x, y)
                    elif d > w / 2 - 2.2:
                        self.set(x, y, "rubber2" if (x + y) % 2 else "rubber1")
                    elif d > w / 2 - 3.2:
                        self.set(x, y, "steel2")
                    elif d > 1.6:
                        a = math.atan2(y - cy, x - cx)
                        self.set(x, y, "steel5" if math.cos(a * 5) > 0.3 else "steel3")
                    else:
                        self.set(x, y, "hazmat4")
                else:
                    tread = ((y - y0) // 2) % 2 == 0 if h >= w else ((x - x0) // 2) % 2 == 0
                    self.set(x, y, "rubber3" if tread else "rubber1")


def cube_json(origin, size, uv):
    return {"origin": origin, "size": size, "uv": uv}


def build():
    entries = []  # (bone, mat, origin, size)
    for bone, parts in PARTS.items():
        for mat, o, s in parts:
            entries.append((bone, mat, o, s))
    for wb, (x, z) in WHEELS.items():
        entries.append((wb, "tire", [x, 0, z], WHEEL_SIZE))
    uvs = pack([e[3] for e in entries])
    p = Painter()
    bones = {"root": {"name": "root", "pivot": [0, 0, 0]},
             "chassis": {"name": "chassis", "parent": "root", "pivot": [0, 4, 0], "cubes": []},
             "antenna": {"name": "antenna", "parent": "chassis", "pivot": [-9.5, 14, 18.5], "cubes": []}}
    for wb, (x, z) in WHEELS.items():
        bones[wb] = {"name": wb, "parent": "root", "pivot": [x + WHEEL_SIZE[0] / 2, 6, z + 6], "cubes": []}
    for (bone, mat, o, s), uv in zip(entries, uvs):
        bones[bone]["cubes"].append(cube_json(o, s, uv))
        for name, rect in faces(uv[0], uv[1], *s).items():
            p.face(mat, name, rect)
    geo = {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": "geometry.belowzero.rover", "texture_width": TW, "texture_height": TH,
                        "visible_bounds_width": 4, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1.2, 0]},
        "bones": list(bones.values())}]}
    (RP / "models" / "entity" / "rover.geo.json").write_text(json.dumps(geo, indent=1))
    p.img.save(RP / "textures" / "entity" / "belowzero" / "rover.png")
    return p.img


if __name__ == "__main__":
    build()
    print("rover written")
