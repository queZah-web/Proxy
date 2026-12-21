"""Pixel-art toolkit for BELOW ZERO.

One master palette of hue-shifted ramps (shadows lean cold, highlights warm),
light always from the top left, and a selective outline: each sprite is
drawn without an outline, and the outline is added afterwards as a darker,
cooler version of the colour it touches, never flat black. Sprites are
written by hand as character grids; textures for blocks are built from a
small kit of panel parts (bevels, rivets, vents, screens, grime).
"""
import random
from PIL import Image

RAMPS = {
    "steel": ["#1b1e26", "#2a2e39", "#3e4350", "#575d6c", "#767d8e", "#9aa1b0", "#c3c8d3", "#eceef3"],
    "rust": ["#2b130c", "#4a2115", "#6f341d", "#965026", "#ba6e35", "#d69256"],
    "brass": ["#2f200b", "#573c11", "#835f19", "#b18723", "#d7b043", "#f2d98a"],
    "copper": ["#30150d", "#582818", "#874024", "#b35d33", "#d6834c", "#efb385"],
    "olive": ["#171b0e", "#272e17", "#3a4423", "#525f32", "#6d7d45", "#93a268"],
    "hazmat": ["#352306", "#684808", "#a2740c", "#d09f13", "#efc72f", "#fbe47d"],
    "orange": ["#3a1306", "#69240a", "#a23d10", "#d86118", "#f48d39", "#ffbd78"],
    "rubber": ["#0d0d11", "#16161b", "#202027", "#2c2c35", "#3c3c48", "#53535f"],
    "glass": ["#0a2027", "#113d4c", "#1b6577", "#2c94a8", "#5ec4d4", "#b2eef5"],
    "red": ["#27070a", "#4c0f15", "#801820", "#b1282d", "#db4c3d", "#f5876b"],
    "green": ["#0a1d0b", "#133713", "#1f591d", "#2f8a29", "#56b73b", "#a1e868"],
    "uran": ["#091c06", "#123f0b", "#206f12", "#36a41d", "#6ed838", "#cbff82"],
    "paper": ["#46403a", "#6a6255", "#928876", "#b9af99", "#dad2bd", "#f6f1e2"],
    "wood": ["#1f1309", "#372212", "#53361d", "#734d29", "#956838", "#bc9056"],
    "leather": ["#1d1009", "#371f11", "#53301a", "#714424", "#915b32"],
    "water": ["#091629", "#112a55", "#1b4686", "#2c6bb9", "#5a9bde", "#a1d1f5"],
    "murk": ["#12160a", "#232a12", "#38411b", "#515d28", "#6e7b39", "#949f5a"],
    "white": ["#37373d", "#585862", "#868692", "#b4b4be", "#d9d9e1", "#ffffff"],
    "screen": ["#031208", "#062712", "#0b4620", "#16853a", "#3dcc67", "#a3ffb5"],
    "blue": ["#0c1331", "#16225a", "#24378a", "#3852ba", "#5c7cdc", "#98b2f5"],
    "meat": ["#290b09", "#4f1712", "#79291b", "#a34129", "#c5633d", "#e59067"],
    "fungus": ["#24150f", "#3f261a", "#5f3a25", "#835233", "#a96f48", "#d29b6e"],
    "purple": ["#1a0d24", "#2e1640", "#4a2463", "#6b3990", "#9058b8", "#bb8ade"],
    "concrete": ["#26262a", "#38383d", "#4e4e54", "#66666c", "#808087", "#9d9da3", "#bdbdc2"],
    "ash": ["#1e1c1b", "#2e2b29", "#403c39", "#55504c", "#6c6762", "#88827c"],
    "dust": ["#4a3f2c", "#665839", "#82724a", "#9c8b5d", "#b6a574", "#d1c294"],
}
OUTLINE_BASE = (18, 14, 28)


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def col(name):
    """'steel3' -> rgb; '#aabbcc' -> rgb."""
    if name.startswith("#"):
        return hex2rgb(name)
    ramp = name.rstrip("0123456789")
    return hex2rgb(RAMPS[ramp][int(name[len(ramp):])])


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def sprite(rows, legend, outline=True, size=16):
    """Build an image from a character grid. '.' and ' ' are transparent."""
    assert len(rows) == size, f"{len(rows)} rows"
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        assert len(row) == size, f"row {y} is {len(row)} wide: {row!r}"
        for x, ch in enumerate(row):
            if ch in ". ":
                continue
            c = legend[ch]
            if isinstance(c, tuple) and len(c) == 2:  # (colour, alpha): glass and the like
                px[x, y] = (*col(c[0]), c[1])
            else:
                px[x, y] = (*col(c), 255) if isinstance(c, str) else (*c, 255)
    return add_outline(img) if outline else img


