#!/usr/bin/env python3
"""The looks of the mod: pictures and JSON UI of the dashboards, the passport and the menus.

  python3 tools/ui.py --font <any bold Arabic .ttf>

Writes textures/nations/ui, ui/hud_screen.json and the parts of ui/server_form.json
that are not the chest screen. Labels that never change are drawn into the pictures;
the game only writes the values, which arrive in columns (scripts/board.js)."""
import argparse, json, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
import flags as F

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = f'{ROOT}/addon/nations_rp'
OUT, TEX = f'{RP}/textures/nations/ui', 'textures/nations/ui'
K = 4  # texels for one unit of the screen
AR = dict(germany='ألمانيا', russia='روسيا', mongolia='منغوليا', china='الصين', turkey='تركيا', japan='اليابان', egypt='مصر', iraq='العراق')
ORDER = ['germany', 'russia', 'mongolia', 'turkey', 'china', 'egypt', 'iraq', 'japan']  # as in config.js
CODES = 'abcdefgh'
NAVY, DEEP, GOLD, PALE, INK, SOFT = (13, 24, 46), (8, 15, 30), (236, 184, 72), (255, 226, 150), (52, 38, 22), (168, 184, 210)

# ---------------------------------------------------------------- drawing
FONT = LATIN = None


def new(w, h, c=(0, 0, 0, 0)): return Image.new('RGBA', (w * K, h * K), c)


def write(im, xy, text, size, fill, anchor='rm', shadow=True):
    """xy and size in units; Arabic is shaped by raqm."""
    f = ImageFont.truetype(FONT if any(ord(c) > 0x600 for c in text) else LATIN, round(size * K))
    rtl = {'direction': 'rtl', 'language': 'ar'} if any(ord(c) > 0x600 for c in text) else {}
    d, (x, y) = ImageDraw.Draw(im), (xy[0] * K, xy[1] * K)
    if shadow: d.text((x + 2, y + 2), text, font=f, fill=(0, 0, 0, 150), anchor=anchor, **rtl)
    d.text((x, y), text, font=f, fill=fill, anchor=anchor, **rtl)


def grad(w, h, top, bottom, alpha):
    im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([0, y, w, y], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)) + (alpha,))
    return im


def rounded(w, h, r, fill):
    """fill: an image of the full size, cut to round corners."""
    m = Image.new('L', (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 2 - 1, h * 2 - 1], r * 2, fill=255)
    m = m.resize((w, h), Image.LANCZOS)
    out = Image.new('RGBA', (w, h)); out.paste(fill, (0, 0), m)
    return out


def frame(w, h, alpha=214, head=0):
    """Navy panel with a thin gold line and brighter corners."""
    W, H = w * K, h * K
    im = rounded(W, H, 3 * K, grad(W, H, NAVY, DEEP, alpha))
    d = ImageDraw.Draw(im)
    if head:
        im.paste(rounded(W, H, 3 * K, grad(W, H, (34, 58, 104), (20, 36, 68), 240)).crop((0, 0, W, head * K)), (0, 0))
        for x in range(W):
            t = 1 - abs(x / W * 2 - 1)
            d.line([x, head * K - 3, x, head * K - 1], fill=tuple(round(a + (b - a) * t) for a, b in zip((20, 36, 68), GOLD)) + (240,))
    d.rounded_rectangle([1, 1, W - 2, H - 2], 3 * K, outline=GOLD + (150,), width=2)
    c = 9 * K
    for sx in (0, 1):
        for sy in (0, 1):
            box = (0 if not sx else W - c, 0 if not sy else H - c, c if not sx else W, c if not sy else H)
            corner = Image.new('RGBA', (W, H)); ImageDraw.Draw(corner).rounded_rectangle([1, 1, W - 2, H - 2], 3 * K, outline=PALE + (255,), width=4)
            piece = corner.crop(box); im.paste(piece, box[:2], piece)
    return im


def flagpic(n, w, h):
    im = Image.new('RGBA', (w * K, h * K), (10, 14, 24, 255))
    im.paste(F.flag(n, w * K - 4, h * K - 4).convert('RGBA'), (2, 2))
    return im


