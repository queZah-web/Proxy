#!/usr/bin/env python3
"""The three flying ships: models, movement, entity files, items and recipes.

  python3 tools/ships.py            # then tools/build.py

Drawn from small boxes like the chiefs (tools/bosses.py). 16 units are one block and
the bow looks to -z. Seats, guns and sizes are written to scripts/shipspec.js, so
the script and the model can never disagree. The item pictures (textures/nations/items)
are photographs of these models."""
import json, math, os, re, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import bosses as B
from bosses import Model, RAMP, GLOW, hexs, put
import flags as F
ROOT, BP, RP = B.ROOT, B.BP, B.RP
FMT = '1.26.50'
RAMP.update(oak=hexs('4f3a1f 6b4f2b 86663a a07d4a b8945c cfae76'), dark=hexs('2a1a0e 3a2514 4c321c 5f4026 745032 8b6442'), red=hexs('5a1210 7c1c18 a02a22 bf3a2c d65442 ea7a62'),
            cream=hexs('a8966f c0ae86 d6c69e e6d9b6 f2e8cc fcf6e4'), blue=hexs('16345c 1f4a7e 2a62a0 3a7dc0 5a9cd8 8cc0ec'), white=hexs('a9b6c4 c0cbd6 d4dde5 e6ecf1 f3f6f9 ffffff'),
            navy=hexs('0e1430 161f46 1f2c5e 2a3b78 3b5096 5872b8'), copper=hexs('5c2c18 7e4024 a25a34 c4744a dc9468 f0b88e'), iron=hexs('1e2126 2c3037 3c424b 515862 6c7580 929ca8'))
IDLE = 'variable.run'
K = 1.4  # drawn small, shown this much larger: people walk about on deck
u = lambda v: round(v * K / 16, 3)  # model units to blocks


