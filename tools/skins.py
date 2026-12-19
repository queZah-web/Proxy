#!/usr/bin/env python3
"""Survivor skins for BELOW ZERO.

Texture: 128x64. The left 64x64 is the standard player layout (base +
overlay layers); the right half holds the accessory boxes of the
survivor model (straw-hat brim, chef hat, helmet lamp, backpack, medkit,
quiver). Every profession has a male (look 0) and a female (look 1) skin.

Imported by gen_textures.py; run that script to rebuild.
"""
import random

from PIL import Image

T = (0, 0, 0, 0)


def hx(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(c, f):
    return (max(0, min(255, int(c[0] * f))), max(0, min(255, int(c[1] * f))), max(0, min(255, int(c[2] * f))), c[3])


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)


# name -> (u, v, w, h, d) in box-UV layout
PARTS = {
    # base layer
    "head": (0, 0, 8, 8, 8), "body": (16, 16, 8, 12, 4), "rarm": (40, 16, 4, 12, 4), "larm": (32, 48, 4, 12, 4),
    "rleg": (0, 16, 4, 12, 4), "lleg": (16, 48, 4, 12, 4),
    # overlay layer
    "hat": (32, 0, 8, 8, 8), "jacket": (16, 32, 8, 12, 4), "rsleeve": (40, 32, 4, 12, 4), "lsleeve": (48, 48, 4, 12, 4),
    "rpants": (0, 32, 4, 12, 4), "lpants": (0, 48, 4, 12, 4),
    # accessories (survivor model only)
    "brim": (64, 0, 14, 1, 14), "chef": (64, 16, 8, 5, 8), "puff": (64, 30, 10, 3, 10), "backpack": (96, 16, 6, 9, 3),
    "lamp": (116, 16, 2, 2, 1), "medkit": (104, 30, 5, 5, 4), "quiver": (64, 44, 3, 10, 3),
}
SIDES = ("front", "right", "back", "left")
LIGHT = {"top": 1.12, "front": 1.0, "right": 0.88, "left": 0.88, "back": 0.8, "bottom": 0.7}


class Skin:
    """Paints box-UV textures. Also used for the rover (other parts/size)."""

    def __init__(self, rng, parts=None, size=(128, 64)):
        self.img = Image.new("RGBA", size, T)
        self.rng = rng
        self.parts = parts or PARTS

    # face geometry ----------------------------------------------------
    def face_rect(self, part, face):
        u, v, w, h, d = self.parts[part]
        return {
            "top": (u + d, v, w, d), "bottom": (u + d + w, v, w, d),
            "right": (u, v + d, d, h), "front": (u + d, v + d, w, h),
            "left": (u + d + w, v + d, d, h), "back": (u + 2 * d + w, v + d, w, h),
        }[face]

    def px(self, part, face, x, y, col, light=True, noise=6):
        fx, fy, fw, fh = self.face_rect(part, face)
        if not (0 <= x < fw and 0 <= y < fh) or col is None:
            return
        c = col
        if c[3] and noise:
            k = self.rng.randint(-noise, noise)
            c = (max(0, min(255, c[0] + k)), max(0, min(255, c[1] + k)), max(0, min(255, c[2] + k)), c[3])
        if light and c[3]:
            c = shade(c, LIGHT[face])
        self.img.putpixel((fx + x, fy + y), c)

    def fill(self, part, col, faces=("top", "bottom") + SIDES, noise=6):
        for f in faces:
            _, _, fw, fh = self.face_rect(part, f)
            for x in range(fw):
                for y in range(fh):
                    # gentle vertical gradient on the sides
                    c = shade(col, 1.04 - 0.08 * y / max(1, fh - 1)) if f in SIDES else col
                    self.px(part, f, x, y, c, noise=noise)

    def band(self, part, y0, y1, col, faces=SIDES, noise=6):
        """Rows y0..y1 (inclusive) all around a box."""
        for f in faces:
            _, _, fw, fh = self.face_rect(part, f)
            for x in range(fw):
                for y in range(y0, min(y1, fh - 1) + 1):
                    self.px(part, f, x, y, col, noise=noise)

    def rect(self, part, face, x0, y0, x1, y1, col, noise=6):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                self.px(part, face, x, y, col, noise=noise)

    def column(self, part, face, x, y0, y1, col, noise=4):
        for y in range(y0, y1 + 1):
            self.px(part, face, x, y, col, noise=noise)

    def dirt(self, parts, n, col=hx("3a3024"), alpha_only=True):
        for _ in range(n):
            part = self.rng.choice(parts)
            f = self.rng.choice(SIDES)
            _, _, fw, fh = self.face_rect(part, f)
            fx, fy, _, _ = self.face_rect(part, f)
            x, y = self.rng.randrange(fw), self.rng.randrange(fh)
            cur = self.img.getpixel((fx + x, fy + y))
            if cur[3] or not alpha_only:
                self.img.putpixel((fx + x, fy + y), mix(cur, col, 0.45))


