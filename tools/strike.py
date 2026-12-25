#!/usr/bin/env python3
"""Pictures, particles and the sound of a blow (scripts/strike.js): the damage in numbers and Java's sweep.

  python3 tools/strike.py      # needs pillow, numpy and ffmpeg; then tools/build.py
"""
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import font as PX
RP = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'addon/nations_rp')
OUT = f'{RP}/textures/nations/particle'
os.makedirs(OUT, exist_ok=True)

# ---- numbers: one picture holds them all, so a blow is one particle. 0..29.9 by tenths, then 30..400 whole, then more
CW, CH, COLS = 64, 24, 16
names = [f'{i / 10:g}' for i in range(300)] + [str(i) for i in range(30, 401)] + ['400+']
sheet = Image.new('RGBA', (1024, 1024))
for i, t in enumerate(names):
    ink = PX.render(t, 2, (255, 255, 255)); ink = ink.crop(ink.getbbox()); k = min(18 / ink.height, 58 / ink.width)
    if t.isdigit() or '.' in t: k = min(18 / 14 if ink.height == 14 else 18 / ink.height, 58 / ink.width)
    ink = ink.resize((max(1, round(ink.width * k)), max(1, round(ink.height * k))), Image.LANCZOS)
    cell = Image.new('RGBA', (CW, CH)); at = ((CW - ink.width) // 2, (CH - ink.height) // 2); mask = Image.new('L', (CW, CH)); mask.paste(ink.getchannel('A'), at)
    edge = Image.new('L', (CW, CH))
    for dx in (-2, -1, 0, 1, 2):
        for dy in (-2, -1, 0, 1, 2):
            if abs(dx) + abs(dy) < 4: edge = ImageChops.lighter(edge, ImageChops.offset(mask, dx, dy))
    cell.paste(Image.new('RGBA', (CW, CH), (16, 16, 20, 255)), (0, 0), edge); cell.paste(Image.new('RGBA', (CW, CH), (255, 255, 255, 255)), (0, 0), mask)
    sheet.paste(cell, (i % COLS * CW, i // COLS * CH))
sheet.save(f'{OUT}/numbers.png', optimize=True)

# ---- the sweep: eight pictures of a crescent of pixels that runs from right to left and is gone
N = 32
strip = Image.new('RGBA', (N * 8, N))
SPAN = [(0, 40), (0, 90), (0, 140), (0, 180), (15, 180), (50, 180), (95, 180), (140, 180)]  # degrees, from the right
for f, (a, b) in enumerate(SPAN):
    for y in range(N):
        for x in range(N):
            px, py = x + .5 - 16, 21 - (y + .5)
            ang = math.degrees(math.atan2(py * 1.55, px)); r = math.hypot(px, py * 1.55)
            if ang < -25 or not a - 25 * (a == 0) <= ang <= b: continue
            thick = 1.2 + 4.6 * math.sin(math.radians(min(180, max(0, (ang + 25) / 205 * 180)))) ** .8 * (1.15 - .5 * max(0, ang) / 180)
            if 15.6 - thick <= r <= 15.6:
                v = 255 if r > 15.6 - thick * .55 else 214
                strip.putpixel((f * N + x, y), (v, v, v, 255 if f < 5 else 225))
strip.save(f'{OUT}/sweep.png', optimize=True)


def particle(name, texture, life, size, uv, tint, motion=None, facing='rotate_xyz'):
    parts = {'minecraft:emitter_rate_instant': {'num_particles': 1}, 'minecraft:emitter_lifetime_once': {'active_time': 1}, 'minecraft:emitter_shape_point': {},
             'minecraft:particle_lifetime_expression': {'max_lifetime': life}, 'minecraft:particle_appearance_billboard': {'size': size, 'facing_camera_mode': facing, 'uv': uv},
             'minecraft:particle_appearance_tinting': {'color': tint}}
    if motion: parts['minecraft:particle_motion_parametric'] = {'relative_position': motion}
    data = {'format_version': '1.10.0', 'particle_effect': {'description': {'identifier': f'nations:{name}', 'basic_render_parameters': {'material': 'particles_blend', 'texture': f'textures/nations/particle/{texture}'}}, 'components': parts}}
    with open(f'{RP}/particles/{name}.particle.json', 'w', encoding='utf8') as f: f.write(json.dumps(data, indent=2) + '\n')


AGE = '(variable.particle_age / variable.particle_lifetime)'
RGB = ['variable.color.r', 'variable.color.g', 'variable.color.b']
# jumps up a little, stands, fades
grow = f'variable.size * (0.7 + 0.3 * math.min(1, {AGE} * 6))'
particle('damage', 'numbers', 0.95, [f'0.72 * {grow}', f'0.27 * {grow}'],
         {'texture_width': 1024, 'texture_height': 1024, 'uv': [f'math.mod(variable.number, {COLS}) * {CW}', f'math.floor(variable.number / {COLS}) * {CH}'], 'uv_size': [CW, CH]},
         RGB + [f'math.min(1, (1 - {AGE}) * 3)'], [0, f'0.75 * (1 - (1 - {AGE}) * (1 - {AGE}))', 0])
sweep_uv = {'texture_width': N * 8, 'texture_height': N, 'flipbook': {'base_UV': [0, 0], 'size_UV': [N, N], 'step_UV': [N, 0], 'frames_per_second': 8, 'max_frame': 8, 'stretch_to_lifetime': True, 'loop': False}}
particle('sweep', 'sweep', 0.25, [1.1, 1.1], sweep_uv, RGB + [1])
hue = lambda k: f'0.6 + 0.4 * math.cos(variable.particle_random_1 * 360 + variable.particle_age * 900 - {k})'
particle('sweep_rainbow', 'sweep', 0.25, [1.1, 1.1], sweep_uv, [hue(0), hue(120), hue(240), 1])

# ---- the air a blade cuts: noise through a band that rises and falls
rate, sec = 44100, .34; n = int(rate * sec); t = np.arange(n) / rate; rng = np.random.default_rng(7); noise = rng.standard_normal(n); low = band = 0.0; wave = np.zeros(n)
for i in range(n):
    c = 2 * math.sin(math.pi * (700 + 2600 * math.sin(math.pi * min(1, t[i] / .26)) ** 2) / rate); low += c * band; high = noise[i] - low - .5 * band; band += c * high; wave[i] = band
wave *= np.sin(np.pi * np.clip(t / sec, 0, 1)) ** 1.6; wave = (wave / np.abs(wave).max() * .8 * 32767).astype('<i2')
os.makedirs(f'{RP}/sounds/nations', exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', '4', f'{RP}/sounds/nations/sweep.ogg'], input=wave.tobytes(), check=True)
with open(f'{RP}/sounds/sound_definitions.json', 'w') as f: f.write(json.dumps({'format_version': '1.14.0', 'sound_definitions': {'nations.sweep': {'category': 'player', 'max_distance': 16, 'sounds': ['sounds/nations/sweep']}}}, indent=2) + '\n')
print(len(names), 'numbers')
