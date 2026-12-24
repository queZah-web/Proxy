#!/usr/bin/env python3
"""The bars at the top of the screen, one for each chief of the towers.

  python3 tools/bars.py <folder of three.js>

A bar has four layers: the chief itself (ten frames, drawn from its model by
tools/bossview), the full bar, a cover for the health it lost, and the frame with
its ornaments. ui.py puts them together."""
import json, math, os, random, subprocess, sys, tempfile
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import font as PX
from bosses import BOSSES, RAMP, GLOW, RP
OUT, HERE = f'{RP}/textures/nations/boss', os.path.dirname(os.path.abspath(__file__))
W, H = 400, 104          # texels, two for a unit
X0, X1, Y0, Y1 = 50, 350, 62, 78  # the bar itself
CW, CH, FRAMES = 128, 80, 10
# distance and height of the eye for each portrait
ZOOM = dict(a=(4.6, 2.9), b=(6.4, 2.9), c=(5.6, 2.6), d=(4.8, 2.5), e=(5.4, 2.6), f=(5.2, 3.0), g=(5.4, 3.3), h=(6.4, 3.5), i=(7.0, 3.5), j=(8.2, 3.7), k=(4.4, 3.0), l=(6.4, 2.9), m=(5.6, 2.6), n=(4.8, 2.0), o=(5.2, 2.4), p=(5.0, 2.8), q=(4.8, 3.2), r=(4.8, 1.3), s=(7.0, 3.5), t=(8.2, 3.7))
ink = (14, 10, 18, 255)


def portraits(three):
    with tempfile.TemporaryDirectory() as d:
        shots = [dict(n=f'boss_{c}', t=.35 + i * .155, dist=v[0] * 1.08, cy=v[1] - .13 * v[0], lift=.3, yaw=12) for c, v in ZOOM.items() for i in range(FRAMES)]
        json.dump([dict(out=f'{d}/all.png', cols=FRAMES, w=CW, h=CH, bg=None, list=shots)], open(f'{d}/s.json', 'w'))
        subprocess.run(['node', f'{HERE}/bossview/shot.cjs', three, f'{d}/s.json', '?raw'], check=True); al = Image.open(f'{d}/all.png').convert('RGBA')
    for r, c in enumerate(ZOOM):
        strip = Image.new('RGBA', (CW * FRAMES, CH))
        for i in range(FRAMES):
            im = al.crop((i * CW, r * CH, i * CW + CW, r * CH + CH)); im.putalpha(im.getchannel('A').point(lambda v: 255 if v > 90 else 0))
            strip.paste(outline(im), (i * CW, 0))
        strip.quantize(120, method=Image.Quantize.FASTOCTREE).convert('RGBA').save(f'{OUT}/bust_{c}.png', optimize=True)


def outline(im, colour=ink):
    a = im.getchannel('A'); px = a.load(); out = im.copy(); o = out.load()
    for y in range(im.height):
        for x in range(im.width):
            if not px[x, y] and any(0 <= x + i < im.width and 0 <= y + j < im.height and px[x + i, y + j] for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))): o[x, y] = colour
    return out