def icon(name, size):
    import build
    return build.ss(size * K, getattr(build, name), 8)


def save(im, name, nine=0):
    os.makedirs(OUT, exist_ok=True)
    im.save(f'{OUT}/{name}.png', optimize=True)
    if nine: json.dump({'nineslice_size': nine, 'base_size': list(im.size)}, open(f'{OUT}/{name}.json', 'w'))


# ---------------------------------------------------------------- JSON UI helpers
def cut(src, a, n): return f"(('%.{a + n}s' * {src}) - ('%.{a}s' * {src}))"
def has(src, mark): return f"(not (({src} - '{mark}') = {src}))"
def lacks(src, mark): return f"(({src} - '{mark}') = {src})"
def bind(src, expr, target, collection=None):
    names = [src] if isinstance(src, str) else src
    b = [{'binding_name': s, 'binding_type': 'global'} for s in names]
    if names == ['#title_text']: b = [{'binding_name': '#title_text'}]
    return b + [{'binding_type': 'view', 'source_property_name': expr, 'target_property_name': target}]


def at(c, x, y, w, h, layer=1, **more):
    return {**c, 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'offset': [x, y], 'size': [w, h], 'layer': layer, **more}


def pic(tex, x, y, w, h, layer=1, bindings=None):
    c = at({'type': 'image', 'texture': f'{TEX}/{tex}'}, x, y, w, h, layer)
    if bindings: c['bindings'] = bindings
    return c


def value(src, expr, x, y, w, colour, align='left', shadow=True, h=10):
    # the colour in front also keeps the game from reading the text as a number
    return at({'type': 'label', 'text': '#text', 'localize': False, 'shadow': shadow, 'text_alignment': align, 'color': colour,
               'bindings': bind(src, f"('§z' + {expr})", '#text')}, x, y, w, h, 5)


T, S, P = '#hud_title_text_string', '#hud_subtitle_text_string', '#title_text'
WHITE, YELLOW, MINT, ROSE = [1, 1, 1], [1, 0.87, 0.4], [0.55, 1, 0.65], [1, 0.62, 0.55]
# columns after a mark of three letters and, on the screen, a switch
def cols(base): return dict(nat=(base, 1), role=(base + 1, 1), money=(base + 2, 10), bank=(base + 12, 10), rank=(base + 22, 5), kd=(base + 27, 10), more=(base + 37, None))


# ---------------------------------------------------------------- the dashboards
RW, LW = 96, 82


def right_board():
    c, rows = cols(4), [('فلوسك', 'coin', 'money', YELLOW), ('الخزينة', 'crown', 'bank', PALE_F), ('الترتيب', 'starred', 'rank', WHITE), ('قتل وموت', 'sword', 'kd', ROSE), ('المتصلين', 'globe', None, MINT)]
    h = 47 + len(rows) * 11 + 3
    im = frame(RW, h, 206, 17)
    g = icon('globe', 11); im.paste(g, ((RW - 15) * K, 3 * K), g)
    write(im, (RW - 19, 8), 'دول العالم', 9, PALE)
    d = ImageDraw.Draw(im)
    for i, (label, ic, *_ ) in enumerate(rows):
        y = 47 + i * 11
        if i % 2 == 0: d.rectangle([3 * K, y * K, (RW - 3) * K - 1, (y + 11) * K - 1], fill=(28, 45, 82, 206))
        g = icon(ic, 8); im.paste(g, ((RW - 13) * K, round((y + 1.5) * K)), g)
        write(im, (RW - 16, y + 5), label, 6.4, SOFT)
    save(im, 'board_right')
    kids = [{'back': pic('board_right', 0, 0, RW, h)},
            {'name': value(T, f"({T} - ('%.48s' * {T}))", 3, 18, RW - 6, WHITE, 'center')}]
    for i, n in enumerate(ORDER + ['none']):
        strip = rounded(90 * K, 15 * K, 2 * K, grad(90 * K, 15 * K, (40, 62, 106), (26, 42, 76), 235))
        if n != 'none':
            strip.paste(flagpic(n, 18, 12), (70 * K, round(1.5 * K))); write(strip, (67, 7), AR[n], 8.4, (255, 255, 255))
        else: write(strip, (86, 7), 'اختار دولتك', 8, PALE)
        save(strip, f'nation_{"abcdefgh-"[i]}'.replace('-', 'none'))
        kids.append({f'nation_{i}': pic(f'nation_{"abcdefgh"[i] if i < 8 else "none"}', 3, 30, 90, 15, 2, bind(T, f"({cut(T, *c['nat'])} = '{'abcdefgh-'[i]}')", '#visible'))})
    for i, (r, col) in enumerate([('مواطن', SOFT), ('وزير', (150, 220, 255)), ('الرئيس', PALE)]):
        t = new(30, 15); write(t, (2, 7), r, 6.6, col, 'lm'); save(t, f'role_{i}')
        kids.append({f'role_{i}': pic(f'role_{i}', 4, 30, 30, 15, 3, bind(T, f"({cut(T, *c['role'])} = '{i}')", '#visible'))})
    for i, (_, _, k, col) in enumerate(rows):
        kids.append({f'v_{i}': value(T, cut(T, *(c[k] if k else (c['more'][0], 7))), 6, 47 + i * 11 + 1, 56, col)})
    return {'type': 'panel', 'size': [RW, h], 'anchor_from': 'top_right', 'anchor_to': 'top_right', 'offset': [-3, 3], 'layer': 20,
            'bindings': bind(T, has(T, 'nd~1'), '#visible'), 'controls': kids}