class Ship(Model):
    where = RP

    def save(m, look=(20, 14, 4)):
        W, order = 256, sorted(range(len(m.faces)), key=lambda i: (-m.faces[i].height, -m.faces[i].width))
        while True:
            x = y = row = 0; at = {}
            for i in order:
                w, h = m.faces[i].size
                if x + w > W: x, y, row = 0, y + row, 0
                at[i] = (x, y); x += w; row = max(row, h)
            if y + row <= W and all(f.width <= W for f in m.faces): break
            W *= 2
        im = Image.new('RGBA', (W, W)); [im.paste(m.faces[i], p) for i, p in at.items()]
        os.makedirs(f'{m.where}/textures/nations/ship', exist_ok=True); im.save(f'{m.where}/textures/nations/ship/{m.name}.png', optimize=True)
        bones, flag = [], []
        for b in m.bones.values():
            c = [{**q, 'uv': q['uv'] if b['name'].startswith('flag') else {s: {'uv': list(at[i]), 'uv_size': list(m.faces[i].size)} for s, i in q['uv'].items()}} for q in b['cubes']]
            o = {k: v for k, v in {**b, 'cubes': c}.items() if v and v != [0, 0, 0] or k == 'pivot'}
            if b['name'].startswith('flag'): flag.append(o)
            else:
                bones.append(o)
                if b['name'] == 'root': flag.append({k: v for k, v in o.items() if k != 'cubes'})
        head = lambda n, w, h: {'description': {'identifier': f'geometry.nations_{n}', 'texture_width': w, 'texture_height': h, 'visible_bounds_width': look[0], 'visible_bounds_height': look[1], 'visible_bounds_offset': [0, look[2], 0]}}
        put(f'{m.where}/models/entity/{m.name}.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [{**head(m.name, W, W), 'bones': bones}] + ([{**head(f'{m.name}_flag', *FLAG), 'bones': flag}] if len(flag) > 1 else [])})
        return W


FLAG = (128, 128)  # the flag block's picture: the cloth is its first 96 x 60


def sizes(L, step, front, back):
    """Slices of a hull from bow to stern: (z, depth, half width as a share)."""
    n = L // step; out = []
    for i in range(n):
        t = (i + .5) / n; w = 1.0
        if t < front: w = math.sin((t / front) * math.pi / 2) ** .8
        elif t > 1 - back: w = 1 - .32 * ((t - 1 + back) / back) ** 1.6
        out.append((-L / 2 + i * step, step, w))
    return out


def hull(m, L, W, deck, wood, trim, step=8, front=.42, back=.3, side=9, deep=14, sheer=6, band=None):
    """A wooden hull; the bow rises a little. Returns half the width at a place along it."""
    parts = sizes(L, step, front, back)
    for i, (z, d, w) in enumerate(parts):
        hw = max(3, round(W / 2 * w)); t = (i + .5) / len(parts)
        up = round(sheer * max(0, 1 - t / .35) ** 1.5 + sheer * .6 * max(0, (t - .75) / .25) ** 1.3)
        m.box('root', (-hw, deck - 2, z), (hw * 2, 2, d), wood, 'plank')
        near = [max(3, round(W / 2 * parts[j][2])) for j in (i - 1, i + 1) if 0 <= j < len(parts)]; tk = 2 + max(0, hw - min(near))  # no gap to the narrower neighbour
        for sg in (-1, 1):
            x = hw - tk if sg > 0 else -hw
            m.box('root', (x, deck - 6, z), (tk, side + 6 + up, d), wood, 'plank')
            m.box('root', (x - (.5 if sg < 0 else 0), deck + side + up, z), (tk + .5, 1.5, d), trim, 'metal')
            if band: m.box('root', (hw - .2 if sg > 0 else -hw - .8, deck + side + up - 5, z), (1, 2, d), band, 'metal')
        a, b = max(2, round(hw * .82)), max(1, round(hw * .5))
        m.box('root', (-a, deck - 6 - deep * .45, z), (a * 2, deep * .45, d), wood, 'plank')
        m.box('root', (-b, deck - 6 - deep, z), (b * 2, deep * .55, d), wood, 'plank')
    z0, z1 = parts[0][0], parts[-1][0] + step
    m.box('root', (-1.5, deck - 8 - deep, z0 + step), (3, 3, L - step * 1.5), trim, 'metal')  # keel
    hw = max(3, round(W / 2 * parts[-1][2])); m.box('root', (-hw, deck - 6, z1 - .1), (hw * 2, side + 6 + round(sheer * .6), 2), wood, 'plank')
    b0 = max(3, round(W / 2 * parts[0][2])); m.box('root', (-b0, deck - 6, z0 - 1.9), (b0 * 2, side + 6 + sheer, 2), wood, 'plank'); m.box('root', (-1.5, deck - 6, z0 - 4), (3, side + 12 + sheer, 3), trim, 'metal')
    DECK.update(floor=u(deck), hull=[[u(-(z + d_)), u(-z), u(max(3, W / 2 * w))] for z, d_, w in parts], tops=[])
    return lambda z: max(3, round(W / 2 * next((w for a, d, w in parts if a <= z < a + d), parts[-1][2])))


def balloon(m, y, L, R, colours, step=8, tips='gold', z=0, x=0, name='bag'):
    """An airship's bag, rounded by three boxes to a slice so that long stripes appear."""
    m.bone(name, 'root', (x, y, z)); n = L // step
    for i in range(n):
        t = (i + .5) / n * 2 - 1; r = R * (1 - abs(t) ** 2.4) ** .55; a, zz = [max(1, round(r * k)) for k in (1, .8, .5)], z - L / 2 + i * step
        m.box(name, (x - a[0], y - a[2], zz), (a[0] * 2, a[2] * 2, step), colours[0], 'cloth')
        m.box(name, (x - a[2], y - a[0], zz + .1), (a[2] * 2, a[0] * 2, step - .2), colours[1 % len(colours)], 'cloth')
        m.box(name, (x - a[1], y - a[1], zz + .2), (a[1] * 2, a[1] * 2, step - .4), colours[2 % len(colours)], 'cloth')
    for s in (-1, 1): m.box(name, (x - 3, y - 3, z + s * L / 2 - (3 if s < 0 else 0)), (6, 6, 3), tips, 'metal'); m.box(name, (x - 1.5, y - 1.5, z + s * (L / 2 + 3) - (3 if s < 0 else 0)), (3, 3, 3), tips, 'metal')
    for k in (-.66, 0, .66):  # hoops
        r = max(1, round(R * (1 - abs(k) ** 2.6) ** .5)) + .7; q = r * .5 + .6; p = r * .8 + .6
        for (o, s) in (((-r, -q), (r * 2, q * 2)), ((-q, -r), (q * 2, r * 2)), ((-p, -p), (p * 2, p * 2))): m.box(name, (x + o[0], y + o[1], z + k * L / 2 - 1), (*s, 2), tips, 'metal')
    m.move(name, (0, 0, '0.8 * S(T * 40)'))


def fins(m, y, z, ramp, trim, size=16, name='bag'):
    for (o, s) in (((-1, y, z), (2, size, size)), ((-size - 6, y - 1, z), (size, 2, size)), ((6, y - 1, z), (size, 2, size))): m.box(name, o, s, ramp, 'cloth')
    m.box(name, (-1.5, y + size, z + 2), (3, 2, size), trim, 'metal')


def ropes(m, pts, y0, y1, thick=1):
    for x, z in pts: m.box('root', (x - thick / 2, y0, z - thick / 2), (thick, y1 - y0, thick), 'dark')


def screw(m, name, at, r, blades=4, trim='gold', back=True, pod=None):
    x, y, z = at
    if pod: m.box('root', (x - 4, y - 4, z - 12), (8, 8, 12), pod, 'metal'); m.box('root', (x - 3, y - 3, z - 14), (6, 6, 2), 'fire' if 'fire' in RAMP else 'gold', 'metal')
    m.bone(name, 'root', (x, y, z + 1.5)); m.box(name, (x - 2, y - 2, z), (4, 4, 4), trim, 'metal')
    for i in range(blades): m.box(name, (x - 1.75, y + 1, z + 1), (3.5, r, 1), 'oak', 'plank', rot=(0, 0, 360 / blades * i), pivot=(x, y, z + 1.5))
    m.move(name, (0, 0, IDLE))


GUNS, DECK = [], {}
def chest(m, x, z, deck):
    """The ammunition chest."""
    m.box('root', (x - 5, deck, z - 4), (10, 6, 8), 'oak', 'plank'); m.box('root', (x - 5.3, deck + 6, z - 4.3), (10.6, 3, 8.6), 'dark', 'plank'); m.box('root', (x - 1, deck + 4, z - 5), (2, 3, 1), 'gold', 'metal')
    for s in (-1, 1): m.box('root', (x + s * 3.5 - .6, deck, z - 4.6), (1.2, 9.4, 9.2), 'iron', 'metal')
    DECK['chest'] = [u(x), u(deck), u(-z)]


def gun(m, n, at, yaw=0, k=1.0):
    """A bronze cannon on its carriage, mouth ahead; yaw 90 = to the right (-x)."""
    x, y, z = at; base, tube = f'gun{n}', f'tube{n}'
    m.bone(base, 'root', (x, y, z), (0, yaw, 0)); m.bone(tube, base, (x, y + 7 * k, z))
    b = lambda bone, o, s, r, mode='metal': m.box(bone, (x + o[0] * k, y + o[1] * k, z + o[2] * k), tuple(v * k for v in s), r, mode)
    for s in (-1, 1): b(base, (s * 4 - 1, 1, -5), (2, 6, 11), 'dark', 'plank'); [b(base, (s * 5.5 - 1, 0, q), (2, 4, 4), 'iron') for q in (-5, 2)]
    b(base, (-4, 2, -3), (8, 2, 7), 'dark', 'plank')
    b(tube, (-3.5, 3.5, -4), (7, 7, 11), 'iron'); b(tube, (-3, 4, -15), (6, 6, 11), 'iron'); b(tube, (-3.8, 3.2, -17), (7.6, 7.6, 3), 'gold'); b(tube, (-4, 3, -5), (8, 8, 2), 'gold'); b(tube, (-4, 3, 5), (8, 8, 2), 'gold'); b(tube, (-1.5, 5.5, 7), (3, 3, 3), 'gold')
    m.box(tube, (x - 2 * k, y + 5 * k, z - 17.2 * k), (4 * k, 4 * k, .4), 'soot')
    a = math.radians(yaw); GUNS.append((n, [u(x - 18 * k * math.sin(a)), u(y + 7 * k), u(-z + 18 * k * math.cos(a))], [u(x), u(y), u(-z)]))
    m.keys(tube, pos={0: (0, 0, 0), .05: (0, 0, 7 * k), .5: (0, 0, 2 * k), 1.0: (0, 0, 0)}, rot={0: (0, 0, 0), .05: (-6, 0, 0), .6: (0, 0, 0)})


def lamp(m, x, y, z, glow='gold', hang=False):
    m.box('root', (x - 2, y, z - 2), (4, 5, 4), glow, 'glow'); m.box('root', (x - 2.5, y + 5, z - 2.5), (5, 1.5, 5), 'iron', 'metal'); m.box('root', (x - 2.5, y - 1, z - 2.5), (5, 1, 5), 'iron', 'metal')
    if hang: m.box('root', (x - .5, y + 6, z - .5), (1, 6, 1), 'iron', 'metal')


def bench(m, seats, x, z, deck, wood='dark', cloth='red', wide=12):
    """A seat; the player sits on its cushion."""
    m.box('root', (x - wide / 2, deck, z - 4), (wide, 5, 9), wood, 'plank'); m.box('root', (x - wide / 2 + .5, deck + 5, z - 3.5), (wide - 1, 1.5, 8), cloth, 'cloth'); m.box('root', (x - wide / 2, deck + 4, z + 5), (wide, 9, 2), wood, 'plank')
    seats.append([u(x), round(u(deck + 6.5) - .2, 3), u(-z)])


def helm(m, x, z, deck, r=6):
    DECK['helm'] = [u(x), u(deck), u(-z)]
    m.box('root', (x - 1.5, deck, z - 1), (3, 10, 3), 'dark', 'plank'); m.bone('wheel', 'root', (x, deck + 11, z + 2.5))
    for i in range(4): m.box('wheel', (x - .7, deck + 11 - r, z + 2), (1.4, r * 2, 1.2), 'oak', 'plank', rot=(0, 0, 45 * i), pivot=(x, deck + 11, z + 2.5))
    m.box('wheel', (x - 1.5, deck + 9.5, z + 1.7), (3, 3, 1.8), 'gold', 'metal'); m.move('wheel', (0, 0, '14 * S(T * 35)'))


def flag(m, x, y, z, w=26, h=16, n=5):
    """The nation's flag: a geometry of its own, so that the picture can change."""
    m.box('root', (x - 1, y - 14, z - 1), (2, h + 17, 2), 'gold', 'metal'); W, H = 96, 60; prev = 'root'; s = w / n
    for i in range(n):
        z0 = z + 1 + i * s; b = m.bone(f'flag{i}', prev, (x, y, z0)); prev = b; u = W / n
        f = {'west': {'uv': [i * u, 0], 'uv_size': [u, H]}, 'east': {'uv': [W - (i + 1) * u, H], 'uv_size': [u, H]}}  # both sides can be read
        f.update({k: {'uv': [i * u, 0], 'uv_size': [u, 1]} for k in ('up', 'down', 'north', 'south')})
        m.bones[b]['cubes'].append(dict(origin=[x - .4, y, round(z0, 3)], size=[.8, h, round(s, 3)], uv=f)); m.move(b, (0, f'{5 + i * 2} * S(T * 170 - {i * 50})', 0))


# ---------------------------------------------------------------- the three of them
def small(m, seats):  # a light skiff, one gun at the bow, two screws at the sides
    d = 18; at = hull(m, 80, 38, d, 'oak', 'gold', step=8, front=.5, side=8, deep=9, sheer=5, band='blue')
    helm(m, 0, -10, d); bench(m, seats, 0, 2, d, cloth='blue', wide=13); bench(m, seats, -8.5, 20, d, cloth='blue', wide=12); bench(m, seats, 8.5, 20, d, cloth='blue', wide=12)
    m.box('root', (-7, d, -34), (14, 5, 14), 'dark', 'plank'); gun(m, 1, (0, d + 5, -30), 0, .8)
    y = 96; balloon(m, y, 112, 25, ('blue', 'white', 'blue'), step=8); fins(m, y, 34, 'blue', 'gold', 18)
    ropes(m, [(s * 16, z) for s in (-1, 1) for z in (-14, 10, 30)], d + 8, y - 16); m.box('root', (-17, y - 23, -20), (34, 2, 3), 'dark', 'plank'); m.box('root', (-17, y - 23, 28), (34, 2, 3), 'dark', 'plank')
    for s in (-1, 1): m.box('root', (s * 20 - 4, d + 1, 23), (8, 3, 4), 'dark', 'plank'); screw(m, f'screw{(s + 3) // 2}', (s * 27, d + 3, 34), 11, 3, pod='copper')
    lamp(m, -17, d + 11, -14); lamp(m, 17, d + 11, -14); chest(m, 0, 32, d); flag(m, 0, d + 22, 38, 20, 13, 4)


def medium(m, seats):  # a red raider: guns on both bows, a boiler and a great screw behind
    d = 22; at = hull(m, 120, 52, d, 'dark', 'copper', step=10, front=.45, side=9, deep=12, sheer=8, band='red')
    helm(m, 0, -16, d, 7); bench(m, seats, 0, -3, d, 'oak', wide=14)
    for s in (-1, 1): bench(m, seats, s * 13, 12, d, 'oak'); bench(m, seats, s * 13, 30, d, 'oak')
    for n, s in ((1, -1), (2, 1)): m.box('root', (s * 11 - 6, d, -37), (12, 4, 12), 'oak', 'plank'); gun(m, n, (s * 11, d + 4, -33), s * -10, .9)
    m.box('root', (-7, d, 38), (14, 14, 14), 'copper', 'metal'); m.box('root', (-7.5, d + 4, 37.5), (15, 2, 15), 'iron', 'metal'); m.box('root', (-3.5, d + 4, 37.2), (7, 5, 1), 'gold', 'glow')
    for s in (-1, 1): m.box('root', (s * 4 - 2, d + 14, 43), (4, 12, 4), 'iron', 'metal')
    screw(m, 'screw1', (0, d + 2, 63), 20, 4, 'copper'); m.box('root', (-3, d - 1, 58), (6, 6, 6), 'iron', 'metal')
    y = 124; balloon(m, y, 152, 34, ('red', 'cream', 'red'), step=8); fins(m, y, 50, 'red', 'gold', 24)
    m.box('root', (-14, y - 36, -46), (28, 4, 92), 'dark', 'plank'); ropes(m, [(s * 23, z) for s in (-1, 1) for z in (-22, 4, 30)], d + 9, y - 26, 1.2)
    for s in (-1, 1): lamp(m, s * 24, d + 13, -28, 'gold'); lamp(m, s * 14, y - 50, 0, 'gold', True); m.box('root', (s * 27 - (0 if s > 0 else 14), d - 2, 10), (14, 2, 26), 'red', 'cloth')
    chest(m, 0, 27, d); flag(m, 0, d + 32, 56, 28, 18, 5)


def large(m, seats):  # the nation's flagship: a castle at the stern, two bags, four guns, a golden dragon's head
    d = 28; at = hull(m, 200, 72, d, 'dark', 'gold', step=10, front=.4, back=.25, side=10, deep=16, sheer=12, band='navy')
    # castle at the stern: a cabin with lit windows, the helm on its roof
    m.box('root', (-25, d, 50), (50, 22, 44), 'oak', 'plank'); m.box('root', (-28, d + 22, 47), (56, 3, 50), 'dark', 'plank'); m.box('root', (-6, d, 49), (12, 18, 1.5), 'dark', 'plank')
    for s in (-1, 1):
        for z in (56, 70, 84): m.box('root', (s * 25 - (0 if s > 0 else 1), d + 8, z), (1, 8, 7), 'gold', 'glow')
        m.box('root', (s * 15 - 4, d + 8, 49.2), (8, 8, 1), 'gold', 'glow'); m.box('root', (s * 27 - 1, d + 25, 58), (2, 8, 39), 'gold', 'metal')
        for i in range(10): m.box('root', (s * 27 - 7, d + max(0, i * 2.5 - 3), 1 + i * 5), (14, 2.5 + min(3, i * 2.5), 5), 'oak', 'plank')  # stairs to the castle
        m.box('root', (s * 27 - 7, d, 45), (14, 20, 2), 'dark', 'plank')
    for x in (-14, 0, 14): m.box('root', (x - 5, d + 7, 94.2), (10, 9, 1), 'gold', 'glow')
    m.box('root', (-28, d + 25, 95), (56, 8, 2), 'gold', 'metal'); up = d + 25
    helm(m, 0, 56, up, 8); bench(m, seats, 0, 70, up, 'oak', 'navy', 16)
    for z in (-30, -6, 18):
        for s in (-1, 1): bench(m, seats, s * 10, z, d, 'oak', 'navy')
    for s in (-1, 1): bench(m, seats, s * 17, 82, up, 'oak', 'navy')
    bench(m, seats, 0, -56, d, 'oak', 'navy')
    for n, s, z in ((1, -1, -42), (2, 1, -42), (3, -1, -14), (4, 1, -14)): m.box('root', (s * 26 - 6, d, z - 7), (12, 5, 14), 'oak', 'plank'); gun(m, n, (s * 27, d + 5, z), s * -90, 1.05)
    DECK['tops'] = [[u(-29), u(29), u(-97), u(-49), u(d + 25), u(d + 25)]] + [[u(s * 27 - 9), u(s * 27 + 9), u(-51), u(-1), u(d + 25), u(d)] for s in (-1, 1)]; chest(m, 0, 38, d)
    # dragon at the bow
    m.bone('dragon', 'root', (0, d + 14, -100)); [m.box('dragon', (-5 + i * .4, d + 6 + i * 5, -106 - i * 4), (10 - i * .8, 9, 9), 'gold', 'scale') for i in range(5)]
    m.box('dragon', (-6, d + 30, -138), (12, 10, 16), 'gold', 'scale'); m.box('dragon', (-4.5, d + 30, -150), (9, 6, 13), 'gold', 'scale'); m.box('dragon', (-4, d + 26, -147), (8, 3, 16), 'gold', 'scale')
    for s in (-1, 1): m.box('dragon', (s * 6 - .6, d + 35, -136), (1.2, 3, 4), 'red', 'glow'); m.box('dragon', (s * 4 - 1, d + 38, -128), (2, 3, 14), 'cream', 'metal', rot=(28, s * 10, 0), pivot=(s * 4, d + 39, -128)); m.box('dragon', (s * 3 - 1, d + 35, -149), (2, 2, 2), 'soot')
    m.move('dragon', ('2 * S(T * 50)', '2 * S(T * 31)', 0))
    y = 152
    for s, nm in ((-1, 'bag'), (1, 'bag2')): balloon(m, y, 216, 32, ('navy', 'gold', 'navy'), step=12, x=s * 33, name=nm)
    fins(m, y + 4, 84, 'navy', 'gold', 30, 'root'); m.box('root', (-46, y - 36, -70), (92, 4, 6), 'dark', 'plank'); m.box('root', (-46, y - 36, 64), (92, 4, 6), 'dark', 'plank'); m.box('root', (-4, y - 36, -86), (8, 5, 172), 'dark', 'plank')
    ropes(m, [(s * 33, z) for s in (-1, 1) for z in (-40, 6, 44)] + [(s * 26, z) for s in (-1, 1) for z in (92,)], d + 10, y - 34, 1.5)
    for s in (-1, 1): m.box('root', (s * 34 - 5, d - 2, 74), (10, 4, 6), 'iron', 'metal'); screw(m, f'screw{(s + 3) // 2}', (s * 42, d, 90), 22, 5, 'gold', pod='copper'); lamp(m, s * 30, d + 16, -56); lamp(m, s * 26, up + 9, 48); lamp(m, s * 20, y - 51, -8, 'gold', True)
    flag(m, 0, up + 26, 94, 40, 25, 6)


# size: width and height of the body in blocks; speed: 0.09 is twenty blocks a second; tank in units (one coal = 20)
SHIPS = {
    'small': dict(draw=small, ar='سفينة الصقر', box=(3.4, 3.6), speed=.09, climb=.7, health=300, tank=3000, hold=128, burn=1.0, camera=17, look=(17, 17, 5)),
    'medium': dict(draw=medium, ar='سفينة العاصفة', box=(4.6, 4.2), speed=.072, climb=.65, health=500, tank=4500, hold=256, burn=1.5, camera=24, look=(25, 21, 7)),
    'large': dict(draw=large, ar='سفينة التنين', box=(6.0, 5.0), speed=.063, climb=.6, health=800, tank=7500, hold=512, burn=2.5, camera=34, look=(36, 25, 8)),
}


def server_side(k, s, seats):
    speed = lambda v: {'minecraft:flying_speed': {'value': v}, 'minecraft:movement': {'value': v}}
    free = {  # the game's own way to steer in the air (as the happy ghast): the player's device moves it, no script in between
        'minecraft:physics': {'has_gravity': False}, 'minecraft:body_rotation_always_follows_head': {}, 'minecraft:free_camera_controlled': {'strafe_speed_modifier': 1.0, 'backwards_movement_modifier': 0.5},
        'minecraft:vertical_movement_action': {'vertical_velocity': s['climb']}, 'minecraft:behavior.player_ride_tamed': {'priority': 1}}
    return {'format_version': FMT, 'minecraft:entity': {
        'description': {'identifier': f'nations:ship_{k}', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'misc', 'properties': {'nations:nat': {'type': 'int', 'range': [0, len(F.ORDER)], 'default': 0, 'client_sync': True}, 'nations:ghost': {'type': 'int', 'range': [0, 1], 'default': 0, 'client_sync': True}}},  # ghost: hidden from the one who aims (an override for that player only)
        'component_groups': {'nations:fuelled': speed(s['speed']), 'nations:dry': speed(.012), 'nations:free': free, 'nations:held': {**speed(0), 'minecraft:physics': {'has_gravity': False, 'has_collision': False}}},
        'components': {
            'minecraft:type_family': {'family': ['nations_ship', 'inanimate']}, 'minecraft:collision_box': {'width': s['box'][0], 'height': s['box'][1]}, 'minecraft:health': {'value': 1000, 'max': 1000},
            'minecraft:can_fly': {}, 'minecraft:jump.static': {}, 'minecraft:movement.basic': {}, 'minecraft:navigation.float': {'can_path_over_water': True}, 'minecraft:is_tamed': {},
            'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:persistent': {}, 'minecraft:fire_immune': {}, 'minecraft:conditional_bandwidth_optimization': {},
            'minecraft:rideable': {'seat_count': len(seats), 'family_types': ['player'], 'interact_text': 'action.interact.nations_ship', 'dismount_mode': 'on_top_center', 'on_rider_enter_event': 'nations:board', 'on_rider_exit_event': 'nations:leave',
                'seats': [{'min_rider_count': i, 'max_rider_count': len(seats), 'position': p, 'third_person_camera_radius': float(s['camera']), 'camera_relax_distance_smoothing': 6.0} for i, p in enumerate(seats)]}},
        'events': {'minecraft:entity_spawned': {'add': {'component_groups': ['nations:free']}}, 'nations:board': {}, 'nations:leave': {},
            'nations:hold': {'remove': {'component_groups': ['nations:free', 'nations:fuelled', 'nations:dry']}, 'add': {'component_groups': ['nations:held']}}, 'nations:free': {'remove': {'component_groups': ['nations:held']}, 'add': {'component_groups': ['nations:free']}},
            'nations:fuel': {'remove': {'component_groups': ['nations:dry']}, 'add': {'component_groups': ['nations:fuelled']}}, 'nations:empty': {'remove': {'component_groups': ['nations:fuelled']}, 'add': {'component_groups': ['nations:dry']}}}}}


def client_side(m, k):
    n, p = m.name, f'animation.nations.{m.name}'
    num = lambda v: v if not isinstance(v, str) else re.sub(r'\b(S(?=\()|T\b)', lambda q: {'S': 'math.sin', 'T': 'query.life_time'}[q[0]], v)
    shots = {f'{p}.fire{i}': {'loop': False, 'animation_length': 1.0, 'bones': {f'tube{i}': m.cast[f'tube{i}']}} for i in range(1, 5) if f'tube{i}' in m.cast}
    put(f'{RP}/animations/{n}.animation.json', {'format_version': '1.8.0', 'animations': {f'{p}.live': {'loop': True, 'bones': {b: {a: [num(x) for x in v] for a, v in d.items()} for b, d in m.moves.items()}}, **shots}})
    put(f'{RP}/entity/{n}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': f'nations:{n}', 'materials': {'default': 'entity_emissive_alpha', 'flag': 'entity_alphatest'}, 'textures': {'default': f'textures/nations/ship/{n}', **{f'flag_{f}': f'textures/nations/blocks/flag_{f}' for f in F.ORDER}},
        'geometry': {'default': f'geometry.nations_{n}', 'flag': f'geometry.nations_{n}_flag'},
        'scripts': {'scale': str(K), 'initialize': ['variable.run = 0.0;'], 'pre_animation': ['variable.run = math.mod(variable.run + query.delta_time * (90.0 + 810.0 * math.min(1.0, query.ground_speed / 6.0)), 360.0);'], 'animate': ['live']},
        'animations': {'live': f'{p}.live'}, 'render_controllers': ['controller.render.nations_ship', 'controller.render.nations_ship_flag']}}})


