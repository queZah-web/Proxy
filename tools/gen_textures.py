#!/usr/bin/env python3
"""Generate placeholder pixel-art textures for BELOW ZERO.

Every texture is drawn from code so the pack has no binary assets that
cannot be rebuilt. Replace any PNG with hand-made art later; keep the
same file name and size.

Usage: python3 tools/gen_textures.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "packs" / "RP"
BP = ROOT / "packs" / "BP"

T = (0, 0, 0, 0)  # transparent


def hexc(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def from_rows(rows, palette):
    """Build a 16x16 image from 16 strings; each char is a palette key."""
    img = Image.new("RGBA", (16, 16), T)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row.ljust(16, ".")):
            if ch != ".":
                img.putpixel((x, y), palette[ch])
    return img


def save(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


# ---------------------------------------------------------------- items
PAL = {
    "k": hexc("1b1d1f"),  # near black
    "d": hexc("3a3f44"),  # dark steel
    "s": hexc("6d757d"),  # steel
    "l": hexc("a9b2ba"),  # light steel
    "w": hexc("e8ecef"),  # white
    "y": hexc("f2c230"),  # hazard yellow
    "Y": hexc("b88a12"),  # dark yellow
    "g": hexc("7cff6b"),  # radioactive green
    "G": hexc("2f8f2a"),  # dark green
    "r": hexc("e0443a"),  # red
    "R": hexc("8c1f1a"),  # dark red
    "b": hexc("4fc3f7"),  # water blue
    "B": hexc("1f6f9c"),  # deep blue
    "m": hexc("7a6a3a"),  # murky water
    "M": hexc("4d4326"),  # murky dark
    "c": hexc("c8773c"),  # copper
    "C": hexc("8a4a22"),  # dark copper
    "o": hexc("ff9a2e"),  # orange
    "t": hexc("bfe6ff", 170),  # glass tint
}

ITEMS = {
    "gas_mask": [
        "................",
        "....kkkkkkkk....",
        "...kddddddddk...",
        "..kdsssssssssk..",
        "..kdtbbsstbbsk..",
        "..kdtbbsstbbsk..",
        "..kdssskksssdk..",
        "...kdssddssdk...",
        "....kdsddsdk....",
        "....kyyddyyk....",
        "...kGgGkkGgGk...",
        "...kgGgk.kgGgk..",
        "...kGgGk..kGgk..",
        "....kkk....kk...",
        "................",
        "................",
    ],
    "mask_filter": [
        "................",
        "......kkkk......",
        ".....kllllk.....",
        "....kssssssk....",
        "....kyyyyyyk....",
        "....kGgGgGgk....",
        "....kgGgGgGk....",
        "....kGgGgGgk....",
        "....kgGgGgGk....",
        "....kGgGgGgk....",
        "....kyyyyyyk....",
        "....kssssssk....",
        ".....kddddk.....",
        "......kkkk......",
        "................",
        "................",
    ],
    "geiger_counter": [
        "................",
        "..kkkkkkkkkk....",
        "..kyyyyyyyyyk...",
        "..kykkkkkkkyk...",
        "..kykgGgggkyk...",
        "..kykGkgkGkyk...",
        "..kykggkggkyk...",
        "..kykkkkkkkyk...",
        "..kyyyyyyyyyk...",
        "..kyrkykykyyk.k.",
        "..kyyyyyyyyykkdk",
        "..kYYYYYYYYYk.dk",
        "..kkkkkkkkkkk.lk",
        "..............lk",
        "..............kk",
        "................",
    ],
    "survival_pda": [
        "................",
        "...kkkkkkkkkk...",
        "...kdddddddddk..",
        "...kdkkkkkkkdk..",
        "...kdkgggGgkdk..",
        "...kdkgkkkgkdk..",
        "...kdkggGggkdk..",
        "...kdkgkGkgkdk..",
        "...kdkkkkkkkdk..",
        "...kdddddddddk..",
        "...kdrdydGddk...",
        "...kdddddddddk..",
        "...kdsdsdsdsdk..",
        "...kkkkkkkkkkk..",
        "................",
        "................",
    ],
    "oxygen_tank": [
        "................",
        "......kkkk......",
        "......kllk......",
        ".....kkddkk.....",
        "....kbbbbbBk....",
        "....kbwbbbBk....",
        "....kbwbbbBk....",
        "....kyyyyyyk....",
        "....kbbbbbBk....",
        "....kbwbbbBk....",
        "....kbbbbbBk....",
        "....kbbbbbBk....",
        "....kbbbbbBk....",
        ".....kBBBBk.....",
        "......kkkk......",
        "................",
    ],
    "empty_flask": [
        "................",
        "......kkkk......",
        "......kssk......",
        "......kddk......",
        ".....ktttk......",
        "....kttttttk....",
        "...ktttttttwk...",
        "...ktttttttwk...",
        "...kttttttttk...",
        "...kttttttttk...",
        "...kttttttttk...",
        "....kttttttk....",
        ".....kkkkkk.....",
        "................",
        "................",
        "................",
    ],
    "dirty_water_flask": [
        "................",
        "......kkkk......",
        "......kssk......",
        "......kddk......",
        ".....ktttk......",
        "....kttttttk....",
        "...kmmmmmmmwk...",
        "...kmMmmGmmwk...",
        "...kmmmMmmmmk...",
        "...kMmGmmmMmk...",
        "...kmmmmMmmmk...",
        "....kMmmmmMk....",
        ".....kkkkkk.....",
        "................",
        "................",
        "................",
    ],
    "purified_water_flask": [
        "................",
        "......kkkk......",
        "......kssk......",
        "......kddk......",
        ".....ktttk......",
        "....kttttttk....",
        "...kbbbbbbbwk...",
        "...kbwbbbbbwk...",
        "...kbbbbbbbbk...",
        "...kbbbbBbbbk...",
        "...kbbbbbbbbk...",
        "....kBbbbbBk....",
        ".....kkkkkk.....",
        "................",
        "................",
        "................",
    ],
    "rad_pills": [
        "................",
        "....kkkkkkkk....",
        "....kwwwwwwk....",
        "....kkkkkkkk....",
        "....kwwwwwwk....",
        "....kwyyyywk....",
        "....kwykkywk....",
        "....kwkyykwk....",
        "....kwykkywk....",
        "....kwyyyywk....",
        "....kwwwwwwk....",
        "....kwrrrrwk....",
        "....kwwwwwwk....",
        "....kkkkkkkk....",
        "................",
        "................",
    ],
    "activated_carbon": [
        "................",
        "................",
        ".......kk.......",
        ".....kkdkk......",
        "....kddkddk.....",
        "...kdkdddkdk....",
        "...kdddkdddkk...",
        "..kddkdddkddk...",
        "..kdddkddddk....",
        "...kddddkddk....",
        "....kkdddkk.....",
        "......kkk.......",
        "................",
        "................",
        "................",
        "................",
    ],
    "hazmat_fabric": [
        "................",
        "................",
        "...kkkkkkkkkk...",
        "..kyyyyyyyyyyk..",
        "..kyYyyyYyyyyk..",
        "..kyyyyyyyYyyk..",
        "..kyyYyyyyyyyk..",
        "..kyyyyyyYyyyk..",
        "..kYyyyyyyyyYk..",
        "..kyyyyYyyyyyk..",
        "..kyyyyyyyyYyk..",
        "...kkkkkkkkkk...",
        "................",
        "................",
        "................",
        "................",
    ],
    "hazmat_chest": [
        "................",
        "..kkkk....kkkk..",
        ".kyyyykkkkyyyyk.",
        ".kyyyyyyyyyyyyk.",
        ".kyyyyyddyyyyyk.",
        ".kkyyyykkyyyykk.",
        "..kyyyyyyyyyyk..",
        "..kyykkkkkkyyk..",
        "..kyykgGgGkyyk..",
        "..kyykkkkkkyyk..",
        "..kyyyyyyyyyyk..",
        "..kYYYYYYYYYYk..",
        "..kyyyyyyyyyyk..",
        "..kkkkkkkkkkkk..",
        "................",
        "................",
    ],
    "hazmat_legs": [
        "................",
        "...kkkkkkkkkk...",
        "...kddddddddk...",
        "...kyyyyyyyyk...",
        "...kyyyyyyyyk...",
        "...kyyykkyyyk...",
        "...kyyyk.kyyk...",
        "...kyyyk.kyyk...",
        "...kyyyk.kyyk...",
        "...kYYYk.kYYk...",
        "...kyyyk.kyyk...",
        "...kyyyk.kyyk...",
        "...kyyyk.kyyk...",
        "...kkkkk.kkkk...",
        "................",
        "................",
    ],
    "hazmat_boots": [
        "................",
        "................",
        "................",
        "................",
        "................",
        "...kkkk..kkkk...",
        "...kyyk..kyyk...",
        "...kyyk..kyyk...",
        "...kyyk..kyyk...",
        "...kYYk..kYYk...",
        "..kkddk..kddkk..",
        ".kddddk..kddddk.",
        ".kddddk..kddddk.",
        ".kkkkkk..kkkkkk.",
        "................",
        "................",
    ],
}


def gen_items():
    for name, rows in ITEMS.items():
        save(from_rows(rows, PAL), RP / "textures" / "items" / f"belowzero_{name}.png")


# --------------------------------------------------------------- blocks
def gen_blocks():
    # Emergency light: steel frame, warm glowing panel.
    img = Image.new("RGBA", (16, 16), hexc("3a3f44"))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=hexc("1b1d1f"))
    d.rectangle([2, 2, 13, 13], fill=hexc("fff1b8"))
    d.rectangle([4, 4, 11, 11], fill=hexc("ffffff"))
    for x in range(2, 14, 3):
        d.line([x, 2, x, 13], fill=hexc("ffd86b"))
    for c in [(1, 1), (14, 1), (1, 14), (14, 14)]:
        img.putpixel(c, hexc("6d757d"))
    save(img, RP / "textures" / "blocks" / "belowzero_emergency_light.png")


# ---------------------------------------------------------------- armor
def gen_armor():
    """64x32 armor layers in the vanilla humanoid armor UV layout."""
    # Layer 1: helmet (gas mask) + chestplate + boots.
    l1 = Image.new("RGBA", (64, 32), T)
    d = ImageDraw.Draw(l1)
    yellow, dyell, dark, black = hexc("f2c230"), hexc("b88a12"), hexc("3a3f44"), hexc("1b1d1f")
    # Head box UV: (0,0) size 8x8x8 -> faces at y 8..16
    d.rectangle([0, 8, 31, 15], fill=dark)
    d.rectangle([0, 0, 31, 7], fill=dark)
    # Front face of head: x 8..15, y 8..15 -> goggles + filter
    d.rectangle([8, 8, 15, 15], fill=hexc("2b3035"))
    d.rectangle([9, 10, 10, 11], fill=hexc("7fdcff"))
    d.rectangle([13, 10, 14, 11], fill=hexc("7fdcff"))
    d.rectangle([11, 13, 12, 15], fill=hexc("6d757d"))
    d.point([(10, 14), (13, 14)], fill=hexc("2f8f2a"))
    # Body box UV: (16,16) size 8x12x4
    d.rectangle([16, 16, 39, 31], fill=yellow)
    d.rectangle([20, 16, 35, 19], fill=yellow)
    d.rectangle([20, 22, 27, 23], fill=black)  # front stripe
    d.rectangle([22, 25, 25, 27], fill=hexc("7cff6b"))  # rad badge
    d.rectangle([16, 29, 39, 31], fill=dyell)
    # Arms UV: (40,16) size 4x12x4
    d.rectangle([40, 16, 55, 31], fill=yellow)
    d.rectangle([40, 28, 55, 31], fill=dark)  # gloves
    # Boots use leg UV (0,16) size 4x12x4: lower part only
    d.rectangle([0, 26, 15, 31], fill=dark)
    d.rectangle([0, 24, 15, 25], fill=dyell)
    save(l1, RP / "textures" / "models" / "armor" / "belowzero_hazmat_1.png")

    # Separate helmet texture so the mask does not depend on suit art.
    mask = Image.new("RGBA", (64, 32), T)
    mask.paste(l1.crop((0, 0, 32, 16)), (0, 0))
    save(mask, RP / "textures" / "models" / "armor" / "belowzero_gas_mask_1.png")

    # Layer 2: leggings. Body (16,16) lower + legs (0,16).
    l2 = Image.new("RGBA", (64, 32), T)
    d = ImageDraw.Draw(l2)
    d.rectangle([0, 16, 15, 31], fill=yellow)
    d.rectangle([0, 22, 15, 22], fill=dyell)
    d.rectangle([16, 16, 39, 31], fill=yellow)
    d.rectangle([20, 16, 27, 19], fill=dark)  # belt
    save(l2, RP / "textures" / "models" / "armor" / "belowzero_hazmat_2.png")


# ---------------------------------------------------------------- icons
def radiation_icon(size):
    img = Image.new("RGBA", (size, size), hexc("14171a"))
    d = ImageDraw.Draw(img)
    c = size / 2
    r_out, r_in, r_hub = size * 0.42, size * 0.13, size * 0.09
    d.ellipse([c - size * 0.47, c - size * 0.47, c + size * 0.47, c + size * 0.47], fill=hexc("f2c230"))
    for start in (-120, 0, 120):
        a = start - 90 - 30
        d.pieslice([c - r_out, c - r_out, c + r_out, c + r_out], a, a + 60, fill=hexc("1b1d1f"))
    d.ellipse([c - r_in, c - r_in, c + r_in, c + r_in], fill=hexc("f2c230"))
    d.ellipse([c - r_hub, c - r_hub, c + r_hub, c + r_hub], fill=hexc("1b1d1f"))
    # Faint green ground line: life below.
    d.rectangle([0, size - size // 10, size, size], fill=hexc("2f8f2a"))
    return img


def gen_icons():
    icon = radiation_icon(256)
    save(icon, BP / "pack_icon.png")
    save(icon, RP / "pack_icon.png")


# ------------------------------------------------------------- machines
GLYPHS = {
    # 10x10 symbols drawn on each machine's front screen.
    # a = accent, b = secondary, k = dark detail, . = screen background
    "hand_crank_generator": ("c8773c", "a9b2ba", [
        "...aaaa...", "..a....a..", ".a..bb..a.", "a..b..b..a", "a.b.kk.b.a",
        "a.b.kk.bba", "a..b..b.ba", ".a..bb..ab", "..a....a.b", "...aaaa..b"]),
    "combustion_generator": ("ff9a2e", "e0443a", [
        "kkkkkkkkkk", "k.a.a.a.ak", "kkkkkkkkkk", "k.a.a.a.ak", "kkkkkkkkkk",
        "k..b..b..k", "k.bab.bab.", "kbaaabaaab", "kaaaaaaaak", "kkkkkkkkkk"]),
    "solar_panel": ("4fc3f7", "1f6f9c", [
        "..........", ".bbbbbbbb.", ".babababb.", ".bbbbbbbb.", ".babababb.",
        ".bbbbbbbb.", "....kk....", "....kk....", "...kkkk...", ".........."]),
    "battery_bank": ("7cff6b", "2f8f2a", [
        "..kk..kk..", ".kaak.kaak", ".kaak.kaak", ".kaak.kaak", ".kbbk.kaak",
        ".kbbk.kbbk", ".kbbk.kbbk", ".kbbk.kbbk", ".kkkk.kkkk", ".........."]),
    "power_pylon": ("c8773c", "8a4a22", [
        "....kk....", "...aaaa...", "...bbbb...", "...aaaa...", "...bbbb...",
        "...aaaa...", "...bbbb...", "...aaaa...", "....kk....", "..kkkkkk.."]),
    "air_scrubber": ("a9b2ba", "6d757d", [
        "..kkkkkk..", ".kb.aa.bk.", "kb..aa..bk", "k.a.aa.a.k", "kaaakkaaak",
        "kaaakkaaak", "k.a.aa.a.k", "kb..aa..bk", ".kb.aa.bk.", "..kkkkkk.."]),
    "oxygen_generator": ("4fc3f7", "e8ecef", [
        "..........", ".aaa..b...", "a...a.b.b.", "a...a..b..", "a...a.bbb.",
        ".aaa......", "......b...", "...b..bb..", "..bbb.....", "...b......"]),
    "decon_shower": ("4fc3f7", "a9b2ba", [
        "bbbbbbbbbb", "...bbbb...", "..bbbbbb..", "..k.k.k.k.", "..a.a.a.a.",
        ".a.a.a.a..", "..a.a.a.a.", ".a.a.a.a..", "..a.a.a.a.", ".a.a.a.a.."]),
    "heater": ("ff5a3a", "ff9a2e", [
        "kkkkkkkkkk", "a.a.a.a.a.", ".a.a.a.a.a", "a.a.a.a.a.", "kkkkkkkkkk",
        "b.b.b.b.b.", ".b.b.b.b.b", "b.b.b.b.b.", "kkkkkkkkkk", ".........."]),
    "water_purifier": ("4fc3f7", "e8ecef", [
        "....aa....", "....aa....", "...aaaa...", "..aaaaaa..", "..abaaaa..",
        ".aabaaaaa.", ".aaaaaaaa.", ".aaaaaaaa.", "..aaaaaa..", "...aaaa..."]),
    "grow_lamp": ("d77cff", "ff7ad9", [
        "kkkkkkkkkk", "kabababak.", "kbababa.bk", "kabababak.", "kkkkkkkkkk",
        "..........", "..........", "..........", "..........", ".........."]),
}


def dim(c, f):
    return (int(c[0] * f), int(c[1] * f), int(c[2] * f), c[3])


def casing(top=False):
    base = Image.new("RGBA", (16, 16), hexc("4a5056"))
    d = ImageDraw.Draw(base)
    d.rectangle([0, 0, 15, 15], outline=hexc("23272b"))
    d.rectangle([1, 1, 14, 14], outline=hexc("5f666d"))
    for c in [(2, 2), (13, 2), (2, 13), (13, 13)]:
        base.putpixel(c, hexc("a9b2ba"))
    if not top:
        for x in range(1, 15):  # hazard stripe along the bottom
            base.putpixel((x, 14), hexc("f2c230") if (x // 2) % 2 == 0 else hexc("1b1d1f"))
    else:
        d.rectangle([4, 4, 11, 11], outline=hexc("3a3f44"))
        d.line([4, 7, 11, 7], fill=hexc("3a3f44"))
        d.line([4, 8, 11, 8], fill=hexc("3a3f44"))
    return base


def machine_front(name, on):
    accent, second, rows = GLYPHS[name]
    a, b = hexc(accent), hexc(second)
    if not on:
        a, b = dim(a, 0.45), dim(b, 0.45)
    img = casing()
    d = ImageDraw.Draw(img)
    d.rectangle([2, 2, 13, 13], fill=hexc("14171a"))
    pal = {"a": a, "b": b, "k": hexc("2b3035")}
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in pal:
                img.putpixel((3 + x, 3 + y), pal[ch])
    # status LED
    img.putpixel((13, 2), hexc("7cff6b") if on else hexc("8c1f1a"))
    return img


def gen_machines():
    out = RP / "textures" / "blocks"
    save(casing(), out / "bz_machine_side.png")
    save(casing(top=True), out / "bz_machine_top.png")
    for name in GLYPHS:
        save(machine_front(name, False), out / f"bz_{name}_front.png")
        save(machine_front(name, True), out / f"bz_{name}_front_on.png")
    # solar cells on top
    solar = Image.new("RGBA", (16, 16), hexc("a9b2ba"))
    d = ImageDraw.Draw(solar)
    for gx in range(2):
        for gy in range(2):
            x0, y0 = 1 + gx * 7, 1 + gy * 7
            d.rectangle([x0, y0, x0 + 6, y0 + 6], fill=hexc("1f4f9c"))
            d.line([x0, y0 + 3, x0 + 6, y0 + 3], fill=hexc("4fc3f7"))
            d.line([x0 + 3, y0, x0 + 3, y0 + 6], fill=hexc("4fc3f7"))
    save(solar, out / "bz_solar_top.png")
    # pylon top: copper insulator
    pylon = casing(top=True)
    d = ImageDraw.Draw(pylon)
    d.ellipse([4, 4, 11, 11], fill=hexc("c8773c"), outline=hexc("8a4a22"))
    d.ellipse([6, 6, 9, 9], fill=hexc("e8a070"))
    save(pylon, out / "bz_pylon_top.png")
    # shower grate
    grate = Image.new("RGBA", (16, 16), hexc("3a3f44"))
    d = ImageDraw.Draw(grate)
    for i in range(1, 16, 3):
        d.line([i, 0, i, 15], fill=hexc("a9b2ba"))
    d.rectangle([0, 0, 15, 15], outline=hexc("1b1d1f"))
    save(grate, out / "bz_shower_top.png")
    # grow lamp underside: LED grid
    for on in (False, True):
        img = Image.new("RGBA", (16, 16), hexc("2b3035"))
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, 15, 15], outline=hexc("1b1d1f"))
        for x in range(2, 14, 3):
            for y in range(2, 14, 3):
                c = hexc("ff7ad9") if (x + y) % 2 else hexc("d77cff")
                d.rectangle([x, y, x + 1, y + 1], fill=c if on else dim(c, 0.35))
        save(img, out / ("bz_grow_lamp_down_on.png" if on else "bz_grow_lamp_down.png"))


ITEMS.update({
    "copper_coil": [
        "................", "................", "....kkkkkkkk....", "...kccccccccck..",
        "...kCCCCCCCCCk..", "...kcccccccccck.", "...kCCCCCCCCCk..", "...kccccccccck..",
        "...kCCCCCCCCCk..", "...kccccccccck..", "...kCCCCCCCCCk..", "....kkkkkkkkk...",
        "......kssk......", "......kssk......", "................", "................"],
    "circuit_board": [
        "................", "................", "..kkkkkkkkkkkk..", "..kGGGGGGGGGGk..",
        "..kGyGGgGGGyGk..", "..kGgggGkkkgGk..", "..kGGGgGkkkGGk..", "..kGkkgGGgGGGk..",
        "..kGkkgggggyGk..", "..kGGGGGgGGGGk..", "..kGyGGGgGkkGk..", "..kGGGGGGGkkGk..",
        "..kkkkkkkkkkkk..", "...s.s.s.s.s....", "................", "................"],
    "machine_frame": [
        "................", "..kkkkkkkkkkkk..", "..klllllllllsk..", "..klk......ksk..",
        "..kl.k....k.sk..", "..kl..k..k..sk..", "..kl...kk...sk..", "..kl...kk...sk..",
        "..kl..k..k..sk..", "..kl.k....k.sk..", "..klk......ksk..", "..kssssssssssk..",
        "..kkkkkkkkkkkk..", "................", "................", "................"],
    "fungal_ration": [
        "................", "................", ".....RRrRR......", "....RrRRwRr.....",
        "...RRwRRRRRR....", "....kkllkk......", "......ll..CCC...", "......ll.CcCCC..",
        "..kkkkllkkkllkk.", "..kCCCCCCCCCCCk.", "...kccccccccck..", "....kCCCCCCCk...",
        ".....kkkkkkk....", "................", "................", "................"],
    "nutrient_paste": [
        "................", "................", "................", "................",
        "................", "....GgGgGgGg....", "..kgGgGoGgGgGk..", "..kkkkkkkkkkkk..",
        "..kCCCCCCCCCCk..", "...kccccccccck..", "....kCCCCCCk....", ".....kkkkkk.....",
        "................", "................", "................", "................"],
})


if __name__ == "__main__":
    gen_items()
    gen_blocks()
    gen_machines()
    gen_armor()
    gen_icons()
    print("textures generated")
