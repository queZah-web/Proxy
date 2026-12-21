"""Mutant textures painted face by face onto the vanilla layouts they use:
the ghoul on the 64x64 zombie (humanoid) layout, the crawler on the 64x32
spider layout."""
import random
from pathlib import Path

from PIL import Image

from armor import faces
from pix import col, mix

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "packs" / "RP" / "textures" / "entity" / "belowzero"
SIDES = ("north", "east", "south", "west")


class Sheet:
    def __init__(self, w, h, seed):
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.img.load()
        self.r = random.Random(seed)

    def set(self, x, y, c):
        self.px[x, y] = (*(col(c) if isinstance(c, str) else c), 255)

    def fill(self, rect, ramp, idxs, rows=None):
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            if rows and not (rows[0] <= y - y0 < rows[1]):
                continue
            for x in range(x0, x0 + w):
                self.set(x, y, f"{ramp}{self.r.choice(idxs)}")

    def shade(self, rect, top=0.12, bottom=-0.18):
        """Vertical light falloff on one face."""
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            t = (y - y0) / max(1, h - 1)
            k = top + (bottom - top) * t
            for x in range(x0, x0 + w):
                c = self.px[x, y]
                if not c[3]:
                    continue
                tgt = (255, 255, 255) if k > 0 else (0, 0, 0)
                self.set(x, y, mix(c[:3], tgt, abs(k)))

    def spots(self, rect, n, inner, rim=None):
        x0, y0, w, h = rect
        for _ in range(n):
            x, y = x0 + self.r.randrange(w), y0 + self.r.randrange(h)
            self.set(x, y, inner)
            if rim:
                for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                    if x0 <= x + dx < x0 + w and y0 <= y + dy < y0 + h and self.r.random() < 0.6:
                        self.set(x + dx, y + dy, rim)


# ------------------------------------------------------------------ ghoul
HEAD, HAT = faces(0, 0, 8, 8, 8), faces(32, 0, 8, 8, 8)
BODY = faces(16, 16, 8, 12, 4)
ARMS = (faces(40, 16, 4, 12, 4), faces(32, 48, 4, 12, 4))
LEGS = (faces(0, 16, 4, 12, 4), faces(16, 48, 4, 12, 4))


def ghoul():
    s = Sheet(64, 64, 31)
    skin = ("murk", (2, 3, 3, 4))
    # head: sunken sickly skin, burnt scalp, glowing eyes, exposed teeth
    for name, rect in HEAD.items():
        s.fill(rect, *skin)
        s.spots(rect, 3, "meat2", "meat3")
    for name in ("up",):
        s.fill(HEAD[name], "ash", (1, 2, 2, 3))
        s.spots(HEAD[name], 5, "murk3")
    for name in ("east", "west", "south"):
        s.fill(HEAD[name], "ash", (1, 2, 2), rows=(0, 3))
        x0, y0, w, _ = HEAD[name]
        for x in range(x0, x0 + w):  # ragged hairline
            if s.r.random() < 0.5:
                s.set(x, y0 + 3, "ash2")
    f = HEAD["north"]
    x0, y0, _, _ = f
    for x in range(x0, x0 + 8):
        s.set(x, y0, "ash2")
        if x % 3:
            s.set(x, y0 + 1, "ash1")
    for ex in (1, 5):  # deep sockets with a radioactive glow
        s.set(x0 + ex, y0 + 3, "uran5"); s.set(x0 + ex + 1, y0 + 3, "uran4")
        s.set(x0 + ex, y0 + 2, "murk1"); s.set(x0 + ex + 1, y0 + 2, "murk1")
        s.set(x0 + ex, y0 + 4, "murk2"); s.set(x0 + ex + 1, y0 + 4, "uran2")
    s.set(x0 + 3, y0 + 4, "murk2"); s.set(x0 + 4, y0 + 4, "murk1")  # nose cavity
    for x in range(x0 + 2, x0 + 6):  # torn lips and teeth
        s.set(x, y0 + 5, "meat1")
        s.set(x, y0 + 6, "paper4" if x % 2 else "paper3")
    s.set(x0 + 1, y0 + 6, "meat2"); s.set(x0 + 6, y0 + 6, "meat2")
    s.set(x0 + 6, y0 + 2, "meat3"); s.set(x0 + 6, y0 + 1, "meat2")
    for rect in HEAD.values():
        s.shade(rect)
    # glowing lesions on the hat layer so they read from every side
    for name in ("east", "west", "south"):
        x0, y0, w, h = HAT[name]
        for _ in range(2):
            x, y = x0 + s.r.randrange(1, w - 1), y0 + s.r.randrange(4, h)
            s.set(x, y, "uran4")
    # torso: rags of a shirt over ribs and a radiation burn
    for name, rect in BODY.items():
        s.fill(rect, "paper", (1, 2, 2, 3))
        s.spots(rect, 6, "dust1")
    f = BODY["north"]
    x0, y0, _, _ = f
    for y in range(3, 9):  # torn open: ribs show through
        for x in range(2, 6):
            s.set(x0 + x, y0 + y, "murk2")
        if y % 2:
            for x in range(2, 6):
                s.set(x0 + x, y0 + y, "paper4")
    for y in range(3, 9):
        s.set(x0 + 3 if y % 2 else x0 + 4, y0 + y, "murk1")
    for (dx, dy) in ((6, 2), (6, 3), (7, 3), (1, 9), (2, 10)):
        s.set(x0 + dx, y0 + dy, "meat3")
    s.set(x0 + 6, y0 + 9, "uran4"); s.set(x0 + 7, y0 + 9, "uran3")
    for name in SIDES:
        x0, y0, w, h = BODY[name]
        for x in range(x0, x0 + w):  # jagged hem
            if s.r.random() < 0.6:
                s.set(x, y0 + h - 1, "murk2")
        for y in range(y0 + 10, y0 + 12):
            for x in range(x0, x0 + w):
                if s.r.random() < 0.5:
                    s.set(x, y, "leather1")
    for rect in BODY.values():
        s.shade(rect, 0.08, -0.2)
    # arms: shredded sleeves, bare rotting forearms, long dark nails
    for arm in ARMS:
        for name, rect in arm.items():
            s.fill(rect, *skin)
            s.fill(rect, "paper", (1, 2, 2), rows=(0, 4))
            s.spots(rect, 3, "meat2", "meat3")
        for name in SIDES:
            x0, y0, w, h = arm[name]
            for x in range(x0, x0 + w):
                if s.r.random() < 0.5:
                    s.set(x, y0 + 4, "paper1")
                s.set(x, y0 + h - 1, "murk1")
            if s.r.random() < 0.7:
                s.set(x0 + s.r.randrange(w), y0 + s.r.randrange(6, 10), "uran4")
        s.fill(arm["down"], "murk", (1, 2))
        for rect in arm.values():
            s.shade(rect)
    # legs: filthy torn trousers, bare feet
    for leg in LEGS:
        for name, rect in leg.items():
            s.fill(rect, "rubber", (2, 3, 3, 4))
            s.spots(rect, 4, "dust1")
        for name in SIDES:
            x0, y0, w, h = leg[name]
            s.fill(leg[name], *skin, rows=(9, 12))
            for x in range(x0, x0 + w):
                if s.r.random() < 0.6:
                    s.set(x, y0 + 8, "rubber1")
                s.set(x, y0 + h - 1, "murk1")
            if name == "north":
                s.set(x0 + 1, y0 + 4, "meat3"); s.set(x0 + 2, y0 + 4, "meat2")
        s.fill(leg["down"], "murk", (1, 2))
        for rect in leg.values():
            s.shade(rect, 0.04, -0.22)
    return s.img


