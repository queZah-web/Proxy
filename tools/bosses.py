#!/usr/bin/env python3
"""The twenty chiefs of the towers: models, pixels, movement, entity files.

  python3 tools/bosses.py

Everything is made here from small parts (limbs, feathers, rings, coils) and
painted pixel by pixel; nothing is taken from anywhere. One letter names each
chief, a..j for the tower of light and k..t for the dark one (scripts/bosses.js)."""
import json, math, os, random, re
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BP, RP = f'{ROOT}/addon/nations_bp', f'{ROOT}/addon/nations_rp'

# ---------------------------------------------------------------- colours, dark to light
hexs = lambda s: [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in s.split()]
RAMP = dict(
    marble=hexs('8d8778 aaa493 c4beae d8d3c5 e9e5da f8f6ef'), gold=hexs('5a3410 8a5518 b67c22 dba636 f2ca58 ffeb9c'), plume=hexs('9c9483 b9b1a0 d0c9ba e2dccf f1ede4 ffffff'),
    skin=hexs('8c6a52 a98468 c49f80 d9b797 e8cbad f4dcc2'), sky=hexs('1e4f78 2c7ba6 43a7cc 6fcbe4 a6e6f2 e2fbff'), cloth=hexs('8b96a8 a9b3c2 c3cbd6 d9dfe7 ebeff4 fbfdff'),
    sun=hexs('8a3a0c b85a10 dc8420 f2ad3c fbd46c fff3b8'), leaf=hexs('4a5a2c 66793a 84994c a4b766 c4d38a e2ebb8'), fawn=hexs('6e4a28 8d6236 ab7d48 c69a62 dcb984 efd9b0'),
    soot=hexs('08080b 101015 18181f 23232c 30303b 434352'), crow=hexs('0a0a10 12121b 1b1b27 272736 363649 4c4c66'), obsid=hexs('0b0714 150d24 211436 311d4e 482a70 6a429c'),
    blood=hexs('2a0508 480a0e 6d1015 951a1c bd2c28 e0523c'), bone=hexs('5e5646 7d745f 9d937b bcb298 d6cdb4 ece6d2'), steel=hexs('1c2028 2b313c 3e4654 566072 76829a a2aec4'),
    void=hexs('0c0618 1a0c30 2c1450 441e78 6630a8 9450dc'), rot=hexs('10201c 1a342c 264c3e 346854 48886c 6cb08c'), ash=hexs('1a1614 2a2420 3c342e 52473e 6a5c50 867666'))
GLOW = dict(cyan=((150, 245, 255), (235, 255, 255)), gold=((255, 206, 84), (255, 250, 210)), red=((255, 52, 40), (255, 170, 120)), violet=((190, 84, 255), (240, 200, 255)), white=((255, 250, 225), (255, 255, 255)), green=((90, 255, 150), (215, 255, 225)))
LIT = 28  # the material shines where a texel is see-through