# ---------------------------------------------------------------- a small pixel brush
class Art:
    """Everything is drawn on the left half and mirrored."""
    def __init__(a, seed): a.im, a.rnd = Image.new('RGBA', (W, H)), random.Random(seed)

    def layer(a, fn, line=True):
        l = Image.new('RGBA', (W, H)); fn(l.load()); l = outline(l) if line else l; a.im.alpha_composite(l); m = l.transpose(Image.FLIP_LEFT_RIGHT); a.im.alpha_composite(m)

    def tube(a, path, r0, r1, ramp, bands=0, belly=None, line=True):
        """A round thing along a path: horn, snake, feather, root."""
        c = GLOW.get(ramp); pal = RAMP.get(ramp)
        def go(px):
            n = len(path) - 1; best = {}
            q = max(8, math.ceil(max(math.dist(u, v) for u, v in zip(path, path[1:])) * 1.5))
            for i in range(n * q + 1):
                t = i / q; j = min(n - 1, int(t)); f = t - j; x = path[j][0] + (path[j + 1][0] - path[j][0]) * f; y = path[j][1] + (path[j + 1][1] - path[j][1]) * f; r = r0 + (r1 - r0) * t / n
                for X in range(int(x - r - 1), int(x + r + 2)):
                    for Y in range(int(y - r - 1), int(y + r + 2)):
                        d = math.hypot(X - x, Y - y)
                        if d <= r + .2 and 0 <= X < W and 0 <= Y < H: best[X, Y] = (((x - X) + 1.4 * (y - Y)) / max(1, r) / 1.7, d / max(.8, r), t * 8)
            for (X, Y), (s, d, t) in best.items():
                if c: px[X, Y] = (c[1] if d < .5 else c[0]) + (255,)
                else:
                    v = 2.6 + 2.0 * s - (.9 if bands and int(t / bands) % 2 else 0) + (.5 if (X + Y) % 2 else 0) * .5; P = RAMP[belly] if belly and s < -.35 else pal
                    px[X, Y] = P[max(0, min(5, round(v + (1.5 if P is not pal else 0))))] + (255,)
        a.layer(go, line)

    def poly(a, pts, ramp, light=0, line=True):
        c = GLOW.get(ramp); l = Image.new('L', (W, H)); ImageDraw.Draw(l).polygon(pts, fill=255); m = l.load(); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        def go(px):
            for x in range(max(0, int(min(xs)) - 1), min(W, int(max(xs)) + 2)):
                for y in range(max(0, int(min(ys)) - 1), min(H, int(max(ys)) + 2)):
                    if m[x, y]:
                        t = (y - min(ys)) / max(1, max(ys) - min(ys)); u = (x - min(xs)) / max(1, max(xs) - min(xs))
                        px[x, y] = (tuple(round(p + (q - p) * max(0, 1 - abs(u - .5) * 3)) for p, q in zip(*c)) if c else RAMP[ramp][max(0, min(5, round(4.3 - 2.4 * t + light - (1.2 if u > .55 else 0))))]) + (255,)
        a.layer(go, line)

    def feathers(a, x, y, n, ln, a0, a1, ramp, w=3.2, arm=None):
        """A wing seen from the front, spread from a shoulder."""
        for i in range(n):
            t = i / (n - 1); g = math.radians(a0 + (a1 - a0) * t); L = ln * (1 - .5 * abs(t - .35)); bx, by = x - 10 * t, y - 4 * t
            a.tube([(bx, by), (bx + L * .5 * math.cos(g), by - L * .5 * math.sin(g)), (bx + L * math.cos(g + .12), by - L * math.sin(g + .12))], w, w * .55, ramp)
        if arm: a.tube([(x + 6, y + 2), (x - 4, y - 5), (x - 13, y - 5)], 3, 2, arm)

    def gem(a, x, y, r, glow, rim=None):
        if rim: a.poly([(x - r - 3, y), (x, y - r - 3), (x + r + 3, y), (x, y + r + 3)], rim)
        a.poly([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], glow, line=False)

    def eye(a, x, y, r, glow, white='plume'):
        a.tube([(x - r, y), (x + r, y)], r * .8, r * .8, white); a.tube([(x, y), (x + .1, y)], r * .62, r * .62, glow, line=False)
        a.layer(lambda px: [px.__setitem__((int(x) + i, int(y) + j), ink) for i in (0, 1) for j in range(-int(r * .5), int(r * .5) + 1)], False)


def curve(pts, n=10):  # Catmull-Rom through the points
    p = [pts[0], *pts, pts[-1]]; out = []
    for i in range(1, len(p) - 2):
        for k in range(n):
            t = k / n; out.append(tuple(.5 * (2 * p[i][d] + (p[i + 1][d] - p[i - 1][d]) * t + (2 * p[i - 1][d] - 5 * p[i][d] + 4 * p[i + 1][d] - p[i + 2][d]) * t * t + (3 * p[i][d] - p[i - 1][d] - 3 * p[i + 1][d] + p[i + 2][d]) * t ** 3) for d in (0, 1)))
    return out + [pts[-1]]


