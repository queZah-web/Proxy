#!/usr/bin/env python3
"""Draws the dashboards, the passport and a menu from the resource pack's own JSON,
with the texts the scripts really sent, and checks that every value lands in its row.

  DUMP=<dir> node --import ./tests/mock/hooks.mjs tests/run.mjs   # writes <dir>/ui.json
  python3 tests/ui_preview.py <dir>/ui.json <out.png> <vanilla resource_pack> <arabic .ttf>

It is a stand-in for the game's renderer: positions and pictures are exact, the font is not."""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RP = f'{ROOT}/addon/nations_rp'
data, dest, vanilla, font = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], sys.argv[4]
K = 4


def num(s):
    """The game turns a computed text that begins like a number into that number: "4,123,456" becomes 4."""
    m = re.match(r'\s*-?\d+', s); return T(m[0].strip()) if m else T(s)


class T(str):  # the few string operations JSON UI has
    def __mul__(s, o): return num(o[:int(re.fullmatch(r'%\.(\d+)s', s)[1])])
    def __sub__(s, o): return num(s.replace(o, '')) if o else s
    def __add__(s, o): return T(str(s) + o)


def ev(expr, env):
    code = re.sub(r"'([^']*)'", lambda m: f'T({m[1]!r})', expr)
    code = re.sub(r'#(\w+)', lambda m: f'E[{m[1]!r}]', code).replace(' = ', ' == ')
    return eval(code, {'T': T, 'E': env})


def picture(tex):
    for base in (RP, vanilla):
        for ext in ('.png', '.tga'):
            if os.path.exists(f'{base}/{tex}{ext}'): return Image.open(f'{base}/{tex}{ext}').convert('RGBA')
    raise SystemExit(f'missing picture {tex}')


COL = {'n': (180, 104, 77), '6': (255, 170, 0), '7': (170, 170, 170), 'a': (85, 255, 85), 'c': (255, 85, 85), 'e': (255, 255, 85), 'f': (255, 255, 255)}
def label(im, x, y, w, text, colour, align, shadow):
    d, c = ImageDraw.Draw(im), tuple(round(v * 255) for v in colour)
    for i, line in enumerate(text.split('\n')):
        for m in re.findall('§(.)', line): c = COL.get(m, c)
        line = re.sub('§.', '', line).strip(); line = re.sub('[\ue000-\uf8ff]', '', line)
        ar = any('\u0600' <= ch <= '\u06ff' for ch in line)
        f = ImageFont.truetype(font if ar and not re.search('[!-~]', line) else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 7 * K if ar else 27)
        px = x * K if align == 'left' else (x + w / 2) * K if align == 'center' else (x + w) * K
        kw = {'direction': 'rtl', 'language': 'ar'} if ar else {}
        a = {'left': 'l', 'center': 'm', 'right': 'r'}[align] + 'm'
        if shadow: d.text((px + 3, (y + 5 + i * 10) * K + 3), line, font=f, fill=(0, 0, 0, 160), anchor=a, **kw)
        d.text((px, (y + 5 + i * 10) * K), line, font=f, fill=c, anchor=a, **kw)


def paste(im, p, x, y, w, h):
    p = p.resize((round(w * K), round(h * K)), Image.LANCZOS); layer = Image.new('RGBA', im.size); layer.paste(p, (round(x * K), round(y * K))); im.alpha_composite(layer)


def tall(node, env):  # the height of a stack or of its text
    h = node['size'][1]
    if isinstance(h, int): return h
    if node['type'] == 'label': return round(9.4 * len(env.get('text', node['text']).split('\n')) + 1)
    kids = [next(iter(k.values())) for k in node['controls']]
    return (sum if node['type'] == 'stack_panel' else max)(tall(k, live(k, env)) for k in kids) + (6 if '+' in h else 0)


def live(node, env):
    env = dict(env)
    for b in node.get('bindings', []):
        if b.get('binding_type') == 'view': env[b['target_property_name'][1:]] = ev(b['source_property_name'], env)
        elif b.get('binding_name_override') == '#text': env['text'] = env[b['binding_name'][1:]]
    if node.get('type') == 'label' and not node['text'].startswith('#'): env['text'] = node['text']
    return env


