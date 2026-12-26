#!/usr/bin/env python3
"""Zyther's two backpacks: models (on the ground and on somebody's back), pictures, entity and item files, recipes.

  python3 tools/packs.py                       # then tools/build.py
  python3 tools/packs.py <folder of three.js>  # also photographs the item pictures

Drawn like the ships (tools/ships.py), four texels to a unit so that the server's name fits on them.
The outside looks to +z: that is where the back of whoever wears it is."""
import json, os, random, subprocess, sys, tempfile
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from bosses import Model, RAMP, hexs, put, BP, RP
FMT, D = '1.26.50', 4
RAMP.update(hide=hexs('3b1f0f 5a3218 7a4824 965e34 b27a48 d09c66'), strap=hexs('24130a 3a2010 4e2d18 643c22 7c4e2e 9a6a44'), wool=hexs('8f7f62 b3a27f cdbd98 e2d4b2 f0e6ca fbf5e2'),
            blue=hexs('0d1636 16224e 20306a 2c4088 3c56a8 5c7ccc'), deep=hexs('080e22 0e1734 16214a 1f2d60 2a3c78 3c5296'), wine=hexs('4a0f18 6c1824 8c2230 aa3040 c44a56 dc7278'), inside=hexs('0a0706 120c0a 1a120e 221812 2a1e16 34261c'))
FONT3 = dict(Z='### ..# .#. #.. ###', Y='#.# #.# .#. .#. .#.', T='### .#. .#. .#. .#.', H='#.# #.# ### #.# #.#', E='### #.. ##. #.. ###', R='##. #.# ##. #.# #.#')
FONT5 = dict(Z='##### ...#. ..#.. .#... #.... #####', Y='#...# #...# .#.#. ..#.. ..#.. ..#..', T='##### ..#.. ..#.. ..#.. ..#.. ..#..', H='#...# #...# ##### #...# #...# #...#', E='##### #.... ####. #.... #.... #####', R='####. #...# ####. #.#.. #..#. #...#')
BIGZ = ['#########', '#########', '......###', '.....###.', '....###..', '...###...', '..###....', '.###.....', '#########', '#########']
KEYS = {'#': 'gold5', '-': 'gold3', 'o': 'gold1'}


class Pack(Model):
    """Calmer than the chiefs: even leather, light along the upper edges and dark along the lower ones."""
    def paint(m, w, h, ramp, mode, side, art, var):
        if mode != 'soft': return super().paint(w, h, ramp, mode, side, art, var)
        key = (w, h, ramp, mode, side, art and tuple(art[0]), var)
        if key in m.cache: return m.cache[key]
        rnd, c, im = random.Random(str(key)), RAMP[ramp], Image.new('RGBA', (w, h)); base = dict(up=3.6, north=2.6, south=2.7, east=2.3, west=2.3, down=1.0)[side]
        for y in range(h):
            for x in range(w):
                v = base + (rnd.random() - .5) * .5 - (y / max(1, h - 1) - .5) * (.9 if side not in ('up', 'down') else 0)
                if min(w, h) > 5: v += 1 if y == 0 else -.9 if y == h - 1 else -.5 if x in (0, w - 1) else 0
                a = max(0, min(4.99, v)); i, t = int(a), a - int(a)
                im.putpixel((x, y), tuple(round(p + (q - p) * round(t * 2) / 2) for p, q in zip(c[i], c[i + 1])) + (255,))
        if art:
            for y, row in enumerate(art[0][:h]):
                for x, ch in enumerate(row[:w]):
                    if ch != '.': k = art[1][ch]; im.putpixel((x, y), RAMP[k[:-1]][int(k[-1])] + (255,))
        m.cache[key] = len(m.faces); m.faces.append(im); return m.cache[key]


def face(w, h, text=None, font=FONT3, emblem=False, top=0, sides=True):
    """The outside of a part: gold thread along the edge, a word or the Z with its shadow."""
    g = [['.'] * w for _ in range(h)]
    for x in range(1, w - 1):
        if x % 3: g[top + 1][x] = g[h - 2][x] = '-'
    for y in range(top + 1, h - 1):
        if y % 3 and sides: g[y][1] = g[y][w - 2] = '-'
    rows = BIGZ if emblem else [' '.join(font[c].split(' ')[i] for c in text).replace(' ', '.') for i in range(len(font['Z'].split(' ')))] if text else []
    if rows:
        x0, y0 = (w - len(rows[0])) // 2, top + (h - top - len(rows)) // 2
        for dy, dx, k in ((1, 1, 'o'), (0, 0, '#')):
            for y, r in enumerate(rows):
                for x, c in enumerate(r):
                    if c == '#' and 0 <= y0 + y + dy < h and 0 <= x0 + x + dx < w: g[y0 + y + dy][x0 + x + dx] = k
    return [''.join(r) for r in g], KEYS