# ---------------------------------------------------------------- people
SKIN_TONES = [hx("f1c9a5"), hx("e0ac85"), hx("c68e65"), hx("a36f4c"), hx("7d5236"), hx("5c3a26")]
HAIR = [hx("2a1d15"), hx("4a2f1c"), hx("6b4428"), hx("a06a35"), hx("1a1a1a"), hx("8a3a1e"), hx("c9a15a"), hx("9a9a9a")]
EYES = [hx("3b6fb6"), hx("4a7a3a"), hx("5a3a22"), hx("2f8f8f"), hx("3a2a1a")]


def head_base(s, p):
    """Skin, hair and face. p: dict(skin, hair, eyes, female, beard, hair_long)."""
    skin, hair = p["skin"], p["hair"]
    s.fill("head", skin, noise=3)
    # hair: top, upper rows all round, back of the head
    s.fill("head", hair, faces=("top",))
    s.band("head", 0, 1, hair)
    s.rect("head", "back", 0, 0, 7, 6 if not p["female"] else 7, hair)
    for f in ("right", "left"):
        s.rect("head", f, 0, 0, 7, 2, hair)
        s.rect("head", f, 4 if f == "right" else 0, 0, 7 if f == "right" else 3, 5, hair)  # behind the ear
        s.px("head", f, 3 if f == "right" else 4, 4, shade(skin, 0.85))  # ear
    if p["female"]:
        for f in ("right", "left"):
            s.rect("head", f, 0, 0, 7, 7, hair)
        s.column("head", "front", 0, 2, 7, hair)
        s.column("head", "front", 7, 2, 7, hair)
        s.px("head", "front", 1, 2, hair)
        s.px("head", "front", 6, 2, hair)
    else:
        s.px("head", "front", 0, 2, hair)
        s.px("head", "front", 7, 2, hair)
    # fringe shape
    s.px("head", "front", 2 + s.rng.randint(0, 3), 2, hair)
    # eyebrows
    brow = shade(hair, 0.8)
    for x in (1, 2, 5, 6):
        s.px("head", "front", x, 3, brow, noise=2)
    # eyes: white outside, iris inside
    s.px("head", "front", 1, 4, hx("f4f4f4"), noise=0)
    s.px("head", "front", 2, 4, p["eyes"], noise=0)
    s.px("head", "front", 5, 4, p["eyes"], noise=0)
    s.px("head", "front", 6, 4, hx("f4f4f4"), noise=0)
    # nose shadow, mouth
    s.px("head", "front", 3, 5, shade(skin, 0.9), noise=0)
    s.px("head", "front", 4, 5, shade(skin, 0.86), noise=0)
    if p["female"]:
        s.px("head", "front", 3, 6, hx("b5615a"), noise=0)
        s.px("head", "front", 4, 6, hx("b5615a"), noise=0)
        s.px("head", "front", 1, 5, mix(skin, hx("e08a80"), 0.25), noise=0)  # blush
        s.px("head", "front", 6, 5, mix(skin, hx("e08a80"), 0.25), noise=0)
    else:
        s.px("head", "front", 3, 6, shade(skin, 0.62), noise=0)
        s.px("head", "front", 4, 6, shade(skin, 0.62), noise=0)
        if p["beard"]:
            beard = shade(hair, 0.95)
            for x in range(1, 7):
                s.px("head", "front", x, 7, beard)
            for x in (1, 2, 5, 6):
                s.px("head", "front", x, 6, beard)
            s.px("head", "front", 2, 5, beard)
            s.px("head", "front", 5, 5, beard)
            for f in ("right", "left"):
                s.rect("head", f, 0 if f == "left" else 4, 5, 3 if f == "left" else 7, 7, beard)
            s.rect("head", "bottom", 0, 0, 7, 3, beard)
        elif p.get("stubble"):
            for x in range(1, 7):
                s.px("head", "front", x, 7, mix(skin, hair, 0.35), noise=2)
    if p["female"] and p.get("hair_long"):
        # long hair falls over the back of the jacket
        s.rect("jacket", "back", 1, 0, 6, 3 + s.rng.randint(0, 2), hair)
        s.rect("jacket", "back", 0, 0, 7, 1, hair)


