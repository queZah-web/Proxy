"""Worn-armour textures (classic 64x32 armour layout): gas mask, military
mask, and the hazmat suit (layer 1: jacket, gloves and boots; layer 2:
trousers). Each box face is painted on its own, so seams, straps and
reflective strips line up around the body."""
import random
from pathlib import Path

from PIL import Image

from pix import col, mix

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "packs" / "RP" / "textures" / "models" / "armor"


def faces(u, v, w, h, d):
    return {
        "up": (u + d, v, w, d), "down": (u + d + w, v, w, d),
        "east": (u, v + d, d, h), "north": (u + d, v + d, w, h),
        "west": (u + d + w, v + d, d, h), "south": (u + 2 * d + w, v + d, w, h),
    }


HEAD = faces(0, 0, 8, 8, 8)
BODY = faces(16, 16, 8, 12, 4)
ARM = faces(40, 16, 4, 12, 4)
LEG = faces(0, 16, 4, 12, 4)
SIDES = ("north", "east", "south", "west")


class Sheet:
    def __init__(self, seed):
        self.img = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
        self.px = self.img.load()
        self.r = random.Random(seed)

    def set(self, x, y, c):
        self.px[x, y] = (*(col(c) if isinstance(c, str) else c), 255)

    def fill(self, rect, ramp, idxs=(2, 3, 3, 3, 4), rows=None):
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            if rows and not (rows[0] <= y - y0 < rows[1]):
                continue
            for x in range(x0, x0 + w):
                self.set(x, y, f"{ramp}{self.r.choice(idxs)}")

    def row(self, rect, dy, c):
        x0, y0, w, _ = rect
        for x in range(x0, x0 + w):
            self.set(x, y0 + dy, c)

    def col_(self, rect, dx, c, y_from=0, y_to=None):
        x0, y0, _, h = rect
        for y in range(y0 + y_from, y0 + (h if y_to is None else y_to)):
            self.set(x0 + dx, y, c)

    def grime(self, rect, amount=0.3, bottom=True):
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            frac = (y - y0 + 1) / h if bottom else 1
            for x in range(x0, x0 + w):
                if self.r.random() < amount * frac and self.px[x, y][3]:
                    self.set(x, y, mix(self.px[x, y][:3], col("dust1"), 0.45))


def mask_lenses(s, f, lens_ramp, rim):
    x0, y0, _, _ = f
    for lx in (1, 5):
        for dy in (2, 3):
            for dx in (0, 1):
                s.set(x0 + lx + dx, y0 + dy, f"{lens_ramp}{4 if (dx, dy) == (0, 2) else 2 if dy == 2 else 1}")
        s.set(x0 + lx - 1, y0 + 2, rim); s.set(x0 + lx - 1, y0 + 3, rim)
        s.set(x0 + lx + 2, y0 + 2, rim); s.set(x0 + lx + 2, y0 + 3, rim)
        s.set(x0 + lx, y0 + 1, rim); s.set(x0 + lx + 1, y0 + 1, rim)
        s.set(x0 + lx, y0 + 4, rim); s.set(x0 + lx + 1, y0 + 4, rim)


def gas_mask():
    s = Sheet(11)
    for name in ("north", "east", "west", "south", "up"):
        s.fill(HEAD[name], "rubber", (1, 2, 2, 3))
    # only the lower face and straps are covered; leave the scalp visible
    for name in ("east", "west", "south"):
        x0, y0, w, h = HEAD[name]
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                if y - y0 not in (2, 3) and not (name != "south" and y - y0 >= 5):
                    s.px[x, y] = (0, 0, 0, 0)
        s.row(HEAD[name], 2, "rubber3"); s.row(HEAD[name], 3, "rubber1")
    x0, y0, w, h = HEAD["up"]
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            s.px[x, y] = (0, 0, 0, 0)
    f = HEAD["north"]
    x0, y0, _, _ = f
    for x in range(x0, x0 + 8):
        s.px[x, y0] = (0, 0, 0, 0)
    mask_lenses(s, f, "glass", "brass3")
    # filter canister on the snout
    for dx, dy, c in ((3, 5, "steel4"), (4, 5, "steel5"), (2, 6, "steel3"), (3, 6, "olive4"),
                      (4, 6, "olive4"), (5, 6, "steel2"), (3, 7, "steel3"), (4, 7, "steel2")):
        s.set(x0 + dx, y0 + dy, c)
    s.set(x0 + 2, y0 + 5, "rubber3"); s.set(x0 + 5, y0 + 5, "rubber3")
    return s.img


