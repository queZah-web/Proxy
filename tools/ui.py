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
import font as PX
from build import NAME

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
    """xy and size in units. Arabic is written with the pack's own pixel font, like everything the game writes."""
    if size < 20:
        k = K * (1.5 if size > 8 else 1); t = PX.render(text, k, fill[:3]); x, y = xy[0] * K, xy[1] * K
        x -= {'r': t.width, 'm': t.width / 2, 'l': 0}[anchor[0]]; y -= t.height * .5
        if shadow: im.alpha_composite(PX.render(text, k, (24, 18, 8) if fill[0] < 120 else (0, 0, 0)), (round(x + k), round(y + k)))
        return im.alpha_composite(t, (round(x), round(y)))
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
# the game reads a piece like "4,123,456" as the number 4 unless a colour code is in front before the cut
def text_cut(src, a, n): return f"(('§z' + ('%.{a + n}s' * {src})) - ('%.{a}s' * {src}))"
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


def value(src, a, n, x, y, w, colour, align='left', shadow=True, h=10):
    return at({'type': 'label', 'text': '#text', 'localize': False, 'shadow': shadow, 'text_alignment': align, 'color': colour,
               'bindings': bind(src, text_cut(src, a, n) if n else f"({src} - ('%.{a}s' * {src}))", '#text')}, x, y, w, h, 5)


WHITE = [1, 1, 1]
T, S, P = '#hud_title_text_string', '#hud_subtitle_text_string', '#title_text'
# the columns of the passport, after its mark
COLS = dict(nat=(3, 1), role=(4, 1), money=(5, 14), bank=(19, 14), rank=(33, 5), kd=(38, 10), people=(48, 6), name=(54, 0))


# ---------------------------------------------------------------- the dashboards
# Place, size and order are those of the owner's SMP add-on: a black panel at half
# strength, 8 units off the middle of the side, a name, a line, small lines.
# Every height is a plain number. ("100%c" is the SUM of the children: with columns
# side by side it made the panel two and three times as tall as its text.)
PITCH = 10.15  # from one line to the next: 10 * 0.92 + 0.95, for Latin and Arabic alike
PIXELS = dict(Z='11111 00001 00010 00100 01000 10000 11111', Y='10001 10001 01010 00100 00100 00100 00100', T='11111 00100 00100 00100 00100 00100 00100', H='10001 10001 10001 11111 10001 10001 10001',
              E='11111 10000 10000 11110 10000 10000 11111', R='11110 10001 10001 11110 10100 10010 10001', K='10001 10010 10100 11000 10100 10010 10001', I='111 010 010 010 010 010 111',
              N='10001 11001 10101 10011 10001 10001 10001', G='01110 10001 10000 10111 10001 10001 01110', D='11110 10001 10001 10001 10001 10001 11110', O='01110 10001 10001 10001 10001 10001 01110',
              M='10001 11011 10101 10101 10001 10001 10001', S='01111 10000 10000 01110 00001 00001 11110', **{' ': '00 00 00 00 00 00 00'})


def logo(text, name='logo'):
    """The server's name in pixel letters: first word gold, the rest white. Returns its size in units."""
    glyphs = [PIXELS[c].split() for c in text.upper()]; w, q = sum(len(g[0]) + 1 for g in glyphs), 4
    im = Image.new('RGBA', (w * q, 8 * q)); d = ImageDraw.Draw(im)
    for dx, shade in ((1, True), (0, False)):
        x, word = 0, 0
        for c, g in zip(text, glyphs):
            word += c == ' '
            for y, row in enumerate(g):
                t = y / 6; top, low = ((255, 236, 150), (240, 164, 40)) if not word else ((255, 255, 255), (196, 208, 226))
                fill = (18, 14, 8, 210) if shade else tuple(round(m + (n - m) * t) for m, n in zip(top, low)) + (255,)
                for i, on in enumerate(row):
                    if on == '1': X, Y = (x + i) * q + dx * 2, y * q + dx * 2; d.rectangle([X, Y, X + q - 1, Y + q - 1], fill=fill)
            x += len(g[0]) + 1
    save(im, name)
    return w, 8


