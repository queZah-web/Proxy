#!/usr/bin/env python3
"""Generates textures and JSON, then packs dist/Nations.mcaddon.

  pip install pillow
  python3 tools/build.py --font <any bold Arabic .ttf>   # redraw the art (then tools/ui.py)
  python3 tools/build.py                                 # only repack
"""
import argparse, json, math, os, random, re, sys, zipfile
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import flags as F
import ships as Sh
import packs as Pk

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BP, RP = f'{ROOT}/addon/nations_bp', f'{ROOT}/addon/nations_rp'
VERSION = [6, 7, 0]
NAME = 'Zyther Kingdoms'  # the server's name: here once, for the packs, the dashboards and the pictures
ENGINE = [1, 26, 70]
ID = dict(bp='6a0f6b0e-53c0-4f0c-9a55-0f3d1b7a4c11', bp_data='c1d3a6de-0a6e-4a43-8f3c-6f1a7e2b9d22',
          bp_script='f2b8f5b4-7c1d-4a6e-b0d9-2e5c8a914f33', rp='0d9e2c47-1b8a-4d35-a6f2-7c4e5b3f8a44', rp_res='8e7c1f52-3a9b-4c60-9d1e-5a2f6b8c7d55')
AR = dict(germany='ألمانيا', russia='روسيا', mongolia='منغوليا', china='الصين', turkey='تركيا', japan='اليابان', egypt='مصر', iraq='العراق')