# ---------------------------------------------------------------- crawler
C_HEAD = faces(32, 4, 8, 8, 8)
C_NECK = faces(0, 0, 6, 6, 6)
C_BODY = faces(0, 12, 10, 8, 12)
C_LEG = faces(18, 0, 16, 2, 2)


def crawler():
    s = Sheet(64, 32, 41)
    shell = ("fungus", (1, 2, 2, 3))
    # abdomen: overlapping chitin plates with glowing pustules
    for name, rect in C_BODY.items():
        s.fill(rect, *shell)
        x0, y0, w, h = rect
        step = 3
        for y in range(y0, y0 + h):
            if (y - y0) % step == 0:
                for x in range(x0, x0 + w):
                    s.set(x, y, "fungus0")
            elif (y - y0) % step == 1:
                for x in range(x0, x0 + w):
                    s.set(x, y, "fungus3" if s.r.random() < 0.7 else "fungus2")
        s.spots(rect, 3 if name in ("up", "south") else 1, "uran5", "uran3")
    s.fill(C_BODY["down"], "fungus", (0, 1))
    up = C_BODY["up"]
    for y in range(up[1], up[1] + up[3]):  # spine ridge
        s.set(up[0] + 4, y, "fungus4" if y % 2 else "fungus3")
        s.set(up[0] + 5, y, "fungus1")
    # neck
    for name, rect in C_NECK.items():
        s.fill(rect, "fungus", (1, 1, 2))
        s.spots(rect, 1, "meat2")
    # head: armoured brow, eye cluster, mandibles
    for name, rect in C_HEAD.items():
        s.fill(rect, *shell)
    f = C_HEAD["north"]
    x0, y0, _, _ = f
    for x in range(x0, x0 + 8):
        s.set(x, y0, "fungus4"); s.set(x, y0 + 1, "fungus3")
    for (dx, dy, c) in ((1, 3, "red5"), (2, 3, "red4"), (5, 3, "red4"), (6, 3, "red5"),
                        (3, 2, "red3"), (4, 2, "red3"), (2, 5, "red3"), (5, 5, "red3")):
        s.set(x0 + dx, y0 + dy, c)
    for (dx, dy) in ((1, 4), (2, 4), (5, 4), (6, 4)):
        s.set(x0 + dx, y0 + dy, "fungus0")
    for (dx, dy, c) in ((2, 6, "paper4"), (2, 7, "paper2"), (5, 6, "paper4"), (5, 7, "paper2"),
                        (3, 7, "meat1"), (4, 7, "meat1"), (3, 6, "meat2"), (4, 6, "meat2")):
        s.set(x0 + dx, y0 + dy, c)
    up = C_HEAD["up"]
    s.spots(up, 2, "uran4")
    for rect in C_HEAD.values():
        s.shade(rect, 0.1, -0.15)
    # legs: banded segments with pale joints and dark claws
    for name, rect in C_LEG.items():
        x0, y0, w, h = rect
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                seg = (x - x0) if name in ("north", "south", "up", "down") else 0
                if seg in (5, 10):
                    c = "paper2"
                elif seg >= 13:
                    c = "rubber1"
                else:
                    c = "fungus3" if y == y0 else "fungus1"
                s.set(x, y, c)
    return s.img


def build():
    out = {"ghoul": ghoul(), "crawler": crawler()}
    for n, img in out.items():
        img.save(OUT / f"{n}.png")
    return out


if __name__ == "__main__":
    build()