def lines(text, align, colour=WHITE, bindings=None, scale=0.92):
    """All columns of a panel share size and spacing, so their lines stay level."""
    c = {'type': 'label', 'text': text, 'size': ['100%', 'default'], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'text_alignment': align, 'color': colour,
         'shadow': True, 'localize': False, 'layer': 4, 'font_scale_factor': scale, 'line_padding': 0.95}
    if bindings: c['bindings'] = bindings
    return c


def image(tex, x, y, w, h, layer=2, alpha=1, bindings=None):
    c = {'type': 'image', 'texture': tex, 'size': [w, h], 'offset': [x, y], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'layer': layer, 'alpha': alpha, 'keep_ratio': False}
    if bindings: c['bindings'] = bindings
    return c


HEADROOM, FOOTROOM = 16, 13


def panel(side, width, head, rows, columns, shown, foot=None, aside=False):
    """head: a control for the title; columns: controls of the body, one line each PITCH."""
    inner, body = width - 8, round(rows * PITCH)
    height = HEADROOM + body + (FOOTROOM if foot else 3)
    text = lambda t, scale: {'type': 'label', 'text': t, 'size': ['default', 'default'], 'anchor_from': 'center', 'anchor_to': 'center', 'text_alignment': 'center', 'shadow': True, 'localize': False, 'layer': 4, 'font_scale_factor': scale}
    controls = [{'band': image('textures/smp/board_black', 0, 0, width, 13, 1, 0.45)},
                {'head': {'type': 'panel', 'size': [width, 13], 'offset': [0, 0], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'layer': 4, 'controls': [{'t': text(head, 1.0) if isinstance(head, str) else head}]}},
                {'rule': image(f'{TEX}/line', 0, 13, width, 1)},
                {'body': {'type': 'panel', 'size': [inner, body], 'offset': [4, HEADROOM], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'layer': 2, 'controls': columns}}]
    if foot: controls += [{'rule2': image(f'{TEX}/line', 0, height - 12, width, 1, alpha=0.6)},
                          {'foot': {'type': 'panel', 'size': [width, 11], 'offset': [0, height - 11], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'layer': 4, 'controls': [{'t': text(foot, 0.8)}]}}]
    return {'type': 'image', 'texture': 'textures/smp/board_black', 'alpha': 0.5, 'keep_ratio': False, 'anchor_from': f'{side}_middle', 'anchor_to': f'{side}_middle',
            'offset': [(-112 if aside else -8) if side == 'right' else 8, -29 if aside else 9], 'size': [width, height], 'layer': 40, 'bindings': shown, 'controls': controls}


# in the order of values() in board.js; the first line is the player's own name
NAMES = [('', ''), ('الدولة', 'items/name_tag'), ('الرتبة', 'items/nether_star'), ('الفلوس', 'items/emerald'), ('الخزينة', 'items/gold_ingot'), ('القتل', 'items/diamond_sword'),
         ('الموت', 'items/bone'), ('K/D', 'items/bow_standby'), ('وقت اللعب', 'items/clock_item'), ('المتصلين', 'ui/FriendsIcon')]
GROUPS = [1, 3, 5, 8]  # a faint line above these rows
WIDTHS = dict(a=98, b=114, c=130, d=150)
ASIDE = dict(zip('abcd', 'efgh'))  # the same panel, left of the touch buttons
HEAD = 12  # nd~, the width, how far the notification has faded, whose bar, its step, its percent, the arm's strength, the saturation


def right_board(code, aside):
    w = WIDTHS[code]; inner = w - 8
    names = lines('§7' + '\n§7'.join(n for n, _ in NAMES), 'right'); names['size'] = ['100% - 10px', 'default']
    lw, lh = logo(NAME)
    cols = [{f's{g}': image(f'{TEX}/line', 0, round(g * PITCH - 0.6, 2), inner, 0.5, alpha=0.35)} for g in GROUPS]
    cols += [{f'i{i}': image(f'textures/{t}', inner - 8, round(i * PITCH + 0.8, 2), 8, 8, 4)} for i, (_, t) in enumerate(NAMES) if t]
    cols += [{'names': names}, {'values': lines('#text', 'left', bindings=[{'binding_name': S, 'binding_name_override': '#text', 'binding_type': 'global'}])}]
    head = {'type': 'image', 'texture': f'{TEX}/logo', 'size': [lw, lh], 'anchor_from': 'center', 'anchor_to': 'center', 'layer': 4}
    return panel('right', w, head, len(NAMES), cols, bind(T, has(T, 'nd~' + (ASIDE[code] if aside else code)), '#visible'), '§7/menu §8• §7/shop §8• §7/ah', aside)