PALE_F = [1, 0.93, 0.75]


def left_board():
    row, top = 10, 15
    h = top + 8 * row + 3
    im = frame(LW, h, 196, 14)
    g = icon('coin', 9); im.paste(g, ((LW - 13) * K, round(2.5 * K)), g)
    write(im, (LW - 16, 6.6), 'ثروة الدول', 7.6, PALE)
    d = ImageDraw.Draw(im)
    for i in range(8):
        y = top + 1 + i * row
        if i % 2: d.rectangle([3 * K, y * K, (LW - 3) * K - 1, (y + row) * K - 1], fill=(28, 45, 82, 196))
        medal = [(255, 205, 60), (205, 214, 226), (214, 140, 82)][i] if i < 3 else (44, 62, 98)
        d.ellipse([(LW - 12.5) * K, (y + .8) * K, (LW - 4.1) * K, (y + 9.2) * K], fill=medal)
        write(im, (LW - 8.2, y + 5), str(i + 1), 6, INK if i < 3 else (230, 236, 246), 'mm', False)
    save(im, 'board_left')
    mine = Image.new('RGBA', ((LW - 4) * K, row * K), (236, 184, 72, 60)); ImageDraw.Draw(mine).rectangle([0, 0, mine.width - 1, mine.height - 1], outline=GOLD + (230,), width=2)
    save(mine, 'mine')
    for n, code in zip(ORDER, CODES):
        p = new(42, row); p.paste(flagpic(n, 11, 8), (31 * K, K)); write(p, (29, 5), AR[n], 6.4, (255, 255, 255)); save(p, f'row_{code}')
    kids = [{'back': pic('board_left', 0, 0, LW, h)}]
    for i in range(8):
        y, code = top + 1 + i * row, cut(S, 4 + i * 8, 1)
        kids.append({f'mine_{i}': pic('mine', 2, y, LW - 4, row, 2, bind([S, T], f"({code} = {cut(T, 4, 1)})", '#visible'))})
        for c in CODES: kids.append({f'row_{i}{c}': pic(f'row_{c}', LW - 56, y, 42, row, 3, bind(S, f"({code} = '{c}')", '#visible'))})
        kids.append({f'v_{i}': value(S, cut(S, 5 + i * 8, 7), 4, y + 1, 34, YELLOW)})
    # over the middle: free of the stick below, the coordinates and the chat above
    return {'type': 'panel', 'size': [LW, h], 'anchor_from': 'left_middle', 'anchor_to': 'left_middle', 'offset': [3, -14], 'layer': 19,
            'bindings': bind(S, has(S, 'ns~1'), '#visible'), 'controls': kids}