def limbs_skin(s, p, sleeve_rows=12):
    """Bare arms below the sleeve and hands."""
    for a in ("rarm", "larm"):
        s.fill(a, p["skin"], noise=3)
    return sleeve_rows


def boots(s, col, rows=(9, 11)):
    for leg in ("rleg", "lleg"):
        s.band(leg, rows[0], rows[1], col)
        s.fill(leg, shade(col, 0.6), faces=("bottom",))
        s.band(leg, rows[0], rows[0], shade(col, 1.2), faces=("front",))


def gloves(s, col, rows=(10, 11)):
    for a in ("rarm", "larm"):
        s.band(a, rows[0], rows[1], col)
        s.fill(a, col, faces=("bottom",))


def shirt(s, col, sleeve_end=11, body=True):
    if body:
        s.fill("body", col)
    for a in ("rarm", "larm"):
        s.band(a, 0, sleeve_end, col)
        s.fill(a, col, faces=("top",))


def pants(s, col):
    for leg in ("rleg", "lleg"):
        s.fill(leg, col)
    # seam on the outer sides
    s.column("rleg", "right", 2, 0, 11, shade(col, 0.8))
    s.column("lleg", "left", 1, 0, 11, shade(col, 0.8))


def belt(s, col, buckle=hx("c9b26a"), row=11):
    s.band("body", row, row, col)
    s.px("body", "front", 3, row, buckle, noise=0)
    s.px("body", "front", 4, row, buckle, noise=0)


def coat_tail(s, col, rows=4):
    """Long coats continue over the upper legs (pants overlay)."""
    for leg, pr in (("rleg", "rpants"), ("lleg", "lpants")):
        s.band(pr, 0, rows - 1, col)


# ---------------------------------------------------------- professions
def farmer(s, p):
    plaid_a, plaid_b = hx("4f7a2c"), hx("37571e")
    shirt(s, plaid_a, sleeve_end=6)
    for part in ("body", "rarm", "larm"):
        for f in SIDES:
            _, _, fw, fh = s.face_rect(part, f)
            for x in range(fw):
                for y in range(fh):
                    if (x % 4 == 1 or y % 4 == 1) and (part == "body" or y <= 6):
                        s.px(part, f, x, y, plaid_b)
    denim = hx("3d5f8f")
    s.rect("body", "front", 0, 5, 7, 11, denim)
    s.rect("body", "back", 0, 5, 7, 11, denim)
    s.rect("body", "front", 2, 3, 5, 5, denim)  # bib
    for x in (1, 6):
        s.column("body", "front", x, 0, 5, denim)
        s.column("body", "back", x, 0, 5, denim)
    s.px("body", "front", 1, 4, hx("c9b26a"), noise=0)
    s.px("body", "front", 6, 4, hx("c9b26a"), noise=0)
    s.rect("body", "front", 3, 7, 4, 8, shade(denim, 0.8))  # pocket
    pants(s, denim)
    boots(s, hx("5a3a1e"))
    # straw hat
    straw = hx("d9b45a")
    s.fill("hat", T, noise=0)
    s.fill("hat", straw, faces=("top",))
    s.band("hat", 0, 1, straw)
    s.band("hat", 2, 2, hx("7a3a1e"))
    s.fill("brim", straw)
    for f in ("top", "bottom"):
        s.rect("brim", f, 3, 3, 10, 10, T, noise=0) if f == "top" else None
    s.fill("brim", shade(straw, 0.75), faces=("bottom",))
    s.dirt(["rleg", "lleg"], 10)