def soft(m, bone, x, y, z, w, h, d, ramp, back=None, mode='soft', r=2):
    """A box with its edges taken off."""
    m.box(bone, (x + r, y, z + .5), (w - 2 * r, h, d - 1), ramp, mode)
    m.box(bone, (x, y + r, z + .5), (w, h - 2 * r, d - 1), ramp, mode)
    m.box(bone, (x + r / 2, y + r / 2, z), (w - r, h - r, d), ramp, mode, back=back)


def buckle(m, bone, x, y, z):
    m.box(bone, (x - 1.5, y - 4, z - .4), (3, 11, 1), 'strap', 'soft'); m.box(bone, (x - 2.5, y, z), (5, 4, 1.4), 'gold', 'metal'); m.box(bone, (x - 1, y + 1.3, z + .6), (2, 1.4, 1.2), 'strap', 'soft')


def small(m):
    soft(m, 'root', -16, 0, 0, 32, 27, 16, 'hide', r=3)
    m.box('root', (-12, 26, 2), (24, 2, 12), 'inside')
    soft(m, 'root', -11, 2, 15, 22, 15, 5, 'hide', back=face(20, 13, emblem=True), r=2)  # the pocket with the Z
    for s in (-1, 1):
        soft(m, 'root', 16 * s - (0 if s > 0 else 4), 2, 3, 4, 13, 10, 'strap', r=1); m.box('root', (16.2 * s - (0 if s > 0 else 4.2), 13, 2.6), (4.2, 3, 10.8), 'hide', 'soft')
    m.box('root', (-16.4, -.6, .4), (32.8, 3, 15.4), 'strap', 'soft')
    m.bone('lid', 'root', (0, 27, 1))
    soft(m, 'lid', -17, 26, -.5, 34, 7, 18.5, 'strap', r=2)
    m.box('lid', (-15.5, 16, 15.6), (31, 13, 2.2), 'strap', 'soft', back=face(31, 13, 'ZYTHER', top=3))
    m.box('lid', (-5, 33, 5), (2, 3, 3), 'gold', 'metal'); m.box('lid', (3, 33, 5), (2, 3, 3), 'gold', 'metal'); m.box('lid', (-5, 35.5, 5), (10, 2, 3), 'hide', 'soft')
    for x in (-13, 13): buckle(m, 'root', x, 9, 15.6)


def large(m):
    soft(m, 'root', -20, 0, 0, 40, 38, 20, 'blue', r=3)
    m.box('root', (-16, 37, 2), (32, 2, 16), 'inside')
    soft(m, 'root', -15, 3, 19, 30, 18, 6, 'blue', back=face(28, 16, emblem=True), r=2)
    m.box('root', (-15.5, 17, 19), (31, 4, 7), 'deep', 'soft')
    for s in (-1, 1):
        soft(m, 'root', 20 * s - (0 if s > 0 else 6), 2, 3, 6, 17, 14, 'deep', r=2); m.box('root', (20.2 * s - (0 if s > 0 else 6.4), 17, 2.5), (6.4, 3, 15), 'gold', 'metal')
        m.box('root', (22 * s - 2, 20, 6), (4, 11, 4), 'wine' if s > 0 else 'wool', 'cloth'); m.box('root', (22 * s - 1, 31, 7), (2, 3, 2), 'gold', 'metal')  # a flask, a scroll
    m.box('root', (-20.5, -.8, .4), (41, 4, 19.6), 'deep', 'soft')
    for x in (-19, 15): m.box('root', (x, -.9, 16.5), (4, 5, 4.2), 'gold', 'metal')
    m.bone('lid', 'root', (0, 38, 1))
    soft(m, 'lid', -21, 37, -.5, 42, 8, 23, 'deep', r=2)
    m.box('lid', (-20.5, 24, 19.6), (41, 16, 2.4), 'deep', 'soft', back=face(41, 16, 'ZYTHER', FONT5, top=3, sides=False))
    for x in (-20, 17): m.box('lid', (x, 23.4, 19.4), (3, 2, 3), 'gold', 'metal')
    # the blanket rolled up on top
    for a, b in ((0, 8), (1.5, 11), (3, 10)): m.box('lid', (-18, 45 + (11 - b) / 2, 4 + a), (36, b, 14 - 2 * a), 'wine', 'cloth')
    for s in (-1, 1): m.box('lid', (18 * s - .5, 47, 8), (1, 7, 6), 'wool', 'cloth'); m.box('lid', (18 * s - 1, 49.4, 10), (2, 2.2, 2), 'wine', 'soft')
    for x in (-11, 8): m.box('lid', (x, 44.6, 3.4), (3, 12, 15.2), 'strap', 'soft'); m.box('lid', (x - .5, 48, 18.2), (4, 4, 1.4), 'gold', 'metal')
    for x in (-17, 17): buckle(m, 'root', x, 12, 19.6)