def hud():
    pill = rounded(24 * K, 12 * K, 4 * K, Image.new('RGBA', (24 * K, 12 * K), NAVY + (205,)))
    ImageDraw.Draw(pill).rounded_rectangle([1, 1, pill.width - 2, pill.height - 2], 4 * K, outline=GOLD + (170,), width=2)
    save(pill.resize((48, 24), Image.LANCZOS), 'pill', 9)
    return {'namespace': 'hud',
            # titles with the mark are the dashboards' post, not something to read
            'hud_title_text': {'bindings': bind(T, lacks(T, 'nd~'), '#visible')},
            'hud_actionbar_text': {'texture': f'{TEX}/pill'},
            'nations_right': right_board(), 'nations_left': left_board(),
            # potion effects stand left of the right dashboard
            'root_panel/mob_effects_renderer': {'offset': [-(RW + 4), 24]},
            'root_panel': {'modifications': [{'array_name': 'controls', 'operation': 'insert_back', 'value': [
                {'nations_right@hud.nations_right': {}}, {'nations_left@hud.nations_left': {}}]}]}}


# ---------------------------------------------------------------- forms
BUTTONS = [{'from_button_id': a, 'to_button_id': 'button.form_button_click', 'mapping_type': m} for a, m in (('button.menu_select', 'pressed'), ('button.menu_ok', 'focused'))]
ITEM = {'binding_type': 'collection_details', 'binding_collection_name': 'form_buttons'}
def item(name, over): return {'binding_name': name, 'binding_type': 'collection', 'binding_collection_name': 'form_buttons', 'binding_name_override': over}


def button(size, face, hover):
    return {'type': 'button', 'size': size, 'layer': 1, 'default_control': 'n', 'hover_control': 'h', 'pressed_control': 'h', 'focus_enabled': True,
            'sound_name': 'random.click', 'sound_volume': 1.0, 'sound_pitch': 1.0, 'button_mappings': BUTTONS, 'bindings': [ITEM],
            'controls': [{'n': {'type': 'image', 'texture': f'{TEX}/{face}', 'size': ['100%', '100%']}}, {'h': {'type': 'image', 'texture': f'{TEX}/{hover}', 'size': ['100%', '100%']}}]}


def picture(size, **place):
    return {'type': 'image', 'size': size, 'layer': 4, **place, 'bindings': [item('#form_button_texture', '#texture'), item('#form_button_texture_file_system', '#texture_file_system'),
            {'binding_type': 'view', 'source_property_name': "(not ((#texture = '') or (#texture = 'loading')))", 'target_property_name': '#visible'}]}


def caption(**place):
    return {'type': 'label', 'text': '#text', 'localize': False, 'shadow': True, 'color': WHITE, 'layer': 4, **place, 'bindings': [item('#form_button_text', '#text')]}


PW, PH, IDW = 304, 214, 116