def ball():
    m = Ship('cannonball'); m.box('root', (-3, 0, -3), (6, 6, 6), 'soot', 'metal'); m.box('root', (-3.6, 1, -2), (7.2, 4, 4), 'iron', 'metal'); m.box('root', (-2, 1, -3.6), (4, 4, 7.2), 'iron', 'metal'); m.box('root', (-2, -.6, -2), (4, 7.2, 4), 'iron', 'metal'); m.save((2, 2, 0))
    put(f'{RP}/entity/cannonball.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': 'nations:cannonball', 'materials': {'default': 'entity_emissive_alpha'}, 'textures': {'default': 'textures/nations/ship/cannonball'}, 'geometry': {'default': 'geometry.nations_cannonball'}, 'render_controllers': ['controller.render.default']}}})
    put(f'{BP}/entities/cannonball.json', {'format_version': FMT, 'minecraft:entity': {'description': {'identifier': 'nations:cannonball', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'misc'}, 'components': {
        'minecraft:type_family': {'family': ['nations_shell']}, 'minecraft:collision_box': {'width': .4, 'height': .4}, 'minecraft:physics': {}, 'minecraft:projectile': {'power': 4.0, 'gravity': 0, 'inertia': 1.0, 'liquid_inertia': .8, 'uncertainty_base': 0, 'on_hit': {'remove_on_hit': {}}}}}})