def technician(s, p):
    navy = hx("24375a")
    shirt(s, navy, sleeve_end=11)
    pants(s, navy)
    stripe = hx("9fd8ff")
    s.band("body", 6, 6, stripe)
    for leg in ("rleg", "lleg"):
        s.band(leg, 7, 7, stripe)
    for a in ("rarm", "larm"):
        s.band(a, 5, 5, stripe)
    s.column("body", "front", 3, 0, 5, hx("1a2a44"))  # zipper
    s.px("body", "front", 5, 2, hx("e8c547"), noise=0)  # badge
    belt(s, hx("4a3222"), row=9)
    for x, c in ((0, hx("6d757d")), (1, hx("8a4a22")), (6, hx("8a4a22")), (7, hx("a9b2ba"))):
        s.px("body", "front", x, 10, c)
    gloves(s, hx("1b1d1f"))
    boots(s, hx("2b2b2b"))
    # welding goggles on the forehead
    s.fill("hat", T, noise=0)
    s.band("hat", 2, 2, hx("1b1d1f"))
    for x in (1, 2, 5, 6):
        s.px("hat", "front", x, 2, hx("3fa9d8"), noise=0)
    s.dirt(["body", "rleg", "lleg", "rarm", "larm"], 14, hx("15191f"))


def engineer(s, p):
    jacket = hx("6b4a2b")
    shirt(s, hx("3a3f44"))
    s.fill("jacket", jacket)
    s.rect("jacket", "front", 3, 0, 4, 11, T, noise=0)  # open jacket shows the shirt
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 0, 9, jacket)
    vest = hx("ff9a2e")
    s.rect("jacket", "front", 1, 2, 2, 9, vest)
    s.rect("jacket", "front", 5, 2, 6, 9, vest)
    s.band("jacket", 6, 6, hx("e8ecef"), faces=("back",))
    s.px("jacket", "front", 1, 6, hx("e8ecef"), noise=0)
    s.px("jacket", "front", 6, 6, hx("e8ecef"), noise=0)
    belt(s, hx("2b2418"), row=10)
    pants(s, hx("4a4a3a"))
    boots(s, hx("3a2a1a"))
    gloves(s, hx("8a6a3a"))
    coat_tail(s, jacket, 3)
    # yellow hard hat + lamp
    hard = hx("f2c230")
    s.fill("hat", T, noise=0)
    s.fill("hat", hard, faces=("top",))
    s.band("hat", 0, 1, hard)
    s.band("hat", 2, 2, shade(hard, 0.8))
    s.fill("lamp", hx("4a5056"))
    s.rect("lamp", "front", 0, 0, 1, 1, hx("fff2b0"), noise=0)
    s.dirt(["jacket", "rleg", "lleg"], 12)


