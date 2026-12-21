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
    "rtg_generator": ("7cff6b", "f2c230", [
        "kkkkkkkkkk", "kbbkaakbbk", "kbk.aa.kbk", "kk.aaaa.kk", "kaaakkaaak",
        "kaaakkaaak", "kk.aaaa.kk", "kbk.aa.kbk", "kbbkaakbbk", "kkkkkkkkkk"]),
    "analysis_table": ("7cff6b", "4fc3f7", [
        "kkkkkkkkkk", "k........k", "k.a....a.k", "k.aa..a..k", "k.a.aa.a.k",
        "k.a....aak", "k........k", "kkkkkkkkkk", "..b.bb.b..", ".........."]),
    "mechanical_sieve": ("c8773c", "f2c230", [
        "kkkkkkkkkk", "kababababk", "kbababab.k", "kababababk", "kkkkkkkkkk",
        "...b..b...", "..b..b..b.", "...b..b...", "aaaaaaaaaa", ".........."]),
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
    # analysis table top: work surface with microscope + sample dish
    top = casing(top=True)
    d = ImageDraw.Draw(top)
    d.rectangle([2, 2, 13, 13], fill=hexc("d8dde2"))
    d.rectangle([2, 2, 13, 13], outline=hexc("6d757d"))
    d.rectangle([4, 4, 6, 10], fill=hexc("1b1d1f"))
    d.rectangle([3, 10, 8, 11], fill=hexc("1b1d1f"))
    d.point([(5, 3)], fill=hexc("4fc3f7"))
    d.ellipse([9, 8, 12, 11], outline=hexc("6d757d"), fill=hexc("7cff6b"))
    save(top, out / "bz_analysis_top.png")
    # RTG top: hazard-marked core
    rtg = casing(top=True)
    d = ImageDraw.Draw(rtg)
    d.ellipse([3, 3, 12, 12], fill=hexc("f2c230"), outline=hexc("1b1d1f"))
    d.ellipse([6, 6, 9, 9], fill=hexc("7cff6b"))
    save(rtg, out / "bz_rtg_top.png")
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


# ------------------------------------------------------------------ HUD
UI = RP / "textures" / "ui" / "bz"
LEVELS = "0123456789a"  # 11 fill levels, one character each in the HUD data
BAR_COLORS = {"o2": ("4fc3f7", "1f6f9c"), "water": ("5b8cff", "24408f"),
              "food": ("7cd65b", "2f7a2a"), "energy": ("f2c230", "8a6a12")}


def gen_hud_bars():
    for stat, (hi, lo) in BAR_COLORS.items():
        for i, ch in enumerate(LEVELS):
            img = Image.new("RGBA", (64, 8), hexc("101214", 200))
            d = ImageDraw.Draw(img)
            d.rectangle([0, 0, 63, 7], outline=hexc("000000", 230))
            fill = round(62 * i / 10)
            if fill:
                d.rectangle([1, 1, fill, 6], fill=hexc(lo))
                d.rectangle([1, 1, fill, 3], fill=hexc(hi))
            for x in range(7, 63, 6):  # segment ticks
                d.line([x, 1, x, 6], fill=hexc("000000", 90))
            if i <= 2:  # critical: red outline
                d.rectangle([0, 0, 63, 7], outline=hexc("e0443a", 255))
            save(img, UI / f"bar_{stat}_{ch}.png")


def icon_rows(rows, pal):
    img = Image.new("RGBA", (16, 16), T)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c in pal:
                img.putpixel((x, y), pal[c])
    return img