def passport():
    c, x0 = cols(3), PW - IDW - 5
    im = frame(PW, PH, 250, 20)
    write(im, (x0 - 10, 9.5), 'خدمات المواطن', 10, PALE)
    # the holder's page
    page = rounded(IDW * K, (PH - 10) * K, 3 * K, grad(IDW * K, (PH - 10) * K, (250, 240, 214), (232, 214, 172), 255))
    d = ImageDraw.Draw(page)
    for r in range(12, 210, 7):  # guilloche, like real paper
        d.ellipse([(58 - r) * K, (150 - r * .6) * K, (58 + r) * K, (150 + r * .6) * K], outline=(214, 190, 140, 255), width=1)
    d.rectangle([0, 0, page.width, 17 * K], fill=(122, 26, 34)); d.line([0, 17 * K, page.width, 17 * K], fill=GOLD, width=5)
    write(page, (IDW / 2 - 4, 8), 'جواز سفر', 10, PALE, 'mm')
    labels = [('الاسم', 'name'), ('الرتبة', 'role'), ('فلوسي', 'money'), ('خزينة الدولة', 'bank'), ('ترتيب الثروة', 'rank'), ('المواطنين', 'people'), ('قتل وموت', 'kd')]
    top, step = 87, 14
    for i, (t, _) in enumerate(labels):
        write(page, (IDW - 6, top + i * step + 5), t, 6.8, (120, 84, 44), shadow=False)
        d.line([6 * K, (top + i * step + 11.5) * K, (IDW - 6) * K, (top + i * step + 11.5) * K], fill=(196, 168, 116), width=2)
    write(page, (IDW / 2, PH - 10 - 9), 'P<NATIONS<<<<<<<<<', 6, (110, 84, 50), 'mm', False)
    page = rounded(page.width, page.height, 3 * K, page)
    im.paste(page, (x0 * K, 5 * K), page)
    save(im, 'passport')
    for n, code in zip(ORDER, CODES):
        b = new(104, 62); b.paste(flagpic(n, 72, 48), (16 * K, 0)); ImageDraw.Draw(b).rectangle([16 * K, 0, 88 * K - 1, 48 * K - 1], outline=GOLD, width=4)
        write(b, (52, 55), 'دولة ' + AR[n], 9, (122, 26, 34), 'mm', False); save(b, f'id_{code}')
    dark, kids = [0.2, 0.13, 0.07], [{'back': pic('passport', 0, 0, PW, PH)}]
    for i, code in enumerate(CODES): kids.append({f'id_{code}': pic(f'id_{code}', x0 + 6, 25, 104, 62, 3, bind(P, f"({cut(P, *c['nat'])} = '{code}')", '#visible'))})
    y0 = 5 + top
    for i, (r, col) in enumerate([('مواطن', INK), ('وزير', (20, 80, 130)), ('الرئيس', (150, 60, 10))]):
        t = new(50, 11); write(t, (1, 5), r, 7.4, col, 'lm', False); save(t, f'rank_{i}')
        kids.append({f'role_{i}': pic(f'rank_{i}', x0 + 5, y0 + step, 50, 11, 3, bind(P, f"({cut(P, *c['role'])} = '{i}')", '#visible'))})
    for i, (_, k) in enumerate(labels):
        if k == 'role': continue
        e = f"({P} - ('%.46s' * {P}))" if k == 'name' else cut(P, c['more'][0], 6) if k == 'people' else cut(P, *c[k])
        kids.append({f'v_{k}': value(P, e, x0 + 6, y0 + i * step + 1, 78 if k == 'name' else 56, dark, shadow=False)})
    # the tiles
    for name, a, b, line in (('tile', (38, 60, 104), (24, 40, 74), (86, 112, 164)), ('tile_on', (66, 98, 160), (40, 64, 112), PALE)):
        t = rounded(56 * K, 40 * K, 3 * K, grad(56 * K, 40 * K, a, b, 255)); ImageDraw.Draw(t).rounded_rectangle([1, 1, t.width - 2, t.height - 2], 3 * K, outline=line, width=3); save(t, name)
        t = rounded(24 * K, 24 * K, 3 * K, grad(24 * K, 24 * K, a, b, 255)); ImageDraw.Draw(t).rounded_rectangle([1, 1, t.width - 2, t.height - 2], 3 * K, outline=line, width=3); save(t.resize((48, 48), Image.LANCZOS), 'row' + name[4:], 8)
    grid = at({'type': 'grid', 'grid_dimensions': [3, 4], 'grid_item_template': 'server_form.nations_tile', 'collection_name': 'form_buttons',
               'bindings': [{'binding_name': '#form_button_length', 'binding_name_override': '#maximum_grid_items'}]}, 5, 22, 174, 168, 2)
    kids += [{'grid': grid},
             {'note': at({'type': 'label', 'text': '#form_text', 'bindings': [{'binding_name': '#form_text'}], 'localize': False, 'shadow': True, 'color': WHITE, 'text_alignment': 'center'}, 7, 191, 168, 20, 4)},
             {'close@common.close_button': {'anchor_from': 'top_right', 'anchor_to': 'top_right', 'offset': [-7, 6], 'layer': 30}}]
    screen = {'type': 'panel', 'size': [PW, PH], 'layer': 2, 'controls': kids}
    tile = {'type': 'panel', 'size': [58, 42], 'controls': [
        {'press': button([56, 40], 'tile', 'tile_on')},
        {'icon': picture([16, 16], anchor_from='top_middle', anchor_to='top_middle', offset=[0, 4])},
        {'text': caption(anchor_from='top_middle', anchor_to='top_middle', offset=[0, 21], size=[54, 'default'], text_alignment='center')}]}
    return screen, tile