def medic(s, p):
    white = hx("eef1f3")
    scrubs = hx("4f8fb5")
    shirt(s, scrubs, sleeve_end=4)
    s.fill("jacket", white, noise=3)
    s.rect("jacket", "front", 3, 3, 4, 11, T, noise=0)
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 0, 10, white, noise=3)
    coat_tail(s, white, 5)
    pants(s, scrubs)
    boots(s, hx("e8ecef"))
    # red cross on the chest and arm band
    red = hx("d8322a")
    s.px("jacket", "front", 6, 2, red, noise=0)
    s.px("jacket", "front", 6, 1, red, noise=0)
    s.px("jacket", "front", 5, 2, red, noise=0)
    s.px("jacket", "front", 7, 2, red, noise=0)
    s.px("jacket", "front", 6, 3, red, noise=0)
    s.band("lsleeve", 3, 3, red)
    # stethoscope
    for (x, y) in ((2, 0), (2, 1), (2, 2), (3, 3), (5, 0), (5, 1)):
        s.px("body", "front", x, y, hx("3a3f44"), noise=0)
    s.px("body", "front", 3, 4, hx("a9b2ba"), noise=0)
    gloves(s, hx("b9e0f0"), rows=(11, 11))
    # nurse cap
    s.fill("hat", T, noise=0)
    s.fill("hat", white, faces=("top",), noise=2)
    s.band("hat", 0, 1, white, noise=2)
    s.px("hat", "front", 3, 0, red, noise=0)
    s.px("hat", "front", 4, 0, red, noise=0)
    s.px("hat", "front", 3, 1, red, noise=0)
    s.px("hat", "front", 4, 1, red, noise=0)
    # medkit in hand
    s.fill("medkit", white, noise=3)
    s.rect("medkit", "front", 2, 1, 2, 3, red, noise=0)
    s.rect("medkit", "front", 1, 2, 3, 2, red, noise=0)
    s.rect("medkit", "back", 2, 1, 2, 3, red, noise=0)
    s.rect("medkit", "back", 1, 2, 3, 2, red, noise=0)
    s.fill("medkit", hx("3a3f44"), faces=("top",))


def scout(s, p):
    olive = hx("556b2f")
    camo = [hx("556b2f"), hx("6b7a3a"), hx("3d4a22"), hx("7a6a45")]
    shirt(s, olive)
    for part in ("body", "rarm", "larm", "rleg", "lleg"):
        for f in SIDES:
            _, _, fw, fh = s.face_rect(part, f)
            for x in range(fw):
                for y in range(fh):
                    if s.rng.random() < 0.35:
                        s.px(part, f, x, y, s.rng.choice(camo))
    pants(s, hx("4a4030"))
    s.band("body", 0, 1, hx("8c6a3a"), faces=("front", "right", "left"))  # scarf
    s.px("body", "front", 5, 2, hx("8c6a3a"))
    belt(s, hx("3a2a1a"))
    boots(s, hx("2b2418"))
    gloves(s, hx("3a3020"))
    # hood with binocular goggles
    hood = hx("4a5a2a")
    s.fill("hat", hood, faces=("top", "back", "right", "left"))
    s.band("hat", 0, 1, hood, faces=("front",))
    s.column("hat", "front", 0, 0, 7, hood)
    s.column("hat", "front", 7, 0, 7, hood)
    s.rect("hat", "front", 1, 3, 6, 3, hx("1b1d1f"), noise=0)
    for x in (1, 2, 5, 6):
        s.px("hat", "front", x, 4, hx("7cff6b"), noise=0)
    s.px("hat", "front", 3, 4, hx("1b1d1f"), noise=0)
    s.px("hat", "front", 4, 4, hx("1b1d1f"), noise=0)
    # backpack
    pack = hx("5a4a2a")
    s.fill("backpack", pack)
    s.band("backpack", 0, 0, hx("6b5a3a"))
    s.rect("backpack", "back", 1, 3, 4, 6, shade(pack, 0.8))
    s.rect("backpack", "back", 2, 2, 3, 2, hx("c9b26a"), noise=0)
    for x in (1, 6):
        s.column("body", "front", x, 0, 6, hx("3a2a1a"))