ICON_SHAPES = {
    "o2": [
        "................", "....aaaa........", "...a....a.......", "..a......a......",
        "..a......a......", "..a......a..bbb.", "...a....a....b..", "....aaaa....b...",
        "...........bbb..", "......a.........", ".....a.a........", "......a.....a...",
        "...........a.a..", "............a...", "................", "................"],
    "water": [
        ".......a........", ".......a........", "......aaa.......", "......aaa.......",
        ".....aaaaa......", "....aaaaaaa.....", "....abaaaaa.....", "...aabaaaaaa....",
        "...abaaaaaaa....", "...aaaaaaaaa....", "...aaaaaaaaa....", "....aaaaaaa.....",
        ".....aaaaa......", "................", "................", "................"],
    "food": [
        "................", ".....aaaaa......", "....aabaaaa.....", "...aaaaaaaba....",
        "...abaaaaaaa....", "...aaaaabaaa....", "....aaaaaaa.....", ".....kbbbk......",
        "......bbb.......", "......bbb.......", "......bbb.......", ".....bbbbb......",
        "................", "................", "................", "................"],
    "rad": [
        "................", "....aaaaaaa.....", "...aakkkkkaa....", "..aakkkkkkkaa...",
        "..akkaaaaakka...", ".aakaaaaaaakaa..", ".akkaaakaaakka..", ".akkaakkkaakka..",
        ".akkkkkkkkkkka..", ".aakkkkakkkkaa..", "..akkkaaakkka...", "..aakkaaakkaa...",
        "...aaaaaaaaa....", "................", "................", "................"],
    "temp": [
        "......kkk.......", ".....kbbbk......", ".....kbbbk......", ".....kbbbk......",
        ".....kbbbk......", ".....kbabk......", ".....kbabk......", ".....kbabk......",
        "....kbaaabk.....", "...kbaaaaabk....", "...kbaaaaabk....", "...kbaaaaabk....",
        "....kbaaabk.....", ".....kkkkk......", "................", "................"],
    "energy": [
        "........aaa.....", ".......aaa......", "......aaa.......", ".....aaa........",
        "....aaaaaaa.....", "...aaaaaaa......", "......aaa.......", ".....aaa........",
        "....aaa.........", "...aa...........", "..a.............", "................",
        "................", "................", "................", "................"],
    "air": [
        "................", "......kk........", "......kk........", "..aaa.kk.aaa....",
        ".aaaaakkaaaaa...", ".aaaaakkaaaaa...", ".aaaabkkbaaaa...", ".aaaab..baaaa...",
        ".aaaab..baaaa...", ".aaaa....aaaa...", "..aaa....aaa....", "...a......a.....",
        "................", "................", "................", "................"],
}

RAD_COLORS = ["7cff6b", "f2e230", "ff9a2e", "e0443a", "8c1f1a"]
TEMP_COLORS = ["3b6cff", "7fdcff", "7cff6b", "ff9a2e", "e0443a"]


def gen_hud_icons():
    dark = hexc("1b1d1f")
    white = hexc("e8ecef")
    save(icon_rows(ICON_SHAPES["o2"], {"a": hexc("4fc3f7"), "b": white}), UI / "icon_o2.png")
    save(icon_rows(ICON_SHAPES["water"], {"a": hexc("5b8cff"), "b": white}), UI / "icon_water.png")
    save(icon_rows(ICON_SHAPES["food"], {"a": hexc("e0443a"), "b": hexc("e8d8b0"), "k": dark}), UI / "icon_food.png")
    save(icon_rows(ICON_SHAPES["energy"], {"a": hexc("f2c230")}), UI / "icon_energy.png")
    for i, c in enumerate(RAD_COLORS):
        save(icon_rows(ICON_SHAPES["rad"], {"a": hexc(c), "k": dark}), UI / f"icon_rad_{i}.png")
    save(icon_rows(ICON_SHAPES["rad"], {"a": hexc("6d757d"), "k": dark}), UI / "icon_rad_q.png")
    for i, c in enumerate(TEMP_COLORS):
        save(icon_rows(ICON_SHAPES["temp"], {"a": hexc(c), "b": white, "k": dark}), UI / f"icon_temp_{i}.png")
    for code, c in {"s": "7cff6b", "p": "f2e230", "t": "e0443a"}.items():
        save(icon_rows(ICON_SHAPES["air"], {"a": hexc(c), "b": dark, "k": hexc("a9b2ba")}), UI / f"icon_air_{code}.png")

    # Panel background (nine-sliced by panel.json).
    panel = Image.new("RGBA", (32, 32), hexc("0c0e10", 170))
    d = ImageDraw.Draw(panel)
    d.rectangle([0, 0, 31, 31], outline=hexc("2f8f2a", 230))
    d.rectangle([1, 1, 30, 30], outline=hexc("000000", 160))
    for c in [(0, 0), (31, 0), (0, 31), (31, 31)]:
        panel.putpixel(c, hexc("7cff6b"))
    save(panel, UI / "panel.png")
    (UI / "panel.json").write_text('{\n  "nineslice_size": 4,\n  "base_size": [32, 32]\n}\n')


def gen_button_icons():
    """32x32 icons for the SURVIVAL SYSTEM terminal buttons."""
    def up(img):
        return img.resize((32, 32), Image.NEAREST)

    dark = hexc("1b1d1f")
    save(up(icon_rows(ICON_SHAPES["temp"], {"a": hexc("e0443a"), "b": hexc("e8ecef"), "k": dark})), UI / "btn_vitals.png")
    save(up(icon_rows(ICON_SHAPES["rad"], {"a": hexc("f2c230"), "k": dark})), UI / "btn_environment.png")
    save(up(from_rows(ITEMS["gas_mask"], PAL)), UI / "btn_equipment.png")
    save(up(icon_rows(ICON_SHAPES["energy"], {"a": hexc("f2c230")})), UI / "btn_power.png")
    save(up(from_rows(ITEMS["survival_pda"], PAL)), UI / "btn_analysis.png")
    save(up(from_rows(ITEMS["rad_pills"], PAL)), UI / "btn_guide.png")
    save(up(from_rows(ITEMS["machine_frame"], PAL)), UI / "btn_manual.png")
    save(up(from_rows(ITEMS["circuit_board"], PAL)), UI / "btn_settings.png")


