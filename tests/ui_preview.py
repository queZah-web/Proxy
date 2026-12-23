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


class T(str):  # the few string operations JSON UI has
    def __mul__(s, o): return T(o[:int(re.fullmatch(r'%\.(\d+)s', s)[1])])
    def __sub__(s, o): return T(s.replace(o, '')) if o else s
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


COL = {'6': (255, 170, 0), '7': (170, 170, 170), 'a': (85, 255, 85), 'c': (255, 85, 85), 'e': (255, 255, 85), 'f': (255, 255, 255)}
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


def draw(im, node, x, y, env, out):
    env = dict(env)
    for b in node.get('bindings', []):
        if b.get('binding_type') == 'view': env[b['target_property_name'][1:]] = ev(b['source_property_name'], env)
    if env.pop('visible', True) is False: return
    size = node.get('size', [0, 0])
    if node.get('type') == 'image': paste(im, picture(node['texture']), x, y, *size)
    if node.get('type') == 'label':
        t = env.get(node['text'][1:], ''); out.append(re.sub('§.', '', t).strip())
        label(im, x, y, size[0], t, node['color'], node.get('text_alignment', 'left'), node.get('shadow'))
    for kid in sorted(node.get('controls', []), key=lambda k: next(iter(k.values())).get('layer', 0)):
        (name, k), = kid.items()
        if '@' in name or k.get('type') == 'grid' or name == 'list': continue
        ox, oy = k.get('offset', [0, 0]); draw(im, k, x + ox, y + oy, {a: v for a, v in env.items() if a != 'text'}, out)


hud, form = (json.load(open(f'{RP}/ui/{n}.json', encoding='utf8')) for n in ('hud_screen', 'server_form'))
env = {'hud_title_text_string': T(data['title']), 'hud_subtitle_text_string': T(data['subtitle'])}
assert ev(hud['hud_title_text']['bindings'][1]['source_property_name'], env) is False, 'the big title must stay hidden'
assert ev(hud['hud_title_text']['bindings'][1]['source_property_name'], {'hud_title_text_string': T('hello')}) is True, 'other titles still show'
W, H = 480, 270
screen = Image.new('RGBA', (W * K, H * K), (110, 150, 110, 255)); d = ImageDraw.Draw(screen); d.rectangle([0, 0, W * K, 120 * K], fill=(126, 170, 226))
seen = []
r, l = hud['nations_right'], hud['nations_left']
draw(screen, r, W - r['size'][0] + r['offset'][0], r['offset'][1], env, seen)
draw(screen, l, l['offset'][0], (H - l['size'][1]) / 2 + l['offset'][1], env, seen)
t, s = data['title'], data['subtitle']
want = [t[48:]] + [t[a:b].strip() for a, b in ((6, 16), (16, 26), (26, 31), (31, 41), (41, 48))] + [s[5 + i * 8:12 + i * 8].strip() for i in range(8)]
assert seen == want, (seen, want)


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
assert out[1:] == [raw[46:], raw[5:15].strip(), raw[15:25].strip(), raw[25:30].strip(), raw[40:46].strip(), raw[30:40].strip()], out
men, _ = form_shot(data['menu'], 'menu')
sheet = Image.new('RGBA', (screen.width, screen.height + pas.height + 60), (24, 28, 38, 255))
sheet.paste(screen, (0, 0)); sheet.alpha_composite(pas, (20, screen.height + 30)); sheet.alpha_composite(men.resize((round(men.width * .72), round(men.height * .72))), (pas.width - 20 + 50, screen.height + 120))
sheet.convert('RGB').save(dest); print('ui ok', dest)