# ---------------------------------------------------------------- items and recipes
ITEMS = dict(  # id: (name, stack, other components)
    ship_small=('§bسفينة الصقر §7(3 أشخاص)', 1), ship_medium=('§cسفينة العاصفة §7(5 أشخاص)', 1), ship_large=('§6سفينة التنين §7(10 أشخاص)', 1),
    ship_engine=('محرك السفينة', 16), ship_cannon=('مدفع السفينة', 16), ship_hull=('هيكل السفينة', 16), ship_bag=('بالون السفينة', 16), cannonball=('قذيفة مدفع', 64), ship_fuel=('وقود السفن', 64))
E, C, H, G = (f'nations:ship_{k}' for k in ('engine', 'cannon', 'hull', 'bag')); mc = lambda n: f'minecraft:{n}'
RECIPES = dict(  # id: (rows, letters, how many)
    ship_engine=(['RDR', 'PFP', 'GRG'], dict(R=mc('redstone_block'), D=mc('diamond_block'), P=mc('piston'), F=mc('blast_furnace'), G=mc('gold_block')), 1),
    ship_cannon=(['III', 'OHO', 'III'], dict(I=mc('iron_block'), O=mc('obsidian'), H=mc('heavy_core')), 1),
    ship_hull=(['LIL', 'IDI', 'LIL'], dict(L={'tag': mc('logs')}, I=mc('iron_block'), D=mc('diamond_block')), 1),
    ship_bag=(['WWW', 'MDM', 'SWS'], dict(W={'tag': mc('wool')}, M=mc('phantom_membrane'), D=mc('diamond_block'), S=mc('lead')), 1),
    ship_small=(['LBL', 'ECL', 'LHL'], dict(B=G, E=E, C=C, H=H, L={'tag': mc('logs')}), 1), ship_medium=(['BLB', 'CEC', 'HEH'], dict(B=G, E=E, C=C, H=H, L={'tag': mc('logs')}), 1), ship_large=(['DBS', 'CEC', 'CHC'], dict(B=G, E=E, C=C, H=H, D=mc('dragon_head'), S=mc('nether_star')), 1),
    cannonball=(['IGI', 'GCG', 'IGI'], dict(I=mc('iron_ingot'), G=mc('gunpowder'), C=mc('coal')), 4), ship_fuel=(['CBC', 'BLB', 'CBC'], dict(C=mc('coal_block'), B=mc('blaze_powder'), L=mc('coal_block')), 4))