STEPS = 'abcdefghi'  # as in notice.js: fully there, then eight frames of fading


def note():
    """One line above the hearts: the end of the title, more and more transparent."""
    rows = []
    for i, s in enumerate(STEPS):
        rows.append({f'n_{s}': {'type': 'label', 'text': '#text', 'color': WHITE, 'shadow': True, 'localize': False, 'text_alignment': 'center', 'size': ['100%', 'default'], 'anchor_from': 'bottom_middle', 'anchor_to': 'bottom_middle',
            'alpha': round(1 - i / 9, 3), 'layer': 2, 'bindings': bind(T, f"({T} - ('%.{HEAD}s' * {T}))", '#text') + [{'binding_type': 'view', 'source_property_name': f"({cut(T, 4, 1)} = '{s}')", 'target_property_name': '#visible'}]}})
    return {'type': 'panel', 'size': [236, 12], 'anchor_from': 'bottom_middle', 'anchor_to': 'bottom_middle', 'offset': [0, -62], 'layer': 45, 'controls': rows}


def charge():
    """Java's attack indicator (strike.js), in the owner's picture of it: a lying sword of 16x4 pixels nine under the
    crosshair's middle, filling from the handle to the tip; full, with somebody in reach, a green cross stands below."""
    dark, light, white = (218, 218, 236), (234, 236, 243), (255, 255, 255)
    sword = {(x, y): c for y in (1, 2) for x, c in enumerate([(62, 44, 28), (88, 66, 30), (107, 80, 34)])} | {(3, y): (107, 107, 107) for y in range(4)}
    sword |= {(x, 1): dark if x < 10 else light if x < 13 else white for x in range(4, 16)} | {(x, 2): light if x < 6 else white for x in range(4, 14)}
    cross = {(8, 4): (32, 222, 24), (7, 5): (12, 146, 8), (8, 5): (14, 174, 8), (9, 5): (18, 206, 10), (8, 6): (24, 132, 18)}
    kids = []
    for i, c in enumerate('abcdefghijp'):
        im = Image.new('RGBA', (16, 8))
        for (x, y), col in sword.items(): im.putpixel((x, y), col + (255,) if x < 16 * i / 10 else (58, 58, 60, 170))
        if c == 'p':
            for at_, col in cross.items(): im.putpixel(at_, col + (255,))
        save(im, f'charge_{c}')
        kids.append({f'c_{c}': {**image(f'{TEX}/charge_{c}', 0, 0, 16, 8, 1), 'bindings': bind(T, f"({cut(T, 10, 1)} = '{c}')", '#visible')}})
    return {'type': 'panel', 'size': [16, 8], 'anchor_from': 'center', 'anchor_to': 'center', 'offset': [0, 13], 'layer': 44, 'controls': kids, 'bindings': bind(T, has(T, 'nd~'), '#visible')}