def out(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if isinstance(data, Image.Image):
        data.save(path, optimize=True)
    else:
        with open(path, 'w', encoding='utf8') as f:
            f.write(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def ss(size, fn, k=8):
    im = Image.new('RGBA', (size * k, size * k), (0, 0, 0, 0))
    fn(ImageDraw.Draw(im), size * k)
    return im.resize((size, size), Image.LANCZOS)


def star(d, cx, cy, r, c):
    d.polygon([(cx + (r if i % 2 == 0 else r * .42) * math.cos(math.radians(-90 + i * 36)),
                cy + (r if i % 2 == 0 else r * .42) * math.sin(math.radians(-90 + i * 36))) for i in range(10)], fill=c)


def coin(d, s):
    d.ellipse([s * .1, s * .1, s * .9, s * .9], fill='#b8740a'); d.ellipse([s * .16, s * .14, s * .84, s * .82], fill='#ffcf33')
    d.ellipse([s * .27, s * .25, s * .73, s * .71], fill='#eda511'); star(d, s * .5, s * .49, s * .18, '#fff0a8')
def crown(d, s):
    d.polygon([(s * x, s * y) for x, y in [(.08, .28), (.3, .5), (.5, .14), (.7, .5), (.92, .28), (.84, .82), (.16, .82)]], fill='#ffc933')
    d.rectangle([s * .16, s * .72, s * .84, s * .86], fill='#c98508')
    for x, c in [(.5, '#e23b3b'), (.3, '#3ba0e2'), (.7, '#3ba0e2')]: d.ellipse([s * (x - .05), s * .73, s * (x + .05), s * .84], fill=c)
def starred(d, s): star(d, s * .5, s * .53, s * .45, '#dfe7ee')
def sword(d, s):
    for m in (1, -1):
        g = lambda x, y: (s * (.5 + m * (x - .5)), s * y)
        d.line([g(.2, .15), g(.76, .74)], fill='#d5dde6' if m > 0 else '#aab6c3', width=int(s * .11))
        d.line([g(.6, .86), g(.88, .58)], fill='#c98508', width=int(s * .08)); d.line([g(.74, .72), g(.88, .87)], fill='#7a4a1c', width=int(s * .1))
def shield(d, s):
    d.polygon([(s * x, s * y) for x, y in [(.12, .14), (.5, .06), (.88, .14), (.84, .6), (.5, .95), (.16, .6)]], fill='#2f7d4f')
    d.polygon([(s * x, s * y) for x, y in [(.22, .22), (.5, .16), (.5, .84), (.25, .56)]], fill='#5fc486')
def globe(d, s):
    d.ellipse([s * .06, s * .06, s * .94, s * .94], fill='#2467c9')
    for p in ([(.2, .22), (.42, .14), (.52, .3), (.4, .44), (.42, .62), (.3, .7), (.16, .46)], [(.6, .2), (.8, .3), (.88, .5), (.72, .56), (.74, .76), (.6, .7), (.56, .44)]):
        d.polygon([(s * x, s * y) for x, y in p], fill='#4fb95a')
    d.ellipse([s * .4, s * .85, s * .6, s * .93], fill='#ffffff')
def passport(d, s):
    d.rounded_rectangle([s * .16, s * .05, s * .84, s * .95], s * .07, fill='#122a4f'); d.rounded_rectangle([s * .2, s * .05, s * .84, s * .9], s * .06, fill='#1f4684')
    d.ellipse([s * .33, s * .2, s * .71, s * .58], outline='#ffcf33', width=int(s * .055))
    d.line([s * .52, s * .2, s * .52, s * .58], fill='#ffcf33', width=int(s * .045)); d.line([s * .33, s * .39, s * .71, s * .39], fill='#ffcf33', width=int(s * .045))
    d.rectangle([s * .34, s * .69, s * .7, s * .75], fill='#ffcf33')


def art(font):
    F.load_takbir(font)
    T = f'{RP}/textures'
    # one texel of this page is one unit on screen and a line of text is 10 units
    # high, so the art stays 9-10 high in the middle of its 16 x 16 cell
    page = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    for i, n in enumerate(F.ORDER):
        big = F.flag(n, 480, 320)
        icon = Image.new('RGBA', (96, 96), (0, 0, 0, 0))
        ImageDraw.Draw(icon).rectangle([0, 15, 95, 80], fill=(25, 25, 30, 255))
        icon.paste(big.resize((92, 61), Image.LANCZOS), (2, 17))
        out(f'{T}/nations/flags/{n}.png', icon)
        page.paste(big.resize((13, 9), Image.LANCZOS), (i * 16 + 1, 4))
        # flag block sheet: front, back, pole
        sheet = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
        cloth = big.resize((96, 60), Image.LANCZOS)
        px = cloth.load()  # soft folds
        for y in range(60):
            for x in range(96):
                k = 1 + .1 * math.sin(x / 96 * math.pi * 4 + y * .05)
                px[x, y] = tuple(min(255, int(c * k)) for c in px[x, y])
        sheet.paste(cloth, (0, 0))
        sheet.paste(cloth if n == 'iraq' else cloth.transpose(Image.FLIP_LEFT_RIGHT), (0, 60))
        # large cloth for the flagpoles of the cities: front, then back
        # (a square page: the game cuts whatever is longer than wide)
        tall = Image.new('RGBA', (256, 256))
        front = big.resize((192, 128), Image.LANCZOS)
        tall.paste(front, (0, 0)); tall.paste(front if n == 'iraq' else front.transpose(Image.FLIP_LEFT_RIGHT), (0, 128))
        out(f'{T}/nations/blocks/panel_{n}.png', tall)
        d = ImageDraw.Draw(sheet)
        d.rectangle([100, 0, 127, 127], fill='#c9ced6'); d.rectangle([100, 0, 106, 127], fill='#8f97a3'); d.rectangle([116, 0, 119, 127], fill='#eef2f6')
        d.rectangle([100, 0, 127, 11], fill='#ffcf33')
        out(f'{T}/nations/blocks/flag_{n}.png', sheet)
    for i, fn in enumerate([coin, crown, starred, sword, shield, globe]):
        page.paste(ss(10, fn, 32), (i * 16 + 2, 16 + 3))
    out(f'{RP}/font/glyph_E3.png', page)
    out(f'{T}/nations/passport.png', ss(32, passport))
    out(f'{T}/nations/globe.png', ss(64, globe))
    out(f'{T}/nations/shield.png', ss(64, shield))
    wall = Image.new('RGBA', (32, 32), (255, 255, 255, 60)); d = ImageDraw.Draw(wall)
    for k in range(-32, 64, 16): d.line([k, 32, k + 32, 0], fill=(255, 255, 255, 190), width=3)
    d.rectangle([0, 0, 31, 31], outline=(255, 255, 255, 220))
    out(f'{T}/nations/border.png', wall)
    rows = {n: F.block_rows(n) for n in F.ORDER}
    js = '// Generated by tools/build.py: 48x32 block flags, one letter per block.\n'
    js += f'export const FLAG_BLOCKS = {json.dumps({k: v[0] for k, v in F.BLOCK.items()})};\n/** @type {{Record<string, string[]>}} */\nexport const FLAGS = {{\n'
    for n, r in rows.items(): js += f'  {n}: [\n' + ''.join(f'    "{x}",\n' for x in r) + '  ],\n'
    out(f'{BP}/scripts/flags.js', js + '};\n')


def data():
    meta = {'authors': ['queZah-web'], 'product_type': 'addon'}
    desc = '§68 دول§r، لوبي ياباني، اقتصاد ومتجر ومزاد، أحلاف وحروب. عالم 10000×10000 لبيدروك 1.26.70+'
    out(f'{BP}/manifest.json', {'format_version': 2, 'metadata': meta,
        'header': {'name': f'§l§6{NAME}§r §7v{VERSION[0]}.{VERSION[1]}', 'description': desc, 'uuid': ID['bp'], 'version': VERSION, 'min_engine_version': ENGINE},
        'modules': [{'type': 'data', 'uuid': ID['bp_data'], 'version': VERSION},
                    {'type': 'script', 'language': 'javascript', 'uuid': ID['bp_script'], 'version': VERSION, 'entry': 'scripts/main.js'}],
        'dependencies': [{'uuid': ID['rp'], 'version': VERSION}, {'module_name': '@minecraft/server', 'version': '2.12.0'}, {'module_name': '@minecraft/server-ui', 'version': '2.4.0'}]})
    out(f'{RP}/manifest.json', {'format_version': 2, 'metadata': meta,
        'header': {'name': f'§l§6{NAME}§r §7v{VERSION[0]}.{VERSION[1]}', 'description': desc, 'uuid': ID['rp'], 'version': VERSION, 'min_engine_version': ENGINE},
        'modules': [{'type': 'resources', 'uuid': ID['rp_res'], 'version': VERSION}]})
    out(f'{BP}/items/passport.json', {'format_version': '1.26.30', 'minecraft:item': {
        'description': {'identifier': 'nations:passport', 'menu_category': {'category': 'items'}},
        'components': {'minecraft:icon': {'textures': {'default': 'nations_passport'}}, 'minecraft:display_name': {'value': 'item.nations:passport.name'},
                       'minecraft:max_stack_size': 1, 'minecraft:glint': True}}})
    lang = [f'pack.name=§l§6{NAME}§r §7v{VERSION[0]}.{VERSION[1]}', f'pack.description={desc}', 'item.nations:passport.name=جواز الدول', 'action.interact.nations_ship=اصعد للسفينة', 'action.interact.nations_gun=امسك المدفع', 'action.interact.nations_chest=صندوق القذائف', 'action.interact.nations_helm=قود السفينة']
    lang += [f'{a}.nations:{k}.name={v["ar"]}' for k, v in Pk.PACKS.items() for a in ('item', 'entity')]
    lang += [f'item.nations:{k}.name={v[0]}' for k, v in Sh.ITEMS.items()] + [f'entity.nations:ship_{k}.name={s["ar"]}' for k, s in Sh.SHIPS.items()]
    terrain, sounds = {}, {'format_version': [1, 1, 0]}
    for n in F.ORDER:
        k = f'nations_flag_{n}'
        terrain[k] = {'textures': f'textures/nations/blocks/flag_{n}'}
        sounds[f'nations:flag_{n}'] = {'sound': 'cloth'}
        lang.append(f'tile.nations:flag_{n}.name=علم {AR[n]}')
        rot = lambda side, y: {'condition': f"q.block_state('minecraft:cardinal_direction') == '{side}'", 'components': {'minecraft:transformation': {'rotation': [0, y, 0]}}}
        out(f'{BP}/blocks/flag_{n}.json', {'format_version': '1.26.30', 'minecraft:block': {
            'description': {'identifier': f'nations:flag_{n}', 'menu_category': {'category': 'construction'},
                            'traits': {'minecraft:placement_direction': {'enabled_states': ['minecraft:cardinal_direction'], 'y_rotation_offset': 180}}},
            'components': {
                'minecraft:geometry': 'geometry.nations_flag',
                'minecraft:material_instances': {'*': {'texture': k, 'render_method': 'alpha_test', 'ambient_occlusion': 0.0, 'face_dimming': False}},
                'minecraft:collision_box': False,
                'minecraft:selection_box': {'origin': [-8, 0, -3], 'size': [16, 16, 6]},
                'minecraft:destructible_by_mining': {'seconds_to_destroy': 0.4},
                'minecraft:destructible_by_explosion': {'explosion_resistance': 1},
                'minecraft:light_dampening': 0},
            'permutations': [rot('north', 0), rot('west', 90), rot('south', 180), rot('east', 270)]}})
        # one tile of a 6x4 cloth; the city plans place 24 of them
        k = f'nations_panel_{n}'
        terrain[k] = {'textures': f'textures/nations/blocks/panel_{n}'}
        sounds[f'nations:panel_{n}'] = {'sound': 'cloth'}
        lang.append(f'tile.nations:panel_{n}.name=قماش علم {AR[n]}')
        out(f'{BP}/blocks/panel_{n}.json', {'format_version': '1.26.30', 'minecraft:block': {
            'description': {'identifier': f'nations:panel_{n}', 'menu_category': {'category': 'none'},
                            'states': {'nations:col': [0, 1, 2, 3, 4, 5], 'nations:row': [0, 1, 2, 3]},
                            'traits': {'minecraft:placement_direction': {'enabled_states': ['minecraft:cardinal_direction'], 'y_rotation_offset': 180}}},
            'components': {
                'minecraft:geometry': 'geometry.nations_panel_0_0',
                'minecraft:material_instances': {'*': {'texture': k, 'render_method': 'alpha_test', 'ambient_occlusion': 0.0, 'face_dimming': False}},
                'minecraft:collision_box': False,
                'minecraft:selection_box': {'origin': [-8, 0, -1], 'size': [16, 16, 2]},
                'minecraft:destructible_by_mining': {'seconds_to_destroy': 0.4},
                'minecraft:destructible_by_explosion': {'explosion_resistance': 1},
                'minecraft:light_dampening': 0},
            'permutations': [{'condition': f"q.block_state('nations:col') == {c} && q.block_state('nations:row') == {r}", 'components': {'minecraft:geometry': f'geometry.nations_panel_{c}_{r}'}}
                             for c in range(6) for r in range(4) if c or r] + [rot('north', 0), rot('west', 90), rot('south', 180), rot('east', 270)]}})
    # the colours of the pictures in the black arena: one block, a state for each
    paints = json.load(open(f'{ROOT}/tools/paints.json'))
    for i, c in enumerate(paints):
        rgb, r = [int(c[k:k + 2], 16) for k in (0, 2, 4)], random.Random(i)
        im = Image.new('RGB', (16, 16))
        im.putdata([tuple(max(0, min(255, v + d)) for v in rgb) for d in (r.randint(-3, 3) for _ in range(256))])
        out(f'{RP}/textures/nations/blocks/paint_{i}.png', im)
        terrain[f'nations_paint_{i}'] = {'textures': f'textures/nations/blocks/paint_{i}'}
    sounds['nations:paint'] = {'sound': 'stone'}
    lang.append('tile.nations:paint.name=بلوكة ملونة')
    skin = lambda i: {'minecraft:material_instances': {'*': {'texture': f'nations_paint_{i}', 'render_method': 'opaque'}}}
    out(f'{BP}/blocks/paint.json', {'format_version': '1.26.30', 'minecraft:block': {
        'description': {'identifier': 'nations:paint', 'menu_category': {'category': 'none'}, 'states': {'nations:col': list(range(16)), 'nations:row': list(range(16))}},
        'components': {'minecraft:geometry': 'minecraft:geometry.full_block', **skin(0), 'minecraft:destructible_by_mining': {'seconds_to_destroy': 2}, 'minecraft:destructible_by_explosion': {'explosion_resistance': 6}},
        'permutations': [{'condition': f"q.block_state('nations:col') == {i % 16} && q.block_state('nations:row') == {i // 16}", 'components': skin(i)} for i in range(1, len(paints))]}})
    terrain['nations_deck'] = {'textures': 'textures/nations/blocks/deck'}; sounds['nations:deck'] = {'sound': 'wood'}
    # shop pictures and spawner blocks come from the owner's SMP add-on (see smp_blocks.json)
    smp = json.load(open(f'{ROOT}/tools/smp_blocks.json', encoding='utf8'))
    terrain.update(smp['terrain'])
    for k, name in smp['names'].items():
        sounds[f'nations:{k}'] = {'sound': 'metal'}
        lang.append(f'tile.nations:{k}.name={name}')
    face = lambda u, v, w, h: {'uv': [u, v], 'uv_size': [w, h]}
    pole = {s: face(100, 0, 14, 128) for s in ('north', 'south', 'east', 'west')}
    pole.update(up=face(100, 0, 8, 8), down=face(100, 60, 8, 8))
    out(f'{RP}/models/blocks/flag.geo.json', {'format_version': '1.21.0', 'minecraft:geometry': [{
        'description': {'identifier': 'geometry.nations_flag', 'texture_width': 128, 'texture_height': 128, 'visible_bounds_width': 4, 'visible_bounds_height': 4, 'visible_bounds_offset': [0, 1, 0]},
        'bones': [{'name': 'flag', 'pivot': [0, 0, 0], 'cubes': [
            {'origin': [-7, 0, -1], 'size': [2, 30, 2], 'uv': pole},
            {'origin': [-5, 15, -0.5], 'size': [21, 14, 1], 'uv': {
                'north': face(0, 0, 96, 60), 'south': face(0, 60, 96, 60), 'west': face(94, 0, 2, 60), 'east': face(94, 0, 2, 60), 'up': face(0, 0, 96, 2), 'down': face(0, 57, 96, 2)}}]}]}]})
    # the floating text over the lobby's button: a name tag without a body
    out(f'{BP}/entities/hologram.json', {'format_version': '1.26.50', 'minecraft:entity': {
        'description': {'identifier': 'nations:hologram', 'is_spawnable': False, 'is_summonable': True, 'spawn_category': 'misc'},
        'components': {
            'minecraft:type_family': {'family': ['inanimate']}, 'minecraft:collision_box': {'width': 0.1, 'height': 0.1}, 'minecraft:health': {'value': 1, 'max': 1},
            'minecraft:damage_sensor': {'triggers': [{'cause': 'all', 'deals_damage': 'no'}]}, 'minecraft:fire_immune': {},
            'minecraft:knockback_resistance': {'value': 1.0}, 'minecraft:physics': {'has_gravity': False, 'has_collision': False},
            'minecraft:nameable': {'always_show': True, 'allow_name_tag_renaming': False}, 'minecraft:persistent': {}}}})
    out(f'{RP}/entity/hologram.entity.json', {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': 'nations:hologram', 'materials': {'default': 'entity_alphatest'}, 'textures': {'default': 'textures/nations/border'},
        'geometry': {'default': 'geometry.nations_hologram'}, 'render_controllers': ['controller.render.default']}}})
    out(f'{RP}/models/entity/hologram.geo.json', {'format_version': '1.12.0', 'minecraft:geometry': [{
        'description': {'identifier': 'geometry.nations_hologram', 'texture_width': 32, 'texture_height': 32, 'visible_bounds_width': 6, 'visible_bounds_height': 6, 'visible_bounds_offset': [0, 1, 0]},
        'bones': [{'name': 'root', 'pivot': [0, 0, 0]}]}]})
    panels = []
    for c in range(6):
        for r in range(4):
            edge = {'uv': [c * 32, r * 32], 'uv_size': [32, 2]}
            panels.append({'description': {'identifier': f'geometry.nations_panel_{c}_{r}', 'texture_width': 256, 'texture_height': 256, 'visible_bounds_width': 2, 'visible_bounds_height': 2, 'visible_bounds_offset': [0, 0.5, 0]},
                'bones': [{'name': 'cloth', 'pivot': [0, 0, 0], 'cubes': [{'origin': [-8, 0, -0.5], 'size': [16, 16, 1], 'uv': {
                    'north': {'uv': [c * 32, r * 32], 'uv_size': [32, 32]}, 'south': {'uv': [(5 - c) * 32, 128 + r * 32], 'uv_size': [32, 32]},
                    'east': edge, 'west': edge, 'up': edge, 'down': edge}}]}]})
    out(f'{RP}/models/blocks/panel.geo.json', {'format_version': '1.21.0', 'minecraft:geometry': panels})
    for axis, mode in (('x', 'emitter_transform_yz'), ('z', 'emitter_transform_xy')):
        out(f'{RP}/particles/border_{axis}.particle.json', {'format_version': '1.10.0', 'particle_effect': {
            'description': {'identifier': f'nations:border_{axis}', 'basic_render_parameters': {'material': 'particles_blend', 'texture': 'textures/nations/border'}},
            'components': {
                'minecraft:emitter_rate_instant': {'num_particles': 1}, 'minecraft:emitter_lifetime_once': {'active_time': 1}, 'minecraft:emitter_shape_point': {},
                'minecraft:particle_lifetime_expression': {'max_lifetime': 1.15},
                'minecraft:particle_appearance_billboard': {'size': [2, 1.5], 'facing_camera_mode': mode, 'uv': {'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
                'minecraft:particle_appearance_tinting': {'color': ['variable.color.r', 'variable.color.g', 'variable.color.b', 'math.sin(variable.particle_age / variable.particle_lifetime * 180) * 0.55 + 0.1']}}}})
    out(f'{RP}/textures/terrain_texture.json', {'resource_pack_name': 'nations', 'texture_name': 'atlas.terrain', 'padding': 8, 'num_mip_levels': 4, 'texture_data': terrain})
    out(f'{RP}/textures/item_texture.json', {'resource_pack_name': 'nations', 'texture_name': 'atlas.items', 'texture_data': {'nations_passport': {'textures': 'textures/nations/passport'}, **{f'nations_{k}': {'textures': f'textures/nations/items/{k}'} for k in [*Sh.ITEMS, *Pk.PACKS]}}})
    # cherry woods stand on the same green as the fields round them (the game's own is a pale yellow-green)
    out(f'{RP}/biomes/cherry_grove.client_biome.json', {'format_version': '1.21.120', 'minecraft:client_biome': {'description': {'identifier': 'minecraft:cherry_grove'}, 'components': {'minecraft:fog_appearance': {'fog_identifier': 'minecraft:fog_cherry_grove'}, 'minecraft:water_appearance': {'surface_color': '#5db7ef'}, 'minecraft:foliage_appearance': {'color': '#77ab2f'}, 'minecraft:grass_appearance': {'color': '#91bd59'}, 'minecraft:atmosphere_identifier': {'atmosphere_identifier': 'minecraft:default_atmospherics'}, 'minecraft:color_grading_identifier': {'color_grading_identifier': 'minecraft:default_color_grading'}, 'minecraft:lighting_identifier': {'lighting_identifier': 'minecraft:default_lighting'}, 'minecraft:water_identifier': {'water_identifier': 'minecraft:default_water'}, 'minecraft:ambient_sounds': {'underwater_addition': {'asset': 'ambient.underwater.additions', 'chance': 0.01}, 'underwater_loop': 'ambient.underwater.loop'}, 'minecraft:biome_music': {'music_definition': 'cherry_grove'}}}})
    out(f'{RP}/blocks.json', sounds)
    for p in (BP, RP):
        out(f'{p}/texts/languages.json', ['en_US'])
        out(f'{p}/texts/en_US.lang', '\n'.join(lang) + '\n')


def pack():
    os.makedirs(f'{ROOT}/dist', exist_ok=True)
    with zipfile.ZipFile(f'{ROOT}/dist/Nations.mcaddon', 'w', zipfile.ZIP_DEFLATED) as z:
        for base in (BP, RP):
            for d, dirs, files in os.walk(base):
                dirs.sort()
                for f in sorted(files):
                    full = os.path.join(d, f)
                    info = zipfile.ZipInfo(os.path.relpath(full, os.path.dirname(base)), (2026, 1, 1, 0, 0, 0))
                    info.compress_type = zipfile.ZIP_DEFLATED
                    z.writestr(info, open(full, 'rb').read())
    print('dist/Nations.mcaddon', os.path.getsize(f'{ROOT}/dist/Nations.mcaddon') // 1024, 'KB')


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('--font'); font = a.parse_args().font
    if font: art(font)
    data(); pack()
