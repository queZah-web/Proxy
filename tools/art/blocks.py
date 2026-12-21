"""Block textures: one family look for every machine (gunmetal casing, bevelled
frame, corner bolts, a hazard-striped foot, a status lamp) with a hand-drawn
feature in the middle that says what the machine does. `_on` variants light
the feature up and turn the lamp green."""
import random

from pix import Tex, col, mix

T = {}  # texture name (without .png) -> PIL image


def stamp(t, x0, y0, rows, legend):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch not in ". ":
                c = legend[ch]
                t.set(x0 + x, y0 + y, c)


# ------------------------------------------------------------- casing
def casing(seed, base="steel2"):
    t = Tex(base, seed)
    t.noise_fill("steel", [2, 2, 2, 3, 1], seed=seed)
    t.bevel(0, 0, 15, 15, "steel4", "steel0")
    t.bevel(1, 1, 14, 14, "steel3", "steel1")
    for x, y in ((2, 2), (12, 2), (2, 12), (12, 12)):
        t.rivet(x, y)
    return t


def hazard_foot(t, y=14):
    for x in range(1, 15):
        t.set(x, y, "hazmat4" if ((x + y) // 2) % 2 == 0 else "rubber1")


def lamp(t, on, x=13, y=3):
    t.set(x, y, "screen5" if on else "red2")
    t.set(x - 1, y, "screen3" if on else "red1")


def window(t, x0, y0, x1, y1, fill="rubber1"):
    t.bevel(x0, y0, x1, y1, "steel1", "steel5", fill=fill, inset=True)


def front(name, seed, feature, on):
    t = casing(seed)
    hazard_foot(t)
    feature(t, on)
    lamp(t, on)
    t.grime(0.06, 0.12, 0.05)
    T[name] = t.img


def both(name, seed, feature):
    front(f"bz_{name}_front", seed, feature, False)
    front(f"bz_{name}_front_on", seed, feature, True)


# ------------------------------------------------------------ features
def fan(t, on):
    window(t, 3, 3, 12, 12)
    r = random.Random(4)
    cx, cy = 7.5, 7.5
    for y in range(4, 12):
        for x in range(4, 12):
            dx, dy = x - cx, y - cy
            d = (dx * dx + dy * dy) ** 0.5
            if d > 4.2:
                continue
            import math
            a = math.atan2(dy, dx) + (0.6 if on else 0)
            blade = (math.sin(a * 4 + d * 0.7) > 0.1)
            t.set(x, y, ("steel5" if blade else "steel2") if d > 1.3 else "steel6")
    if on:
        for y in range(4, 12):
            for x in range(4, 12):
                t.set(x, y, mix(t.get(x, y), col("glass4"), 0.15))


def screen_graph(t, on):
    window(t, 2, 3, 13, 10, "screen0" if on else "rubber1")
    pts = [8, 7, 7, 5, 6, 8, 4, 6, 5, 7]
    for i, y in enumerate(pts):
        t.set(3 + i, y, "screen5" if on else "rubber3")
        t.set(3 + i, y + 1, "screen2" if on else "rubber2")
    for x in range(3, 13, 3):
        t.set(x, 9, "screen2" if on else "rubber2")
    t.rect(3, 11, 6, 12, "steel4")
    t.rect(8, 11, 9, 12, "red3" if on else "red1")
    t.rect(11, 11, 12, 12, "hazmat4")


def battery(t, on):
    for k, x0 in enumerate((3, 7, 11)):
        t.bevel(x0, 3, x0 + 2, 12, "steel5", "steel1", fill="rubber2")
        t.set(x0 + 1, 2, "steel5")
        level = (8, 6, 3)[k] if on else 0
        for y in range(12 - level, 12):
            t.set(x0 + 1, y, "screen4" if y > 6 else "screen5")


def firebox(t, on):
    window(t, 3, 4, 12, 12, "rubber0")
    for y in range(5, 12):
        for x in range(4, 12):
            if on:
                heat = (y - 5) / 6
                c = "orange4" if heat > 0.6 else "orange3" if heat > 0.3 else "red3"
                if (x + y) % 3 == 0 and y > 8:
                    c = "hazmat5"
                t.set(x, y, c)
            else:
                t.set(x, y, "ash1" if (x * y) % 5 else "ash3")
    for x in range(4, 12, 2):
        for y in range(5, 12):
            t.set(x, y, "steel2" if not on else mix(col("steel2"), col("orange2"), 0.4))
    t.rect(3, 3, 12, 3, "steel5")


def shower(t, on):
    t.rect(5, 3, 10, 4, "steel5")
    t.rect(6, 5, 9, 5, "steel3")
    for x in range(5, 11):
        t.set(x, 6, "steel1")
    if on:
        r = random.Random(2)
        for _ in range(20):
            t.set(r.randint(4, 11), r.randint(7, 12), r.choice(["water4", "water5", "glass5"]))
    for y in range(3, 13):
        t.set(3, y, "hazmat4" if y % 2 else "rubber1")
        t.set(12, y, "hazmat4" if y % 2 else "rubber1")


def grow(t, on):
    window(t, 3, 3, 12, 12, "purple1" if on else "rubber1")
    for y in range(4, 12, 2):
        for x in range(4, 12, 2):
            t.set(x, y, "purple5" if on else "purple1")
            if on:
                t.set(x + 1, y, "purple3")


def crank(t, on):
    import math
    cx, cy = 7, 8
    for y in range(3, 14):
        for x in range(2, 13):
            d = math.hypot(x - cx, y - cy)
            if 3.3 < d < 4.6:
                t.set(x, y, "steel5" if y < cy else "steel3")
            elif d <= 1.2:
                t.set(x, y, "brass4")
    a = 0.9 if on else -0.4
    for k in range(1, 5):
        t.set(int(cx + math.cos(a) * k), int(cy + math.sin(a) * k), "steel6")
    hx, hy = int(cx + math.cos(a) * 5), int(cy + math.sin(a) * 5)
    t.rect(hx, hy, hx + 1, hy + 1, "wood4")
    if on:
        t.set(11, 4, "hazmat5")
        t.set(12, 5, "hazmat4")


def heater(t, on):
    window(t, 3, 3, 12, 12)
    for y in (5, 8, 11):
        for x in range(4, 12):
            t.set(x, y, ("orange4" if (x + y) % 2 else "red4") if on else "copper2")
            t.set(x, y - 1, mix(t.get(x, y - 1), col("orange2"), 0.5) if on else t.get(x, y - 1))


def mech_sieve(t, on):
    window(t, 3, 3, 12, 9)
    for y in range(4, 9):
        for x in range(4, 12):
            t.set(x, y, "steel4" if (x + y) % 2 else ("dust3" if on else "steel1"))
    import math
    for k in range(8):
        a = k * math.pi / 4 + (0.4 if on else 0)
        t.set(int(7.5 + math.cos(a) * 2.5), int(11.5 + math.sin(a) * 1.8), "brass4")
    t.set(7, 11, "brass2")
    t.set(8, 11, "brass5")


def oxygen(t, on):
    window(t, 4, 3, 11, 12, "water1" if on else "rubber1")
    r = random.Random(9)
    for _ in range(10 if on else 3):
        x, y = r.randint(5, 10), r.randint(4, 11)
        t.set(x, y, "glass5" if on else "rubber3")
    stamp(t, 5, 6, ["aaa.a.", "a.a.aa", "aaa..a"], {"a": "white5" if on else "steel3"})


def pylon(t, on):
    stamp(t, 4, 3, ["...aa...", "..aab...", ".aab....", "aaaaaaa.", "....bba.", "...bba..", "..bba...", "..ba...."],
          {"a": "hazmat5" if on else "hazmat2", "b": "hazmat3" if on else "hazmat1"})
    t.rect(2, 12, 13, 12, "steel1")


def trefoil(t, on):
    import math
    cx, cy = 7.5, 7.5
    for y in range(2, 14):
        for x in range(2, 14):
            dx, dy = x - cx, y - cy
            d = math.hypot(dx, dy)
            a = (math.degrees(math.atan2(dy, dx)) + 90) % 120
            if d < 5.8:
                bg = "hazmat4" if on else "hazmat3"
                t.set(x, y, bg)
                if d < 1.3 or (2.2 < d < 5.2 and a < 60):
                    t.set(x, y, "rubber1")
    if on:
        for y in range(2, 14):
            for x in range(2, 14):
                if t.get(x, y) == col("rubber1"):
                    t.set(x, y, "uran2")


def solar(t, on):
    t.rect(2, 3, 13, 12, "blue1")
    for y in range(3, 13):
        for x in range(2, 14):
            if x % 4 == 1 or y % 3 == 2:
                t.set(x, y, "steel5")
            elif on and (x + y) % 5 == 0:
                t.set(x, y, "blue4")


def purifier(t, on):
    window(t, 3, 3, 8, 12, "murk2")
    for y in range(3 + (3 if on else 6), 13):
        for x in range(4, 8):
            t.set(x, y, "water3" if on else "murk3")
    t.rect(10, 3, 12, 12, "steel3")
    for y in range(4, 12, 2):
        t.set(11, y, "rubber1")
    t.rect(8, 6, 10, 6, "steel5")
    if on:
        t.set(5, 7, "water5")
        t.set(6, 9, "glass5")


both("air_scrubber", 1, fan)
both("analysis_table", 2, screen_graph)
both("battery_bank", 3, battery)
both("combustion_generator", 4, firebox)
both("decon_shower", 5, shower)
both("grow_lamp", 6, grow)
both("hand_crank_generator", 7, crank)
both("heater", 8, heater)
both("mechanical_sieve", 9, mech_sieve)
both("oxygen_generator", 10, oxygen)
both("power_pylon", 11, pylon)
both("rtg_generator", 12, trefoil)
both("solar_panel", 13, solar)
both("water_purifier", 14, purifier)


def grow_down(on):
    t = casing(15)
    t.rect(2, 2, 13, 13, "purple1" if on else "rubber1")
    for y in range(3, 13, 2):
        for x in range(3, 13, 2):
            t.set(x, y, "purple5" if on else "purple2")
    T["bz_grow_lamp_down_on" if on else "bz_grow_lamp_down"] = t.img


grow_down(False)
grow_down(True)

# ----------------------------------------------------- casing faces
t = casing(20)
for x in (5, 10):
    for y in range(2, 14):
        t.set(x, y, "steel1")
        t.set(x + 1, y, "steel3")
for y in range(4, 12, 2):
    for x in range(7, 9):
        t.set(x, y, "rubber1")
hazard_foot(t)
t.grime(0.07, 0.14, 0.05)
T["bz_machine_side"] = t.img

t = casing(21)
window(t, 3, 3, 12, 12, "rubber1")
for y in range(4, 12):
    for x in range(4, 12):
        if (x + y) % 2 == 0:
            t.set(x, y, "steel3")
t.grime(0.05)
T["bz_machine_top"] = t.img

t = casing(22)
window(t, 3, 3, 12, 12, "steel1")
for x in range(4, 12, 2):
    t.rect(x, 4, x, 11, "steel5")
T["bz_rtg_top"] = t.img

t = casing(23)
solar(t, False)
T["bz_solar_top"] = t.img

t = casing(24)
for y in range(3, 13):
    for x in range(3, 13):
        t.set(x, y, "steel1" if (x % 2 and y % 2) else "steel4")
T["bz_shower_top"] = t.img

t = casing(25)
t.rect(6, 3, 9, 12, "steel1")
t.rect(7, 3, 8, 12, "copper3")
t.set(7, 3, "copper5")
T["bz_pylon_top"] = t.img

t = casing(26)
window(t, 2, 2, 13, 13, "steel1")
for y in range(3, 13):
    for x in range(3, 13):
        t.set(x, y, "steel4" if (x + y) % 2 else "steel2")
for x, y in ((5, 6), (9, 8), (7, 10), (10, 4)):
    t.set(x, y, "dust4")
T["bz_mech_sieve_top"] = t.img

t = casing(27)
window(t, 3, 3, 12, 12, "glass1")
for y in range(4, 12):
    for x in range(4, 12):
        if (x - 4) * (x - 11) + (y - 4) * (y - 11) < -18:
            t.set(x, y, "glass3")
t.set(5, 5, "glass5")
T["bz_analysis_top"] = t.img

# ------------------------------------------------------------- colony
t = Tex("concrete3", 30)
t.noise_fill("concrete", [2, 3, 3, 4], seed=30)
t.bevel(0, 0, 15, 15, "concrete5", "concrete1")
t.rect(2, 6, 13, 9, "olive3")
t.rect(2, 7, 13, 8, "olive4")
stamp(t, 5, 3, ["..aa..", ".abba.", "abbbba"], {"a": "brass3", "b": "brass5"})
for x in range(2, 14):
    t.set(x, 12, "hazmat4" if x % 2 else "rubber1")
t.set(7, 10, "screen5")
t.set(8, 10, "screen3")
t.grime(0.06)
T["bz_colony_side"] = t.img
t = Tex("concrete3", 31)
t.noise_fill("concrete", [2, 3, 3, 4], seed=31)
t.bevel(0, 0, 15, 15, "concrete5", "concrete1")
import math
for y in range(16):
    for x in range(16):
        d = math.hypot(x - 7.5, y - 7.5)
        if 4.5 < d < 5.8:
            t.set(x, y, "steel5" if y < 8 else "steel3")
        elif d < 1.5:
            t.set(x, y, "red4")
T["bz_colony_top"] = t.img

# ------------------------------------------------------- ground blocks
t = Tex("ash3", 40)
t.noise_fill("ash", [1, 2, 2, 3, 3, 3, 4], seed=40)
r = random.Random(41)
for _ in range(14):
    x, y = r.randint(0, 15), r.randint(0, 15)
    t.set(x, y, "ash5")
    t.set((x + 1) % 16, y, "ash4")
for _ in range(6):
    t.set(r.randint(0, 15), r.randint(0, 15), "orange1")
T["bz_ash"] = t.img

t = Tex("dust3", 42)
t.noise_fill("dust", [1, 2, 3, 3, 4, 4, 5], seed=42)
for _ in range(10):
    x, y = r.randint(0, 15), r.randint(0, 15)
    t.set(x, y, "dust0")
T["bz_dust"] = t.img

t = Tex("concrete3", 43)
t.noise_fill("concrete", [1, 2, 2, 3, 3, 4], seed=43)
for _ in range(5):
    x, y = r.randint(1, 13), r.randint(1, 13)
    stamp(t, x, y, ["ab", "bc"], {"a": "uran5", "b": "uran4", "c": "uran2"})
T["belowzero_uranium_ore"] = t.img

t = Tex("steel1", 44)
t.rect(0, 0, 15, 15, "steel1")
t.rect(2, 2, 13, 13, "hazmat4")
t.rect(3, 3, 12, 12, "hazmat5")
t.rect(4, 4, 11, 11, "white5")
for k in range(0, 16, 3):
    t.rect(k, 0, k, 15, "steel3")
T["belowzero_emergency_light"] = t.img


# ---------------------------------------------------------- work benches
def bench(name, seed, top_items, side_feature, front_feature, accent):
    tp = Tex("steel3", seed)
    tp.noise_fill("steel", [3, 3, 4, 4, 5], seed=seed)
    tp.bevel(0, 0, 15, 15, "steel6", "steel1")
    top_items(tp)
    tp.grime(0.05)
    T[f"bz_{name}_top"] = tp.img
    sd = Tex("wood3", seed + 1)
    sd.noise_fill("wood", [2, 3, 3, 4], seed=seed + 1)
    sd.rect(0, 0, 15, 2, "steel4")
    sd.rect(0, 0, 15, 0, "steel6")
    sd.rect(0, 2, 15, 2, "steel1")
    for y in range(3, 16, 4):
        sd.rect(0, y, 15, y, "wood1")
    side_feature(sd)
    sd.rect(0, 15, 15, 15, accent)
    T[f"bz_{name}_side"] = sd.img
    fr = Tex("wood3", seed + 2)
    fr.noise_fill("wood", [2, 3, 3, 4], seed=seed + 2)
    fr.rect(0, 0, 15, 2, "steel4")
    fr.rect(0, 0, 15, 0, "steel6")
    fr.rect(0, 2, 15, 2, "steel1")
    front_feature(fr)
    fr.rect(0, 15, 15, 15, accent)
    T[f"bz_{name}_front"] = fr.img


def drawers(t):
    for y0 in (4, 9):
        t.bevel(2, y0, 13, y0 + 3, "wood5", "wood1", fill="wood3")
        t.rect(6, y0 + 1, 9, y0 + 1, "steel5")


def eng_top(t):
    stamp(t, 2, 2, ["aaaa.....", "a..a.....", "aaaa.bbb.", "..a..b.b.", "..a..bbb."],
          {"a": "steel6", "b": "brass4"})
    stamp(t, 3, 9, ["cccccc", "cddddc", "cccccc"], {"c": "rubber2", "d": "screen3"})
    t.rect(11, 8, 12, 13, "red3")
    t.set(11, 8, "red5")


def eng_front(t):
    t.bevel(3, 5, 12, 10, "steel6", "steel1", fill="steel3")
    t.rect(6, 4, 9, 4, "steel5")
    t.rect(7, 11, 8, 14, "steel2")
    t.rect(4, 12, 11, 12, "steel4")


bench("engineering_bench", 50, eng_top, drawers, eng_front, "hazmat4")


def chem_top(t):
    for x0, liquid in ((2, "uran4"), (6, "water4"), (10, "red4")):
        stamp(t, x0, 3, [".a.", ".a.", "aba", "abb", ".a."], {"a": "glass4", "b": liquid})
    t.rect(2, 10, 13, 12, "white4")
    t.rect(3, 11, 12, 11, "white2")


def chem_side(t):
    for y in range(4, 15):
        t.set(1, y, "hazmat4" if y % 2 else "rubber1")
        t.set(14, y, "hazmat4" if y % 2 else "rubber1")
    t.bevel(3, 5, 12, 13, "white4", "white1", fill="white3")
    stamp(t, 6, 7, [".a..", "aaa.", ".a.."], {"a": "red3"})


def chem_front(t):
    t.bevel(2, 4, 13, 13, "steel5", "steel1", fill="glass1")
    for x0, liquid in ((3, "uran3"), (7, "water3"), (10, "orange3")):
        stamp(t, x0, 7, [".a.", "aba", "abb"], {"a": "glass4", "b": liquid})


bench("chemistry_station", 60, chem_top, chem_side, chem_front, "glass3")


def arm_top(t):
    stamp(t, 2, 3, ["aaaaaaaaab", ".......cc."], {"a": "steel6", "b": "steel4", "c": "wood2"})
    stamp(t, 2, 7, ["dddd", "deed", "dddd"], {"d": "olive3", "e": "glass3"})
    stamp(t, 8, 8, ["ff.f", "ffff", "f.ff"], {"f": "brass4"})


def lockers(t):
    for x0 in (1, 6, 11):
        t.bevel(x0, 3, x0 + 3, 14, "olive5", "olive1", fill="olive3")
        for y in (5, 6):
            t.rect(x0 + 1, y, x0 + 2, y, "olive1")
        t.set(x0 + 3, 9, "steel6")


def arm_front(t):
    t.bevel(4, 4, 11, 12, "olive5", "olive1", fill="olive3")
    stamp(t, 6, 6, ["aaaa", "abba", "abba", ".aa."], {"a": "steel5", "b": "red3"})


bench("armory_bench", 70, arm_top, lockers, arm_front, "red3")


# --------------------------------------------------------------- sieves
def sieve(frame_ramp, mesh_ramp, prefix):
    t = Tex(f"{frame_ramp}3", 80)
    t.noise_fill(frame_ramp, [2, 3, 3, 4], seed=80)
    for y in range(0, 16, 4):
        t.rect(0, y, 15, y, f"{frame_ramp}1")
    t.bevel(0, 0, 15, 15, f"{frame_ramp}5", f"{frame_ramp}0")
    T[f"bz_{prefix}sieve_frame"] = t.img
    m = Tex(f"{mesh_ramp}3", 81)
    m.img.putalpha(0)
    for y in range(16):
        for x in range(16):
            if x % 3 == 0 or y % 3 == 0:
                m.set(x, y, f"{mesh_ramp}{5 if (x + y) % 2 else 3}")
            else:
                m.px[x, y] = (0, 0, 0, 0)
    T[f"bz_{prefix}sieve_mesh"] = m.img


sieve("wood", "paper", "")
sieve("steel", "steel", "iron_")