MW, MH = 236, 210


def menus():
    im = frame(MW, MH, 246, 20); save(im, 'menu')
    dot = new(16, 16); ImageDraw.Draw(dot).polygon([(8 * K, 5 * K), (11 * K, 8 * K), (8 * K, 11 * K), (5 * K, 8 * K)], fill=GOLD); save(dot, 'dot')
    row = {'type': 'panel', 'size': ['100%', 29], 'controls': [
        {'press': button(['100%', 27], 'row', 'row_on')},
        {'icon': picture([18, 18], anchor_from='right_middle', anchor_to='right_middle', offset=[-6, -1])},
        {'dot': {'type': 'image', 'texture': f'{TEX}/dot', 'size': [16, 16], 'layer': 3, 'anchor_from': 'right_middle', 'anchor_to': 'right_middle', 'offset': [-7, -1],
                 'bindings': [item('#form_button_texture', '#pic'), {'binding_type': 'view', 'source_property_name': "(#pic = '')", 'target_property_name': '#visible'}]}},
        {'text': caption(anchor_from='right_middle', anchor_to='right_middle', offset=[-29, -1], size=['100% - 36px', 'default'], text_alignment='right')}]}
    rows = {'type': 'stack_panel', 'size': ['100%', '100%c'], 'orientation': 'vertical', 'anchor_from': 'top_left', 'anchor_to': 'top_left',
            'factory': {'name': 'buttons', 'control_ids': {'button': '@server_form.nations_row', 'label': '@server_form.dynamic_label', 'header': '@server_form.dynamic_header', 'divider': '@settings_common.option_group_section_divider'}},
            'collection_name': 'form_buttons', 'bindings': [{'binding_name': '#form_button_contents', 'binding_name_override': '#collection_length'}]}
    content = {'type': 'stack_panel', 'size': ['100% - 6px', '100%c'], 'orientation': 'vertical', 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'controls': [
        {'body': {'type': 'label', 'text': '#form_text', 'bindings': [{'binding_name': '#form_text'}], 'localize': False, 'shadow': True, 'color': WHITE, 'text_alignment': 'right', 'size': ['100%', 'default'], 'layer': 2}},
        {'gap': {'type': 'panel', 'size': ['100%', 5]}}, {'rows@server_form.nations_rows': {}}]}
    screen = {'type': 'panel', 'size': [MW, MH], 'layer': 2, 'controls': [
        {'back': pic('menu', 0, 0, MW, MH)},
        {'title': at({'type': 'label', 'text': '#text', 'localize': False, 'shadow': True, 'text_alignment': 'center', 'color': [1, 0.89, 0.6], 'bindings': bind(P, f"({P} - 'nl~')", '#text')}, 24, 5, MW - 48, 10, 4)},
        {'list': at({'type': 'panel', 'controls': [{'scroll@common.scrolling_panel': {
            'anchor_to': 'top_left', 'anchor_from': 'top_left', '$show_background': False, 'size': ['100%', '100%'], '$scrolling_content': 'server_form.nations_content',
            '$scroll_size': [5, '100% - 4px'], '$scrolling_pane_size': ['100% - 4px', '100% - 2px'], '$scrolling_pane_offset': [2, 0], '$scroll_bar_right_padding_size': [0, 0]}}]}, 6, 24, MW - 12, MH - 30, 3)},
        {'close@common.close_button': {'anchor_from': 'top_left', 'anchor_to': 'top_left', 'offset': [4, 3], 'layer': 30}}]}
    return screen, row, rows, content


