"""Draws every nation flag as vectors, so one source feeds the block-built
flags, the menu icons, the text glyphs and the placeable flag blocks."""
import math
from PIL import Image, ImageDraw

C = dict(
    red=(206, 17, 38), white=(255, 255, 255), black=(20, 21, 25), green=(0, 122, 61),
    blue=(0, 57, 166), navy=(0, 38, 100), gold=(255, 206, 0), eagle=(192, 147, 0),
)
# flag colour -> concrete used when the flag is built out of blocks
BLOCK = {
    'r': ('red_concrete', (142, 33, 33)), 'w': ('white_concrete', (207, 213, 214)),
    'k': ('black_concrete', (8, 10, 15)), 'g': ('green_concrete', (73, 91, 36)),
    'b': ('blue_concrete', (45, 47, 143)), 'y': ('yellow_concrete', (241, 175, 21)),
}
KEY = {'red': 'r', 'white': 'w', 'black': 'k', 'green': 'g', 'blue': 'b', 'navy': 'b', 'gold': 'y', 'eagle': 'y'}

ORDER = ['france', 'germany', 'russia', 'mongolia', 'italy', 'china',
         'turkey', 'japan', 'algeria', 'egypt', 'iraq', 'uae']

TAKBIR = None  # mask of the shaped "Allahu Akbar", see load_takbir

# Fine emblems redrawn by hand for the 48x32 block flags: (x, y, letter, rows)
_STAR7 = ['..#....', '..##..#', '.#####.', '######.', '.#####.', '..##..#', '..#....']
_STAR3 = ['.#.', '###', '.#.']
_STAR9 = ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.##...##.', '.#.....#.']
_AKBAR = ['................##..##', '..............####....', '............####....##', '.......##...######..##',
          '.......##.......##..##', '...###############..##', '...###############..##', '...##.................', '####...##.............']
_ALLAH = ['........##..##..##', '........##..##..##', '........##..##..##', '######..##..##..##', '##..##..##..##..##',
          '##############..##', '##############..##']
_EAGLE = ['......##.....', '.....###.....', '##....#....##', '###.#####.###', '#############', '###.##.##.###',
          '##..#####..##', '.....###.....', '...#######...']
STAMPS = {
    'turkey': [(24, 13, 'w', _STAR7)],
    'algeria': [(24, 13, 'r', _STAR7)],
    'china': [(4, 4, 'y', _STAR9), (15, 2, 'y', _STAR3), (18, 5, 'y', _STAR3), (18, 9, 'y', _STAR3), (15, 12, 'y', _STAR3)],
    'egypt': [(18, 12, 'y', _EAGLE)],
    'iraq': [(2, 12, 'g', _AKBAR), (27, 12, 'g', _ALLAH)],
}