def saturation():
    """The owner's golden outline round the drumsticks: as many as there is saturation, from the right like the food itself."""
    rows = ['..xx.....', '.x..x....', 'x....x...', 'x.....x..', '.x....x..', '..x...x..', '...xxx.xx', '......x.x', '......xx.']
    whole = Image.new('RGBA', (9, 9))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == 'x': whole.putpixel((x, y), (255, 214, 64, 255) if y < 3 else (214, 170, 40, 255))
    half = whole.copy(); half.paste((0, 0, 0, 0), (0, 0, 4, 9)); kids = []
    for n in range(1, 21):
        im = Image.new('RGBA', (81, 9))
        for i in range((n + 1) // 2):
            p = half if n % 2 and i == n // 2 else whole; im.alpha_composite(p, (72 - 8 * i, 0))
        save(im, f'sat_{LETTERS[n - 1]}')
        kids.append({f's_{LETTERS[n - 1]}': {**image(f'{TEX}/sat_{LETTERS[n - 1]}', 0, 0, 81, 9, 1), 'bindings': bind(T, f"({cut(T, 11, 1)} = '{LETTERS[n - 1]}')", '#visible')}})
    return {'type': 'panel', 'size': [81, 9], 'layer': 5, 'controls': kids, 'bindings': bind(T, has(T, 'nd~'), '#visible')}


BOSS, LETTERS = 'textures/nations/boss', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
BARS, PARTS = LETTERS[:20], 50  # as in bossbar.js: whose bar, and how much of it is lost


def boss_bar():
    """The chief's own bar (tools/bars.py) under the top edge, lower where the touch buttons are, like the game's own."""
    is_ = lambda i, c: bind(T, f"({cut(T, i, 1)} = '{c}')", '#visible')
    # inside each chief's own part: alone it would show whenever the game reads '-' its own way
    percent = {**at({'type': 'label', 'text': '#text', 'localize': False, 'shadow': True, 'text_alignment': 'right', 'color': WHITE, 'bindings': bind(T, text_cut(T, 7, 3), '#text')}, 65, 30, 40, 10, 9)}
    kids = [{f'b_{c}': {'type': 'panel', 'size': [200, 52], 'anchor_from': 'top_left', 'anchor_to': 'top_left', 'layer': 1, 'bindings': is_(5, c), 'controls': [
        {'bust': {**image(f'{BOSS}/bust_{c}', 68, 0, 64, 40, 1), 'uv': '@hud.nations_beat', 'uv_size': [128, 80]}},
        {'full': image(f'{BOSS}/full_{c}', 25, 31, 150, 8, 2)}, {'frame': image(f'{BOSS}/bar_{c}', 0, 0, 200, 52, 6)}, {'percent': dict(percent)}]}} for c in BARS]
    kids += [{f'l_{LETTERS[i]}': image(f'{BOSS}/lost', 175 - 3 * i, 31, 3 * i, 8, 4, bindings=is_(6, LETTERS[i]))} for i in range(1, PARTS)]
    pad = lambda h, on: {'type': 'panel', 'size': ['100%', h], 'visible': on, 'bindings': [{'binding_name': on, 'binding_name_override': '#visible', 'binding_condition': 'always'}]}
    shown = {'type': 'panel', 'size': [200, 52], 'anchor_from': 'top_middle', 'anchor_to': 'top_middle', 'offset': [0, 2], 'layer': 38, 'controls': kids, 'bindings': bind(T, f"({has(T, 'nd~')} and (not ({cut(T, 5, 1)} = '-')))", '#visible')}
    return {'nations_beat': {'anim_type': 'flip_book', 'initial_uv': [0, 0], 'frame_count': 10, 'frame_step': 128, 'fps': 8, 'reversible': True, 'easing': 'linear'}, 'nations_bar': shown,
            'nations_boss': {'type': 'stack_panel', 'orientation': 'vertical', 'size': ['100%', '100%'], 'controls': [{'p1': pad(20, '#boss_hud_padding')}, {'p2': pad('15%', '#boss_hud_touch_padding')}, {'bar': {'type': 'panel', 'size': ['100%', 56], 'controls': [{'b@hud.nations_bar': {}}]}}]}}


def hud():
    save(Image.new('RGBA', (8, 8)), 'clear')  # the status line stands on nothing, like the notifications
    line = Image.new('RGBA', (128, 1))
    for x in range(128): line.putpixel((x, 0), PALE + (round(255 * min(1, 1.6 * (1 - abs(x / 63.5 - 1)))),))
    save(line, 'line')
    boards = {f'nations_right_{ASIDE[c] if a else c}': right_board(c, a) for a in (False, True) for c in WIDTHS} | {'nations_note': note(), 'nations_charge': charge()}
    chief = boss_bar()
    return {'namespace': 'hud',
            # titles with the mark are the dashboards' post, not something to read
            'hud_title_text': {'bindings': bind(T, lacks(T, 'nd~'), '#visible')},
            'hud_actionbar_text': {'texture': f'{TEX}/clear', 'offset': [0, '50%-88px']}, **boards, **chief,
            # over the game's own drumsticks, wherever each screen layout has them
            'nations_sat': saturation(), **{name: {'modifications': [{'array_name': 'controls', 'operation': 'insert_back', 'value': [{'nations_food': {'type': 'panel', 'size': [81, 9], 'anchor_from': corner, 'anchor_to': corner, 'offset': place, 'layer': 5,
                'bindings': [{'binding_name': '#show_survival_ui', 'binding_name_override': '#visible'}], 'controls': [{'sat@hud.nations_sat': {}}]}}]}]}
                for name, corner, place in (('centered_gui_elements_at_bottom_middle', 'top_left', [100, 9]), ('centered_gui_elements_at_bottom_middle_touch', 'top_left', [120, 9]), ('not_centered_gui_elements', 'top_right', [-2, 2]))},
            'root_panel': {'modifications': [{'array_name': 'controls', 'operation': 'insert_back', 'value': [{f'{b}@hud.{b}': {}} for b in [*boards, 'nations_boss']]}]}}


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
    c, x0 = COLS, PW - IDW - 5
    im = frame(PW, PH, 250, 20)
    write(im, (x0 - 10, 9.5), 'خدمات المواطن', 10, PALE)
    # the holder's page
    page = rounded(IDW * K, (PH - 10) * K, 3 * K, grad(IDW * K, (PH - 10) * K, (250, 240, 214), (232, 214, 172), 255))
    d = ImageDraw.Draw(page)
    for r in range(12, 210, 7):  # guilloche, like real paper
        d.ellipse([(58 - r) * K, (150 - r * .6) * K, (58 + r) * K, (150 + r * .6) * K], outline=(214, 190, 140, 255), width=1)
    d.rectangle([0, 0, page.width, 17 * K], fill=(122, 26, 34)); d.line([0, 17 * K, page.width, 17 * K], fill=GOLD, width=5)
    write(page, (IDW / 2 - 4, 8), 'جواز سفر', 10, PALE, 'mm')
    labels = [('الاسم', 'name'), ('الرتبة', 'role'), ('فلوسي', 'money'), ('الخزينة', 'bank'), ('ترتيب الثروة', 'rank'), ('المواطنين', 'people'), ('قتل وموت', 'kd')]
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
        kids.append({f'v_{k}': value(P, *c[k], x0 + 6, y0 + i * step + 1, 78, dark, shadow=False)})
    # the tiles
    for name, a, b, line in (('tile', (38, 60, 104), (24, 40, 74), (86, 112, 164)), ('tile_on', (66, 98, 160), (40, 64, 112), PALE)):
        t = rounded(56 * K, 40 * K, 3 * K, grad(56 * K, 40 * K, a, b, 255)); ImageDraw.Draw(t).rounded_rectangle([1, 1, t.width - 2, t.height - 2], 3 * K, outline=line, width=3); save(t, name)
        t = rounded(24 * K, 24 * K, 3 * K, grad(24 * K, 24 * K, a, b, 255)); ImageDraw.Draw(t).rounded_rectangle([1, 1, t.width - 2, t.height - 2], 3 * K, outline=line, width=3); save(t.resize((48, 48), Image.LANCZOS), 'row' + name[4:], 8)
    grid = at({'type': 'grid', 'grid_dimensions': [3, 4], 'grid_item_template': 'server_form.nations_tile', 'collection_name': 'form_buttons',
               'bindings': [{'binding_name': '#form_button_length', 'binding_name_override': '#maximum_grid_items'}]}, 5, 22, 174, 168, 2)
    kids += [{'grid': grid},
             {'note': at({'type': 'label', 'text': '#form_text', 'bindings': [{'binding_name': '#form_text'}], 'localize': False, 'shadow': True, 'color': WHITE, 'text_alignment': 'center', 'font_scale_factor': 0.8}, 7, 191, 168, 20, 4)},
             {'close@common.close_button': {'anchor_from': 'top_right', 'anchor_to': 'top_right', 'offset': [-7, 6], 'layer': 30}}]
    screen = {'type': 'panel', 'size': [PW, PH], 'layer': 2, 'controls': kids}
    tile = {'type': 'panel', 'size': [58, 42], 'controls': [
        {'press': button([56, 40], 'tile', 'tile_on')},
        {'icon': picture([16, 16], anchor_from='top_middle', anchor_to='top_middle', offset=[0, 4])},
        {'text': caption(anchor_from='top_middle', anchor_to='top_middle', offset=[0, 21], size=[54, 'default'], text_alignment='center', font_scale_factor=0.8)}]}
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
    write(im, (800 / K, 545 / K), NAME, 128 / K, PALE, 'mm')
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