def draw(im, node, x, y, env, out):
    env = live(node, env)
    if env.pop('visible', True) is False: return
    size = node.get('size', [0, 0])
    if node.get('type') == 'image': paste(im, picture(node['texture']), x, y, *size)
    if node.get('type') == 'label':
        t = env.get('text', '') if node['text'] != '#form_text' else env['form_text']; out.append(re.sub('§.', '', t).strip())
        label(im, x, y, size[0], t, node['color'], node.get('text_alignment', 'left'), node.get('shadow'))
    for kid in sorted(node.get('controls', []), key=lambda k: next(iter(k.values())).get('layer', 0)):
        (name, k), = kid.items()
        if '@' in name or k.get('type') == 'grid' or name == 'list': continue
        ox, oy = k.get('offset', [0, 0]); draw(im, k, x + ox, y + oy, {a: v for a, v in env.items() if a != 'text'}, out)


GLYPH = Image.open(f'{RP}/font/glyph_E3.png').convert('RGBA')
def text(im, x, y, w, t, base, align, scale=1.0, step=9.4):
    """Lines the way the game writes them: colours by code, icons from the glyph page."""
    d = ImageDraw.Draw(im)
    for i, line in enumerate(t.split('\n')):
        runs, c = [], tuple(round(v * 255) for v in base)
        for part in re.split('(§.|[\ue300-\ue3ff] ?)', line):
            if not part: continue
            if part[0] == '§': c = COL.get(part[1], {'8': (110, 110, 110), 'b': (85, 255, 255)}.get(part[1], c)) if part[1] not in 'lz' else c
            else: runs += [(q, c) for q in re.split('([\u0600-\u06ff][\u0600-\u06ff ،]*)', part) if q]
        def piece(p):
            if '\ue300' <= p[0] <= '\ue3ff': g = ord(p[0]) - 0xe300; return GLYPH.crop((g % 16 * 16, g // 16 * 16, g % 16 * 16 + 16, g // 16 * 16 + 16)).resize((15 * K, 15 * K), 0), 14
            ar = any('\u0600' <= ch <= '\u06ff' for ch in p); f = ImageFont.truetype(font if ar else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', round((6.6 if ar else 6.7) * K * scale))
            kw = {'direction': 'rtl', 'language': 'ar'} if ar else {}; return (f, kw), f.getlength(p, **kw) / K
        got = [(p, c, *piece(p)) for p, c in runs]; total = sum(g[3] for g in got)
        # a line that starts with a flag runs from the left, as the owner's screenshot shows
        px = x if align == 'left' else x + (w - total) / 2 if align == 'center' else x + w - total
        cy = y + i * step + 5
        for p, c, how, wide in got:
            if isinstance(how, Image.Image): im.alpha_composite(how, (round(px * K), round((cy - 7.5) * K)))
            else:
                for off, col in ((3, (0, 0, 0)), (0, c)): d.text((px * K + off, cy * K + off), p, font=how[0], fill=col, anchor='lm', **how[1])
            px += wide


def place(node, X, Y, W, H, size):
    """Top left corner of a control inside its parent."""
    side = {'left': 0, 'middle': .5, 'right': 1, 'top': 0, 'bottom': 1, 'center': .5}
    def point(name):
        if name == 'center': return .5, .5
        a, b = name.split('_'); return (side[b], side[a]) if a in ('top', 'bottom') else (side[a], .5)
    (fx, fy), (tx, ty) = point(node.get('anchor_from', 'center')), point(node.get('anchor_to', 'center')); ox, oy = node.get('offset', [0, 0])
    return X + W * fx - size[0] * tx + ox, Y + H * fy - size[1] * ty + oy


def dash(im, node, env, X, Y, W, H, out, name='', alpha=1):
    env = live(node, env)
    if not env.pop('visible', True): return
    w, h = node['size']
    if isinstance(w, str): w = W if w == '100%' else W - float(re.fullmatch(r'100% - (\d+)px', w)[1]) if '%' in w else W
    if node['type'] == 'label': h = {'top_left': len(env['text'].split('\n')) * PITCH, 'center': PITCH, 'bottom_middle': PITCH}[node['anchor_from']]
    assert not isinstance(h, str), (name, h, 'heights are plain numbers: "100%c" adds up columns that stand side by side')
    x, y = place(node, X, Y, W, H, (w, h))
    if node['type'] == 'image':
        p = picture(node['texture']).resize((max(1, round(w * K)), max(1, round(h * K))), Image.NEAREST if '/items/' in node['texture'] else Image.LANCZOS)
        if node['texture'].endswith('board_black'): p = Image.new('RGBA', p.size, (0, 0, 0, 255))  # nine slices in the game: plain black with cut corners
        p.putalpha(p.getchannel('A').point(lambda v: round(v * node.get('alpha', 1)))); layer = Image.new('RGBA', im.size); layer.paste(p, (round(x * K), round(y * K))); im.alpha_composite(layer)
    if node['type'] == 'label':
        out[name] = env['text']; text(im, x, y, w, env['text'], node.get('color', [1, 1, 1]), node['text_alignment'], node.get('font_scale_factor', 1), PITCH)
    # nothing may stand outside its panel
    if node['type'] != 'label' and name: assert x >= X - 4.1 and y >= Y - .5 and x + w <= X + W + 4.1 and y + h <= Y + H + 1.1, (name, x, y, w, h, X, Y, W, H)
    for kid in sorted(node.get('controls', []), key=lambda k: next(iter(k.values())).get('layer', 0)):
        (n, k), = kid.items(); dash(im, k, {a: v for a, v in env.items() if a != 'text'}, x, y, w, h, out, n)


PITCH = 10.15
hud, form = (json.load(open(f'{RP}/ui/{n}.json', encoding='utf8')) for n in ('hud_screen', 'server_form'))
env = {'hud_title_text_string': T(data['title']), 'hud_subtitle_text_string': T(data['subtitle'])}
assert ev(hud['hud_title_text']['bindings'][1]['source_property_name'], env) is False, 'the big title must stay hidden'
assert ev(hud['hud_title_text']['bindings'][1]['source_property_name'], {'hud_title_text_string': T('hello')}) is True, 'other titles still show'
W, H = 480, 216  # a phone, as on the owner's screenshots
plain = lambda v: re.sub('§.', '', v)
boards = {k: v for k, v in hud.items() if k.startswith('nations_right_')}


def screen_of(env):
    b = Image.open(f'{ROOT}/docs/hub.png').convert('RGBA'); k = max(W * K / b.width, H * K / b.height); b = b.resize((round(b.width * k) + 1, round(b.height * k) + 1), Image.LANCZOS)
    im = b.crop((0, (b.height - H * K) // 2, W * K, (b.height - H * K) // 2 + H * K)); r, l = {}, {}
    assert sum(live(v, env)['visible'] for v in boards.values()) == 1, 'one right panel at a time'
    for v in boards.values(): dash(im, v, env, 0, 0, W, H, r)
    dash(im, hud['nations_left'], env, 0, 0, W, H, l)
    dash(im, hud['nations_note'], env, 0, 0, W, H, told := {}); env['told'] = told
    glass = Image.new('RGBA', im.size); pad = ImageDraw.Draw(glass)  # where the touch buttons are
    for x, y in ((375, 87), (423, 65), (375, 131), (423, 110), (423, 153)): pad.rectangle([x * K, y * K, (x + 41) * K, (y + 41) * K], fill=(150, 150, 150, 70), outline=(30, 30, 30, 160), width=6)
    im.alpha_composite(glass); return im, r, l


def full(title): return data['title'][:14] + title[14] + data['title'][15:112] + title[112:]  # this dashboard with that notification
sold, refused = data['shots']
screen, r, l = screen_of(env := {**env, 'hud_title_text_string': T(full(sold))})
assert list(env['told']) == ['n_a'] and env['told']['n_a'].endswith(sold[112:]), env['told']
faded = {}; dash(Image.new('RGBA', (W * K, H * K)), hud['nations_note'], {**env, 'hud_title_text_string': T(data['title'][:14] + 'e' + data['title'][15:])}, 0, 0, W, H, faded); assert list(faded) == ['n_e']
none = {}; dash(Image.new('RGBA', (W * K, H * K)), hud['nations_note'], {**env, 'hud_title_text_string': T(data['title'][:14] + '-' + data['title'][15:])}, 0, 0, W, H, none); assert not none
t = full(refused); beside, _, _ = screen_of({**env, 'hud_title_text_string': T(t[:3] + 'abcdefgh'['abcd'.index(t[3]) + 4] + t[4:])})
assert r['values'] == data['subtitle'] and r['values'].count('\n') == r['names'].count('\n'), r
assert plain(l['sums']) == data['title'][15:110] and ''.join(k[2] for k in l if len(k) == 3 and k[0] == 'n') == data['title'][6:14] and [v.count('\n') for v in l.values() if '\n' in v] == [7, 7], l
assert sum(live(next(iter(k.values())), env).get('visible', False) for k in hud['nations_left']['controls'][3]['body']['controls'][:8]) == 1, "the player's own nation is marked"


def form_shot(f, kind):
    env = {'title_text': T(f['raw']), 'form_text': T(f['b'])}
    vis = [ev(next(iter(c.values()))['bindings'][-1]['source_property_name'], env) for c in form['long_form']['controls']]
    assert vis.count(True) == 1 and vis[{'pass': 2, 'menu': 3}[kind]], (kind, vis)
    node = form[{'pass': 'nations_pass', 'menu': 'nations_menu'}[kind]]; w, h = node['size']
    im, out = Image.new('RGBA', (w * K, h * K)), []
    draw(im, node, 0, 0, env, out)
    if kind == 'pass':
        for i, b in enumerate(f['buttons']):
            x, y = 5 + i % 3 * 58 + 1, 22 + i // 3 * 42 + 1
            paste(im, picture('textures/nations/ui/tile'), x, y, 56, 40); paste(im, picture(b['icon']), x + 20, y + 3, 16, 16); label(im, x, y + 20, 56, b['t'], (1, 1, 1), 'center', True)
    else:
        for i, b in enumerate(f['buttons'][:6]):
            y = 32 + i * 29
            p = picture('textures/nations/ui/row').resize((96, 96)); bar = Image.new('RGBA', (212 * K, 27 * K)); 
            for sx, dx, sw, dw in ((0, 0, 32, 32), (32, 32, 32, 212 * K - 64), (64, 212 * K - 32, 32, 32)):
                for sy, dy, sh, dh in ((0, 0, 32, 32), (32, 32, 32, 27 * K - 64), (64, 27 * K - 32, 32, 32)): bar.paste(p.crop((sx, sy, sx + sw, sy + sh)).resize((dw, dh)), (dx, dy))
            im.alpha_composite(bar, (8 * K, y * K)); paste(im, picture(b['icon']) if b.get('icon') else picture('textures/nations/ui/dot'), 196, y + 4, 18, 18)
            n = len(b['t'].split('\n')); label(im, 12, y + 13 - 5 * n, 180, b['t'], (1, 1, 1), 'right', True)
    return im, out


pas, out = form_shot(data['pass'], 'pass'); raw = data['pass']['raw']
assert out[1:] == [raw[54:], raw[5:19].strip(), raw[19:33].strip(), raw[33:38].strip(), raw[48:54].strip(), raw[38:48].strip()], out
men, _ = form_shot(data['menu'], 'menu')
sheet = Image.new('RGBA', (screen.width, screen.height * 2 + pas.height + 90), (24, 28, 38, 255))
sheet.paste(screen, (0, 0)); sheet.paste(beside, (0, screen.height + 20)); top = screen.height * 2 + 60
sheet.alpha_composite(pas, (20, top)); sheet.alpha_composite(men.resize((round(men.width * .72), round(men.height * .72))), (pas.width + 30, top + 60))
sheet.convert('RGB').save(dest); print('ui ok', dest)