PACKS = {  # what fits in, its name, the armour it is worth, its size on the ground
    'pack_small': dict(draw=small, slots=27, ar='حقيبة زايثر الصغيرة', cover=3, box=(.95, .8), scale=1.5, back=(13.6, 9)),
    'pack_large': dict(draw=large, slots=54, ar='حقيبة زايثر الكبيرة', cover=5, box=(1.15, 1.1), scale=1.4, back=(12.2, 9)),
}
mc = lambda n: f'minecraft:{n}'
RECIPES = {
    'pack_small': (['LGL', 'LCL', 'LDL'], dict(L=mc('leather'), G=mc('gold_block'), C=mc('chest'), D=mc('diamond_block'))),
    'pack_large': (['LGL', 'DSD', 'LEL'], dict(L=mc('leather'), G=mc('gold_block'), S=mc('undyed_shulker_box'), D=mc('diamond_block'), E=mc('ender_chest'))),
}


def straps(m, w):
    """Over the shoulders and down the chest."""
    for s in (-1, 1):
        x = s * 11 - 2.5
        m.box('root', (x, 56, -10.6), (5, 41, 1.4), 'strap' if w == 32 else 'deep', 'soft'); m.box('root', (x, 96.2, -10.6), (5, 1.6, 20), 'strap' if w == 32 else 'deep', 'soft')
        m.box('root', (x - .5, 74, -11.2), (6, 5, 1.2), 'gold', 'metal')


