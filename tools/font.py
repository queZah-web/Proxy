#!/usr/bin/env python3
"""The pixel font of the pack (addon/nations_rp/font): the owner's own pages, and the
Persian and Kurdish letters they lack, drawn from the strokes of their neighbours.
glyph_00 repeats the Latin letters and digits: a line with Arabic in it takes them from there.

  python3 tools/font.py <font folder of the owner's add-on>

Importing it gives render(): text drawn with those pages, for the pictures and the previews."""
import os, re, sys, unicodedata
from PIL import Image, ImageDraw, ImageFont
FONT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'addon/nations_rp/font')
PAGES = ('06', 'FB', 'FE')
S = 32  # texels of a cell
_pages = {}


def page(name):
    if name not in _pages: _pages[name] = Image.open(f'{FONT}/{name}.png').convert('RGBA')
    return _pages[name]


def cell(im, i):
    s = im.width // 16; return im.crop((i % 16 * s, i // 16 * s, i % 16 * s + s, i // 16 * s + s))


# where default8 keeps what is not ASCII
LATIN = {0x00: 'ÀÁÂÈÊËÍÓÔÕÚßãõğİ', 0x80: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»', 0xF1: '±', 0xF6: '÷', 0xF8: '°', 0xFA: '·', 0xFD: '²'}


# ---------------------------------------------------------------- the missing letters
def complete(src):
    pg = {k: Image.open(f'{src}/glyph_{k}.png').convert('RGBA') for k in PAGES}
    get = lambda u: {(x, y) for y in range(S) for x in range(S) if cell(pg['%02X' % (u >> 8)], u & 255).getpixel((x, y))[3] > 100}
    def put(u, dots):
        c = Image.new('RGBA', (S, S))
        for x, y in dots:
            if 0 <= x < S and 0 <= y < S: c.putpixel((x, y), (255, 255, 255, 255))
        pg['%02X' % (u >> 8)].paste(c, (u % 16 * S, (u & 255) // 16 * S))
    block = lambda x, y, w=3, h=3: {(x + a, y + b) for a in range(w) for b in range(h)}
    under = lambda x, y=25: block(x - 5, y) | block(x + 2, y) | block(x - 1, y + 4)
    # gaf: the open kaf with a second bar over its arm
    arm, base = get(0xFB90), {p for p in get(0xFB8E) if p[0] <= 24 and (p[1] >= 19 or (p[1] >= 14 and p[0] <= 7))}
    bar = block(6, 4, 5) | block(10, 2, 5) | block(14, 0, 6)
    tail = {p for p in get(0xFB8F) if p[1] >= 20 and p[0] > 20}
    for u, d in ((0x6AF, arm | base), (0xFB92, arm | base), (0xFB93, arm | base | tail), (0xFB94, arm), (0xFB95, get(0xFB91))): put(u, d | bar)
    # che: hah with three dots
    for u, of, d in ((0x686, 0x62D, None), (0xFB7A, 0xFEA1, None), (0xFB7B, 0xFEA2, 'final'), (0xFB7C, 0xFEA3, 'join'), (0xFB7D, 0xFEA4, 'join')):
        dots = under(14) if d == 'join' else block(11, 19) | block(15, 19) | block(13, 22, 3, 2) if d else block(13, 20) | block(18, 20) | block(15, 23, 4, 2)
        put(u, get(of) | dots)
    # pe: beh with three dots under it
    boat = lambda u: {p for p in get(u) if p[1] >= 14 or (p[1] >= 12 and (p[0] < 7 or p[0] > 22))}
    for u, d in ((0x67E, boat(0xFE99)), (0xFB56, boat(0xFE99)), (0xFB57, boat(0xFE9A)), (0xFB58, boat(0xFE9B)), (0xFB59, boat(0xFE9C))): put(u, d | under(15))
    # zhe: reh under the three dots of theh
    three = {(x + 2, y - 4) for x, y in get(0xFE99) if y <= 13 and 9 <= x <= 19}
    for u, of in ((0x698, 0x631), (0xFB8A, 0xFEAD), (0xFB8B, 0xFEAE)): put(u, get(of) | three)
    # veh and the Kurdish letters look like their nearest relative rather than like nothing
    for u, of in ((0x6A4, 0x641), (0x6D5, 0x647), (0x6CE, 0x64A), (0x6C6, 0x648), (0x695, 0x631), (0x6B5, 0x644), (0xFB6A, 0xFED1), (0xFB6B, 0xFED2), (0xFB6C, 0xFED3), (0xFB6D, 0xFED4)): put(u, get(of))
    os.makedirs(FONT, exist_ok=True)
    for k in PAGES: pg[k].save(f'{FONT}/glyph_{k}.png', optimize=True)
    small = Image.open(f'{src}/default8.png').convert('RGBA'); small.save(f'{FONT}/default8.png', optimize=True)
    spots = {c: i for start, line in LATIN.items() for i, c in enumerate(line, start)}; wide = Image.new('RGBA', (16 * S, 16 * S))
    for u in range(33, 256):
        c = chr(u); i = u if u < 127 else spots.get(c, spots.get(unicodedata.normalize('NFD', c)[0], ord(unicodedata.normalize('NFD', c)[0]) if ord(unicodedata.normalize('NFD', c)[0]) < 127 else None))
        if i is not None: wide.paste(cell(small, i), (u % 16 * S, u // 16 * S))
    wide.save(f'{FONT}/glyph_00.png', optimize=True)


# ---------------------------------------------------------------- drawing with it
# letter -> first presentation form, how many forms (2: joins only to the right, 4: to both sides)
FORMS = {}
def _forms():
    u = 0xFE80
    for ch, n in zip('ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي', (1, 2, 2, 2, 2, 4, 2, 4, 2, 4, 4, 4, 4, 4, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2, 2, 4)): FORMS[ch] = (u, n); u += n
    FORMS.update({'پ': (0xFB56, 4), 'چ': (0xFB7A, 4), 'ژ': (0xFB8A, 2), 'گ': (0xFB92, 4)})
_forms()
JOINED = {u + k for u, n in FORMS.values() for k in ((1,) if n == 2 else (1, 3) if n == 4 else ())} | {0xFEF6, 0xFEF8, 0xFEFA, 0xFEFC, 0x640}
LAM = {'آ': 0xFEF5, 'أ': 0xFEF7, 'إ': 0xFEF9, 'ا': 0xFEFB}
arabic = lambda ch: '\u0600' <= ch <= '\u06ff'


def shape(word):
    """Arabic letters joined, in the order they stand from left to right."""
    out, i, joined = [], 0, False
    while i < len(word):
        ch = word[i]; u, n = FORMS.get(ch, (ord(ch), 0))
        if ch == 'ل' and i + 1 < len(word) and word[i + 1] in LAM: out.append(LAM[word[i + 1]] + joined); joined = False; i += 2; continue
        after = n == 4 and i + 1 < len(word) and FORMS.get(word[i + 1], (0, 0))[1] >= 2 or (ch == 'ـ')
        out.append(u + (0 if n < 2 else (3 if joined else 2) if after else int(joined))); joined = bool(after); i += 1
    return out[::-1]


def order(text):
    """Code points from left to right for one line. A line with Arabic in it runs from the right."""
    if not any(map(arabic, text)): return [ord(c) for c in text]
    runs = re.findall('[\u0600-\u06ff]+|[:،!؟?.]+(?= |$)|[^\u0600-\u06ff ]+(?: +[^\u0600-\u06ff ]+)*| +', text); out = []
    for r in reversed(runs): out += shape(r) if arabic(r[0]) else [ord({'(': ')', ')': '('}.get(c, c)) if len(r) == 1 else ord(c) for c in r]
    return out


def glyph(u):
    """-> picture (white), its texels for one unit of the screen, the left edge and how far the next one stands."""
    if u == 32: return None, 1, 0, 4
    low = u < 256; name = f'glyph_{u >> 8:02X}'
    if not os.path.exists(f'{FONT}/{name}.png'):  # the game's own page: any font will do for a picture
        c = Image.new('RGBA', (64, 64)); ImageDraw.Draw(c).text((0, 56), chr(u), font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 56), fill=(255, 255, 255, 255), anchor='ls'); return c, 8, 0, 7
    c = cell(page(name), u & 255); per = c.width / 8; box = c.getbbox()
    if not box: return None, 1, 0, 0
    # joined letters touch, so nothing is added after them
    left = 0 if low else box[0]; return c, per, left, (box[2] - left) / per + (1 if low else 0 if u in JOINED else .8)


def width(text, scale=1): return sum(glyph(u)[3] for u in order(text)) * scale


def render(text, size, colour=(255, 255, 255)):
    """One line; `size` = pixels for one unit of the screen (capital letters are 7 units high)."""
    seq = [glyph(u) for u in order(text)]; H = 12
    im = Image.new('RGBA', (max(1, round(sum(g[3] for g in seq) * size) + 2), round(H * size))); x = 0
    for c, per, left, wide in seq:
        if c:
            k = size / per; w, h = max(1, round(c.width * k)), max(1, round(c.height * k)); m = c.resize((w, h), Image.NEAREST if k >= 1 else Image.LANCZOS)
            ink = Image.new('RGBA', m.size, tuple(colour) + (255,)); ink.putalpha(m.getchannel('A')); layer = Image.new('RGBA', im.size); layer.paste(ink, (round((x - left / per) * size), round(2 * size))); im.alpha_composite(layer)
        x += wide
    return im


if __name__ == '__main__': complete(sys.argv[1])