def spiral(x, y, r, turns, a0=0, sq=1): return [(x + r * (1 - .8 * i / 40) * math.cos(a0 + turns * 6.283 * i / 40), y + sq * r * (1 - .8 * i / 40) * math.sin(a0 + turns * 6.283 * i / 40)) for i in range(41)]


def rails(a, ramp, inner, studs=None):
    """The frame round the bar."""
    for y, h, r, l in ((Y0 - 5, 5, ramp, .6), (Y1, 5, ramp, -.8)):
        a.poly([(X0 - 4, y), (W // 2 + 4, y), (W // 2 + 4, y + h - 1), (X0 - 4, y + h - 1)], r, l)
    a.poly([(X0 - 7, Y0 - 5), (X0 - 1, Y0 - 5), (X0 - 1, Y1 + 4), (X0 - 7, Y1 + 4)], ramp, .3)
    a.layer(lambda px: [px.__setitem__((x, y), RAMP[inner][1 if y < Y0 else 4] + (255,)) for x in range(X0, W // 2) for y in (Y0 - 1, Y1)], False)
    if studs:
        for x in range(X0 + 20, W // 2, 26): a.gem(x, Y1 + 2, 2, studs)
def plate(a, ramp, w=62):  # what the name stands on
    m = W // 2; a.poly([(m - w, Y1 + 3), (m + 4, Y1 + 3), (m + 4, Y1 + 21), (m - w + 8, Y1 + 21), (m - w, Y1 + 13)], ramp, -2.2)


def weave(a, ramp, belly, r=4.2, n=4, amp=11, bands=6, x1=130):
    """A body that winds round the bar: the parts behind it are left out."""
    pts = [(X0 - 4 + (x1 - X0) * i / 160, (Y0 + Y1) / 2 + amp * math.sin(i / 160 * n * math.pi)) for i in range(161)]
    run = []
    for i, p in enumerate(pts):
        going_down = math.cos(i / 160 * n * math.pi) > 0
        if going_down: run.append(p)
        if (not going_down or i == 160) and run:
            if len(run) > 3: a.tube(run[::4] + [run[-1]], r * (1.15 - .4 * i / 160), r * (1.1 - .4 * i / 160), ramp, bands, belly)
            run = []


def ornaments(a, c):
    if c == 'a': a.feathers(44, 66, 6, 40, 100, 200, 'plume', 3.4, 'gold'); a.feathers(48, 80, 4, 26, 165, 235, 'plume', 3); a.gem(44, 70, 7, 'cyan', 'gold'); a.tube([(132, 56), (112, 50), (86, 56)], 2.4, 1.2, 'gold')
    if c == 'b':
        for i in range(7): g = math.radians(80 + i * 30); a.poly([(34 + 12 * math.cos(g - .22), 70 - 12 * math.sin(g - .22)), (34 + 12 * math.cos(g + .22), 70 - 12 * math.sin(g + .22)), (34 + (32 if i % 2 == 0 else 22) * math.cos(g), 70 - (32 if i % 2 == 0 else 22) * math.sin(g))], 'sun', .6)
        a.tube([(34, 70), (34.1, 70)], 13, 13, 'gold'); a.gem(34, 70, 7, 'gold'); a.feathers(118, 60, 5, 26, 120, 178, 'sun', 2.8)
    if c == 'c':
        for x, y, w, h in ((14, 60, 24, 24), (26, 50, 20, 18), (22, 78, 24, 14), (6, 70, 14, 14)): a.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], 'marble')
        for x, y, h, t in ((28, 54, 30, -6), (38, 56, 22, 3), (18, 62, 24, -10), (12, 74, 16, -9)): a.poly([(x - 4, y), (x + 4, y), (x + 3 + t, y - h + 6), (x + t, y - h), (x - 3 + t, y - h + 6)], 'cyan')
        for x in (80, 112): a.poly([(x, 58), (x + 6, 58), (x + 4, 48), (x + 2, 48)], 'cyan')
    if c == 'd':
        for i in range(9): g = math.radians(70 + i * 27); a.tube(curve([(40 + 9 * math.cos(g), 70 - 9 * math.sin(g)), (40 + 20 * math.cos(g + .2), 70 - 20 * math.sin(g + .2)), (40 + 30 * math.cos(g + .55), 70 - 30 * math.sin(g + .55))], 4), 4, 1, 'sun' if i % 2 else 'gold')
        a.tube([(40, 70), (40.1, 70)], 11, 11, 'fawn'); a.gem(40, 70, 5, 'gold', 'gold')
        for x in (78, 100, 122): a.tube(curve([(x, 58), (x - 6, 52), (x - 14, 53)], 5), 2.8, .8, 'gold'); a.tube(curve([(x, 82), (x - 6, 88), (x - 14, 87)], 5), 2.6, .8, 'gold')
    if c == 'e':
        for r, w in ((26, 2.4), (17, 2)): a.tube([(32 + r * math.cos(k / 24 * 6.283) * (1 if r > 20 else .5), 70 + r * math.sin(k / 24 * 6.283) * (.62 if r > 20 else 1.4)) for k in range(25)], w, w, 'gold')
        a.eye(32, 70, 8, 'cyan'); [a.eye(x, y, 3.4, 'cyan') for x, y in ((8, 62), (56, 60), (32, 47), (20, 86), (84, 57), (112, 57), (98, 83), (126, 83))]
    if c == 'f':
        weave(a, 'sky', 'plume', 6, 5, 13, 5, 142); a.tube(curve([(48, 70), (26, 84), (10, 72), (20, 56), (32, 62)]), 6, 1.6, 'sky', 5, 'plume')
        for x, y in ((24, 78), (11, 73), (15, 60)): a.poly([(x - 3, y), (x + 3, y), (x - 5, y - 9)], 'gold')
        a.feathers(56, 56, 5, 24, 95, 165, 'plume', 2.6, 'gold')
    if c == 'g':
        a.feathers(46, 62, 5, 34, 105, 175, 'plume', 3.2, 'gold'); a.tube([(20, 58), (34, 54), (52, 58)], 2, 2, 'gold')
        for x in (18, 36): a.tube([(x, 58), (x - 5, 78)], .6, .6, 'gold'); a.tube([(x, 58), (x + 5, 78)], .6, .6, 'gold'); a.poly([(x - 8, 78), (x + 8, 78), (x + 4, 84), (x - 4, 84)], 'gold'); a.gem(x, 75, 4, 'cyan' if x == 18 else 'gold')
        a.poly([(66, 57), (124, 54), (124, 51), (66, 52), (60, 54)], 'marble'); a.poly([(120, 46), (124, 46), (124, 59), (120, 59)], 'gold')
    if c == 'h':
        for p in (((52, 62), (36, 52), (22, 50), (8, 38)), ((38, 53), (32, 40), (36, 26)), ((24, 50), (18, 38), (20, 26)), ((50, 80), (34, 88), (16, 82), (6, 88)), ((32, 87), (24, 96), (14, 97)), ((130, 57), (108, 50), (84, 52), (66, 44)), ((106, 50), (98, 40), (88, 38))): a.tube(curve(list(p)), 2.8, 1, 'gold')
        for x, y in ((8, 38), (36, 26), (20, 26), (6, 88), (14, 97), (66, 44), (88, 38), (28, 46), (40, 90)): a.poly([(x - 4, y), (x, y - 6), (x + 4, y), (x, y + 5)], 'gold', line=False); a.poly([(x - 2, y), (x, y - 3), (x + 2, y), (x, y + 2)], 'white', line=False)
        for x, y in ((46, 58), (16, 50), (96, 56), (120, 54), (26, 85)): a.poly([(x - 5, y), (x, y - 4), (x + 5, y), (x, y + 3)], 'leaf')
    if c == 'i': a.feathers(48, 58, 7, 48, 85, 170, 'plume', 3.6, 'gold'); a.feathers(48, 78, 6, 40, 160, 250, 'plume', 3.4, 'gold'); a.tube([(40 + 11 * math.cos(k / 20 * 6.283), 69 + 11 * math.sin(k / 20 * 6.283)) for k in range(21)], 2, 2, 'gold'); a.gem(40, 69, 6, 'cyan')
    if c == 'j':
        a.feathers(48, 56, 8, 52, 78, 168, 'plume', 3.8, 'gold'); a.feathers(46, 78, 6, 42, 160, 246, 'plume', 3.6, 'gold')
        for x, h in ((66, 10), (78, 14), (90, 18), (102, 14), (114, 10)): a.poly([(x - 5, 57), (x + 5, 57), (x, 57 - h)], 'gold', .5)
        a.gem(90, 50, 3, 'cyan'); a.gem(42, 68, 8, 'white', 'gold')
    if c == 'k':
        a.tube([(44, 98), (30, 30)], 1.8, 1.8, 'ash'); a.poly([(30, 30), (38, 22), (62, 24), (76, 40), (58, 33), (34, 38)], 'steel', .6); a.tube(curve([(74, 39), (58, 32), (36, 37)]), 1, 1, 'red', line=False)
        for x in (84, 100, 116): a.poly([(x - 5, 58), (x + 5, 58), (x - 3, 44)], 'steel'); a.poly([(x - 4, 82), (x + 4, 82), (x - 2, 92)], 'steel')
        a.gem(42, 70, 7, 'red', 'steel'); a.poly([(36, 60), (8, 66), (36, 72)], 'steel'); a.poly([(36, 72), (14, 80), (36, 82)], 'blood')
    if c == 'l':
        a.feathers(48, 60, 7, 46, 90, 185, 'crow', 3.4, 'bone'); a.feathers(48, 80, 5, 32, 175, 245, 'crow', 3.2)
        for x in (76, 100, 124): a.tube([(x - 8, 56), (x + 8, 56)], 1.6, 1.6, 'bone'); [a.tube([(x + d, 55 + e), (x + d + .1, 55 + e)], 2, 2, 'bone') for d in (-9, 9) for e in (-1, 2)]
        a.gem(42, 70, 6, 'red', 'bone')
    if c == 'm':
        for x, y, w, h in ((12, 58, 28, 28), (26, 48, 20, 18), (24, 80, 22, 13)): a.poly([(x, y), (x + w, y + 3), (x + w, y + h), (x + 4, y + h)], 'obsid', 1)
        for x, y, h, t in ((30, 54, 36, -5), (40, 54, 24, 4), (18, 62, 28, -11), (10, 76, 16, -7), (70, 59, 14, -4), (78, 59, 20, 2), (112, 59, 12, -3), (118, 59, 17, 3)): a.poly([(x - 4, y), (x + 4, y), (x + 3 + t, y - h + 7), (x + t, y - h), (x - 3 + t, y - h + 7)], 'violet')
        a.gem(27, 72, 6, 'violet', 'obsid')
    if c == 'n':
        for i, (x, y) in enumerate(((44, 60), (34, 64), (22, 62), (12, 70), (24, 78), (38, 80))): a.tube(curve([(x, y + 6), (x - 5, y - 6), (x + 1, y - 14), (x - 4, y - 24 + 3 * (i % 3))]), 6, .8, 'blood'); a.tube(curve([(x, y + 6), (x - 3, y - 4), (x, y - 11)]), 3, .6, 'red', line=False)
        for i, x in enumerate(range(66, 138, 12)): a.tube([(x + 4 * math.cos(k / 10 * 6.283) * (1.3 if i % 2 else .6), 56 + 3 * math.sin(k / 10 * 6.283)) for k in range(11)], 1.2, 1.2, 'steel')
        a.gem(42, 74, 5, 'red', 'steel')
    if c == 'o':
        for p in (((48, 62), (30, 50), (12, 54), (10, 40), (22, 38)), ((46, 70), (26, 68), (8, 72), (4, 62)), ((48, 80), (30, 92), (12, 88), (14, 98)), ((134, 60), (112, 50), (92, 54), (84, 44), (94, 40)), ((80, 84), (68, 92), (56, 90))): a.tube(curve(list(p)), 5, 1.3, 'void', 4)
        for x, y in ((30, 53), (26, 68), (30, 90), (108, 52)): a.eye(x, y, 4, 'red')
        a.eye(46, 70, 8, 'red')
    if c == 'p':
        weave(a, 'rot', 'bone', 6, 5, 13, 4, 142); a.tube(curve([(48, 70), (30, 88), (8, 80), (12, 60), (30, 58), (30, 72)]), 6.4, 1.6, 'rot', 4, 'bone')
        for x, y in ((10, 78), (13, 62), (28, 58)): a.poly([(x - 3, y), (x + 3, y), (x - 5, y - 9)], 'void', 1)
        a.gem(54, 58, 4, 'violet')
    if c == 'q':
        a.tube(spiral(30, 66, 24, 1.6, .3), 5, 1.4, 'void'); a.tube(curve([(48, 80), (30, 94), (10, 90)]), 4, 1, 'void'); a.tube(curve([(130, 58), (108, 48), (88, 54), (74, 44)]), 3.4, 1, 'void')
        for x, y, r in ((30, 64, 8), (92, 50, 5)):
            a.tube(curve([(x, y - r), (x - 4, y - r - 7), (x + 1, y - r - 13)]), r * .6, .8, 'green'); a.tube([(x, y), (x + .1, y)], r, r, 'bone'); a.poly([(x - r * .5, y + r * .6), (x + r * .5, y + r * .6), (x + r * .5, y + r * 1.3), (x - r * .5, y + r * 1.3)], 'bone')
            for s in (-1, 1): a.tube([(x + s * r * .45, y), (x + s * r * .45 + .1, y)], r * .3, r * .3, 'green', line=False)
    if c == 'r':
        for i in range(6): g = math.radians(100 + i * 30); a.tube([(46, 70), (46 + 42 * math.cos(g), 70 - 38 * math.sin(g))], .5, .5, 'bone', line=False)
        for r in (14, 25, 36): a.tube([(46 + r * math.cos(math.radians(100 + i * 30)), 70 - r * .9 * math.sin(math.radians(100 + i * 30))) for i in range(6)], .5, .5, 'bone', line=False)
        for p in (((48, 62), (30, 40), (14, 60)), ((48, 66), (24, 54), (6, 78)), ((48, 80), (30, 78), (16, 98)), ((132, 58), (116, 40), (100, 56)), ((124, 58), (104, 44), (86, 57))): a.tube([(p[0][0], p[0][1]), p[1], p[2]], 3, .9, 'soot')
        a.gem(46, 70, 7, 'violet', 'soot')
    if c == 's':
        a.feathers(48, 57, 8, 52, 80, 172, 'crow', 3.8, 'soot'); a.feathers(48, 78, 6, 42, 165, 250, 'crow', 3.6, 'soot')
        for x, y in ((26, 38), (16, 58), (28, 86), (76, 57), (106, 57), (92, 83), (120, 83)): a.eye(x, y, 4 if x < 50 else 3, 'white', 'soot')
        a.tube([(42 + 13 * math.cos(k / 20 * 6.283), 69 + 13 * math.sin(k / 20 * 6.283)) for k in range(16)], 1, 1, 'white', line=False); a.eye(42, 69, 7, 'white', 'plume')
    if c == 't':
        a.feathers(48, 56, 8, 54, 78, 170, 'crow', 3.8, 'blood'); a.feathers(46, 80, 5, 40, 178, 250, 'crow', 3.6, 'blood'); a.tube(curve([(60, 58), (54, 42), (66, 28), (82, 24)]), 5, 1, 'bone', 5); a.tube(curve([(128, 58), (118, 46), (100, 46), (90, 38)]), 3.6, 1, 'bone', 5)
        a.tube([(42, 66), (42.1, 66)], 10, 10, 'bone'); a.poly([(36, 74), (48, 74), (47, 82), (37, 82)], 'bone'); [a.tube([(42 + s * 4.4, 66), (42.1 + s * 4.4, 66)], 2.8, 2.8, 'red', line=True) for s in (-1, 1)]
        for x in (70, 90, 110, 130): a.poly([(x - 4, 82), (x + 4, 82), (x, 92)], 'blood', 1)


# frame, inner line, studs, the bar's colours from top to bottom
LOOK = dict(a=('gold', 'marble', 'cyan', ('e2fbff', '43a7cc', '1e4f78')), b=('gold', 'sun', None, ('fff3b8', 'f2ad3c', 'b85a10')), c=('marble', 'gold', 'cyan', ('eaffff', '6fcbe4', '2c7ba6')), d=('fawn', 'gold', None, ('fff0b0', 'e8a030', '9a5010')), e=('gold', 'plume', 'cyan', ('ffffff', 'f2ca58', 'b67c22')),
            f=('gold', 'sky', None, ('d8fbff', '4cb8dc', '1a5a90')), g=('marble', 'gold', 'gold', ('ffffff', 'ffd870', 'c08020')), h=('gold', 'leaf', 'gold', ('f6ffd0', 'a8cc50', '56792a')), i=('gold', 'plume', 'cyan', ('ffffff', '9be8f8', '3a90b8')), j=('gold', 'plume', 'white', ('ffffff', 'ffe070', 'd08a18')),
            k=('steel', 'blood', 'red', ('ff9a80', 'c02820', '58080c')), l=('ash', 'bone', None, ('d8d0f0', '6a60a0', '2a2450')), m=('obsid', 'void', 'violet', ('f8d0ff', 'b050f0', '4a1890')), n=('steel', 'blood', 'red', ('ffe080', 'f06020', '881808')), o=('soot', 'void', 'red', ('ffb0a0', 'c0204c', '4c0838')),
            p=('rot', 'bone', 'green', ('d8ffd0', '48c070', '12583c')), q=('ash', 'void', 'green', ('d8ffe8', '50e090', '107048')), r=('soot', 'void', 'violet', ('f0c0ff', '9040d0', '38106c')), s=('soot', 'ash', 'white', ('ffffff', 'a8a8c0', '484860')), t=('blood', 'soot', 'red', ('ffb090', 'e02c1c', '60060a')))


def bar(c, name):
    frame, inner, studs, cols = LOOK[c]; a = Art(c); cols = [tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) for v in cols]
    plate(a, inner if c in 'cdg' and False else 'steel' if c < 'k' else 'soot'); rails(a, frame, inner, studs)
    for y in range(H):  # no seam where the halves meet
        for x in range(W // 2 - 6, W // 2 + 6): a.im.putpixel((x, y), a.im.getpixel((W // 2 - 8, y)))
    ornaments(a, c)
    full = Image.new('RGBA', (X1 - X0, Y1 - Y0)); r = random.Random(c)
    for x in range(full.width):
        for y in range(full.height):
            t = y / (full.height - 1); p, q, u = (cols[0], cols[1], t / .35) if t < .35 else (cols[1], cols[2], (t - .35) / .65); wave = .12 * math.sin(x / 9 + math.sin(y / 3) * 1.5) + (r.random() - .5) * .08
            k = 1 + wave - (.35 if x % 30 == 0 else 0); full.putpixel((x, y), tuple(max(0, min(255, round((m + (n - m) * u) * k))) for m, n in zip(p, q)) + (255,))
    for x in range(full.width): full.putpixel((x, 2), tuple(min(255, v + 70) for v in full.getpixel((x, 2))[:3]) + (255,))
    im = a.im; txt = RAMP['gold'][5] if c < 'k' else (255, 150, 130) if c in 'knt' else (214, 180, 255) if c in 'moqr' else (190, 255, 210) if c == 'p' else (230, 230, 245)
    for off, col in ((2, (12, 8, 14)), (0, txt)): t = PX.render(name, 1.5, col); im.alpha_composite(t, ((W - t.width) // 2 + off, Y1 + 12 - t.height // 2 + off))
    for off, col in ((2, (12, 8, 14)), (0, (255, 255, 255))): t = PX.render('%', 1.6, col); im.alpha_composite(t, (W // 2 + 12 + off, (Y0 + Y1) // 2 - t.height // 2 + off))
    im.save(f'{OUT}/bar_{c}.png', optimize=True); full.save(f'{OUT}/full_{c}.png', optimize=True)


def main():
    if len(sys.argv) > 1: portraits(sys.argv[1])
    for k, v in BOSSES.items(): bar(k[-1], v[2])
    im = Image.new('RGBA', (8, Y1 - Y0))
    for y in range(im.height):
        for x in range(8): im.putpixel((x, y), (10, 8, 14, 255) if y < 3 else (26, 21, 32, 255) if y > im.height - 3 else (18, 14, 23, 255))
    im.save(f'{OUT}/lost.png')


if __name__ == '__main__': main()