def add_outline(img):
    """Selective outline: a dark, cool shade of the neighbouring colour."""
    w, h = img.size
    src = img.load()
    out = img.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                continue
            nb = [src[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                  if 0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3]]
            if nb:
                avg = tuple(sum(c[i] for c in nb) // len(nb) for i in range(3))
                dst[x, y] = (*mix(avg, OUTLINE_BASE, 0.78), 255)
    return out


# ------------------------------------------------------------ block kit
class Tex:
    """A 16x16 block texture under construction."""

    def __init__(self, base="steel3", seed=0, size=16):
        self.s = size
        self.img = Image.new("RGBA", (size, size), (*col(base), 255))
        self.px = self.img.load()
        self.r = random.Random(seed)

    def set(self, x, y, c):
        if 0 <= x < self.s and 0 <= y < self.s:
            self.px[x, y] = (*(col(c) if isinstance(c, str) else c), 255)

    def get(self, x, y):
        return self.px[x, y][:3]

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def bevel(self, x0, y0, x1, y1, light, dark, fill=None, inset=False):
        """Raised (or sunk) panel: light top/left edge, dark bottom/right."""
        if fill:
            self.rect(x0, y0, x1, y1, fill)
        a, b = (dark, light) if inset else (light, dark)
        for x in range(x0, x1 + 1):
            self.set(x, y0, a)
            self.set(x, y1, b)
        for y in range(y0, y1 + 1):
            self.set(x0, y, a)
            self.set(x1, y, b)

    def rivet(self, x, y, ramp="steel", hi=6, lo=2):
        self.set(x, y, f"{ramp}{hi}")
        self.set(x + 1, y + 1, f"{ramp}{lo}")

    def grime(self, amount=0.12, dark=0.18, light=0.08):
        """Speckle and vertical streaks: wear, dust and leaks."""
        for y in range(self.s):
            for x in range(self.s):
                r = self.r.random()
                c = self.get(x, y)
                if r < amount * 0.5:
                    self.set(x, y, mix(c, (0, 0, 0), dark))
                elif r < amount:
                    self.set(x, y, mix(c, (255, 240, 220), light))

    def streak(self, x, y0, length, strength=0.25, color=(40, 25, 15)):
        for k in range(length):
            self.set(x, y0 + k, mix(self.get(x, y0 + k), color, strength * (1 - k / length)))

    def noise_fill(self, ramp, idxs, weights=None, seed=None):
        r = random.Random(seed) if seed is not None else self.r
        for y in range(self.s):
            for x in range(self.s):
                self.set(x, y, f"{ramp}{r.choices(idxs, weights)[0]}")

    def save(self, path):
        self.img.save(path)


def scale_preview(images, cols=8, scale=6, bg=(38, 38, 44)):
    w = cols * 16 * scale
    rows = (len(images) + cols - 1) // cols
    sheet = Image.new("RGBA", (w, rows * 16 * scale), (*bg, 255))
    for i, im in enumerate(images):
        big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        sheet.paste(big, ((i % cols) * 16 * scale, (i // cols) * 16 * scale), big)
    return sheet