def guard(s, p):
    black = hx("26292d")
    plate = hx("3d4248")
    shirt(s, black)
    pants(s, hx("2b3035"))
    # armored vest
    s.fill("jacket", T, noise=0)
    s.rect("jacket", "front", 0, 1, 7, 9, plate)
    s.rect("jacket", "back", 0, 1, 7, 9, plate)
    s.rect("jacket", "right", 0, 2, 3, 8, plate)
    s.rect("jacket", "left", 0, 2, 3, 8, plate)
    for x in (1, 3, 5):
        s.rect("jacket", "front", x, 6, x + 1, 8, hx("4f5a3a"))  # mag pouches
    s.rect("jacket", "front", 1, 2, 6, 2, shade(plate, 1.25))
    s.px("jacket", "front", 6, 3, hx("e8c547"), noise=0)
    belt(s, hx("1b1d1f"), buckle=hx("6d757d"))
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 0, 3, plate)  # shoulder pads
    for leg in ("rpants", "lpants"):
        s.rect(leg, "front", 0, 5, 3, 6, plate)  # knee pads
    gloves(s, hx("1b1d1f"), rows=(9, 11))
    boots(s, hx("1b1d1f"), rows=(8, 11))
    # helmet, goggles, balaclava
    helm = hx("3a4048")
    s.fill("hat", T, noise=0)
    s.fill("hat", helm, faces=("top",))
    s.band("hat", 0, 2, helm)
    s.rect("hat", "back", 0, 3, 7, 5, helm)
    s.rect("hat", "front", 0, 3, 7, 3, hx("1b1d1f"), noise=0)
    for x in (1, 2, 5, 6):
        s.px("hat", "front", x, 3, hx("3fa9d8"), noise=0)
    mask = hx("1e2022")
    s.rect("hat", "front", 0, 5, 7, 7, mask)
    for f in ("right", "left"):
        s.rect("hat", f, 0, 3, 7, 7, mask)
    s.rect("hat", "back", 0, 6, 7, 7, mask)


def trader(s, p):
    coat = hx("6e2430")
    gold = hx("d9a83a")
    shirt(s, hx("d8c8a8"))
    s.fill("jacket", coat)
    s.rect("jacket", "front", 3, 0, 4, 11, T, noise=0)
    for y in range(12):
        s.px("jacket", "front", 2, y, gold, noise=2)
        s.px("jacket", "front", 5, y, gold, noise=2)
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 0, 10, coat)
        s.band(a, 10, 10, gold)
    coat_tail(s, coat, 5)
    for leg in ("rpants", "lpants"):
        s.band(leg, 4, 4, gold)
    belt(s, hx("4a2e1e"), buckle=gold, row=8)
    s.px("body", "front", 6, 9, hx("8a5a2a"))  # pouch
    s.px("body", "front", 6, 10, hx("8a5a2a"))
    for (x, y) in ((2, 0), (3, 1), (4, 1), (5, 0)):
        s.px("body", "front", x, y, gold, noise=0)  # necklace
    pants(s, hx("3a2a2a"))
    boots(s, hx("4a2e1e"))
    # headscarf / bandana
    scarf = hx("8a2a2a")
    s.fill("hat", T, noise=0)
    s.fill("hat", scarf, faces=("top",))
    s.band("hat", 0, 1, scarf)
    s.rect("hat", "back", 2, 2, 5, 4, scarf)
    s.px("hat", "front", 6, 1, gold, noise=0)


def scientist(s, p):
    coat = hx("f2f4f6")
    shirt(s, hx("2f6f6f"), sleeve_end=3)
    s.fill("jacket", coat, noise=3)
    s.rect("jacket", "front", 3, 0, 4, 11, T, noise=0)
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 0, 10, coat, noise=3)
    coat_tail(s, coat, 6)
    s.rect("jacket", "front", 0, 6, 1, 7, hx("c6ccd2"))  # pockets
    s.rect("jacket", "front", 6, 6, 7, 7, hx("c6ccd2"))
    s.px("jacket", "front", 1, 2, hx("3fa9d8"), noise=0)  # pens
    s.px("jacket", "front", 1, 1, hx("d8322a"), noise=0)
    s.rect("jacket", "front", 5, 2, 6, 3, hx("e8c547"), noise=0)  # ID badge
    s.px("jacket", "front", 6, 3, hx("7cff6b"), noise=0)
    pants(s, hx("33404d"))
    boots(s, hx("1b1d1f"))
    gloves(s, hx("b9e0f0"), rows=(11, 11))
    # goggles up on the head
    s.fill("hat", T, noise=0)
    s.band("hat", 1, 1, hx("3a3f44"))
    for x in (1, 2, 5, 6):
        s.px("hat", "front", x, 1, hx("7fd8ff"), noise=0)


