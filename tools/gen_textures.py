"""Generates every texture of the Starfall add-on (pixel art, Java-style 16x16).

Run: python3 tools/gen_textures.py   (writes into starfall/RP and starfall/BP)
The output is deterministic: the same seed always draws the same pixels.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "starfall")
RP = os.path.join(ROOT, "RP")
BP = os.path.join(ROOT, "BP")

SHARDS = {
    # key: (highlight, light, mid, dark, outline)
    "ember": ((255, 236, 170), (255, 150, 70), (232, 62, 34), (150, 22, 24), (70, 8, 14)),
    "storm": ((255, 255, 210), (255, 232, 90), (240, 178, 20), (170, 104, 8), (78, 44, 6)),
    "verdant": ((220, 255, 200), (120, 240, 110), (40, 190, 70), (16, 116, 52), (6, 52, 26)),
    "void": ((236, 200, 255), (176, 110, 255), (118, 50, 214), (64, 20, 130), (26, 6, 56)),
    "gale": ((215, 250, 255), (110, 215, 255), (40, 150, 240), (20, 84, 170), (8, 34, 80)),
}


def save(img, *parts):
    path = os.path.join(*parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


def clamp(v):
    return max(0, min(255, int(v)))


def shade(c, f):
    return tuple(clamp(x * f) for x in c[:3])


def mix(a, b, t):
    return tuple(clamp(a[i] + (b[i] - a[i]) * t) for i in range(3))


# ---------------------------------------------------------------------------
# Item: celestial shard (a faceted crystal, lit from the top left)
# ---------------------------------------------------------------------------
SHARD_MASK = [
    "................",
    ".......##.......",
    "......####......",
    ".....######.....",
    ".....######.....",
    "....########....",
    "....########....",
    "...##########...",
    "...##########...",
    "....########....",
    "....########....",
    ".....######.....",
    ".....######.....",
    "......####......",
    ".......##.......",
    "................",
]


def shard_texture(key):
    hi, light, mid, dark, outline = SHARDS[key]
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    filled = {(x, y) for y, row in enumerate(SHARD_MASK) for x, ch in enumerate(row) if ch == "#"}
    for (x, y) in filled:
        edge = any((x + dx, y + dy) not in filled for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if edge:
            px[x, y] = outline + (255,)
            continue
        # Facets: left half lit, right half shaded, a bright central ridge.
        if x == 7 or x == 8:
            c = light if y < 8 else mid
        elif x < 7:
            c = light if y < 7 else mid
        else:
            c = mid if y < 9 else dark
        px[x, y] = c + (255,)
    # Specular highlights and a sparkle.
    for (x, y) in ((6, 4), (6, 5), (5, 6), (7, 3)):
        if (x, y) in filled:
            px[x, y] = hi + (255,)
    for (x, y) in ((9, 10), (9, 11), (10, 9)):
        if (x, y) in filled:
            px[x, y] = dark + (255,)
    px[13, 2] = hi + (255,)
    px[12, 2] = light + (200,)
    px[14, 2] = light + (200,)
    px[13, 1] = light + (200,)
    px[13, 3] = light + (200,)
    px[2, 12] = light + (190,)
    return img


# ---------------------------------------------------------------------------
# Blocks
# ---------------------------------------------------------------------------
ROCK = [(30, 26, 36), (40, 34, 46), (50, 43, 56), (62, 54, 66), (22, 19, 28)]


def rock_base(rng):
    img = Image.new("RGBA", (16, 16))
    px = img.load()
    for y in range(16):
        for x in range(16):
            n = rng.random()
            c = ROCK[0] if n < 0.3 else ROCK[1] if n < 0.62 else ROCK[2] if n < 0.86 else ROCK[3] if n < 0.95 else ROCK[4]
            px[x, y] = c + (255,)
    # A few darker pits and lighter ridges, Java-stone style.
    for _ in range(5):
        x, y = rng.randrange(16), rng.randrange(16)
        px[x, y] = ROCK[4] + (255,)
        px[(x + 1) % 16, y] = ROCK[4] + (255,)
    for _ in range(4):
        x, y = rng.randrange(16), rng.randrange(16)
        px[x, y] = ROCK[3] + (255,)
        px[x, (y + 1) % 16] = ROCK[3] + (255,)
    return img


def crack_path(rng, px, start, steps, colors):
    x, y = start
    for i in range(steps):
        px[x % 16, y % 16] = colors[min(len(colors) - 1, i // max(1, steps // len(colors)))] + (255,)
        dx, dy = rng.choice(((1, 0), (0, 1), (1, 1), (-1, 1), (1, -1)))
        x += dx
        y += dy


def meteorite_rock():
    rng = random.Random(7)
    img = rock_base(rng)
    px = img.load()
    # Tiny embedded glints of iron and faint ember dots.
    for (x, y) in ((3, 4), (11, 2), (13, 11), (6, 13), (9, 8)):
        px[x, y] = (120, 104, 96, 255)
    for (x, y) in ((4, 9), (12, 6)):
        px[x, y] = (150, 60, 30, 255)
    return img


def molten_meteorite():
    rng = random.Random(11)
    img = rock_base(rng)
    px = img.load()
    glow = [(255, 220, 120), (255, 160, 40), (230, 90, 20), (160, 40, 16)]
    crack_path(rng, px, (0, 3), 18, glow)
    crack_path(rng, px, (5, 0), 16, glow[1:])
    crack_path(rng, px, (9, 6), 14, glow)
    crack_path(rng, px, (2, 10), 12, glow[1:])
    return img


CORE_SHAPES = [(4, 4, 3), (11, 5, 2), (7, 10, 3), (12, 12, 2), (3, 12, 2)]


def core_block(key):
    hi, light, mid, dark, outline = SHARDS[key]
    img = meteorite_rock()
    px = img.load()
    for cx, cy, r in CORE_SHAPES:
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r, cx + r + 1):
                d = abs(x - cx) + abs(y - cy)
                if d > r or not (0 <= x < 16 and 0 <= y < 16):
                    continue
                if d == r:
                    c = dark
                elif x < cx or y < cy:
                    c = light
                else:
                    c = mid
                px[x, y] = c + (255,)
        if 0 <= cx - 1 < 16 and 0 <= cy - 1 < 16:
            px[cx - 1, cy - 1] = hi + (255,)
    return img


# ---------------------------------------------------------------------------
# Other items
# ---------------------------------------------------------------------------
def meteorite_fragment():
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    mask = [
        "................",
        "................",
        "......###.......",
        "....######......",
        "...#########....",
        "..###########...",
        "..############..",
        ".#############..",
        ".##############.",
        "..#############.",
        "..############..",
        "...##########...",
        ".....######.....",
        "................",
        "................",
        "................",
    ]
    filled = {(x, y) for y, r in enumerate(mask) for x, ch in enumerate(r) if ch == "#"}
    rng = random.Random(3)
    for (x, y) in filled:
        edge = any((x + dx, y + dy) not in filled for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if edge:
            px[x, y] = (16, 12, 20, 255)
            continue
        base = ROCK[2] if (x + y) < 13 else ROCK[1] if (x + y) < 19 else ROCK[0]
        if rng.random() < 0.18:
            base = ROCK[3]
        px[x, y] = base + (255,)
    for (x, y) in ((6, 7), (7, 8), (8, 8), (9, 9), (10, 9)):
        px[x, y] = (255, 140, 40, 255)
    px[7, 7] = (255, 220, 120, 255)
    px[5, 4] = (120, 110, 130, 255)
    return img


def star_compass():
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((1, 1, 14, 14), fill=(46, 28, 70, 255), outline=(20, 10, 34, 255))
    d.ellipse((3, 3, 12, 12), fill=(24, 18, 46, 255), outline=(214, 170, 70, 255))
    px = img.load()
    # Star field.
    for (x, y) in ((5, 5), (10, 6), (6, 10), (9, 11)):
        px[x, y] = (200, 200, 255, 255)
    # Needle: gold north, violet south.
    for (x, y) in ((8, 4), (8, 5), (7, 6), (8, 6), (7, 7)):
        px[x, y] = (255, 214, 90, 255)
    for (x, y) in ((8, 8), (8, 9), (7, 9), (7, 10), (7, 11)):
        px[x, y] = (180, 110, 255, 255)
    px[8, 7] = (255, 255, 255, 255)
    px[7, 8] = (255, 255, 255, 255)
    # Gold rim highlights.
    for (x, y) in ((4, 2), (5, 2), (2, 5), (2, 4)):
        px[x, y] = (255, 226, 130, 255)
    return img


def meteorite_blade():
    art = [
        ".............OOO",
        "............OHGO",
        "...........OHBGO",
        "..........OHBGO.",
        ".........OHBGO..",
        "........OHBGO...",
        ".......OHBGO....",
        "......OHBGO.....",
        ".OO..OHBGO......",
        ".OYOOHBGO.......",
        "..OYHBGO........",
        "...OYGO.........",
        "..OWOYYO........",
        ".OWO..OYO.......",
        "OPO....OO.......",
        "OOO.............",
    ]
    colors = {
        "O": (18, 10, 26, 255),
        "H": (170, 130, 215, 255),
        "B": (96, 62, 136, 255),
        "G": (255, 146, 44, 255),
        "Y": (226, 180, 72, 255),
        "W": (92, 54, 36, 255),
        "P": (255, 214, 110, 255),
    }
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(art):
        for x, ch in enumerate(row):
            if ch in colors:
                px[x, y] = colors[ch]
    px[13, 1] = (255, 240, 200, 255)
    return img


# ---------------------------------------------------------------------------
# Entity: meteor skin (64x64). Low alpha marks the parts that glow.
# ---------------------------------------------------------------------------
def meteor_entity():
    rng = random.Random(42)
    img = Image.new("RGBA", (64, 64))
    px = img.load()
    for y in range(64):
        for x in range(64):
            n = rng.random()
            c = ROCK[0] if n < 0.35 else ROCK[1] if n < 0.7 else ROCK[2] if n < 0.92 else ROCK[3]
            px[x, y] = c + (255,)
    glow = [(255, 236, 150), (255, 170, 50), (240, 96, 24)]
    for _ in range(26):
        x, y = rng.randrange(64), rng.randrange(64)
        for i in range(rng.randrange(6, 16)):
            c = glow[min(2, i // 5)]
            px[x % 64, y % 64] = c + (40,)  # low alpha = emissive
            dx, dy = rng.choice(((1, 0), (0, 1), (1, 1), (-1, 1), (1, -1)))
            x += dx
            y += dy
    return img


# ---------------------------------------------------------------------------
# Particles (white, tinted at runtime)
# ---------------------------------------------------------------------------
def radial(size, power, inner=1.0):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    c = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c) / (size / 2)
            a = max(0.0, 1 - d) ** power * inner
            px[x, y] = (255, 255, 255, clamp(a * 255))
    return img


def ring(size):
    img = Image.new("RGBA", (size, size))
    px = img.load()
    c = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c) / (size / 2)
            a = math.exp(-((d - 0.86) ** 2) / 0.004)
            a += 0.25 * math.exp(-((d - 0.7) ** 2) / 0.02)
            px[x, y] = (255, 255, 255, clamp(min(1, a) * 255))
    return img


def smoke(size):
    rng = random.Random(5)
    base = radial(size, 1.4)
    noise = Image.new("L", (size, size))
    npx = noise.load()
    for y in range(size):
        for x in range(size):
            npx[x, y] = clamp(150 + rng.random() * 105)
    noise = noise.filter(ImageFilter.GaussianBlur(1.2))
    bpx = base.load()
    for y in range(size):
        for x in range(size):
            r, g, b, a = bpx[x, y]
            bpx[x, y] = (255, 255, 255, clamp(a * npx[x, y] / 255))
    return base


# ---------------------------------------------------------------------------
# Pack icon (256x256): a meteor tearing through a starry night
# ---------------------------------------------------------------------------
def pack_icon():
    S = 512
    rng = random.Random(9)
    img = Image.new("RGBA", (S, S))
    px = img.load()
    for y in range(S):
        t = y / S
        c = mix((12, 6, 34), (70, 20, 60), t ** 1.6)
        for x in range(S):
            px[x, y] = c + (255,)
    d = ImageDraw.Draw(img)
    for _ in range(140):
        x, y = rng.randrange(S), rng.randrange(S)
        r = rng.choice((1, 1, 1, 2, 2, 3))
        b = rng.randrange(150, 255)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(b, b, 255, 255))
    # Trail.
    trail = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    td = ImageDraw.Draw(trail)
    head = (330, 330)
    for i in range(60, 0, -1):
        t = i / 60
        x = head[0] - 300 * t
        y = head[1] - 300 * t
        r = 10 + 46 * (1 - t)
        col = mix((255, 240, 180), (200, 40, 120), t)
        td.ellipse((x - r, y - r, x + r, y + r), fill=col + (clamp(220 * (1 - t) + 20),))
    trail = trail.filter(ImageFilter.GaussianBlur(10))
    img = Image.alpha_composite(img, trail)
    # Glow and head.
    g = radial(260, 2.2)
    gl = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    tint = Image.new("RGBA", g.size, (255, 150, 60, 0))
    tint.putalpha(g.getchannel("A"))
    gl.paste(tint, (head[0] - 130, head[1] - 130), tint)
    img = Image.alpha_composite(img, gl)
    d = ImageDraw.Draw(img)
    d.ellipse((head[0] - 48, head[1] - 48, head[0] + 48, head[1] + 48), fill=(52, 40, 58, 255))
    for _ in range(18):
        a = rng.random() * math.tau
        r = rng.random() * 38
        x, y = head[0] + math.cos(a) * r, head[1] + math.sin(a) * r
        d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, rng.randrange(120, 200), 40, 255))
    d.ellipse((head[0] - 30, head[1] - 34, head[0] - 6, head[1] - 12), fill=(255, 230, 160, 255))
    img = img.resize((256, 256), Image.LANCZOS)
    return img


def main():
    for key in SHARDS:
        save(shard_texture(key), RP, "textures", "items", f"shard_{key}.png")
        save(core_block(key), RP, "textures", "blocks", f"core_{key}.png")
    save(meteorite_fragment(), RP, "textures", "items", "meteorite_fragment.png")
    save(star_compass(), RP, "textures", "items", "star_compass.png")
    save(meteorite_blade(), RP, "textures", "items", "meteorite_blade.png")
    save(meteorite_rock(), RP, "textures", "blocks", "meteorite_rock.png")
    save(molten_meteorite(), RP, "textures", "blocks", "molten_meteorite.png")
    save(meteor_entity(), RP, "textures", "entity", "meteor.png")
    save(radial(32, 1.8), RP, "textures", "particle", "sf_glow.png")
    save(radial(16, 0.6), RP, "textures", "particle", "sf_spark.png")
    save(ring(128), RP, "textures", "particle", "sf_ring.png")
    save(smoke(32), RP, "textures", "particle", "sf_smoke.png")
    icon = pack_icon()
    save(icon, RP, "pack_icon.png")
    save(icon, BP, "pack_icon.png")
    print("textures written")


if __name__ == "__main__":
    main()