def military_mask():
    s = Sheet(12)
    for name in ("north", "east", "west", "south", "up"):
        s.fill(HEAD[name], "olive", (1, 2, 2, 3))
    for name in ("east", "west", "south"):
        s.row(HEAD[name], 3, "rubber2")
        s.grime(HEAD[name], 0.25)
    for name in ("east", "west"):
        x0, y0, _, _ = HEAD[name]
        for dy in (4, 5):
            for dx in (3, 4):
                s.set(x0 + dx, y0 + dy, "steel3")
        s.set(x0 + 3, y0 + 4, "steel5")
    x0, y0, _, _ = HEAD["up"]
    for x in range(x0 + 1, x0 + 7, 2):
        s.set(x, y0 + 3, "olive1")
    f = HEAD["north"]
    x0, y0, _, _ = f
    # one wide tinted visor with a frame
    for x in range(x0 + 1, x0 + 7):
        s.set(x, y0 + 1, "steel2"); s.set(x, y0 + 4, "steel2")
        for y in (2, 3):
            s.set(x, y0 + y, "glass1" if y == 3 else "glass2")
    s.set(x0 + 1, y0 + 2, "glass5"); s.set(x0 + 2, y0 + 2, "glass4")
    s.set(x0, y0 + 2, "steel2"); s.set(x0 + 7, y0 + 2, "steel2")
    s.set(x0, y0 + 3, "steel2"); s.set(x0 + 7, y0 + 3, "steel2")
    # twin filters
    for fx in (1, 5):
        s.set(x0 + fx, y0 + 6, "steel4"); s.set(x0 + fx + 1, y0 + 6, "steel3")
        s.set(x0 + fx, y0 + 7, "rubber2"); s.set(x0 + fx + 1, y0 + 7, "rubber1")
    s.set(x0 + 3, y0 + 5, "rubber3"); s.set(x0 + 4, y0 + 5, "rubber3")
    s.set(x0 + 3, y0 + 6, "rubber2"); s.set(x0 + 4, y0 + 6, "rubber1")
    return s.img


def suit_fabric(s, rect):
    s.fill(rect, "hazmat", (2, 3, 3, 3, 4))


def reflective(s, rect, dy):
    x0, y0, w, _ = rect
    for x in range(x0, x0 + w):
        s.set(x, y0 + dy, "white5" if (x // 2) % 2 else "steel5")


def hazmat_1():
    s = Sheet(21)
    # jacket
    for name, rect in BODY.items():
        suit_fabric(s, rect)
    for name in SIDES:
        reflective(s, BODY[name], 9)
        s.grime(BODY[name], 0.22)
    f = BODY["north"]
    x0, y0, _, _ = f
    s.col_(f, 3, "hazmat1"); s.col_(f, 4, "steel4")  # zip
    for y in range(0, 12, 2):
        s.set(x0 + 4, y0 + y, "steel5")
    # radiation patch on the chest
    for dx, dy, c in ((0, 2, "rubber1"), (1, 2, "hazmat5"), (2, 2, "rubber1"),
                      (0, 3, "hazmat5"), (1, 3, "rubber1"), (2, 3, "hazmat5"),
                      (0, 4, "rubber1"), (1, 4, "rubber1"), (2, 4, "rubber1")):
        s.set(x0 + 5 + dx, y0 + dy, c)
    s.row(f, 0, "hazmat5")
    b = BODY["south"]
    for dy in range(2, 8):  # air pack straps
        s.set(b[0] + 1, b[1] + dy, "rubber2"); s.set(b[0] + 6, b[1] + dy, "rubber2")
    # sleeves + rubber gloves
    for name, rect in ARM.items():
        suit_fabric(s, rect)
    for name in SIDES:
        reflective(s, ARM[name], 3)
        s.fill(ARM[name], "rubber", (1, 2, 2), rows=(8, 12))
        s.row(ARM[name], 8, "rubber3")
    s.fill(ARM["down"], "rubber", (1, 2))
    # boots (layer 1 legs = feet)
    for name in SIDES:
        x0, y0, w, h = LEG[name]
        for y in range(y0, y0 + 7):
            for x in range(x0, x0 + w):
                s.px[x, y] = (0, 0, 0, 0)
        s.fill(LEG[name], "rubber", (1, 2, 2, 3), rows=(7, 12))
        s.row(LEG[name], 7, "rubber4")
        s.row(LEG[name], 11, "rubber0")
        s.grime(LEG[name], 0.45)
    s.fill(LEG["down"], "rubber", (0, 1))
    s.fill(LEG["up"], "rubber", (1, 2))
    return s.img


def hazmat_2():
    s = Sheet(22)
    for name, rect in LEG.items():
        suit_fabric(s, rect)
    for name in SIDES:
        reflective(s, LEG[name], 6)
        s.grime(LEG[name], 0.4)
    s.col_(LEG["east"], 1, "hazmat1", 0, 10)
    # waist belt on the body box (rendered as the trouser top)
    for name in SIDES:
        x0, y0, w, h = BODY[name]
        for y in range(y0, y0 + 8):
            for x in range(x0, x0 + w):
                s.px[x, y] = (0, 0, 0, 0)
        s.fill(BODY[name], "hazmat", (2, 3), rows=(8, 12))
        s.row(BODY[name], 9, "rubber1")
    s.set(BODY["north"][0] + 3, BODY["north"][1] + 9, "brass4")
    s.set(BODY["north"][0] + 4, BODY["north"][1] + 9, "brass3")
    return s.img


def build():
    out = {"belowzero_gas_mask_1": gas_mask(), "belowzero_military_mask_1": military_mask(),
           "belowzero_hazmat_1": hazmat_1(), "belowzero_hazmat_2": hazmat_2()}
    for n, img in out.items():
        img.save(OUT / f"{n}.png")
    return out


if __name__ == "__main__":
    build()