def miner(s, p):
    work = hx("5a4a3a")
    shirt(s, hx("8a6a4a"), sleeve_end=7)
    s.rect("body", "front", 0, 0, 7, 11, work)
    pants(s, hx("3f3a33"))
    for x in (1, 6):  # suspenders
        s.column("body", "front", x, 0, 9, hx("2b2418"))
        s.column("body", "back", x, 0, 9, hx("2b2418"))
    belt(s, hx("2b2418"), row=10)
    boots(s, hx("2b2418"), rows=(8, 11))
    gloves(s, hx("6b5a3a"), rows=(9, 11))
    # dark helmet with lamp
    helm = hx("4a4036")
    s.fill("hat", T, noise=0)
    s.fill("hat", helm, faces=("top",))
    s.band("hat", 0, 1, helm)
    s.band("hat", 2, 2, shade(helm, 0.7))
    s.fill("lamp", hx("6b5a3a"))
    s.rect("lamp", "front", 0, 0, 1, 1, hx("fff2b0"), noise=0)
    # coal dust
    s.dirt(["body", "rarm", "larm", "rleg", "lleg"], 40, hx("1b1b1b"))
    s.dirt(["head"], 6, hx("2a2a2a"))


def cook(s, p):
    white = hx("f4f4f2")
    shirt(s, white, sleeve_end=8, body=True)
    for y in (2, 4, 6, 8):  # double-breasted buttons
        s.px("body", "front", 2, y, hx("3a3f44"), noise=0)
        s.px("body", "front", 5, y, hx("3a3f44"), noise=0)
    s.rect("body", "front", 2, 0, 5, 0, hx("d8322a"))  # neckerchief
    s.px("body", "front", 3, 1, hx("d8322a"))
    # apron
    apron = hx("e8e4da")
    s.rect("jacket", "front", 1, 5, 6, 11, apron)
    s.band("jacket", 5, 5, apron, faces=("right", "left", "back"))
    for leg in ("rpants", "lpants"):
        s.rect(leg, "front", 0, 0, 3, 4, apron)
    # checkered trousers
    for leg in ("rleg", "lleg"):
        for f in SIDES:
            _, _, fw, fh = s.face_rect(leg, f)
            for x in range(fw):
                for y in range(fh):
                    s.px(leg, f, x, y, hx("1b1d1f") if (x + y) % 2 else hx("e8e8e8"))
    boots(s, hx("1b1d1f"), rows=(10, 11))
    s.fill("hat", T, noise=0)
    s.fill("chef", white, noise=3)
    s.fill("puff", white, noise=4)
    s.band("chef", 4, 4, hx("dcdcdc"))


def hunter(s, p):
    leather = hx("6b4a2b")
    shirt(s, leather)
    pants(s, hx("4a3a28"))
    s.fill("jacket", T, noise=0)
    s.rect("jacket", "front", 0, 0, 7, 9, hx("5a3e24"))
    s.rect("jacket", "front", 3, 0, 4, 9, T, noise=0)
    for x in range(8):  # quiver strap across the chest
        s.px("body", "front", x, min(11, 1 + x), hx("2b1d12"), noise=0)
    belt(s, hx("2b1d12"))
    boots(s, hx("3a2a1a"), rows=(7, 11))
    gloves(s, hx("3a2a1a"), rows=(9, 11))
    for a in ("rsleeve", "lsleeve"):
        s.band(a, 7, 9, hx("8a6a4a"))  # bracers
    # hood and face cloth
    hood = hx("3e2e20")
    s.fill("hat", hood, faces=("top", "back", "right", "left"))
    s.band("hat", 0, 2, hood, faces=("front",))
    s.column("hat", "front", 0, 0, 7, hood)
    s.column("hat", "front", 7, 0, 7, hood)
    s.rect("hat", "front", 1, 5, 6, 7, hx("2a2018"))
    # quiver with arrows
    s.fill("quiver", hx("5a3a1e"))
    s.fill("quiver", hx("e8e4da"), faces=("top",))
    s.px("quiver", "top", 1, 1, hx("d8322a"), noise=0)


# index matches PROFESSIONS in packs/BP/scripts/colony/survivors.js
PROFESSION_PAINTERS = [farmer, technician, engineer, medic, scout, guard, trader, scientist, miner, cook, hunter]