def items():
    for k, (name, stack) in ITEMS.items():
        use = {'minecraft:interact_button': 'أطلق'} if k == 'cannonball' else {'minecraft:interact_button': 'أنزل السفينة'} if stack == 1 else {'minecraft:interact_button': 'تعبئة'} if k == 'ship_fuel' else {}
        put(f'{BP}/items/{k}.json', {'format_version': '1.26.30', 'minecraft:item': {'description': {'identifier': f'nations:{k}', 'menu_category': {'category': 'items'}},
            'components': {'minecraft:icon': {'textures': {'default': f'nations_{k}'}}, 'minecraft:display_name': {'value': f'item.nations:{k}.name'}, 'minecraft:max_stack_size': stack, **use}}})
        rows, key, n = RECIPES[k]; key = {a: v if isinstance(v, dict) else {'item': v} for a, v in key.items()}
        first = next(v for v in key.values() if 'item' in v)
        put(f'{BP}/recipes/{k}.json', {'format_version': '1.20.10', 'minecraft:recipe_shaped': {'description': {'identifier': f'nations:{k}'}, 'tags': ['crafting_table'], 'pattern': rows, 'key': key, 'unlock': [first], 'result': {'item': f'nations:{k}', 'count': n}}})


def deck():
    """What a ship at rest is made of for the feet: an unseen block, its height in sixteenths. And the unseen buttons on it."""
    put(f'{BP}/blocks/deck.json', {'format_version': '1.26.30', 'minecraft:block': {'description': {'identifier': 'nations:deck', 'states': {'nations:h': {'values': {'min': 1, 'max': 16}}}},
        'components': {'minecraft:geometry': 'geometry.nations_deck', 'minecraft:material_instances': {'*': {'texture': 'nations_deck', 'render_method': 'alpha_test', 'ambient_occlusion': 0.0, 'face_dimming': False}}, 'minecraft:light_dampening': 0,
            'minecraft:selection_box': False, 'minecraft:destructible_by_mining': False, 'minecraft:destructible_by_explosion': {'explosion_resistance': 3600000}, 'minecraft:movable': {'movement_type': 'immovable'}, 'minecraft:tick': {'interval_range': [100, 160], 'looping': True}, 'nations:deck': {}},
        'permutations': [{'condition': f"q.block_state('nations:h') == {h}", 'components': {'minecraft:collision_box': {'origin': [-8, 0, -8], 'size': [16, h, 16]}}} for h in range(1, 17)]}})
    put(f'{RP}/models/blocks/deck.geo.json', {'format_version': '1.21.0', 'minecraft:geometry': [{'description': {'identifier': 'geometry.nations_deck', 'texture_width': 16, 'texture_height': 16}, 'bones': [{'name': 'root', 'pivot': [0, 0, 0], 'cubes': [{'origin': [0, 0, 0], 'size': [1, 1, 1], 'uv': [0, 0]}]}]}]})
    Image.new('RGBA', (16, 16)).save(f'{RP}/textures/nations/blocks/deck.png')
    for n, (w, h) in dict(gun=(1.5, 1.7), chest=(1.2, 1.0), helm=(1.0, 1.6)).items():
        put(f'{BP}/entities/part_{n}.json', {'format_version': FMT, 'minecraft:entity': {'description': {'identifier': f'nations:part_{n}', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'misc'}, 'components': {
            'minecraft:type_family': {'family': ['nations_part', 'inanimate']}, 'minecraft:collision_box': {'width': w, 'height': h}, 'minecraft:health': {'value': 1, 'max': 1}, 'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:fire_immune': {},
            'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:physics': {'has_gravity': False, 'has_collision': False}, 'minecraft:persistent': {}, 'minecraft:interact': {'interactions': [{'interact_text': f'action.interact.nations_{n}', 'swing': True}]}}}})
        put(f'{RP}/entity/part_{n}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': f'nations:part_{n}', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/nations/blocks/deck'}, 'geometry': {'default': 'geometry.nations_hologram'}, 'render_controllers': ['controller.render.default']}}})


def main():
    spec = {}
    for k, s in SHIPS.items():
        m, seats = Ship(f'ship_{k}', 1), []; GUNS.clear(); DECK.clear(); s['draw'](m, seats); W = m.save(s['look']); client_side(m, k); put(f'{BP}/entities/ship_{k}.json', server_side(k, s, seats))
        spec[k] = dict(id=f'nations:ship_{k}', name=s['ar'], seats=len(seats), guns=[g for _, g, _ in sorted(GUNS)], mounts=[g for _, _, g in sorted(GUNS)], seatAt=seats, **DECK, box=list(s['box']), health=s['health'], tank=s['tank'], hold=s['hold'], burn=s['burn'], pace=round(s['speed'] / .09 * 20))
        print(k, len(seats), 'seats', len(GUNS), 'guns', sum(len(b['cubes']) for b in m.bones.values()), 'cubes', W, 'px')
    put(f'{RP}/render_controllers/ship.render_controllers.json', {'format_version': '1.10.0', 'render_controllers': {
        'controller.render.nations_ship': {'geometry': 'Geometry.default', 'materials': [{'*': 'Material.default'}], 'textures': ['Texture.default'], 'part_visibility': [{'*': "query.property('nations:ghost') == 0"}]},
        'controller.render.nations_ship_flag': {'arrays': {'textures': {'Array.flags': [f'Texture.flag_{f}' for f in F.ORDER]}}, 'geometry': 'Geometry.flag', 'materials': [{'*': 'Material.flag'}], 'textures': ["Array.flags[math.max(0, query.property('nations:nat') - 1)]"], 'part_visibility': [{'*': "query.property('nations:nat') > 0 && query.property('nations:ghost') == 0"}]}}})
    ball(); items(); deck()
    with open(f'{BP}/scripts/shipspec.js', 'w', encoding='utf8') as f:
        f.write('// Written by tools/ships.py: do not edit. Seats, guns (left, up, ahead, in blocks), tanks.\n'
                f'export const FLAGS = {json.dumps(F.ORDER)};\n/** @type {{Record<string, {{id: string, name: string, seats: number, guns: number[][], mounts: number[][], seatAt: number[][], floor: number, hull: number[][], tops: number[][], helm: number[], chest: number[], hold: number, box: number[], health: number, tank: number, burn: number, pace: number}}>}} */\nexport const SHIPS = {json.dumps(spec, ensure_ascii=False, indent=2)};\n')


if __name__ == '__main__': main()