def forms():
    path = f'{RP}/ui/server_form.json'
    old = json.load(open(path, encoding='utf8'))
    plain, chest = [next(iter(x.values())) for x in old['long_form']['controls'][:2]]
    CHEST = '§c§h§e§s§t'
    plain['bindings'] = bind(P, '(' + ' and '.join(lacks(P, m) for m in (CHEST, 'np~', 'nl~')) + ')', '#visible')
    shown = lambda m: {'bindings': bind(P, has(P, m), '#visible')}
    old['long_form']['controls'] = [{'long_form@common_dialogs.main_panel_no_buttons': plain}, {'smp_chest@server_form.smp_chest_screen': chest},
        {'nations_pass@server_form.nations_pass': shown('np~')}, {'nations_menu@server_form.nations_menu': shown('nl~')}]
    old['nations_pass'], old['nations_tile'] = passport()
    old['nations_menu'], old['nations_row'], old['nations_rows'], old['nations_content'] = menus()
    return old


def icons():
    """The pack icon, and the picture of the world in the list of worlds."""
    def ring(im, cx, cy, r, size, turn=0):
        import math
        for i, n in enumerate(ORDER):
            a = math.radians(-90 + turn + i * 45); w, h = size
            p = Image.new('RGBA', (w + 6, h + 6), GOLD + (255,)); p.paste(F.flag(n, w, h).convert('RGBA'), (3, 3))
            im.alpha_composite(p, (round(cx + r * math.cos(a) - w / 2 - 3), round(cy + r * math.sin(a) - h / 2 - 3)))
    import build
    pack = grad(512, 512, (30, 54, 104), DEEP, 255); d = ImageDraw.Draw(pack)
    d.rectangle([5, 5, 506, 506], outline=GOLD, width=10); d.ellipse([132, 132, 380, 380], outline=GOLD, width=6)
    g = build.ss(224, build.globe, 4); pack.alpha_composite(g, (144, 144)); ring(pack, 256, 256, 188, (96, 64))
    for p in ('nations_bp', 'nations_rp'): pack.resize((256, 256), Image.LANCZOS).convert('RGB').save(f'{ROOT}/addon/{p}/pack_icon.png', optimize=True)
    # the lobby as built, darkened to the sides, with the name over it
    im = Image.open(f'{ROOT}/docs/hub.png').convert('RGBA'); w, h = im.size; hh = round(w * 9 / 16); top = max(0, (h - hh) // 2)
    im = im.crop((0, top, w, min(h, top + hh))).resize((1600, 900), Image.LANCZOS)
    im.alpha_composite(grad(1600, 900, DEEP, DEEP, 95))
    band = Image.new('RGBA', (1600, 900)); d = ImageDraw.Draw(band)
    for y in range(300, 900): d.line([0, y, 1600, y], fill=DEEP + (min(235, round((y - 300) * .62)),))
    im.alpha_composite(band)
    write(im, (800 / K, 545 / K), 'دول العالم', 200 / K, PALE, 'mm')
    d = ImageDraw.Draw(im); d.line([420, 672, 1180, 672], fill=GOLD, width=5)
    for i, n in enumerate(ORDER):
        p = Image.new('RGBA', (138, 94), GOLD + (255,)); p.paste(F.flag(n, 132, 88).convert('RGBA'), (3, 3)); im.alpha_composite(p, (128 + i * 172, 730))
    ImageDraw.Draw(im).rectangle([4, 4, 1595, 895], outline=GOLD, width=9)
    im.resize((800, 450), Image.LANCZOS).convert('RGB').save(f'{ROOT}/tools/world/world_icon.jpeg', quality=90)


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('--font', required=True); a.add_argument('--latin', default='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
    o = a.parse_args(); FONT, LATIN = o.font, o.latin
    F.load_takbir(FONT)
    for name, data in (('hud_screen', hud()), ('server_form', forms())):
        with open(f'{RP}/ui/{name}.json', 'w', encoding='utf8') as f: f.write(json.dumps(data, ensure_ascii=False, indent=1) + '\n')
    icons()
    print(len(os.listdir(OUT)), 'pictures', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