def save(k, p):
    """One picture, two models: standing on the ground, and hanging on the bone 'body' of whoever wears it."""
    m = Pack(k); p['draw'](m); own = {b: len(v['cubes']) for b, v in m.bones.items()}; w = m.bones['root']['cubes'][1]['size'][0]
    straps(m, w)
    W, order = 256, sorted(range(len(m.faces)), key=lambda i: (-m.faces[i].height, -m.faces[i].width))
    while True:
        x = y = row = 0; at = {}
        for i in order:
            fw, fh = m.faces[i].size
            if x + fw > W: x, y, row = 0, y + row, 0
            at[i] = (x, y); x += fw; row = max(row, fh)
        if y + row <= W: break
        W *= 2
    im = Image.new('RGBA', (W, W)); [im.paste(m.faces[i], q) for i, q in at.items()]
    os.makedirs(f'{RP}/textures/nations/pack', exist_ok=True); im.save(f'{RP}/textures/nations/pack/{k}.png', optimize=True)
    def bones(move, worn):
        out = [{'name': 'body', 'pivot': [0, 24, 0]}] if worn else []
        for b in m.bones.values():
            cubes = [{'origin': [round(o / D + v, 3) for o, v in zip(q['origin'], (0, 0, 0) if n >= own[b['name']] else move)], 'size': [round(v / D, 3) for v in q['size']],
                      'uv': {s: {'uv': list(at[i]), 'uv_size': list(m.faces[i].size)} for s, i in q['uv'].items()}} for n, q in enumerate(b['cubes']) if worn or n < own[b['name']]]
            parent = b['parent'] or ('body' if worn else None)
            out.append({'name': b['name'] if not worn else f'pack_{b["name"]}', **({'parent': parent if not worn or parent == 'body' else f'pack_{parent}'} if parent else {}), 'pivot': [round(v / D + a, 3) for v, a in zip(b['pivot'], move)], 'cubes': cubes})
        return out
    head = lambda n: {'description': {'identifier': f'geometry.nations_{n}', 'texture_width': W, 'texture_height': W, 'visible_bounds_width': 4, 'visible_bounds_height': 4, 'visible_bounds_offset': [0, 1, 0]}}
    y, z = p['back'][0], p['back'][1] / D
    put(f'{RP}/models/entity/{k}.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [{**head(k), 'bones': bones((0, 0.15, -2.2), False)}, {**head(f'{k}_worn'), 'bones': bones((0, y, z), True)}]})
    put(f'{RP}/attachables/{k}.json', {'format_version': '1.10.0', 'minecraft:attachable': {'description': {'identifier': f'nations:{k}', 'materials': {'default': 'armor', 'enchanted': 'armor_enchanted'},
        'textures': {'default': f'textures/nations/pack/{k}', 'enchanted': 'textures/misc/enchanted_actor_glint'}, 'geometry': {'default': f'geometry.nations_{k}_worn'}, 'render_controllers': ['controller.render.armor']}}})
    return W


def files(k, p):
    a = f'animation.nations.{k}'
    put(f'{RP}/animations/{k}.animation.json', {'format_version': '1.8.0', 'animations': {f'{a}.live': {'loop': True, 'bones': {'root': {'scale': 'variable.pop'}, 'lid': {'rotation': ['72.0 * variable.lid', 0, 0]}}}}})
    put(f'{RP}/entity/{k}.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {'identifier': f'nations:{k}', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': f'textures/nations/pack/{k}'},
        'geometry': {'default': f'geometry.nations_{k}'}, 'animations': {'live': f'{a}.live'}, 'render_controllers': ['controller.render.default'],
        'scripts': {'scale': str(p['scale']), 'initialize': ['variable.lid = 0.0;', 'variable.pop = 0.0;'], 'animate': ['live'],
            'pre_animation': ["variable.lid = variable.lid + (query.property('nations:open') - variable.lid) * math.min(1.0, query.delta_time * 9.0);", 'variable.pop = math.min(1.0, variable.pop + query.delta_time * 5.0);']}}}})
    still = {'minecraft:physics': {'has_gravity': False, 'has_collision': False}}
    put(f'{BP}/entities/{k}.json', {'format_version': FMT, 'minecraft:entity': {
        'description': {'identifier': f'nations:{k}', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'misc', 'properties': {'nations:open': {'type': 'int', 'range': [0, 1], 'default': 0, 'client_sync': True}}},
        'component_groups': {'nations:held': still, 'nations:put': {'minecraft:physics': {}}},
        'components': {'minecraft:type_family': {'family': ['nations_pack', 'inanimate']}, 'minecraft:collision_box': {'width': p['box'][0], 'height': p['box'][1]}, 'minecraft:health': {'value': 1000, 'max': 1000}, 'minecraft:fire_immune': {}, 'minecraft:persistent': {},
            'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:inventory': {'container_type': 'minecart_chest', 'inventory_size': p['slots'], 'can_be_siphoned_from': False}, 'minecraft:conditional_bandwidth_optimization': {}},
        'events': {'nations:hold': {'add': {'component_groups': ['nations:held']}}, 'nations:put': {'add': {'component_groups': ['nations:put']}}}}})
    put(f'{BP}/items/{k}.json', {'format_version': '1.26.30', 'minecraft:item': {'description': {'identifier': f'nations:{k}', 'menu_category': {'category': 'items'}}, 'components': {
        'minecraft:icon': {'textures': {'default': f'nations_{k}'}}, 'minecraft:display_name': {'value': f'item.nations:{k}.name'}, 'minecraft:max_stack_size': 1, 'minecraft:wearable': {'slot': 'slot.armor.chest', 'protection': p['cover']}, 'minecraft:interact_button': 'البس الحقيبة'}}})
    rows, key = RECIPES[k]
    put(f'{BP}/recipes/{k}.json', {'format_version': '1.20.10', 'minecraft:recipe_shaped': {'description': {'identifier': f'nations:{k}'}, 'tags': ['crafting_table'], 'pattern': rows, 'key': {a: {'item': v} for a, v in key.items()}, 'unlock': [{'item': mc('leather')}], 'result': {'item': f'nations:{k}', 'count': 1}}})


def photos(three):
    """The item pictures: photographs of the models."""
    with tempfile.TemporaryDirectory() as d:
        json.dump([dict(out=f'{d}/{k}.png', w=256, h=256, cy=.42 if k == 'pack_small' else .54, lift=.75, dist=2.5 if k == 'pack_small' else 2.95, list=[dict(n=k, scale=p['scale'], yaw=-28)]) for k, p in PACKS.items()], open(f'{d}/s.json', 'w'))
        subprocess.run(['node', f'{os.path.dirname(os.path.abspath(__file__))}/bossview/packs.cjs', three, f'{d}/s.json'], check=True)
        for k in PACKS:
            im = Image.open(f'{d}/{k}.png').convert('RGBA'); im = im.crop(im.getbbox()); n = max(im.size) + 8; o = Image.new('RGBA', (n, n)); o.paste(im, ((n - im.width) // 2, (n - im.height) // 2))
            o = o.resize((64, 64), Image.LANCZOS); o.putalpha(o.getchannel('A').point(lambda v: 255 if v > 110 else 0)); o.save(f'{RP}/textures/nations/items/{k}.png', optimize=True)


def main():
    for k, p in PACKS.items(): print(k, save(k, p), 'px'); files(k, p)
    if len(sys.argv) > 1: photos(sys.argv[1])


if __name__ == '__main__': main()
