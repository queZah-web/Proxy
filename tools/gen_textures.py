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


if __name__ == "__main__":
    gen_items()
    gen_blocks()
    gen_armor()
    gen_icons()
    print("textures generated")