# ------------------------------------------------------- phase 4 assets
import random


def gen_phase4():
    rng = random.Random(4)
    # Uranium ore: deepslate with glowing green specks
    ore = Image.new("RGBA", (16, 16))
    for x in range(16):
        for y in range(16):
            g = rng.randint(54, 72)
            ore.putpixel((x, y), (g, g, g + 6, 255))
    for cx, cy in [(3, 3), (10, 2), (6, 8), (12, 10), (2, 12), (9, 13)]:
        for dx, dy in [(0, 0), (1, 0), (0, 1), (1, 1)]:
            if rng.random() < 0.85:
                ore.putpixel(((cx + dx) % 16, (cy + dy) % 16), hexc("7cff6b") if rng.random() < 0.6 else hexc("2f8f2a"))
    save(ore, RP / "textures" / "blocks" / "belowzero_uranium_ore.png")

    ITEMS_P4 = {
        "uranium_chunk": [
            "................", "................", "......kkk.......", "....kkgGgkk.....",
            "...kgGggGggk....", "...kGggwgGGk....", "..kgggGggggGk...", "..kGgGgggGggk...",
            "..kggggGgggGk...", "...kGggggGgk....", "...kkgGggGkk....", ".....kkkkk......",
            "................", "................", "................", "................"],
        "data_disk": [
            "................", "..kkkkkkkkkkkk..", "..kddddddddddk..", "..kdkkkkkkkkdk..",
            "..kdkllllllkdk..", "..kdkllllllkdk..", "..kdkkkkkkkkdk..", "..kddddddddddk..",
            "..kdsssssssd.k..", "..kdsgGgGgsddk..", "..kdsssssssddk..", "..kddddddddddk..",
            "..kkkkkkkkkkkk..", "................", "................", "................"],
    }
    for name, rows in ITEMS_P4.items():
        save(from_rows(rows, PAL), RP / "textures" / "items" / f"belowzero_{name}.png")

    # Button icons for the new terminal pages
    save(from_rows(ITEMS_P4["data_disk"], PAL).resize((32, 32), Image.NEAREST), UI / "btn_archives.png")
    antenna = [
        "................", ".a.....k.....a..", "..a....k....a...", ".a.a...k...a.a..",
        "..a...kkk...a...", "......kgk.......", ".....k.k.k......", ".....k.k.k......",
        "....k..k..k.....", "....k..k..k.....", "...k...k...k....", "...k...k...k....",
        "..kkkkkkkkkkk...", "................", "................", "................"]
    save(icon_rows(antenna, {"a": hexc("7cff6b"), "k": hexc("a9b2ba"), "g": hexc("e0443a")}).resize((32, 32), Image.NEAREST),
         UI / "btn_signals.png")

    # ---- Ghoul: 64x64 humanoid skin (zombie UV layout)
    g = Image.new("RGBA", (64, 64), T)
    skin = lambda: (rng.randint(70, 95), rng.randint(95, 120), rng.randint(60, 75), 255)
    cloth = lambda: (rng.randint(35, 50), rng.randint(40, 55), rng.randint(50, 62), 255)
    def fill(x0, y0, x1, y1, fn):
        for x in range(x0, x1):
            for y in range(y0, y1):
                g.putpixel((x, y), fn())
    fill(0, 0, 32, 16, skin)          # head
    fill(16, 16, 40, 32, cloth)       # body
    fill(40, 16, 56, 32, skin)        # right arm
    fill(0, 16, 16, 32, cloth)        # right leg
    fill(16, 48, 32, 64, cloth)       # left leg
    fill(32, 48, 48, 64, skin)        # left arm
    # sores and torn cloth
    for _ in range(90):
        x, y = rng.randint(0, 63), rng.randint(0, 63)
        if g.getpixel((x, y))[3]:
            g.putpixel((x, y), (rng.randint(110, 150), rng.randint(160, 200), 60, 255) if rng.random() < 0.5 else (40, 30, 25, 255))
    # face (front of head at 8..15, 8..15): glowing eyes, dark mouth
    for p in [(9, 11), (10, 11), (13, 11), (14, 11)]:
        g.putpixel(p, hexc("7cff6b"))
    for x in range(10, 14):
        g.putpixel((x, 14), (25, 20, 18, 255))
    save(g, RP / "textures" / "entity" / "belowzero" / "ghoul.png")

    # ---- Crawler: 64x32 spider layout
    c = Image.new("RGBA", (64, 32), T)
    for x in range(64):
        for y in range(32):
            v = rng.randint(28, 46)
            c.putpixel((x, y), (v + 8, v + 4, v - 6 if v > 6 else 0, 255))
    for _ in range(60):
        c.putpixel((rng.randint(0, 63), rng.randint(0, 31)), (90, 120, 40, 255))
    # head front (32,4 box 8x8x8 -> front face at 40..47, 12..19): many eyes
    for p in [(41, 14), (46, 14), (42, 15), (45, 15), (43, 13), (44, 13), (42, 17), (45, 17)]:
        c.putpixel(p, hexc("e0443a"))
    save(c, RP / "textures" / "entity" / "belowzero" / "crawler.png")