def make_skin(prof, look, seed):
    rng = random.Random(seed * 131 + prof * 7 + look)
    s = Skin(rng)
    female = look == 1
    p = {
        "female": female,
        "skin": SKIN_TONES[(prof * 2 + look * 3 + seed) % len(SKIN_TONES)],
        "hair": HAIR[(prof * 3 + look * 5) % len(HAIR)],
        "eyes": EYES[(prof + look * 2) % len(EYES)],
        "beard": (not female) and prof in (0, 2, 8, 10, 4),
        "stubble": (not female) and prof in (5, 1, 6),
        "hair_long": female and prof not in (5, 10, 4),
    }
    # base clothing default: bare arms, then the profession paints over
    limbs_skin(s, p)
    head_base(s, p)
    PROFESSION_PAINTERS[prof](s, p)
    if female and p["hair_long"]:
        # keep the hair visible over a long coat
        hair = p["hair"]
        s.rect("jacket", "back", 1, 0, 6, 2, hair)
    return s.img


def preview(img, scale=4):
    """Front and back view of a skin (for checking by eye)."""
    sk = Skin(random.Random(0))
    sk.img = img
    W, H = 16, 32
    out = Image.new("RGBA", (W * 2 + 6, H + 2), (34, 36, 40, 255))

    def blit(part, face, ox, oy, flip=False):
        fx, fy, fw, fh = sk.face_rect(part, face)
        region = img.crop((fx, fy, fx + fw, fy + fh))
        if flip:
            region = region.transpose(Image.FLIP_LEFT_RIGHT)
        out.alpha_composite(region, (ox, oy))

    for side, base_x in (("front", 0), ("back", W + 4)):
        bx = base_x + 1
        # legs, body, arms, head (viewer's left = entity's right on the front)
        if side == "front":
            order = [("rleg", "rpants", 4, 20), ("lleg", "lpants", 8, 20), ("body", "jacket", 4, 8),
                     ("rarm", "rsleeve", 0, 8), ("larm", "lsleeve", 12, 8)]
        else:
            order = [("lleg", "lpants", 4, 20), ("rleg", "rpants", 8, 20), ("body", "jacket", 4, 8),
                     ("larm", "lsleeve", 0, 8), ("rarm", "rsleeve", 12, 8)]
        if side == "back":
            blit("backpack", "back", bx + 5, 9) if False else None
        for base, over, x, y in order:
            blit(base, side, bx + x, y + 1)
            blit(over, side, bx + x, y + 1)
        blit("head", side, bx + 4, 1)
        blit("hat", side, bx + 4, 1)
        if side == "back":
            for acc, x, y in (("backpack", 5, 9), ("quiver", 6, 8)):
                fx, fy, fw, fh = sk.face_rect(acc, "back")
                reg = img.crop((fx, fy, fx + fw, fy + fh))
                if reg.getbbox():
                    out.alpha_composite(reg, (bx + x, y + 1))
        else:
            fx, fy, fw, fh = sk.face_rect("lamp", "front")
            reg = img.crop((fx, fy, fx + fw, fy + fh))
            if reg.getbbox():
                out.alpha_composite(reg, (bx + 7, 3))
            fx, fy, fw, fh = sk.face_rect("brim", "front")
            reg = img.crop((fx, fy, fx + fw, fy + fh))
            if reg.getbbox():
                out.alpha_composite(reg.resize((12, 1)), (bx + 2, 3))
            fx, fy, fw, fh = sk.face_rect("chef", "front")
            reg = img.crop((fx, fy, fx + fw, fy + fh))
            if reg.getbbox():
                out.alpha_composite(reg, (bx + 4, 0) if False else (bx + 4, max(0, 1 - 1)))
            fx, fy, fw, fh = sk.face_rect("medkit", "front")
            reg = img.crop((fx, fy, fx + fw, fy + fh))
            if reg.getbbox():
                out.alpha_composite(reg, (bx, 21))
    return out.resize((out.width * scale, out.height * scale), Image.NEAREST)