class Model:
    def __init__(m, name, scale=1.6):
        m.name, m.scale, m.bones, m.faces, m.cache, m.moves, m.cast, m.rnd = name, scale, {}, [], {}, {}, {}, random.Random(name)
        m.bone('root', None, (0, 0, 0))

    def bone(m, name, parent, pivot, rot=(0, 0, 0)):
        m.bones[name] = dict(name=name, parent=parent, pivot=list(pivot), rotation=list(rot), cubes=[]); return name

    # one face, painted once for every use with the same look
    def paint(m, w, h, ramp, mode, side, art, var):
        key = (w, h, str(ramp), mode, side if mode != 'glow' else '', art and tuple(art[0]), var)
        if key in m.cache: return m.cache[key]
        r, im = random.Random(str(key)), Image.new('RGBA', (w, h))
        if mode == 'glow':
            a, b = GLOW[ramp]
            for x in range(w):
                for y in range(h):
                    e = min(x, y, w - 1 - x, h - 1 - y); t = 0 if e == 0 and min(w, h) > 2 else .6 + .4 * r.random()
                    im.putpixel((x, y), tuple(round(p + (q - p) * t) for p, q in zip(a, b)) + (LIT,))
        else:
            c, base = RAMP[ramp], dict(up=3.7, north=3.0, south=2.7, east=2.5, west=2.5, down=1.4)[side]
            patch = {}
            for y in range(h):
                for x in range(w):
                    n = patch.setdefault((x // 2, y // 2), r.random()) * .6 + r.random() * .4
                    v = base + (n - .5) * 1.7 - (y / max(1, h - 1) - .4) * (1.1 if side not in ('up', 'down') else 0)
                    if mode == 'metal':
                        v += 1.1 if y == 0 or x == 0 else -1.2 if y == h - 1 or x == w - 1 else (.9 if (x + y) % 9 in (3, 4) else 0) - (n - .5) * .7
                    elif mode == 'cloth': v += (1 if x % 4 == 1 else -1 if x % 4 == 3 else 0) * .8
                    elif mode == 'feather':
                        v = 3.9 + (n - .5) * 1.3 - (1.5 if x == w - 1 and w > 1 else 0) + (1.0 if y >= h - 1 else 0) - (1.6 if r.random() < .12 else 0) + (y / h - .5) * .9
                    elif mode == 'scale': v += (1.0 if (x + (y // 2 % 2) * 1) % 2 == 0 and y % 2 == 0 else -.7 if y % 2 else 0)
                    elif mode == 'plank':  # boards along the longer side, with seams and nails
                        u, q = (y, x) if w >= h or side not in ('up', 'down') else (x, y); row = u // 4
                        v += (patch.setdefault(('b', row), r.random()) - .5) * 1.6 - (1.5 if u % 4 == 3 else 0) - (1.3 if (q + row * 7) % 19 == 0 else 0)
                    elif mode == 'stone': v += -1.6 if r.random() < .07 else 0
                    elif mode == 'fur': v += (patch.setdefault(('s', x), r.random()) - .5) * 1.8
                    im.putpixel((x, y), c[max(0, min(5, round(v)))] + (255,))
        if art:
            rows, keys = art
            for y, row in enumerate(rows[:h]):
                for x, ch in enumerate(row[:w]):
                    if ch in ' .': continue
                    k = keys[ch]
                    im.putpixel((x, y), GLOW[k][1] + (LIT,) if k in GLOW else (k if isinstance(k, tuple) else RAMP[k[:-1]][int(k[-1])]) + (255,))
        m.cache[key] = len(m.faces); m.faces.append(im); return m.cache[key]

    def box(m, bone, o, s, ramp, mode='soft', art=None, inflate=0, rot=None, pivot=None, back=None):
        """art: (rows, {letter: ramp+step | glow | rgb}) on the front."""
        w, h, d = (max(1, math.ceil(v - .01)) for v in s); var = m.rnd.randrange(3); f = {}
        for side, (a, b) in dict(north=(w, h), south=(w, h), east=(d, h), west=(d, h), up=(w, d), down=(w, d)).items():
            f[side] = m.paint(a, b, ramp, mode, side, art if side == 'north' else back if side == 'south' else None, var if min(a, b) > 1 else 0)
        cube = dict(origin=[round(v, 3) for v in o], size=[round(v, 3) for v in s], uv=f)
        if inflate: cube['inflate'] = inflate
        if rot: cube['rotation'], cube['pivot'] = list(rot), list(pivot)
        m.bones[bone]['cubes'].append(cube)

    def pair(m, bones, o, s, *a, **k):
        """The same on both sides; bones: right, left."""
        for name, sg in zip(bones, (-1, 1)):
            r = dict(k)
            if 'rot' in r: r['rot'] = (r['rot'][0], r['rot'][1] * sg, r['rot'][2] * sg); r['pivot'] = (r['pivot'][0] * sg, *r['pivot'][1:])
            m.box(name, (o[0] if sg > 0 else -o[0] - s[0], o[1], o[2]), s, *a, **r)

    def move(m, bone, rot=None, pos=None, scale=None):
        d = m.moves.setdefault(bone, {})
        for k, v in (('rotation', rot), ('position', pos), ('scale', scale)):
            if v: d[k] = [f'({a}) + ({b})' if a != 0 and b != 0 else (a or b) for a, b in zip(d.get(k, [0, 0, 0]), v)]

    def keys(m, bone, rot=None, pos=None):
        m.cast[bone] = {k: {str(t): list(v) for t, v in d.items()} for k, d in (('rotation', rot), ('position', pos)) if d}

    # ------------------------------------------------ files
    def save(m):
        W, order = 128, sorted(range(len(m.faces)), key=lambda i: (-m.faces[i].height, -m.faces[i].width))
        while True:
            x = y = row = 0; at = {}
            for i in order:
                w, h = m.faces[i].size
                if x + w > W: x, y, row = 0, y + row, 0
                at[i] = (x, y); x += w; row = max(row, h)
            if y + row <= W: break
            W *= 2
        im = Image.new('RGBA', (W, W)); [im.paste(m.faces[i], p) for i, p in at.items()]
        os.makedirs(f'{RP}/textures/nations/boss', exist_ok=True); im.save(f'{RP}/textures/nations/boss/{m.name}.png', optimize=True)
        bones = []
        for b in m.bones.values():
            c = [{**q, 'uv': {s: {'uv': list(at[i]), 'uv_size': list(m.faces[i].size)} for s, i in q['uv'].items()}} for q in b['cubes']]
            bones.append({k: v for k, v in {**b, 'cubes': c}.items() if v and v != [0, 0, 0] or k == 'pivot'})
        geo = {'format_version': '1.12.0', 'minecraft:geometry': [{'description': {'identifier': f'geometry.nations_{m.name}', 'texture_width': W, 'texture_height': W, 'visible_bounds_width': 14, 'visible_bounds_height': 10, 'visible_bounds_offset': [0, 3, 0]}, 'bones': bones}]}
        words = dict(S='math.sin', C='math.cos', T='query.life_time', WALK='variable.walk', STEP='variable.stride', HIT='variable.swing')
        num = lambda v: v if not isinstance(v, str) else re.sub(r'\b(S(?=\()|C(?=\()|T|WALK|STEP|HIT)\b', lambda k: words[k[0]], re.sub(r'([-*+] )(-[\d.]+)', r'\1(\2)', v))
        prefix = f'animation.nations.{m.name}'
        anim = {'format_version': '1.8.0', 'animations': {
            f'{prefix}.live': {'loop': True, 'bones': {b: {k: [num(x) for x in v] for k, v in d.items()} for b, d in m.moves.items()}},
            f'{prefix}.cast': {'loop': False, 'animation_length': 1.4, 'bones': m.cast}}}
        put(f'{RP}/models/entity/{m.name}.geo.json', geo); put(f'{RP}/animations/{m.name}.animation.json', anim)
        put(f'{RP}/entity/{m.name}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
            'identifier': f'nations:{m.name}', 'materials': {'default': 'entity_emissive_alpha'}, 'textures': {'default': f'textures/nations/boss/{m.name}'}, 'geometry': {'default': f'geometry.nations_{m.name}'},
            'scripts': {'scale': str(m.scale), 'pre_animation': ['variable.walk = math.min(1.0, query.modified_move_speed * 2.5);', 'variable.stride = query.modified_distance_moved * 28.0;', 'variable.swing = math.sin(variable.attack_time * 180.0);'], 'animate': ['live', 'look']},
            'animations': {'live': f'{prefix}.live', 'look': 'animation.common.look_at_target'}, 'render_controllers': ['controller.render.default']}}})


def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8') as f: json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


# ---------------------------------------------------------------- parts
def wing(m, parent, side, at, plan, ramp, bar, name='wing', raise_=20, sweep=25, speed=130, amp=14, phase=0, drop=0, eyes=None):
    """Three joints of an arm with real feathers hanging from it. plan: [(length, first feather, last feather, extra turn)]."""
    up, (x, y, z) = parent, at; R = 'L' if side > 0 else 'R'
    for j, (L, a, b, turn) in enumerate(plan):
        n = f'{name}{j}{R}'
        m.bone(n, up, (x, y, z), (drop if j == 0 else 0, -side * sweep * (1 if j == 0 else .35), -side * (raise_ if j == 0 else turn)))
        X = lambda v, w: x + v if side > 0 else x - v - w
        m.box(n, (X(-1, 0) if side > 0 else X(L + 1, 0), y - 2, z - 1), (L + 2, 3, 2), bar, 'metal' if bar == 'gold' else 'soft')
        k = max(1, round(L / 2))
        for i in range(k):
            t = i / max(1, k - 1); ln = round(a + (b - a) * t + (1 if i % 2 else 0)); v = i * L / k; w = L / k
            m.box(n, (X(v, w), y - 1 - ln, z + (.15 if i % 2 else -.3)), (w, ln, 1), ramp, 'feather')
            m.box(n, (X(v, w), y - 1 - round(ln * .45), z - .9), (w, round(ln * .45), 1), ramp, 'feather')
        if eyes: m.box(n, (X(L * .4, 4), y - 5.5, z - 1.7), (4, 3, 1), 'plume', 'soft', (['.kk.', 'kggk', '.kk.'], {'k': (12, 10, 16), 'g': eyes}))
        f = f'{-side} * ({amp * (1, .8, 1.1)[j]} * S(T * {speed} - {phase + 38 * j}) + {amp * .5} * WALK)'
        m.move(n, (0, f'{-side * 4 * (j == 0)} * S(T * {speed} - {phase + 60})' if j == 0 else 0, f))
        if j == 0: m.keys(n, {0: (0, 0, 0), .45: (0, 0, -side * 40), .8: (0, 0, -side * 44), 1.0: (0, side * 25, side * 38), 1.4: (0, 0, 0)})
        x, y = (x + side * L, y)
        up = n


def ring(m, bone, c, r, n, seg, ramp, mode='metal', axis='z', spokes=None, skip=()):
    """Blocks round a middle; spokes: (every, size, ramp, mode)."""
    for i in range(n):
        a = i * 360 / n
        rot = (0, 0, a) if axis == 'z' else (0, a, 0) if axis == 'y' else (a, 0, 0)
        if i not in skip:
            w = 2 * r * math.tan(math.pi / n) + .4
            o, s = ((c[0] - w / 2, c[1] + r, c[2] - seg[1] / 2), (w, seg[0], seg[1])) if axis == 'z' else ((c[0] - w / 2, c[1] - seg[1] / 2, c[2] + r), (w, seg[1], seg[0])) if axis == 'y' else ((c[0] - seg[1] / 2, c[1] + r, c[2] - w / 2), (seg[1], seg[0], w))
            m.box(bone, o, s, ramp, mode, rot=rot, pivot=c)
        if spokes and i % spokes[0] == 0 and i not in skip:
            _, (sw, sl, sd), sr, sm = spokes; ln = sl if (i // spokes[0]) % 2 == 0 else sl * .6
            o, s = ((c[0] - sw / 2, c[1] + r + seg[0], c[2] - sd / 2), (sw, ln, sd)) if axis == 'z' else ((c[0] - sw / 2, c[1] - sd / 2, c[2] + r + seg[0]), (sw, sd, ln)) if axis == 'y' else ((c[0] - sd / 2, c[1] + r + seg[0], c[2] - sw / 2), (sd, ln, sw))
            m.box(bone, o, s, sr, sm, rot=rot, pivot=c)


def body(m, cloth, armour, trim, mode='cloth', robe=False, face=None, head='marble', broad=0):
    """A figure of a man's build: 32 high, arms with elbows, legs or a robe."""
    b = broad; m.bone('body', 'root', (0, 13, 0)); m.bone('head', 'body', (0, 25, 0))
    m.box('body', (-5 - b, 17, -3), (10 + 2 * b, 8, 6), armour, 'metal'); m.box('body', (-4, 12, -2.5), (8, 5, 5), cloth, mode); m.box('body', (-4.5, 12, -3), (9, 2, 6), trim, 'metal')
    m.box('body', (-1.5, 11.5, -3.6), (3, 3, 1), trim, 'metal')
    m.box('head', (-4, 25, -4), (8, 8, 8), head, 'soft', face)
    for s, R in ((-1, 'R'), (1, 'L')):
        arm = ('rightArm', 'leftArm')[s > 0]; m.bone(arm, 'body', (s * (6.5 + b), 23, 0), (0, 0, -s * 7)); m.bone(f'fore{R}', arm, (s * (7 + b), 17.5, 0), (-18, 0, 0))
        X = lambda v, w: v + b if s > 0 else -v - w - b
        m.box(arm, (X(5, 4), 17, -2), (4, 8, 4), cloth, mode); m.box(f'fore{R}', (X(5.2, 3.6), 11, -1.8), (3.6, 7, 3.6), head if head in ('skin', 'bone') else cloth, mode)
        m.box(f'fore{R}', (X(4.7, 4.6), 13, -2.3), (4.6, 4, 4.6), armour, 'metal'); m.box(f'fore{R}', (X(4.7, 4.6), 16.4, -2.3), (4.6, 1, 4.6), trim, 'metal')
        m.box(arm, (X(4.4, 5.6), 21, -3), (5.6, 5, 6), armour, 'metal'); m.box(arm, (X(4, 6.4), 20, -3.4), (6.4, 1.4, 6.8), trim, 'metal')
        m.move(arm, (f'{s} * 28 * S(STEP) * WALK + 3 * S(T * 90) - {100 if s < 0 else 30} * HIT', 0, f'{-s} * (3 + 2 * S(T * 70))')); m.move(f'fore{R}', (f'-6 - 5 * S(T * 90 - 40) - 25 * HIT', 0, 0))
        m.keys(arm, {0: (0, 0, 0), .45: (-165, 0, -s * 14), .8: (-172, 0, -s * 18), 1.0: (-45, 0, 0), 1.4: (0, 0, 0)})
        if not robe:
            leg = ('rightLeg', 'leftLeg')[s > 0]; m.bone(leg, 'root', (s * 2.4, 13, 0)); m.bone(f'shin{R}', leg, (s * 2.4, 7, 0)); Y = lambda v, w: v if s > 0 else -v - w
            m.box(leg, (Y(.2, 4.4), 6, -2.2), (4.4, 7, 4.4), cloth, mode); m.box(leg, (Y(.1, 5), 8, -2.7), (5, 4, 5.2), armour, 'metal')
            m.box(f'shin{R}', (Y(.4, 4), 0, -2), (4, 7, 4), cloth, mode); m.box(f'shin{R}', (Y(0, 4.8), 0, -2.8), (4.8, 5, 5.4), armour, 'metal'); m.box(f'shin{R}', (Y(-.2, 5.2), 5, -3), (5.2, 1.4, 5.6), trim, 'metal')
            m.move(leg, (f'{-s} * 34 * S(STEP) * WALK', 0, 0)); m.move(f'shin{R}', (f'16 * WALK * (1 + S(STEP {"+" if s < 0 else "-"} 90))', 0, 0))
    if robe:  # falls in rings, wider towards the ground
        for j in range(4):
            n = m.bone(f'robe{j}', 'body' if j == 0 else f'robe{j - 1}', (0, 12 - 3 * j, 0)); w = 9 + j * 1.8
            m.box(n, (-w / 2, 9 - 3 * j, -w * .32), (w, 4, w * .64), cloth, mode); m.box(n, (-1.5, 9 - 3 * j, -w * .32 - .4), (3, 4, 1), trim, 'metal')
            m.move(n, (f'7 * WALK + {1.5 + j} * S(T * 80 - {j * 35})', 0, f'{1 + .7 * j} * S(T * 55 - {j * 30})'))
    m.move('body', ('1.5 * S(T * 90) + 6 * WALK + 10 * HIT', '14 * HIT', 0)); m.keys('body', {0: (0, 0, 0), .5: (-14, 0, 0), .8: (-16, 0, 0), 1.0: (20, 0, 0), 1.4: (0, 0, 0)})


def floats(m, high=3, by=1.6): m.move('root', None, (0, f'{high} + {by} * S(T * 75)', 0))
def cape(m, ramp, trim, n=4, w=10):
    for j in range(n):
        b = m.bone(f'cape{j}', 'body' if j == 0 else f'cape{j - 1}', (0, 25 - 5 * j, 3.2)); m.box(b, (-w / 2 - j * .6, 20 - 5 * j, 3.2), (w + j * 1.2, 5.3, 1), ramp, 'cloth')
        if j == n - 1: m.box(b, (-w / 2 - j * .6, 19.4 - 5 * j, 3), (w + j * 1.2, 1, 1.4), trim, 'metal')
        m.move(b, (f'{9 if j == 0 else 3} + 22 * WALK * {1 if j == 0 else .2} + {2 + j} * S(T * 85 - {j * 45})', 0, 0))


def strike(m, b, hit, cast):
    m.move(b, (f'{hit} * HIT', 0, 0)); m.keys(b, {0: (0, 0, 0), .45: (cast, 0, 0), .8: (cast + 6, 0, 0), 1.0: (hit, 0, 0), 1.4: (0, 0, 0)})


def blade(m, bone, hand, ln, ramp, trim, wide=3, glow=None, lean=58):
    """A sword in a hand, pointing ahead and up."""
    b = m.bone(f'arms_{bone}', bone, hand, (lean, 0, 0)); x, y, z = hand; strike(m, b, 62, 92)
    m.box(b, (x - .8, y - 3, z - .8), (1.6, 7, 1.6), 'ash', 'soft'); m.box(b, (x - 1.2, y - 4.4, z - 1.2), (2.4, 2, 2.4), trim, 'metal'); m.box(b, (x - 1, y + 4, z - 3.6), (2, 1.8, 7.2), trim, 'metal')
    m.box(b, (x - .5, y + 5.6, z - wide / 2), (1, ln, wide), ramp, 'glow' if ramp in GLOW else 'metal'); m.box(b, (x - .5, y + 5.6 + ln, z - wide / 2 + .6), (1, 2, max(1, wide - 1.2)), ramp, 'glow' if ramp in GLOW else 'metal')
    if glow: m.box(b, (x - .7, y + 6, z - .5), (1.4, ln - 2, 1), glow, 'glow')


def limb4(m, name, x, z, top, w, ramp, mode, paw, claw, s, phase, front):
    m.bone(name, 'body' if front else 'root', (x, top, z)); m.bone(name + 'b', name, (x, top / 2, z + (0 if front else 1)))
    m.box(name, (x - w / 2, top / 2, z - w / 2), (w, top / 2 + 1, w), ramp, mode); m.box(name + 'b', (x - w / 2 + .4, 1, z - w / 2 + .4), (w - .8, top / 2, w - .8), ramp, mode); m.box(name + 'b', (x - w / 2 - .3, 0, z - w / 2 - 1.4), (w + .6, 2, w + 1.6), paw, 'metal' if paw == 'gold' else 'soft')
    for i in range(3): m.box(name + 'b', (x - w / 2 + .2 + i * (w - 1.2) / 2, 0, z - w / 2 - 2.2), (.8, 1, 1), claw, 'soft')
    m.move(name, (f'32 * S(STEP + {phase}) * WALK' + (f' - {50 if s < 0 else 20} * HIT' if front else ''), 0, 0)); m.move(name + 'b', (f'16 * WALK * (1 + S(STEP + {phase + 90}))', 0, 0))
    if front: m.keys(name, {0: (0, 0, 0), .45: (-40, 0, 0), .8: (-48, 0, 0), 1.0: (4, 0, 0), 1.4: (0, 0, 0)})


def beast(m, fur, mode, belly, paw, claw, w=10, top=12):
    m.bone('body', 'root', (0, top + 2, 8)); m.box('body', (-w / 2, top, -9), (w, 10, 11), fur, mode); m.box('body', (-w / 2 + 1, top + .6, 2), (w - 2, 8.4, 9), fur, mode); m.box('body', (-w / 2 + .6, top - 1, -7), (w - 1.2, 2, 15), belly, mode)
    for n, s, z, ph, fr in (('rightLeg', -1, -6, 0, 1), ('leftLeg', 1, -6, 180, 1), ('rightHind', -1, 8, 180, 0), ('leftHind', 1, 8, 0, 0)): limb4(m, n, s * (w / 2 - 1.4), z, top + 1, 4.4, fur, mode, paw, claw, s, ph, fr)
    m.move('body', ('1.2 * S(T * 100) - 6 * HIT', 0, '2 * S(STEP) * WALK')); m.keys('body', {0: (0, 0, 0), .45: (-26, 0, 0), .8: (-30, 0, 0), 1.0: (6, 0, 0), 1.4: (0, 0, 0)})


def tail(m, at, n, seg, ramp, mode, tip=None, base=-35, bend=9):
    up, (x, y, z) = 'body', at
    for j in range(n):
        b = m.bone(f'tail{j}', up, (x, y, z), (base if j == 0 else bend, 0, 0)); w = seg[0] * (1 - .5 * j / n)
        m.box(b, (x - w / 2, y - w / 2, z), (w, w, seg[1] + .6), ramp, mode)
        if tip and j == n - 1: m.box(b, (x - 2, y - 2, z + seg[1]), (4, 4, 4), tip, 'fur' if tip not in GLOW else 'glow')
        m.move(b, (f'4 * S(T * 80 - {j * 40})', f'{7 + 2 * j} * S(T * 95 - {j * 45})', 0)); z += seg[1]; up = b


def hang(m, parent, name, at, n, seg, ramp, mode, yaw, out=30, curl=-14, tipglow=None):
    """A tentacle: joints that swing one after the other."""
    up, (x, y, z) = parent, at
    for j in range(n):
        b = m.bone(f'{name}{j}', up, (x, y, z), (out if j == 0 else curl, yaw if j == 0 else 0, 0)); w = seg[0] * (1 - .62 * j / n)
        m.box(b, (x - w / 2, y - seg[1], z - w / 2), (w, seg[1] + .5, w), tipglow if tipglow and j == n - 1 else ramp, 'glow' if tipglow and j == n - 1 else mode)
        m.move(b, (f'{5 + 3 * j} * S(T * 100 - {j * 42} + {yaw}) + 8 * WALK', 0, f'{4 + 2 * j} * S(T * 73 - {j * 50} + {yaw * 2})'))
        if j == 0: m.keys(b, {0: (0, 0, 0), .45: (48, 0, 0), .8: (55, 0, 0), 1.0: (-18, 0, 0), 1.4: (0, 0, 0)})
        y -= seg[1]; up = b


FACE = {  # 8 x 8, seen from the front
    'helm': ['mmmggmmm', 'mmmggmmm', 'gggggggg', 'kccggcck', 'kkkggkkk', 'mkmggmkm', 'mkmggmkm', 'mmmggmmm'],
    'blind': ['hhhhhhhh', 'hhhhhhhh', 'gggggggg', 'gwggggwg', 'gggggggg', 'ssssssss', 'sssrrsss', 'ssssssss'],
    'hood': ['tttttttt', 'tkkkkkkt', 'tkkkkkkt', 'tkekkekt', 'tkekkekt', 'tkkkkkkt', 'tkkkkkkt', 'ttkkkktt'],
    'skull': ['........', '........', 'kkk..kkk', 'keк..кek'.replace('к', 'k'), 'kkk..kkk', '...kk...', 'k.k.k.kk', 'k.k.k.kk'],
    'king': ['gggggggg', 'mggccggm', 'mmmggmmm', 'kccggcck', 'mkkggkkm', 'mmmggmmm', 'mmgggggm', 'mmmggmmm'],
}
def face(kind, **k): return (FACE[kind], {**{'k': (10, 8, 14)}, **k})


# ---------------------------------------------------------------- the light
def light1(m):  # guard of the dawn: knight with shield and small wings
    body(m, 'cloth', 'marble', 'gold', face=face('helm', m='marble4', g='gold4', c='cyan')); cape(m, 'sky', 'gold')
    m.box('head', (-4.4, 32, -4.4), (8.8, 1.6, 8.8), 'gold', 'metal'); m.box('head', (-.8, 32, -5), (1.6, 6, 11), 'sky', 'feather'); m.box('body', (-2, 19, -3.8), (4, 4, 1), 'cyan', 'glow')
    m.pair(('head', 'head'), (4, 28, -1), (1, 5, 3), 'plume', 'feather', rot=(20, 0, 0), pivot=(4, 28, 0)); blade(m, 'foreR', (-7, 11.5, -1), 20, 'marble', 'gold', 3, 'cyan')
    m.box('foreL', (9.4, 5, -6), (1.4, 16, 11), 'marble', 'metal'); m.box('foreL', (9.8, 4, -1.4), (1.6, 18, 2), 'gold', 'metal'); m.box('foreL', (9.8, 13, -6.6), (1.6, 2, 12.2), 'gold', 'metal'); m.box('foreL', (10.4, 11.5, -2.4), (1.6, 5, 4), 'cyan', 'glow')
    for s in (-1, 1): wing(m, 'body', s, (s * 3, 23, 3.5), [(8, 8, 11, 0), (8, 12, 10, 12), (6, 11, 5, 40)], 'plume', 'gold', raise_=28)


def bird(m, plume, breast, bar, beak, eye, wild):
    m.bone('body', 'root', (0, 13, 0), (28, 0, 0)); m.box('body', (-5, 10, -5), (10, 14, 10), plume, 'feather'); m.box('body', (-4, 11, -6.2), (8, 11, 2), breast, 'feather'); m.box('body', (-4, 7, -3), (8, 4, 8), plume, 'feather')
    m.bone('neck', 'body', (0, 23, -1), (-22, 0, 0)); m.box('neck', (-3.5, 22, -4), (7, 6, 7), plume, 'feather'); m.bone('head', 'neck', (0, 28, -1))
    for s, R in ((-1, 'R'), (1, 'L')):
        leg = ('rightLeg', 'leftLeg')[s > 0]; m.bone(leg, 'root', (s * 3, 11, 1)); m.box(leg, (s * 3 - 2, 6, -1), (4, 6, 4), plume, 'feather'); m.box(leg, (s * 3 - .9, 0, .2), (1.8, 7, 1.8), bar, 'metal')
        for a in (-24, 0, 24): m.box(leg, (s * 3 - .7, 0, -5), (1.4, 1.4, 6), bar, 'metal', rot=(0, a, 0), pivot=(s * 3, 0, 1)); m.box(leg, (s * 3 - .5, 0, -6.4), (1, 1.8, 1.6), beak, 'soft', rot=(0, a, 0), pivot=(s * 3, 0, 1))
        m.move(leg, (f'{-s} * 38 * S(STEP) * WALK - 24 * HIT', 0, 0)); m.keys(leg, {0: (0, 0, 0), .45: (-46, 0, 0), .8: (-52, 0, 0), 1.0: (10, 0, 0), 1.4: (0, 0, 0)})
        wing(m, 'body', s, (s * 4.5, 22, 1), [(11, 10, 14, 0), (12, 15, 15, 14 if not wild else 26), (11, 17, 8, 46)], plume, bar, raise_=22, sweep=18, speed=170, amp=18)
    for i, a in enumerate((-26, -13, 0, 13, 26)): b = m.bone(f'fan{i}', 'body', (0, 9, 4), (62, a, 0)); m.box(b, (-1.7, -4 - 2 * (2 - abs(i - 2)), 4), (3.4, 14 + 2 * (2 - abs(i - 2)), 1), plume, 'feather'); m.move(b, (f'5 * S(T * 90 - {i * 30})', 0, 0))
    m.move('neck', ('3 * S(T * 80) + 30 * HIT', 0, 0)); m.move('body', ('2 * S(T * 85) + 8 * WALK', 0, '3 * S(STEP) * WALK')); m.keys('body', {0: (0, 0, 0), .45: (-34, 0, 0), .8: (-38, 0, 0), 1.0: (22, 0, 0), 1.4: (0, 0, 0)})


def light2(m):  # eagle of the sun
    bird(m, 'sun', 'plume', 'gold', 'gold', 'gold', False); floats(m, 0, .6)
    m.box('head', (-3.5, 27, -6), (7, 7, 8), 'plume', 'feather', (['.......', 'ggg.ggg', '.w...w.', '.......'], {'g': 'gold2', 'w': 'gold'})); m.box('head', (-1.5, 28.5, -10), (3, 3, 5), 'gold', 'metal'); m.box('head', (-1.2, 26.6, -10.4), (2.4, 3, 2), 'gold', 'metal')
    for a in (-35, 0, 35): m.box('head', (-1, 33, -2), (2, 7, 2), 'sun', 'feather', rot=(-35, 0, a), pivot=(0, 33, -1))
    h = m.bone('halo', 'body', (0, 27, 9)); ring(m, h, (0, 27, 9), 11, 16, (1.4, 1), 'gold', spokes=(2, (1.6, 7, 1), 'gold', 'glow')); m.move(h, (0, 0, 'T * 24'))


def golem(m, rock, vein, core, crystal):
    m.bone('body', 'root', (0, 13, 0)); m.box('body', (-9, 17, -5), (18, 11, 10), rock, 'stone'); m.box('body', (-6, 10, -4), (12, 8, 8), rock, 'stone'); m.box('body', (-3.5, 19, -6), (7, 7, 2), vein, 'metal'); m.box('body', (-2.5, 20, -6.8), (5, 5, 2), core, 'glow'); m.box('body', (-6.6, 12, -4.6), (13.2, 2, 9.2), vein, 'metal')
    m.bone('head', 'body', (0, 28, -3)); m.box('head', (-3.5, 27, -8), (7, 7, 7), rock, 'stone', (['vvvvvvv', '.......', 'kkkkkkk', 'kww.wwk', 'kkkkkkk', '..vvv..', '..vvv..'], {'v': vein + '3', 'k': (14, 12, 18), 'w': core})); m.box('head', (-4, 32, -8.6), (8, 2, 7.6), vein, 'metal')
    for s, R in ((-1, 'R'), (1, 'L')):
        arm, leg = ('rightArm', 'leftArm')[s > 0], ('rightLeg', 'leftLeg')[s > 0]; X = lambda v, w: v if s > 0 else -v - w
        m.bone(arm, 'body', (s * 11, 26, 0), (0, 0, -s * 6)); m.bone(f'fore{R}', arm, (s * 12.5, 16, 0), (-12, 0, 0)); m.box(arm, (X(9, 8), 22, -5), (8, 8, 10), rock, 'stone'); m.box(arm, (X(10, 5), 15, -2.5), (5, 8, 5), rock, 'stone')
        m.box(f'fore{R}', (X(8.8, 7.6), 3, -4), (7.6, 13, 8), rock, 'stone'); m.box(f'fore{R}', (X(8.4, 8.4), 12, -4.4), (8.4, 2, 8.8), vein, 'metal'); m.box(f'fore{R}', (X(8.4, 8.4), 5, -4.4), (8.4, 2, 8.8), vein, 'metal'); m.box(f'fore{R}', (X(10.6, 4), 8, -4.8), (4, 3, 1), core, 'glow')
        for i, (dx, dz, a, h) in enumerate(((10, -2, 12, 8), (13, 1, 24, 10), (11, 3, -4, 6))): m.box(arm, (X(dx, 2.4), 29, dz - 1.2), (2.4, h, 2.4), crystal, 'glow' if crystal in GLOW else 'metal', rot=(-10 + 12 * i, 0, s * a), pivot=(s * (dx + 1), 29, dz))
        m.bone(leg, 'root', (s * 4, 11, 0)); m.box(leg, (X(.8, 6.4), 0, -3.4), (6.4, 11, 7), rock, 'stone'); m.box(leg, (X(.4, 7.2), 0, -4.2), (7.2, 3, 8), rock, 'stone'); m.box(leg, (X(.5, 7), 6, -3.8), (7, 1.6, 7.8), vein, 'metal')
        m.move(leg, (f'{-s} * 26 * S(STEP) * WALK', 0, 0)); m.move(arm, (f'{s} * 18 * S(STEP) * WALK - 95 * HIT + 2 * S(T * 70)', 0, f'{-s} * 2 * S(T * 60)')); m.keys(arm, {0: (0, 0, 0), .45: (-170, 0, 0), .8: (-178, 0, 0), 1.0: (-35, 0, 0), 1.4: (0, 0, 0)})
    o = m.bone('orbit', 'root', (0, 24, 0))
    for i in range(6): m.box(o, (-1.5, 22 + 3 * (i % 3), 21), (3, 4, 3), rock if i % 2 else crystal, 'stone' if i % 2 else 'glow' if crystal in GLOW else 'metal', rot=(0, i * 60, 0), pivot=(0, 24, 0))
    m.move(o, (0, 'T * 40', 0), (0, '1.5 * S(T * 60)', 0)); m.move('body', ('1.5 * S(T * 70) + 14 * HIT', 0, '3 * S(STEP) * WALK')); m.keys('body', {0: (0, 0, 0), .5: (-16, 0, 0), .8: (-18, 0, 0), 1.0: (26, 0, 0), 1.4: (0, 0, 0)})


def light3(m): golem(m, 'marble', 'gold', 'cyan', 'cyan'); [m.box('body', (x, 28, 1), (2, 4, 2), 'gold', 'metal') for x in (-6, 4)]
def light4(m):  # winged lion
    beast(m, 'fawn', 'fur', 'plume', 'gold', 'plume'); m.bone('head', 'body', (0, 22, -9)); m.box('head', (-4, 18, -17), (8, 8, 8), 'fawn', 'fur', (['........', '........', '.k....k.', 'kwk..kwk', '........', '........', '........', '........'], {'k': (40, 24, 10), 'w': 'gold'}))
    m.box('head', (-2.5, 17.6, -20), (5, 4, 4), 'plume', 'fur', (['.kkk.', '..k..', '.k.k.', '.....'], {'k': (50, 30, 20)})); m.bone('jaw', 'head', (0, 18.5, -16)); m.box('jaw', (-2, 16.4, -19.4), (4, 1.6, 4), 'plume', 'fur'); m.move('jaw', ('8 + 4 * S(T * 70) + 30 * HIT', 0, 0)); m.keys('jaw', {0: (0, 0, 0), .3: (38, 0, 0), .9: (40, 0, 0), 1.4: (0, 0, 0)})
    ring(m, 'head', (0, 22, -11), 4.6, 12, (6, 4), 'sun', 'fur'); ring(m, 'head', (0, 22, -8.4), 5, 12, (7.4, 4), 'gold', 'fur'); m.pair(('head', 'head'), (2.6, 26, -13), (2.6, 3, 1.6), 'fawn', 'fur')
    ring(m, 'head', (0, 22, -14), 5, 10, (1.6, 1), 'gold', spokes=(2, (1.4, 4, 1), 'gold', 'glow')); m.box('body', (-5.6, 15, -8), (11.2, 6, 3), 'gold', 'metal'); m.box('body', (-5.4, 21.4, -4), (10.8, 1.4, 10), 'gold', 'metal')
    tail(m, (0, 20, 10), 5, (2.4, 4), 'fawn', 'fur', 'sun')
    for s in (-1, 1): wing(m, 'body', s, (s * 4, 21, -3), [(9, 10, 13, 0), (10, 14, 13, 12), (9, 14, 6, 44)], 'plume', 'gold', raise_=38, sweep=36)


def eyeball(m, bone, c, r, white, iris, pupil):
    x, y, z = c
    for a, b, d in ((r, r * .72, r * .72), (r * .72, r, r * .72), (r * .72, r * .72, r)): m.box(bone, (x - a, y - b, z - d), (2 * a, 2 * b, 2 * d), white, 'soft')
    q = round(r * 1.1); w = q if q % 2 == 0 else q + 1
    rows = [''.join('p' if abs(i - w / 2 + .5) < w * .14 and abs(j - w / 2 + .5) < w * .4 else 'i' if math.hypot(i - w / 2 + .5, j - w / 2 + .5) < w * .5 else 'k' if math.hypot(i - w / 2 + .5, j - w / 2 + .5) < w * .62 else '.' for i in range(w)) for j in range(w)]
    m.box(bone, (x - w / 2, y - w / 2, z - r - .8), (w, w, 1), white, 'soft', (rows, {'p': (8, 6, 12), 'i': iris, 'k': pupil}))


def light5(m):  # wheels within wheels, full of eyes
    m.bone('body', 'root', (0, 20, 0)); m.bone('head', 'body', (0, 20, 0)); eyeball(m, 'head', (0, 20, 0), 6, 'plume', 'cyan', 'gold2')
    for i, (r, tilt, sp) in enumerate(((11, (0, 0, 0), 40), (14, (0, 62, 0), -30), (17, (64, 20, 0), 22))):
        g = m.bone(f'gyre{i}', 'body', (0, 20, 0), tilt); b = m.bone(f'wheel{i}', g, (0, 20, 0)); ring(m, b, (0, 20, 0), r, 18, (2, 2.6), 'gold', spokes=(3, (1.6, 2.6, 1.6), 'gold', 'glow')); m.move(b, (0, 0, f'T * {sp}'))
        for k in range(6):
            for side in (-1.7, 1.7): m.box(b, (-1.5, 20 + r - .4, side - .5), (3, 3, 1), 'plume', 'soft', (['.k.', 'kck', '.k.'], {'k': 'gold1', 'c': 'cyan'}), rot=(0, 0, k * 60 + 10), pivot=(0, 20, 0), back=(['.k.', 'kck', '.k.'], {'k': 'gold1', 'c': 'cyan'}))
        m.move(g, (f'8 * S(T * {30 + 9 * i})', f'{(i - 1) * 9} * T', 0)); m.keys(g, {0: (0, 0, 0), .6: (0, 170, 0), 1.4: (0, 360, 0)})
    for s in (-1, 1): wing(m, 'body', s, (s * 5, 22, 5), [(8, 9, 12, 0), (9, 13, 12, 14), (8, 12, 6, 44)], 'plume', 'gold', raise_=34, sweep=26)
    floats(m, 3, 2); m.move('head', (0, 0, 0), None, ('1 + 0.04 * S(T * 120)',) * 3)


def serpent(m, skin, belly, plate, hood):
    m.bone('body', 'root', (0, 3, 0)); m.bone('coil', 'body', (0, 0, 2)); m.bone('coil2', 'body', (0, 7, 2))
    ring(m, 'coil', (0, 3.5, 2), 9, 14, (7, 7), skin, 'scale', 'y', (2, (1.6, 2, 5), plate, 'metal' if plate == 'gold' else 'soft'), skip=(0,)); ring(m, 'coil2', (0, 9.6, 2), 5.4, 12, (6, 6), skin, 'scale', 'y', skip=(6,)); m.move('coil', (0, '6 * S(T * 40) + 10 * WALK * S(STEP)', 0)); m.move('coil2', (0, '-8 * S(T * 40)', 0))
    up, y, z = 'body', 10, 6
    for j, (a, w) in enumerate(((-34, 7), (18, 6.8), (26, 6.4), (16, 6), (-10, 5.6), (-14, 5.2))):  # an S that rises out of the coils
        b = m.bone(f'neck{j}', up, (0, y, z), (a, 0, 0)); m.box(b, (-w / 2, y, z - w / 2), (w, 6.4, w), skin, 'scale'); m.box(b, (-w / 2 + .8, y, z - w / 2 - .6), (w - 1.6, 6, 1), belly, 'scale'); m.box(b, (-.8, y + 1.4, z + w / 2 - .4), (1.6, 3.4, 2.4), plate, 'metal' if plate == 'gold' else 'soft')
        if hood and j in (3, 4, 5): h = (8, 10, 6)[j - 3]; m.pair((b, b), (w / 2 - .4, y, z - 1), (h, 6.4, 1.4), skin, 'scale'); m.pair((b, b), (w / 2 + 1.5, y + 1.6, z - 1.6), (3, 3, 1), 'violet', 'glow') if j == 4 else None
        m.move(b, (f'{2.5 + .6 * j} * S(T * 65 - {j * 38}) + {(-16, 12, 14, 8, 0, 0)[j]} * HIT', f'{3 + j} * S(T * 48 - {j * 40})', 0)); m.keys(b, {0: (0, 0, 0), .45: (-9, 0, 0), .8: (-10, 0, 0), 1.0: (13, 0, 0), 1.4: (0, 0, 0)})
        y += 6; up = b
    m.bone('head', up, (0, y, z), (8, 0, 0)); return y, z


def light6(m):  # dragon of the dawn
    y, z = serpent(m, 'sky', 'plume', 'gold', False)
    m.box('head', (-4, y - 1, z - 8), (8, 7, 10), 'sky', 'scale', (['........', 'gg....gg', '.w....w.', '........'], {'g': 'gold4', 'w': 'gold'})); m.box('head', (-3, y - .4, z - 14), (6, 4, 7), 'sky', 'scale'); m.box('head', (-2, y + 3, z - 14), (4, 1.4, 6), 'gold', 'metal')
    m.bone('jaw', 'head', (0, y, z - 6)); m.box('jaw', (-2.6, y - 2.4, z - 13), (5.2, 2, 8), 'plume', 'scale'); m.pair(('head', 'head'), (1.8, y - 1.6, z - 13.6), (1, 1.6, 1), 'plume', 'soft'); m.move('jaw', ('10 + 6 * S(T * 80) + 25 * HIT', 0, 0)); m.keys('jaw', {0: (0, 0, 0), .3: (34, 0, 0), .95: (36, 0, 0), 1.4: (0, 0, 0)})
    m.pair(('head', 'head'), (2, y + 5, z - 2), (1.6, 2, 9), 'gold', 'metal', rot=(28, 16, 0), pivot=(2.6, y + 5, z - 2)); m.pair(('head', 'head'), (3.4, y + 4, z + 1), (1, 5, 1), 'gold', 'metal', rot=(-30, 0, -20), pivot=(3.6, y + 4, z + 1))
    for s, R in ((-1, 'R'), (1, 'L')):
        up, x0, zz = 'head', s * 3, z - 13
        for j in range(4): b = m.bone(f'beard{j}{R}', up, (x0, y + 1, zz), (12, -s * (28 if j == 0 else 10), 0)); m.box(b, (x0 - .5, y + .5, zz - 5), (1, 1, 5.4), 'gold', 'metal'); m.move(b, (f'{8 + 3 * j} * S(T * 90 - {j * 50})', f'{s * 8} * S(T * 70 - {j * 40})', 0)); zz -= 5; up = b
        wing(m, 'neck2', s, (s * 3, 25, 7), [(9, 9, 13, 0), (10, 14, 13, 14), (9, 14, 6, 44)], 'plume', 'gold', raise_=30, sweep=20)
    ring(m, 'head', (0, y + 3, z + 3), 5, 10, (5, 3), 'plume', 'fur')


def light7(m):  # judge of the sky: four arms, a blindfold, sword and scales
    body(m, 'cloth', 'marble', 'gold', robe=True, face=face('blind', h='gold5', g='gold3', w='white', s='marble4', r='marble1'), head='marble'); floats(m, 2, 1.4)
    m.box('head', (-4.6, 26, -1), (9.2, 8, 6), 'gold', 'fur'); m.box('head', (-4.3, 29, -4.3), (8.6, 1.8, 8.6), 'gold', 'metal'); m.box('body', (-6, 23.4, -3.6), (12, 1.6, 7.2), 'gold', 'metal'); blade(m, 'foreR', (-7, 11.5, -1), 24, 'white', 'gold', 3)
    for s, R in ((-1, 'R'), (1, 'L')):  # the second pair of arms carries the scales
        a = m.bone(f'arm2{R}', 'body', (s * 5, 19, 1), (-20, 0, -s * 62)); X = lambda v, w: v if s > 0 else -v - w; m.box(a, (X(3.4, 3.2), 9, -.6), (3.2, 11, 3.2), 'cloth', 'cloth'); m.box(a, (X(3, 4), 10, -1), (4, 3, 4), 'gold', 'metal'); m.move(a, (f'5 * S(T * 70)', 0, f'{-s * 4} * S(T * 60)'))
        h = m.bone(f'scale{R}', a, (s * 5, 9, 1), (20, 0, s * 62)); m.box(h, (s * 5 - .4, 1, .6), (.8, 8, .8), 'gold', 'metal'); m.box(h, (s * 5 - 4, 0, -3), (8, 1.4, 8), 'gold', 'metal'); m.box(h, (s * 5 - 2, 1.4, -1), (4, 3.4, 4), 'cyan' if s > 0 else 'gold', 'glow'); m.move(h, (f'8 * S(T * 85 + {s * 40})', 0, f'9 * S(T * 65)'))
    h = m.bone('halo', 'head', (0, 30, 6)); ring(m, h, (0, 30, 6), 9, 18, (1.6, 1), 'gold', spokes=(3, (2, 5, 1), 'gold', 'metal')); m.move(h, (0, 0, 'T * -18'))
    for s in (-1, 1): wing(m, 'body', s, (s * 2.5, 22, 3.5), [(9, 14, 17, 0), (8, 17, 14, 8), (6, 14, 8, 26)], 'plume', 'gold', raise_=-22, sweep=30, speed=80, amp=6)


def light8(m):  # golden stag, antlers with leaves of light
    beast(m, 'plume', 'fur', 'marble', 'gold', 'gold', 8, 15); m.bone('neck', 'body', (0, 23, -8), (22, 0, 0)); m.box('neck', (-2.6, 21, -11), (5.2, 13, 6), 'plume', 'fur'); m.box('neck', (-3.2, 19, -12), (6.4, 9, 4), 'gold', 'fur'); m.bone('head', 'neck', (0, 33, -8), (-22, 0, 0))
    m.box('head', (-3, 31, -14), (6, 6, 8), 'plume', 'fur', (['......', '......', 'k....k', 'c....c', '......', '......'], {'k': 'gold1', 'c': 'cyan'})); m.box('head', (-2, 31, -18), (4, 4, 5), 'marble', 'fur', (['.kk.', '....'], {'k': (40, 30, 24)})); m.pair(('head', 'head'), (3, 35, -9), (4, 2, 1.4), 'plume', 'fur', rot=(0, 0, -20), pivot=(3, 35, -9)); m.box('head', (-1, 36.6, -13.6), (2, 1, 6), 'cyan', 'glow')
    for s in (-1, 1):  # antlers: a beam that forks
        a = m.bone(f'antler{"L" if s > 0 else "R"}', 'head', (s * 1.6, 37, -9), (-12, 0, s * 26)); x = s * 1.6; B = lambda v, y, w, h, r=0, mat='gold', md='metal': m.box(a, (x - w / 2 + s * v, y, -9.8), (w, h, 1.6), mat, md, rot=(0, 0, s * r), pivot=(x + s * v, y, -9))
        B(0, 37, 1.8, 14); B(.4, 41, 1.4, 9, -52); B(.4, 46, 1.4, 9, -46); B(0, 50, 1.4, 9, -26); B(0, 50, 1.4, 8, 30)
        for v, y in ((-7.4, 46.4), (-6.6, 52), (-4, 58), (4, 57)): m.box(a, (x + s * v - 1.2, y, -10.2), (2.4, 2.4, 2.4), 'gold', 'glow')
        m.move(a, (f'1.5 * S(T * 90)', 0, 0))
    m.box('body', (-4.6, 23.6, -5), (9.2, 1.4, 12), 'gold', 'metal'); m.box('body', (-4.6, 17, -2), (9.2, 7, 1.6), 'gold', 'metal'); tail(m, (0, 23, 10), 4, (3, 4), 'gold', 'fur', None, -20, -14); m.move('neck', ('4 * S(T * 60) + 34 * HIT', 0, 0)); m.keys('neck', {0: (0, 0, 0), .45: (-18, 0, 0), .8: (-20, 0, 0), 1.0: (44, 0, 0), 1.4: (0, 0, 0)})
    h = m.bone('halo', 'neck', (0, 34, 1)); ring(m, h, (0, 34, 1), 12, 20, (1.2, 1), 'gold', 'glow', spokes=(5, (1.4, 5, 1), 'gold', 'metal')); m.move(h, (0, 0, 'T * 20'))


def light9(m):  # seraph: hood, golden plate, four wings
    body(m, 'plume', 'gold', 'gold', robe=True, face=face('hood', t='marble5', e='cyan'), head='marble'); floats(m, 3, 1.8)
    m.box('head', (-4.6, 25, -3.4), (9.2, 8.8, 8), 'plume', 'cloth'); m.box('head', (-3, 32.6, -2), (6, 2.4, 7), 'plume', 'cloth'); m.box('body', (-5.6, 23, -3.8), (11.2, 2.6, 7.8), 'plume', 'cloth'); m.box('body', (-2, 18.6, -3.8), (4, 4, 1), 'cyan', 'glow')
    b = m.bone('spear', 'foreR', (-7, 11.5, -2), (12, 0, 0)); strike(m, b, 100, 152); m.box(b, (-7.7, -6, -2.7), (1.4, 40, 1.4), 'gold', 'metal'); m.box(b, (-8.4, 34, -3.4), (2.8, 3, 2.8), 'gold', 'metal'); m.box(b, (-8, 37, -3), (2, 12, 2), 'cyan', 'glow'); m.box(b, (-11, 35, -2.5), (8, 1.6, 1), 'gold', 'metal')
    h = m.bone('halo', 'head', (0, 31, 6)); ring(m, h, (0, 31, 6), 9.5, 18, (1.6, 1), 'gold', spokes=(2, (1.8, 5, 1), 'gold', 'metal')); m.move(h, (0, 0, 'T * 26'))
    for s in (-1, 1):
        wing(m, 'body', s, (s * 3, 24, 4), [(11, 11, 15, 0), (12, 16, 16, 12), (12, 18, 7, 44)], 'plume', 'gold', raise_=36, sweep=20); wing(m, 'body', s, (s * 3, 18, 4.4), [(9, 10, 14, 0), (10, 15, 14, 16), (9, 14, 6, 44)], 'plume', 'gold', 'low', raise_=-16, sweep=26, phase=50)


def light10(m):  # king of light
    body(m, 'cloth', 'gold', 'marble', face=face('king', m='marble5', g='gold4', c='cyan'), broad=1); cape(m, 'plume', 'gold', 4, 13); m.box('body', (-3, 18.4, -3.9), (6, 5, 1), 'white', 'glow'); m.box('body', (-6.6, 24, -3.8), (13.2, 1.8, 7.6), 'marble', 'metal')
    for i, (x, h) in enumerate(((-4, 4), (-2.2, 5), (-.8, 8), (.8, 5), (2.8, 4))): m.box('head', (x, 33, -4.6), (1.4, h, 1.4), 'gold', 'metal')
    m.box('head', (-4.6, 31.6, -4.6), (9.2, 2, 9.2), 'gold', 'metal'); m.box('head', (-.9, 32, -5.2), (1.8, 2, 1), 'cyan', 'glow'); m.box('head', (-3.6, 22.6, -4.6), (7.2, 4, 2), 'plume', 'fur'); m.box('head', (-2.4, 19.6, -4.4), (4.8, 4, 1.8), 'plume', 'fur')
    blade(m, 'foreR', (-8, 11.5, -1), 25, 'gold', 'marble', 3.4, 'white'); blade(m, 'foreL', (8, 11.5, -1), 25, 'gold', 'marble', 3.4, 'white')
    h = m.bone('halo', 'body', (0, 30, 8)); ring(m, h, (0, 30, 8), 13, 24, (1.8, 1), 'gold', spokes=(3, (2.2, 8, 1), 'gold', 'metal')); m.move(h, (0, 0, 'T * 16')); h = m.bone('halo2', 'body', (0, 30, 9)); ring(m, h, (0, 30, 9), 9.4, 18, (1.2, 1), 'white', 'glow', spokes=(3, (1, 2.6, 1), 'gold', 'glow')); m.move(h, (0, 0, 'T * -30'))
    for s in (-1, 1):
        for n, y, r, p, ph in (('wing', 25, 46, [(12, 11, 15, 0), (13, 16, 17, 12), (13, 19, 8, 42)], 0), ('mid', 21, 12, [(11, 11, 14, 0), (12, 15, 16, 12), (11, 16, 7, 42)], 40), ('low', 17, -24, [(9, 10, 13, 0), (10, 14, 13, 12), (9, 13, 6, 42)], 80)): wing(m, 'body', s, (s * 3, y, 4.2), p, 'plume', 'gold', n, raise_=r, sweep=22, phase=ph, amp=11)


# ---------------------------------------------------------------- the dark
def horns(m, ramp, at=(3, 32, -2), n=3, ln=5, a=48, bend=-34, back=0):
    for s, R in ((-1, 'R'), (1, 'L')):
        up, x, y = 'head', s * at[0], at[1]
        for j in range(n): b = m.bone(f'horn{j}{R}', up, (x, y, at[2]), (back if j == 0 else 0, 0, s * (a if j == 0 else bend))); w = 2.6 - .7 * j; m.box(b, (x - w / 2, y, at[2] - w / 2), (w, ln + .4, w), ramp, 'soft'); y += ln; up = b


def dark1(m):  # knight of the shade: scythe
    body(m, 'soot', 'steel', 'blood', face=face('helm', m='steel2', g='steel1', c='red')); cape(m, 'blood', 'steel', 4); horns(m, 'steel', (3.6, 31, -1), 3, 4, 70, -46)
    m.box('head', (-4.4, 31.6, -4.4), (8.8, 2, 8.8), 'steel', 'metal'); m.box('body', (-1.6, 19, -3.7), (3.2, 4, 1), 'red', 'glow'); m.pair(('rightArm', 'leftArm'), (7.4, 25, -1), (1.8, 6, 1.8), 'steel', 'metal', rot=(0, 0, 24), pivot=(8, 25, 0))
    b = m.bone('scythe', 'foreR', (-7, 11.5, -2), (16, 0, -14)); strike(m, b, 96, 150); m.box(b, (-7.7, -7, -2.7), (1.4, 42, 1.4), 'ash', 'soft'); m.box(b, (-8, 33, -4), (2, 3, 4), 'steel', 'metal')
    for j, (z, y, h) in enumerate(((-8, 34, 4), (-12, 33, 4), (-16, 31, 4), (-19, 28.6, 3.6), (-21, 26, 3))): m.box(b, (-7.5, y, z), (1, h, 4.4), 'steel', 'metal'); m.box(b, (-7.3, y - .7, z), (.7, 1, 4), 'red', 'glow')


def dark2(m):  # raven of death: a bird with a skull
    bird(m, 'crow', 'crow', 'ash', 'bone', 'red', True); m.box('head', (-3.5, 27, -6), (7, 7, 8), 'bone', 'soft', (['.......', '.......', 'kkk.kkk', 'krk.krk', 'kkk.kkk'], {'k': (12, 8, 12), 'r': 'red'})); m.box('head', (-1.6, 27.4, -12), (3.2, 3.4, 7), 'bone', 'soft'); m.box('head', (-1.2, 25.6, -13.4), (2.4, 3.6, 2.2), 'bone', 'soft'); ring(m, 'neck', (0, 27, -1), 3.4, 9, (4, 3), 'crow', 'feather', 'y')
    for a in (-30, -10, 10, 30): m.box('head', (-.8, 33, 0), (1.6, 7, 1.6), 'crow', 'feather', rot=(-40, 0, a), pivot=(0, 33, 0))


def dark3(m): golem(m, 'obsid', 'soot', 'violet', 'violet'); horns(m, 'obsid', (3, 33, -5), 2, 5, 30, -20)
def dark4(m):  # hound with three heads
    beast(m, 'soot', 'fur', 'blood', 'ash', 'bone', 12); tail(m, (0, 20, 10), 6, (3, 4), 'soot', 'scale', 'red', -30, 12)
    for i in range(6): m.box('body', (-1, 21, -7 + i * 3), (2, 4 - .3 * i, 1.8), 'bone', 'soft', rot=(-24, 0, 0), pivot=(0, 21, -6 + i * 3))
    for i in range(4): m.box('body', (-6.2, 14 + (i % 2), -7 + 4 * i), (12.4, 3, 1), 'red', 'glow')
    for n, x, a, y in (('head', 0, 0, 23), ('headR', -7, 34, 21), ('headL', 7, -34, 21)):
        k = m.bone('neck' + n, 'body', (x, y - 2, -8), (0, a, 0)); m.box(k, (x - 3, y - 4, -14), (6, 7, 8), 'soot', 'fur'); m.bone(n, k, (x, y, -13)); m.box(n, (x - 3.6, y - 3, -20), (7.2, 7, 7), 'soot', 'fur', (['........', 'b......b', '.rr..rr.', '..r..r..', '........'], {'b': 'blood3', 'r': 'red'})); m.box(n, (x - 2, y - 2, -25), (4, 3.4, 6), 'soot', 'fur', (['kkkk', '....'], {'k': (4, 4, 6)}))
        j = m.bone('jaw' + n, n, (x, y - 2, -19)); m.box(j, (x - 1.8, y - 4.4, -24.4), (3.6, 1.8, 6), 'blood', 'fur'); [m.box(n, (x + d, y - 3.4, z), (.8, 1.6, .8), 'bone', 'soft') for d in (-1.9, 1.1) for z in (-24.8, -22.6)]; [m.box(n, (x + d, y + 4, -15), (1.8, 3.4, 1.4), 'soot', 'fur') for d in (-3.2, 1.4)]
        m.move(j, (f'14 + 9 * S(T * {110 + x * 6}) + 26 * HIT', 0, 0)); m.keys(j, {0: (0, 0, 0), .3: (36, 0, 0), .95: (38, 0, 0), 1.4: (0, 0, 0)}); m.move(k, (f'4 * S(T * {80 + x * 4} + {x * 20}) + 18 * HIT', f'{3 + abs(x)} * S(T * 60 + {x * 25})', 0))


def dark5(m):  # the black eye
    m.bone('body', 'root', (0, 24, 0)); m.bone('head', 'body', (0, 24, 0)); eyeball(m, 'head', (0, 24, 0), 9, 'obsid', 'red', 'blood3')
    b = m.bone('lidU', 'head', (0, 24, 0)); m.box(b, (-7, 29, -10.6), (14, 4, 6), 'soot', 'scale'); m.move(b, ('6 * S(T * 60) - 4', 0, 0)); b = m.bone('lidD', 'head', (0, 24, 0)); m.box(b, (-7, 15, -10.4), (14, 3.4, 6), 'soot', 'scale'); m.move(b, ('-5 * S(T * 60) + 4', 0, 0))
    for i in range(10): a = m.bone(f'spike{i}', 'head', (0, 24, 0), (0, 0, i * 36 + 18)); m.box(a, (-1.4, 31, 0), (2.8, 6, 2.8), 'soot', 'scale'); m.box(a, (-.8, 36, .8), (1.6, 5 + 2 * (i % 2), 1.6), 'bone', 'soft'); m.move(a, (f'6 * S(T * 90 + {i * 36})', 0, 0))
    for i in range(8): r = math.radians(i * 45); hang(m, 'body', f'arm{i}_', (6 * math.sin(r), 17, 6 * math.cos(r)), 5, (3.4, 5), 'void', 'scale', -((i * 45 + 180) % 360) or 0, 26, -10 if i % 2 else 8, 'red')
    o = m.bone('orbit', 'body', (0, 24, 0), (12, 0, 8)); [m.box(o, (-2, 22, 19), (4, 4, 4), 'plume', 'soft', rot=(0, k * 90, 0), pivot=(0, 24, 0), back=(['.rr.', 'rkkr', 'rkkr', '.rr.'], {'r': 'red', 'k': (8, 6, 12)})) for k in range(4)]; m.move(o, (0, 'T * 50', 0)); floats(m, 3, 2.4)


def dark6(m):  # snake of the abyss: hood of a cobra
    y, z = serpent(m, 'rot', 'bone', 'void', True); m.box('head', (-4.4, y - 1, z - 8), (8.8, 6, 10), 'rot', 'scale', (['.........', 'kk.....kk', '.gk...kg.', '.........'], {'k': (8, 14, 12), 'g': 'green'})); m.box('head', (-3.4, y - .6, z - 13), (6.8, 4, 6), 'rot', 'scale')
    j = m.bone('jaw', 'head', (0, y - .4, z - 5)); m.box(j, (-3, y - 3, z - 12), (6, 2, 8), 'bone', 'scale'); m.pair(('head', 'head'), (1.6, y - 4.4, z - 12.6), (1, 4, 1), 'bone', 'soft'); t = m.bone('tongue', 'head', (0, y - 1, z - 12)); m.box(t, (-.6, y - 1.6, z - 19), (1.2, .6, 8), 'blood', 'soft'); m.pair((t, t), (.2, y - 1.6, z - 21), (.8, .6, 3), 'blood', 'soft', rot=(0, -24, 0), pivot=(.3, y, z - 19)); m.move(t, ('10 * S(T * 300)', 0, 0), (0, 0, '3 + 3 * S(T * 150)'))
    m.move(j, ('14 + 6 * S(T * 80) + 28 * HIT', 0, 0)); m.keys(j, {0: (0, 0, 0), .3: (40, 0, 0), .95: (42, 0, 0), 1.4: (0, 0, 0)}); horns(m, 'void', (3, y + 4, z), 2, 5, 34, -20, 40)


def dark7(m):  # caller of spirits: skull under a hood, staff, skulls going round
    body(m, 'void', 'soot', 'bone', robe=True, face=face('skull', e='green'), head='bone'); floats(m, 2, 1.8); m.box('head', (-4.8, 31, -4.4), (9.6, 3.2, 9.6), 'void', 'cloth'); m.box('head', (-4.8, 25, -1), (9.6, 7, 6), 'void', 'cloth'); m.pair(('head', 'head'), (3.8, 25, -4.4), (1.2, 7, 4), 'void', 'cloth'); m.box('head', (-2.4, 33.6, 1), (4.8, 3, 6), 'void', 'cloth'); cape(m, 'void', 'bone', 4, 11)
    for i in range(3): m.box('body', (-4, 18 + 2.4 * i, -3.8), (8, 1, 1), 'bone', 'soft')
    b = m.bone('staff', 'foreR', (-7, 11.5, -2), (10, 0, 0)); strike(m, b, 96, 150); m.box(b, (-7.8, -8, -2.8), (1.6, 40, 1.6), 'ash', 'soft'); m.box(b, (-9, 36, -4), (4, 4, 4), 'green', 'glow')
    for a in (0, 90, 180, 270): m.box(b, (-7.6, 31, -.2), (1.2, 10, 1.2), 'bone', 'soft', rot=(-14, a, 0), pivot=(-7, 32, -2))
    for k in range(4):
        o = m.bone(f'soul{k}', 'root', (0, 22, 0), (0, k * 90, 0)); m.box(o, (-2.5, 20, 19), (5, 5, 5), 'bone', 'soft', back=(['.....', 'gg.gg', 'gg.gg', '..k..', 'k.k.k'], {'g': 'green', 'k': (14, 12, 18)})); m.box(o, (-1.5, 18.6, 21), (3, 1.6, 2.6), 'bone', 'soft'); m.box(o, (-1.5, 24.6, 20), (3, 4, 3), 'green', 'glow'); m.move(o, (0, 'T * 70', 0), (0, f'3 * S(T * 90 + {k * 90})', 0))


def dark8(m):  # spider of the dark
    m.bone('body', 'root', (0, 13, 0)); m.box('body', (-6, 10, -7), (12, 7, 11), 'soot', 'fur'); m.bone('belly', 'body', (0, 14, 4), (-16, 0, 0)); m.box('belly', (-8, 10, 4), (16, 12, 16), 'soot', 'fur'); m.box('belly', (-6.6, 9, 6), (13.2, 14, 12), 'soot', 'fur'); m.box('belly', (-6, 11.4, 5.4), (12, 9, 16), 'soot', 'fur')
    for x, zz, w, d in ((-1.4, 7, 2.8, 9), (-3.4, 9, 6.8, 2), (-2.6, 13, 5.2, 2)): m.box('belly', (x, 22.6, zz), (w, 1, d), 'violet', 'glow')
    m.move('belly', ('3 * S(T * 90)', '3 * S(STEP) * WALK', 0)); m.bone('head', 'body', (0, 14, -7)); m.box('head', (-4.5, 10, -14), (9, 7, 8), 'soot', 'fur', (['.........', 'v.vv.vv.v'.replace('v.vv.vv.v', '.v.v.v.v.'), '.........', '.vv...vv.', '.vv...vv.', '.........'], {'v': 'violet'}))
    for s, R in ((-1, 'R'), (1, 'L')):
        f = m.bone(f'fang{R}', 'head', (s * 2, 11, -13)); m.box(f, (s * 2 - 1.2, 8, -15.6), (2.4, 4, 3), 'soot', 'fur'); m.box(f, (s * 2 - .7, 4.6, -15.2), (1.4, 4, 1.4), 'violet', 'glow'); m.move(f, (f'-8 - 8 * S(T * 160) - 30 * HIT', 0, 0))
        for i, (z, yaw) in enumerate(((-5, 42), (-2, 14), (1, -14), (4, -42))):
            x = s * 5; a = m.bone(f'leg{i}{R}', 'body', (x, 13, z), (0, s * yaw, -s * 34)); X = lambda v, w: x + v if s > 0 else x - v - w; m.box(a, (X(0, 13), 12, z - 1.4), (13, 2.8, 2.8), 'soot', 'fur'); m.box(a, (X(4, 3), 11.8, z - 1.6), (3, 3.2, 3.2), 'violet', 'glow')
            b = m.bone(f'shin{i}{R}', a, (x + s * 13, 13.4, z), (0, 0, s * 100)); m.box(b, (x + s * 13 + (0 if s > 0 else -19), 12.2, z - 1), (19, 2.2, 2), 'soot', 'fur'); m.box(b, (x + s * 13 + (18 if s > 0 else -23), 12.6, z - .6), (5, 1.4, 1.2), 'bone', 'soft')
            ph = (i % 2) * 180 + (90 if s > 0 else 270); m.move(a, (0, f'{s} * 22 * S(STEP * 1.6 + {ph}) * WALK', f'{-s} * (12 * WALK * (1 + S(STEP * 1.6 + {ph + 90})) + 2 * S(T * 80 + {i * 70})' + (' + 45 * HIT)' if i == 0 else ')')))
            if i < 2: m.keys(a, {0: (0, 0, 0), .45: (0, s * 24, -s * 46), .8: (0, s * 26, -s * 50), 1.0: (0, 0, s * 10), 1.4: (0, 0, 0)})
    m.keys('body', {0: (0, 0, 0), .45: (-13, 0, 0), .8: (-14, 0, 0), 1.0: (6, 0, 0), 1.4: (0, 0, 0)}, {0: (0, 0, 0), .45: (0, 4, 0), .8: (0, 4, 0), 1.0: (0, 0, 0), 1.4: (0, 0, 0)})


def dark9(m):  # the fallen: four black wings with eyes, a broken halo
    body(m, 'soot', 'crow', 'ash', robe=True, face=face('king', m='soot1', g='soot3', c='white'), head='soot'); floats(m, 3, 1.8); m.box('head', (-4.5, 30, -4.5), (9, 4, 9), 'crow', 'fur'); m.box('head', (-4.6, 24, 1), (9.2, 9, 4), 'crow', 'fur'); m.box('head', (-1, 29.6, -4.8), (2, 2, 1), 'gold', 'glow'); m.box('body', (-2.4, 17.6, -3.8), (4.8, 5, 1), 'plume', 'soft', (['.kkk.', 'kwwwk', 'kwkwk', 'kwwwk', '.kkk.'], {'k': (6, 6, 10), 'w': 'white'}))
    blade(m, 'foreR', (-7, 11.5, -1), 26, 'soot', 'ash', 4, 'white'); h = m.bone('halo', 'head', (0, 31, 6)); ring(m, h, (0, 31, 6), 10, 20, (1.2, 1), 'white', 'glow', skip=(3, 4, 11)); ring(m, h, (0, 31, 6), 13.4, 24, (1, 1), 'white', 'glow', skip=(5, 6, 7, 15, 20), spokes=(6, (1.2, 4, 1), 'white', 'glow')); m.move(h, (0, 0, 'T * 14'))
    for s in (-1, 1):
        wing(m, 'body', s, (s * 3, 24, 4), [(12, 13, 18, 0), (12, 19, 18, 14), (12, 20, 8, 44)], 'crow', 'soot', raise_=34, sweep=20, eyes='white'); wing(m, 'body', s, (s * 3, 18, 4.4), [(10, 12, 17, 0), (10, 18, 16, 18), (9, 16, 7, 44)], 'crow', 'soot', 'low', raise_=-26, sweep=26, phase=50, eyes='white')


def dark10(m):  # king of darkness
    body(m, 'soot', 'soot', 'blood', face=face('king', m='soot2', g='blood3', c='red'), head='soot', broad=2); cape(m, 'blood', 'soot', 4, 15); horns(m, 'bone', (3.8, 31, -1), 4, 5, 62, -38); m.box('body', (-3, 18.4, -3.9), (6, 5, 1), 'red', 'glow')
    m.box('head', (-4.6, 31, -4.6), (9.2, 2.4, 9.2), 'blood', 'metal'); [m.box('head', (x, 33, -4.8), (1.6, h, 1.6), 'blood', 'metal') for x, h in ((-4.6, 3), (-.8, 6), (3, 3))]
    for s, a in ((-1, 'rightArm'), (1, 'leftArm')):  # skulls on the shoulders
        x = s * 9.6; m.box(a, (x - 3.4, 24, -4), (6.8, 6, 7), 'bone', 'soft', (['.......', 'kkk.kkk', 'krk.krk', '...k...', 'k.k.k.k'], {'k': (10, 8, 12), 'r': 'red'})); [m.box(a, (x + d, 29, 0), (1.6, 6, 1.6), 'bone', 'soft', rot=(0, 0, s * r), pivot=(x + d, 29, 0)) for d, r in ((-2, -10), (1, 24))]
    blade(m, 'foreR', (-9, 11.5, -1), 32, 'steel', 'blood', 6, 'red'); h = m.bone('halo', 'body', (0, 30, 8)); ring(m, h, (0, 30, 8), 14, 24, (1.8, 1), 'soot', spokes=(2, (2, 7, 1), 'blood', 'metal')); m.move(h, (0, 0, 'T * -16')); h = m.bone('halo2', 'body', (0, 30, 9)); ring(m, h, (0, 30, 9), 11, 20, (1.2, 1), 'red', 'glow'); m.move(h, (0, 0, 'T * 30'))
    for s in (-1, 1):
        for n, y, r, p, ph in (('wing', 25, 44, [(13, 13, 18, 0), (13, 19, 20, 14), (13, 22, 9, 42)], 0), ('mid', 21, 8, [(12, 12, 16, 0), (12, 17, 18, 14), (11, 18, 8, 42)], 40), ('low', 17, -30, [(10, 12, 15, 0), (10, 16, 15, 14), (9, 15, 6, 42)], 80)): wing(m, 'body', s, (s * 3, y, 4.2), p, 'crow', 'blood', n, raise_=r, sweep=22, phase=ph, amp=11)


# letter: (drawing, size, Arabic name, width, height, speed, sounds)
BOSSES = {f'boss_{c}': v for c, v in zip('abcdefghijklmnopqrst', [
    (light1, 1.5, 'حارس الفجر', 1.2, 3.0, .30, 'mob.irongolem.hit'), (light2, 1.35, 'نسر الشمس', 1.5, 2.8, .34, 'mob.parrot.hurt'), (light3, 1.45, 'عملاق الرخام', 2.0, 3.2, .25, 'mob.irongolem.hit'), (light4, 1.5, 'أسد النور', 1.8, 2.6, .36, 'mob.ravager.hurt'), (light5, 1.45, 'العين المضيئة', 1.8, 3.2, .29, 'mob.guardian.hit'),
    (light6, 1.25, 'تنين الفجر', 1.8, 3.4, .31, 'mob.enderdragon.hit'), (light7, 1.6, 'قاضي السماء', 1.3, 3.3, .29, 'mob.irongolem.hit'), (light8, 1.35, 'الغزال الذهبي', 1.6, 3.0, .38, 'mob.horse.hit'), (light9, 1.6, 'السيراف', 1.3, 3.4, .32, 'mob.allay.hurt'), (light10, 1.75, 'ملك النور', 1.5, 3.7, .32, 'mob.wither.hurt'),
    (dark1, 1.5, 'فارس الظل', 1.2, 3.0, .31, 'entity.wither_skeleton.hurt'), (dark2, 1.35, 'غراب الموت', 1.5, 2.8, .35, 'mob.phantom.hurt'), (dark3, 1.45, 'عملاق السبج', 2.0, 3.2, .26, 'mob.irongolem.hit'), (dark4, 1.4, 'كلب الجحيم', 1.9, 2.5, .37, 'mob.ravager.hurt'), (dark5, 1.35, 'العين السوداء', 1.8, 3.3, .29, 'mob.elderguardian.hit'),
    (dark6, 1.25, 'أفعى الهاوية', 1.8, 3.4, .32, 'mob.phantom.hurt'), (dark7, 1.6, 'سيد الأرواح', 1.3, 3.3, .29, 'mob.evocation_illager.hurt'), (dark8, 1.35, 'عنكبوت الظلام', 2.1, 2.0, .38, 'mob.spider.say'), (dark9, 1.6, 'الملاك الساقط', 1.3, 3.4, .33, 'mob.wither.hurt'), (dark10, 1.75, 'ملك الظلام', 1.5, 3.7, .32, 'mob.wither.hurt')])}


def server_side(name, w, h, speed):
    return {'format_version': '1.26.50', 'minecraft:entity': {'description': {'identifier': f'nations:{name}', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'monster'}, 'components': {
        'minecraft:type_family': {'family': ['nations_boss', 'monster', 'mob']}, 'minecraft:collision_box': {'width': w, 'height': h}, 'minecraft:health': {'value': 1000, 'max': 1000}, 'minecraft:attack': {'damage': 8},
        'minecraft:movement': {'value': speed}, 'minecraft:movement.basic': {}, 'minecraft:jump.static': {}, 'minecraft:can_climb': {}, 'minecraft:navigation.walk': {'can_path_over_water': True, 'avoid_damage_blocks': True},
        'minecraft:physics': {}, 'minecraft:knockback_resistance': {'value': 0.9}, 'minecraft:fire_immune': {}, 'minecraft:follow_range': {'value': 48, 'max': 48},
        'minecraft:persistent': {}, 'minecraft:breathable': {'total_supply': 15, 'suffocate_time': 0, 'breathes_water': True}, 'minecraft:damage_sensor': {'triggers': [{'cause': c, 'deals_damage': 'no'} for c in ('fall', 'suffocation', 'drowning')]},
        'minecraft:behavior.melee_attack': {'priority': 2, 'speed_multiplier': 1.15, 'track_target': True, 'reach_multiplier': 1.6}, 'minecraft:behavior.hurt_by_target': {'priority': 1},
        'minecraft:behavior.nearest_attackable_target': {'priority': 2, 'must_see': False, 'reselect_targets': True, 'within_radius': 40, 'entity_types': [{'filters': {'test': 'is_family', 'subject': 'other', 'value': 'player'}, 'max_dist': 40}]},
        'minecraft:behavior.look_at_player': {'priority': 7, 'look_distance': 12}, 'minecraft:behavior.random_stroll': {'priority': 6}}}}


def main():
    sounds = {}
    for name, (draw, scale, _, w, h, speed, hurt) in BOSSES.items():
        m = Model(name, scale); draw(m); m.save(); put(f'{BP}/entities/{name}.json', server_side(name, w, h, speed))
        sounds[f'nations:{name}'] = {'volume': 1.0, 'pitch': [.7, .9], 'events': {'hurt': hurt, 'step': {'sound': '', 'volume': 0}}}
        print(name, len(m.bones), 'bones', sum(len(b['cubes']) for b in m.bones.values()), 'cubes', len(m.faces), 'faces')
    put(f'{RP}/sounds.json', {'entity_sounds': {'entities': sounds}})


if __name__ == '__main__': main()