# ------------------------------------------------------- phase 5 assets
# Survivor skins live in tools/skins.py (128x64, male + female per profession).


def gen_phase5():
    from skins import PROFESSION_PAINTERS, make_skin
    for prof in range(len(PROFESSION_PAINTERS)):
        for look in (0, 1):
            save(make_skin(prof, look, 5), RP / "textures" / "entity" / "belowzero" / f"survivor_{prof}_{look}.png")

    ITEMS_P5 = {
        "trade_chip": [
            "................", "................", ".....kkkkkk.....", "....kyyyyyyk....",
            "...kyYkkkkYyk...", "..kyYkggggkYyk..", "..kykgkkkkgkyk..", "..kykgkyykgkyk..",
            "..kykgkyykgkyk..", "..kykgkkkkgkyk..", "..kyYkggggkYyk..", "...kyYkkkkYyk...",
            "....kyyyyyyk....", ".....kkkkkk.....", "................", "................"],
        "builder_tablet": [
            "................", "...kkkkkkkkkk...", "...kddddddddk...", "...kdBBBBBBdk...",
            "...kdBbbbbBdk...", "...kdBbBBbBdk...", "...kdBbbbbBdk...", "...kdBBBBBBdk...",
            "...kdBbBbBBdk...", "...kdBBBBBBdk...", "...kdBbbBbBdk...", "...kdBBBBBBdk...",
            "...kddddyyddk...", "...kddddddddk...", "...kkkkkkkkkk...", "................"],
        "research_data": [
            "................", "....kkkkkkkk....", "...kwwwwwwwwk...", "...kwbbwbbbwk...",
            "...kwwwwwwwwk...", "...kwbbbwbbwk...", "...kwwwwwwwwk...", "...kwgggwbbwk...",
            "...kwwwwwwwwk...", "...kwbbwgggwk...", "...kwwwwwwwwk...", "...kwbbbbbwwk...",
            "...kwwwwwwwwk...", "....kkkkkkkk....", "................", "................"],
    }
    for name, rows in ITEMS_P5.items():
        save(from_rows(rows, PAL), RP / "textures" / "items" / f"belowzero_{name}.png")

    # Colony Core block: casing with a gold beacon emblem
    side = casing()
    d = ImageDraw.Draw(side)
    d.rectangle([3, 3, 12, 12], fill=hexc("14171a"))
    for (x, y) in [(7, 4), (8, 4), (6, 5), (9, 5), (5, 6), (10, 6), (5, 7), (10, 7), (6, 8), (9, 8),
                   (7, 9), (8, 9), (7, 10), (8, 10), (5, 11), (6, 11), (7, 11), (8, 11), (9, 11), (10, 11)]:
        side.putpixel((x, y), hexc("e8c547"))
    for (x, y) in [(7, 6), (8, 6), (7, 7), (8, 7)]:
        side.putpixel((x, y), hexc("7cff6b"))
    save(side, RP / "textures" / "blocks" / "bz_colony_side.png")
    top = casing(top=True)
    d = ImageDraw.Draw(top)
    d.ellipse([4, 4, 11, 11], fill=hexc("e8c547"), outline=hexc("b88a12"))
    d.rectangle([7, 7, 8, 8], fill=hexc("7cff6b"))
    save(top, RP / "textures" / "blocks" / "bz_colony_top.png")

    # Terminal button: three people
    people = [
        "................", "................", "......kkk.......", "..kk..kyk..kk...",
        ".kyyk.kkk.kyyk..", ".kkkk.....kkkk..", "......kkk.......", "..kk.kyyyk.kk...",
        ".kyyk.kyyyk.kyyk", ".kyyk.kyyyk.kyyk", ".kyyk.kyyyk.kyyk", "......kyyyk.....",
        "......kkkkk.....", "................", "................", "................"]
    save(icon_rows(people, {"k": hexc("1b1d1f"), "y": hexc("e8c547")}).resize((32, 32), Image.NEAREST),
         UI / "btn_colony.png")
    save(from_rows(ITEMS_P5["trade_chip"], PAL).resize((32, 32), Image.NEAREST), UI / "btn_market.png")
    save(from_rows(ITEMS_P5["builder_tablet"], PAL).resize((32, 32), Image.NEAREST), UI / "btn_build.png")