class Pen:
    """Unit space: x 0..3, y 0..2 (3:2 flag)."""

    def __init__(self, scale):
        self.s = scale
        self.im = Image.new('RGB', (3 * scale, 2 * scale), C['white'])
        self.d = ImageDraw.Draw(self.im)

    def rect(self, x0, y0, x1, y1, c):
        s = self.s
        self.d.rectangle([round(x0 * s), round(y0 * s), round(x1 * s) - 1, round(y1 * s) - 1], fill=C[c])

    def circ(self, x, y, r, c):
        s = self.s
        self.d.ellipse([(x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s], fill=C[c])

    def poly(self, pts, c):
        self.d.polygon([(x * self.s, y * self.s) for x, y in pts], fill=C[c])

    def star(self, x, y, r, c, rot=-90.0):
        pts = []
        for i in range(10):
            a = math.radians(rot + i * 36)
            q = r if i % 2 == 0 else r * 0.382
            pts.append((x + q * math.cos(a), y + q * math.sin(a)))
        self.poly(pts, c)

    def hbands(self, *cs):
        for i, c in enumerate(cs):
            self.rect(0, 2 * i / len(cs), 3, 2 * (i + 1) / len(cs), c)

    def vbands(self, *cs):
        for i, c in enumerate(cs):
            self.rect(3 * i / len(cs), 0, 3 * (i + 1) / len(cs), 2, c)


def france(p): p.vbands('navy', 'white', 'red')
def germany(p): p.hbands('black', 'red', 'gold')
def russia(p): p.hbands('white', 'blue', 'red')
def italy(p): p.vbands('green', 'white', 'red')


def japan(p):
    p.rect(0, 0, 3, 2, 'white')
    p.circ(1.5, 1, 0.6, 'red')


def uae(p):
    p.hbands('green', 'white', 'black')
    p.rect(0, 0, 0.75, 2, 'red')


def turkey(p):
    p.rect(0, 0, 3, 2, 'red')
    p.circ(1.0, 1, 0.5, 'white')
    p.circ(1.125, 1, 0.4, 'red')
    p.star(1.66, 1, 0.26, 'white', rot=180)


def algeria(p):
    p.vbands('green', 'white')
    p.circ(1.5, 1, 0.5, 'red')
    d = ImageDraw.Draw(p.im)
    s = p.s
    # carve the crescent, keeping the green/white split behind it
    cx, r = 1.64, 0.4
    mask = Image.new('L', p.im.size, 0)
    ImageDraw.Draw(mask).ellipse([(cx - r) * s, (1 - r) * s, (cx + r) * s, (1 + r) * s], fill=255)
    bg = Image.new('RGB', p.im.size, C['white'])
    ImageDraw.Draw(bg).rectangle([0, 0, round(1.5 * s) - 1, 2 * s], fill=C['green'])
    p.im.paste(bg, (0, 0), mask)
    p.star(1.72, 1, 0.26, 'red', rot=180)


def china(p):
    p.rect(0, 0, 3, 2, 'red')
    p.star(0.5, 0.5, 0.33, 'gold')
    for x, y in [(1.0, 0.2), (1.2, 0.4), (1.2, 0.7), (1.0, 0.9)]:
        p.star(x, y, 0.115, 'gold', rot=math.degrees(math.atan2(0.5 - y, 0.5 - x)))


def mongolia(p):
    p.vbands('red', 'blue', 'red')
    g = 'gold'
    # Soyombo: flame, sun, crescent, pillars, triangles, bars, twin fish
    p.poly([(0.5, 0.2), (0.57, 0.36), (0.5, 0.44), (0.43, 0.36)], g)
    p.poly([(0.41, 0.28), (0.46, 0.4), (0.41, 0.43)], g)
    p.poly([(0.59, 0.28), (0.54, 0.4), (0.59, 0.43)], g)
    p.circ(0.5, 0.62, 0.17, g)
    p.circ(0.5, 0.52, 0.155, 'red')
    p.circ(0.5, 0.55, 0.1, g)
    p.rect(0.2, 0.86, 0.3, 1.75, g)
    p.rect(0.7, 0.86, 0.8, 1.75, g)
    p.poly([(0.34, 0.86), (0.66, 0.86), (0.5, 0.98)], g)
    p.rect(0.34, 1.02, 0.66, 1.08, g)
    p.circ(0.5, 1.29, 0.155, g)
    p.circ(0.5, 1.215, 0.045, 'red')
    p.circ(0.5, 1.365, 0.045, 'red')
    p.rect(0.34, 1.5, 0.66, 1.56, g)
    p.poly([(0.34, 1.61), (0.66, 1.61), (0.5, 1.75)], g)


def egypt(p):
    p.hbands('red', 'white', 'black')
    e = 'eagle'
    p.circ(1.5, 0.78, 0.055, e)
    p.poly([(1.44, 0.77), (1.39, 0.81), (1.46, 0.81)], e)
    p.poly([(1.42, 0.82), (1.58, 0.82), (1.6, 1.12), (1.5, 1.22), (1.4, 1.12)], e)
    p.poly([(1.42, 0.86), (1.24, 0.76), (1.22, 1.14), (1.31, 1.2), (1.36, 1.02), (1.42, 1.0)], e)
    p.poly([(1.58, 0.86), (1.76, 0.76), (1.78, 1.14), (1.69, 1.2), (1.64, 1.02), (1.58, 1.0)], e)
    p.rect(1.34, 1.24, 1.66, 1.3, e)
    p.poly([(1.46, 0.9), (1.54, 0.9), (1.54, 1.05), (1.5, 1.1), (1.46, 1.05)], 'white')


def iraq(p):
    p.hbands('red', 'white', 'black')
    # shaped text from an outline font (high-res uses only)
    t = TAKBIR
    if t is None:
        return
    s = p.s
    w = round(1.75 * s)
    h = round(w * t.height / t.width)
    if h > 0.56 * s:
        h = round(0.56 * s); w = round(h * t.width / t.height)
    m = t.resize((w, h), Image.LANCZOS)
    p.im.paste(Image.new('RGB', (w, h), C['green']), (round(1.5 * s - w / 2), round(s - h / 2)), m)


FN = {n: globals()[n] for n in ORDER}


def load_takbir(font):
    global TAKBIR
    from PIL import ImageFont
    f = ImageFont.truetype(font, 400)
    im = Image.new('L', (4000, 1200), 0)
    ImageDraw.Draw(im).text((300, 200), 'الله أكبر', font=f, fill=255, direction='rtl', language='ar')
    TAKBIR = im.crop(im.getbbox())


def flag(name, w, h):
    p = Pen(960)
    FN[name](p)
    return p.im.resize((w, h), Image.LANCZOS)


def block_rows(name, w=48, h=32):
    """Majority colour of each cell, as palette letters."""
    global TAKBIR
    big = Pen(960)
    keep, TAKBIR = TAKBIR, None
    if name == 'china':
        big.rect(0, 0, 3, 2, 'red')
    elif name == 'egypt':
        big.hbands('red', 'white', 'black')
    else:
        FN[name](big)
    TAKBIR = keep
    if name in ('turkey', 'algeria'):  # drop the vector star, a stamp replaces it
        c, bg = ('white', 'red') if name == 'turkey' else ('red', 'white')
        big.circ(1.77, 1, 0.265, bg)
    n = 5
    im = big.im.resize((w * n, h * n), Image.NEAREST)
    inv = {C[k]: v for k, v in KEY.items()}
    def near(c):
        return inv[min(inv, key=lambda q: sum((a - b) ** 2 for a, b in zip(q, c)))]
    px = im.load(); rows = []
    for y in range(h):
        r = ''
        for x in range(w):
            cnt = {}
            for j in range(n):
                for i in range(n):
                    k = near(px[x * n + i, y * n + j]); cnt[k] = cnt.get(k, 0) + 1
            r += max(cnt, key=cnt.get)
        rows.append(list(r))
    if name in ('iraq', 'egypt'):  # 10/12/10 gives the emblem a clear margin
        rows = [['r' if y < 10 else 'w' if y < 22 else 'k'] * w for y in range(h)]
    for sx, sy, letter, art in STAMPS.get(name, []):
        for j, line in enumerate(art):
            for i, ch in enumerate(line):
                if ch == '#':
                    rows[sy + j][sx + i] = letter
    return [''.join(r) for r in rows]