# ------------------------------------------------------- phase 6 assets
ROVER_PARTS = {
    "chassis": (0, 0, 24, 6, 32), "cabin": (0, 38, 20, 16, 16), "hood": (0, 72, 20, 4, 10),
    "wheel": (64, 72, 4, 10, 10), "antenna": (96, 72, 1, 14, 1), "tank": (0, 86, 16, 8, 6),
}


def gen_rover():
    from skins import Skin, hx as shx, shade as sshade
    s = Skin(random.Random(6), parts=ROVER_PARTS, size=(128, 128))
    paint = shx("5d6640")
    s.fill("chassis", paint)
    s.fill("chassis", shx("2b2e26"), faces=("bottom",))
    for f in ("front", "back"):
        for x in range(24):
            for y in range(1, 5):
                s.px("chassis", f, x, y, shx("f2c230") if ((x + y) // 2) % 2 == 0 else shx("1b1d1f"))
    for f in ("right", "left"):
        for x in range(0, 32, 4):
            s.px("chassis", f, x + 1, 1, shx("a9b2ba"), noise=0)
            s.px("chassis", f, x + 1, 4, shx("a9b2ba"), noise=0)
        s.rect("chassis", f, 0, 5, 31, 5, shx("3a3f2a"))
    # rust
    s.dirt(["chassis"], 60, shx("7a4a22"), alpha_only=True)

    s.fill("cabin", paint)
    s.fill("cabin", sshade(paint, 1.1), faces=("top",))
    frame = shx("3a3f2a")
    # windows: transparent panes with a frame
    s.rect("cabin", "front", 1, 2, 18, 10, T, noise=0)
    s.rect("cabin", "front", 9, 2, 10, 10, frame)
    for f in ("right", "left"):
        s.rect("cabin", f, 2, 2, 13, 9, T, noise=0)
        s.rect("cabin", f, 7, 2, 8, 9, frame)
        s.rect("cabin", f, 4, 12, 11, 12, shx("f2c230"))
    s.rect("cabin", "back", 6, 3, 13, 8, T, noise=0)
    s.rect("cabin", "top", 3, 3, 16, 12, sshade(paint, 0.9))
    s.px("cabin", "top", 5, 5, shx("e0443a"), noise=0)  # beacon
    s.dirt(["cabin"], 30, shx("7a4a22"))

    s.fill("hood", paint)
    for x in range(2, 18):
        if x % 2 == 0:
            s.px("hood", "front", x, 1, shx("1b1d1f"), noise=0)  # grille
    for x in (1, 2, 17, 18):
        s.px("hood", "front", x, 1, shx("fff2b0"), noise=0)  # headlights
        s.px("hood", "front", x, 2, shx("fff2b0"), noise=0)
    s.rect("hood", "top", 6, 2, 13, 7, sshade(paint, 0.85))

    tire, hub = shx("1e1e1e"), shx("6d757d")
    s.fill("wheel", tire, noise=4)
    for f in ("right", "left"):
        for x in range(10):
            for y in range(10):
                d = ((x - 4.5) ** 2 + (y - 4.5) ** 2) ** 0.5
                if d < 2.2:
                    s.px("wheel", f, x, y, hub)
                elif d < 3:
                    s.px("wheel", f, x, y, shx("3a3f44"))
                elif d > 5.2:
                    s.px("wheel", f, x, y, T, noise=0)
    for f in ("front", "back", "top", "bottom"):
        fx, fy, fw, fh = s.face_rect("wheel", f)
        for y in range(fh):
            if y % 2 == 0:
                for x in range(fw):
                    s.px("wheel", f, x, y, shx("2b2b2b"), noise=0)

    s.fill("antenna", shx("a9b2ba"))
    s.px("antenna", "top", 0, 0, shx("e0443a"), noise=0)
    s.fill("tank", shx("f2c230"))
    s.rect("tank", "back", 6, 2, 9, 5, shx("1b1d1f"))
    s.rect("tank", "back", 7, 3, 8, 4, shx("f2c230"))
    save(s.img, RP / "textures" / "entity" / "belowzero" / "rover.png")


def gen_phase6():
    gen_rover()
    ITEMS_P6 = {
        "repair_kit": [
            "................", "................", "....kkkkkkkk....", "...kRRRRRRRRk...",
            "..kRrrrrrrrrRk..", "..kRrrwwwwrrRk..", "..kRrrrwwrrrRk..", "..kkkkkkkkkkkk..",
            "..kssssssssssk..", "..kslllyylllsk..", "..ksssssssss.k..", "..kssssssssssk..",
            "..kkkkkkkkkkkk..", "................", "................", "................"],
        "rover_kit": [
            "................", "................", "................", ".....kkkkkk.....",
            "....kGGGGGGk....", "...kGbbGbbGGk...", "..kkGbbGbbGGkk..", ".kGGGGGGGGGGGGk.",
            ".kGyGGGGGGGGyGk.", ".kkkkkkkkkkkkkk.", "..kkk.....kkk...", ".kdddk...kdddk..",
            ".kdsdk...kdsdk..", "..kkk.....kkk...", "................", "................"],
    }
    for name, rows in ITEMS_P6.items():
        save(from_rows(rows, PAL), RP / "textures" / "items" / f"belowzero_{name}.png")
    flask = [
        "................", ".....kkkkk......", "......kwk.......", "......kwk.......",
        ".....kwwwk......", "....kwwwwwk.....", "...kwbbbbbwk....", "..kwbbgbbbbwk...",
        "..kwbbbbgbbwk...", "..kwbgbbbbbwk...", "..kwbbbbbbbwk...", "...kwwwwwwwk....",
        "....kkkkkkk.....", "................", "................", "................"]
    save(icon_rows(flask, {"k": hexc("1b1d1f"), "w": hexc("e8ecef"), "b": hexc("4fc3f7"), "g": hexc("7cff6b")}).resize((32, 32), Image.NEAREST),
         UI / "btn_research.png")


# ---------------------------------------------------------------- phase 7
def noise_tex(base, spread, seed, specks=()):
    import random
    rng = random.Random(seed)
    img = Image.new("RGBA", (16, 16))
    for y in range(16):
        for x in range(16):
            f = 1 + rng.uniform(-spread, spread)
            img.putpixel((x, y), dim(hexc(base), f) if f <= 1 else tuple(min(255, int(c * f)) for c in hexc(base)[:3]) + (255,))
    for col, n in specks:
        for _ in range(n):
            img.putpixel((rng.randrange(16), rng.randrange(16)), hexc(col))
    return img


def planks(base, dark, seed):
    import random
    rng = random.Random(seed)
    img = Image.new("RGBA", (16, 16), hexc(base))
    d = ImageDraw.Draw(img)
    for y in (3, 7, 11, 15):
        d.line([0, y, 15, y], fill=hexc(dark))
    for y0 in (0, 4, 8, 12):
        x = rng.randrange(3, 13)
        d.line([x, y0, x, y0 + 2], fill=hexc(dark))
        for _ in range(3):
            img.putpixel((rng.randrange(16), y0 + rng.randrange(3)), dim(hexc(base), 0.85))
    return img


def bench(top_color, accent, tools, seed):
    """Three faces of a crafting station: worktop, side panel, front."""
    top = planks(top_color, "4d3a24", seed)
    d = ImageDraw.Draw(top)
    d.rectangle([0, 0, 15, 15], outline=hexc("2b2118"))
    d.rectangle([2, 2, 13, 13], outline=hexc(accent))
    for (x, y), col in tools:
        top.putpixel((x, y), hexc(col))
    side = casing()
    d = ImageDraw.Draw(side)
    d.rectangle([0, 0, 15, 3], fill=hexc(top_color))
    d.line([0, 3, 15, 3], fill=hexc("2b2118"))
    d.rectangle([3, 6, 12, 11], fill=hexc("23272b"), outline=hexc(accent))
    front = side.copy()
    d = ImageDraw.Draw(front)
    d.rectangle([3, 6, 12, 11], fill=hexc("14171a"), outline=hexc(accent))
    d.line([5, 8, 10, 8], fill=hexc(accent))
    d.line([7, 7, 7, 10], fill=hexc("e8ecef"))
    return top, side, front


def tool_icon(head, handle="8a4a22", kind="hammer", edge=None):
    img = Image.new("RGBA", (16, 16), T)
    d = ImageDraw.Draw(img)
    for i in range(10):  # diagonal handle
        img.putpixel((3 + i, 12 - i), hexc(handle))
        img.putpixel((4 + i, 12 - i), dim(hexc(handle), 0.7))
    if kind == "hammer":
        d.polygon([(8, 1), (14, 7), (11, 10), (5, 4)], fill=hexc(head), outline=hexc("1b1d1f"))
        d.line([9, 3, 12, 6], fill=hexc(edge or "e8ecef"))
    elif kind == "pipe":
        img = Image.new("RGBA", (16, 16), T)
        d = ImageDraw.Draw(img)
        d.line([2, 14, 13, 3], fill=hexc("3a3f44"), width=3)
        d.line([3, 13, 13, 3], fill=hexc("8a929a"))
        d.rectangle([11, 1, 14, 4], fill=hexc("6d757d"), outline=hexc("1b1d1f"))
    elif kind == "blade":
        img = Image.new("RGBA", (16, 16), T)
        d = ImageDraw.Draw(img)
        d.polygon([(5, 10), (14, 1), (15, 3), (7, 12)], fill=hexc("c9d1d8"), outline=hexc("1b1d1f"))
        d.line([6, 10, 14, 2], fill=hexc("ffffff"))
        d.line([1, 14, 5, 10], fill=hexc("3a2a1a"), width=2)
        img.putpixel((5, 11), hexc("1b1d1f"))
    return img


def gen_phase7():
    blocks, items = RP / "textures" / "blocks", RP / "textures" / "items"
    save(noise_tex("d8d2c4", 0.08, 7, [("bfb8a8", 14), ("ece8de", 10)]), blocks / "bz_dust.png")
    save(noise_tex("4a4744", 0.18, 9, [("2b2928", 18), ("7a7570", 10), ("a33a1a", 2)]), blocks / "bz_ash.png")
    for name, (topc, acc, tools) in {
        "engineering_bench": ("8a6a3a", "c8773c", [((4, 4), "a9b2ba"), ((5, 5), "a9b2ba"), ((6, 6), "a9b2ba"),
                                                    ((10, 4), "c8773c"), ((10, 5), "c8773c"), ((11, 10), "e0443a")]),
        "chemistry_station": ("6d757d", "4fc3f7", [((4, 5), "4fc3f7"), ((4, 6), "4fc3f7"), ((8, 4), "7cff6b"),
                                                    ((8, 5), "7cff6b"), ((11, 9), "ff7ad9"), ((11, 10), "ff7ad9")]),
        "armory_bench": ("4d4326", "e0443a", [((4, 4), "3a3f44"), ((5, 5), "3a3f44"), ((6, 6), "3a3f44"),
                                               ((7, 7), "3a3f44"), ((10, 10), "f2c230"), ((11, 10), "f2c230")]),
    }.items():
        t, sd, fr = bench(topc, acc, tools, hash(name) % 97)
        save(t, blocks / f"bz_{name}_top.png")
        save(sd, blocks / f"bz_{name}_side.png")
        save(fr, blocks / f"bz_{name}_front.png")
    save(planks("9c7a48", "5a4428", 3), blocks / "bz_sieve_frame.png")
    iron = noise_tex("a9b2ba", 0.06, 4)
    ImageDraw.Draw(iron).rectangle([0, 0, 15, 15], outline=hexc("6d757d"))
    save(iron, blocks / "bz_iron_sieve_frame.png")
    for name, col in (("bz_sieve_mesh", "e8dcc0"), ("bz_iron_sieve_mesh", "8a929a")):
        m = Image.new("RGBA", (16, 16), T)
        for i in range(0, 16, 2):
            for j in range(16):
                m.putpixel((i, j), hexc(col))
                m.putpixel((j, i), hexc(col))
        save(m, blocks / f"{name}.png")
    top = casing(top=True)
    d = ImageDraw.Draw(top)
    d.rectangle([3, 3, 12, 12], fill=hexc("14171a"))
    for i in range(3, 13, 2):
        d.line([i, 3, i, 12], fill=hexc("8a929a"))
    save(top, blocks / "bz_mech_sieve_top.png")

    save(tool_icon("8a8f94"), items / "belowzero_stone_hammer.png")
    save(tool_icon("c9d1d8"), items / "belowzero_iron_hammer.png")
    save(tool_icon("4fe0d8", edge="d6fffb"), items / "belowzero_diamond_hammer.png")
    save(tool_icon("", kind="pipe"), items / "belowzero_lead_pipe.png")
    save(tool_icon("", kind="blade"), items / "belowzero_machete.png")
    P = dict(PAL)
    P.update({"o": hexc("4b5320"), "O": hexc("2f3514"), "n": hexc("c9a04a")})
    rows = {
        "military_mask": [
            "................", "....OOOOOOOO....", "...OooooooooO...", "..OoobbooobboO..", "..OobBbooobBboO.",
            "..OoobbooobboO..", "..OooooooooooO..", "...OoookkooooO..", "....OokddkoO....", "...dOkdlldkOd...",
            "..ddkdllllldkd..", "..dkkdlkklldkk..", "...kkdllllddk...", "....kkddddkk....", "................", "................"],
        "canned_food": [
            "................", "................", "....llllllll....", "...lwwwwwwwwl...", "...ldddddddl....",
            "...lrrrrrrrrl...", "...lrwwnnwwrl...", "...lrwnnnnwrl...", "...lrwwnnwwrl...", "...lrrrrrrrrl...",
            "...lyyyyyyyyl...", "...lrrrrrrrrl...", "...lddddddddl...", "....llllllll....", "................", "................"],
        "empty_can": [
            "................", "................", "....llllllll....", "...lkkkkkkkkl...", "...lddddddddl...",
            "...lssssssssl...", "...lsslssssl....", "...lssssslssl...", "...lsssssssl....", "...lsslsssssl...",
            "...lssssssssl...", "...lssssssssl...", "...lddddddddl...", "....llllllll....", "................", "................"],
        "fuel_canister": [
            "................", "......kkk.......", ".....kRRk.......", "...kkkRRkkkkk...", "..kRRRRRRRRRRk..",
            "..kRrrrrrrrrRk..", "..kRrkkkkkkrRk..", "..kRrkyyyykrRk..", "..kRrkykkykrRk..", "..kRrkyyyykrRk..",
            "..kRrkkkkkkrRk..", "..kRrrrrrrrrRk..", "..kRRRRRRRRRRk..", "...kkkkkkkkkk...", "................", "................"],
        "first_aid_kit": [
            "................", "................", "......kkkk......", ".....k....k.....", "..kkkkkkkkkkkk..",
            "..kwwwwwwwwwwk..", "..kwwwwrrwwwwk..", "..kwwwwrrwwwwk..", "..kwwrrrrrrwwk..", "..kwwrrrrrrwwk..",
            "..kwwwwrrwwwwk..", "..kwwwwrrwwwwk..", "..kllllllllllk..", "..kkkkkkkkkkkk..", "................", "................"],
    }
    for name, r in rows.items():
        save(from_rows(r, P), items / f"belowzero_{name}.png")
    # armor layer for the military mask: gas mask layer recoloured olive
    gm = Image.open(RP / "textures" / "models" / "armor" / "belowzero_gas_mask_1.png").convert("RGBA")
    px = gm.load()
    for y in range(gm.height):
        for x in range(gm.width):
            r_, g_, b_, a_ = px[x, y]
            if a_ and abs(r_ - g_) < 30 and abs(g_ - b_) < 30 and r_ > 60:
                px[x, y] = (int(r_ * 0.55), int(g_ * 0.62), int(b_ * 0.3), a_)
    save(gm, RP / "textures" / "models" / "armor" / "belowzero_military_mask_1.png")

    # locked container UI pieces
    blank = Image.new("RGBA", (16, 16), hexc("2b3035"))
    ImageDraw.Draw(blank).rectangle([0, 0, 15, 15], outline=hexc("1b1d1f"))
    save(blank, items / "belowzero_ui_blank.png")
    arrow = [(2, 6, 9, 9), (10, 3, 10, 12), (11, 4, 11, 11), (12, 5, 12, 10), (13, 6, 13, 9), (14, 7, 14, 8)]
    for stage in range(9):
        img = blank.copy()
        d = ImageDraw.Draw(img)
        limit = 2 + int(stage / 8 * 13)
        for x0, y0, x1, y1 in arrow:
            for x in range(x0, x1 + 1):
                d.line([x, y0, x, y1], fill=hexc("7cff6b") if x < limit and stage else hexc("8a929a"))
        save(img, items / f"belowzero_ui_arrow_{stage}.png")
    flame = ["......o.......", ".....oo.......", "....ooo..o....", "....oyoo.oo...", "...oyyoooooo..",
             "...oyyyyyoo...", "..ooyyyyyyoo..", "..oyywwwyyoo..", "..oyywwwwyyo..", "...oyywwyyo...", "....oooooo...."]
    for stage in range(5):
        img = blank.copy()
        for y, row in enumerate(flame):
            yy = 3 + y
            for x, ch in enumerate(row):
                if ch == ".":
                    continue
                lit = (14 - yy) < stage * 3 + 1 and stage > 0
                c = {"o": "ff9a2e", "y": "f2c230", "w": "fff1b8"}[ch] if lit else "4a5056"
                img.putpixel((1 + x, yy), hexc(c))
        save(img, items / f"belowzero_ui_fire_{stage}.png")


def gen_dead_world():
    """Colormaps: every biome's grass and leaves turn dry, grey-brown."""
    for name, (dry, wet) in {"grass": ("8a7d5a", "5f6a4a"), "foliage": ("6e6248", "4f5a40")}.items():
        img = Image.new("RGB", (256, 256))
        a, b = hexc(dry), hexc(wet)
        for y in range(256):
            for x in range(256):
                t = y / 255  # downfall
                n = ((x * 7 + y * 13) % 17) / 170
                img.putpixel((x, y), tuple(int((a[i] * (1 - t) + b[i] * t) * (0.92 + n)) for i in range(3)))
        save(img, RP / "textures" / "colormap" / f"{name}.png")


if __name__ == "__main__":
    gen_phase7()
    gen_dead_world()
    gen_items()
    gen_blocks()
    gen_machines()
    gen_hud_bars()
    gen_hud_icons()
    gen_button_icons()
    gen_phase4()
    gen_phase5()
    gen_phase6()
    gen_armor()
    gen_icons()
    print("textures generated")
