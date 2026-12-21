"""Stage 2: the dead world's terrain for the map region.

Everything is deterministic (from the plan's seed), so the same columns come
out when the heights are computed for the city builders and again when the
chunks are written.

Surface: rolling dead plains, dry river beds with a little poisoned water,
cracked ridges, a cold north and a burnt desert south, ash and fallout dust
where the contamination zones are worst, and blast craters at ground zero.
Underground: stone and deepslate with dirt and gravel pockets (sieve food),
granite/diorite/andesite/tuff blobs, ore veins at their usual depths,
uranium deep down, spaghetti tunnels and caverns, lava at the bottom.
"""
import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
MIN_Y, HEIGHT = -64, 384
U32 = np.uint64(0xFFFFFFFF)


# ------------------------------------------------------------------ noise
def _hash(ix, iz, iy, salt):
    h = (ix.astype(np.int64) * 374761393 + iz.astype(np.int64) * 668265263
         + iy.astype(np.int64) * 2246822519 + salt * 3266489917) & 0xFFFFFFFF
    h = h.astype(np.uint64)
    h = ((h ^ (h >> np.uint64(15))) * np.uint64(2246822507)) & U32
    h = ((h ^ (h >> np.uint64(13))) * np.uint64(3266489909)) & U32
    return h ^ (h >> np.uint64(16))


def _fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def perlin2(x, z, salt):
    x0 = np.floor(x); z0 = np.floor(z)
    fx = x - x0; fz = z - z0
    ix = x0.astype(np.int64); iz = z0.astype(np.int64)
    zero = np.zeros_like(ix)

    def g(dx, dz):
        a = _hash(ix + dx, iz + dz, zero, salt).astype(np.float64) * (2 * math.pi / 4294967296.0)
        return np.cos(a) * (fx - dx) + np.sin(a) * (fz - dz)

    u = _fade(fx); v = _fade(fz)
    a = g(0, 0) + u * (g(1, 0) - g(0, 0))
    b = g(0, 1) + u * (g(1, 1) - g(0, 1))
    return (a + v * (b - a)) * 1.414


_G3 = np.array([[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
                [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]], dtype=np.float64)


def perlin3(x, y, z, salt):
    x0 = np.floor(x); y0 = np.floor(y); z0 = np.floor(z)
    fx = x - x0; fy = y - y0; fz = z - z0
    ix = x0.astype(np.int64); iy = y0.astype(np.int64); iz = z0.astype(np.int64)

    def g(dx, dy, dz):
        gi = (_hash(ix + dx, iz + dz, iy + dy, salt) % np.uint64(12)).astype(np.int64)
        gv = _G3[gi]
        return gv[..., 0] * (fx - dx) + gv[..., 1] * (fy - dy) + gv[..., 2] * (fz - dz)

    u = _fade(fx); v = _fade(fy); w = _fade(fz)
    l = lambda a, b, t: a + t * (b - a)
    x00 = l(g(0, 0, 0), g(1, 0, 0), u); x10 = l(g(0, 1, 0), g(1, 1, 0), u)
    x01 = l(g(0, 0, 1), g(1, 0, 1), u); x11 = l(g(0, 1, 1), g(1, 1, 1), u)
    return l(l(x00, x10, v), l(x01, x11, v), w)


def fbm2(x, z, salt, octaves=4, lac=2.0, gain=0.5):
    tot = np.zeros_like(x, dtype=np.float64); amp = 1.0; f = 1.0; norm = 0.0
    for o in range(octaves):
        tot += amp * perlin2(x * f, z * f, salt + o * 101)
        norm += amp; amp *= gain; f *= lac
    return tot / norm


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _rng(cx, cz, salt, seed):
    return np.random.default_rng([seed & 0xFFFFFFFF, (cx + 1_000_000) & 0xFFFFFFFF, (cz + 1_000_000) & 0xFFFFFFFF, salt])


# ---------------------------------------------------------------- biomes
PLAINS, DESERT, SAVANNA, TAIGA, ICE, PEAKS = range(6)
BIOME_ID = {PLAINS: 1, DESERT: 2, SAVANNA: 35, TAIGA: 5, ICE: 12, PEAKS: 3}

# surface material codes (also what the city builders see at the top)
SURF_NAMES = ["minecraft:grass_block", "minecraft:coarse_dirt", "minecraft:podzol", "minecraft:gravel",
              "minecraft:sand", "minecraft:red_sand", "minecraft:stone", "minecraft:andesite",
              "belowzero:ash", "belowzero:dust", "minecraft:blackstone", "minecraft:snow",
              "minecraft:packed_ice", "minecraft:dirt", "minecraft:mud", "minecraft:tuff"]
S = {n.split(":")[1]: i for i, n in enumerate(SURF_NAMES)}
ZONE_CODE = {"ash": 0, "fallout": 1, "hot": 2, "zero": 3}


class World:
    """Column fields of the whole map region, computed once."""

    def __init__(self, plan):
        self.plan = plan
        self.seed = plan["seed"]
        self.min, self.max = plan["min"], plan["max"]
        n = self.max - self.min
        self.n = n
        ax = np.arange(self.min, self.max, dtype=np.float64)
        X, Z = np.meshgrid(ax, ax, indexing="ij")
        sd = self.seed % 9973

        cont = fbm2(X / 900, Z / 900, sd + 1, 3)
        hills = fbm2(X / 210, Z / 210, sd + 2, 4)
        ridge = (1 - np.abs(fbm2(X / 420, Z / 420, sd + 3, 4))) ** 5
        mount = smoothstep(0.08, 0.5, cont)
        detail = fbm2(X / 36, Z / 36, sd + 4, 2)
        h = 69 + 8 * cont + 7 * hills + 58 * ridge * mount + 1.6 * detail

        # dry river beds, some with a trickle of poisoned water
        rv = np.abs(fbm2(X / 640, Z / 640, sd + 5, 3))
        bed = smoothstep(0.06, 0.0, rv)
        h -= 7 * bed
        self.river = rv < 0.03
        self.wet = (rv < 0.012) & (fbm2(X / 300, Z / 300, sd + 6, 2) > -0.1)
        self.river_raw = rv

        # contamination zones (same 192-block regions as the add-on)
        zone = np.zeros((n, n), dtype=np.uint8)
        for zn in plan["zones"]:
            x0 = zn["x"] * 192 - self.min; z0 = zn["z"] * 192 - self.min
            zone[max(0, x0):max(0, x0 + 192), max(0, z0):max(0, z0 + 192)] = ZONE_CODE[zn["id"]]
        self.zone = zone

        # blast craters: one at the heart of every ground-zero region, a few small ones elsewhere
        craters = []
        for zn in plan["zones"]:
            if zn["id"] != "zero":
                continue
            r = _rng(zn["x"], zn["z"], 7, self.seed)
            craters.append((zn["x"] * 192 + 96 + int(r.integers(-40, 40)), zn["z"] * 192 + 96 + int(r.integers(-40, 40)), int(r.integers(24, 42))))
        r = np.random.default_rng(self.seed + 11)
        for _ in range(14):
            craters.append((int(r.integers(self.min + 64, self.max - 64)), int(r.integers(self.min + 64, self.max - 64)), int(r.integers(7, 14))))
        self.craters = [c for c in craters if not self._in_city(c[0], c[1], c[2] + 40)]
        crater_mask = np.zeros((n, n), dtype=bool)
        for (ccx, ccz, cr) in self.craters:
            d = np.hypot(X - ccx, Z - ccz)
            inside = d < cr
            depth = (1 - (d / cr) ** 2) * cr * 0.45
            rim = np.exp(-((d - cr) / (cr * 0.18)) ** 2) * cr * 0.12
            h = h - np.where(inside, depth, 0) + rim
            crater_mask |= d < cr * 1.25
        self.crater = crater_mask

        # flatten under the cities, blending out over ~90 blocks
        self.city_w = np.zeros((n, n))
        cityish = np.zeros((n, n), dtype=bool)
        for c in plan["cities"]:
            d = np.hypot(X - c["cx"], Z - c["cz"])
            inner = (c["R"] + 0.3) * 32 + 26
            w = smoothstep(inner + 90, inner, d)
            h = h * (1 - w) + c["gy"] * w
            self.city_w = np.maximum(self.city_w, w)
            cityish |= w > 0.15

        # a calm, level spot around the world spawn
        d0 = np.hypot(X, Z)
        w0 = smoothstep(48, 16, d0)
        h = h * (1 - w0) + 70 * w0

        self.wet &= ~cityish
        self.river &= ~(self.city_w > 0.6)
        self.h = np.clip(np.round(h), 52, 230).astype(np.int32)
        gx, gz = np.gradient(self.h.astype(np.float64))
        self.slope = np.hypot(gx, gz)

        temp = fbm2(X / 1100, Z / 1100, sd + 7, 3) + 0.08 * fbm2(X / 90, Z / 90, sd + 8, 2) + Z / 5000.0
        biome = np.full((n, n), PLAINS, dtype=np.uint8)
        biome[temp > 0.17] = SAVANNA
        biome[temp > 0.3] = DESERT
        biome[temp < -0.2] = TAIGA
        biome[temp < -0.33] = ICE
        biome[self.h > 118] = PEAKS
        self.biome = biome

        # surface material
        m = fbm2(X / 28, Z / 28, sd + 9, 3)
        m2 = fbm2(X / 70, Z / 70, sd + 10, 2)
        surf = np.full((n, n), S["grass_block"], dtype=np.uint8)
        pl = (biome == PLAINS) | (biome == TAIGA)
        surf[pl & (m > 0.0)] = S["coarse_dirt"]
        surf[pl & (m > 0.28)] = S["podzol"]
        surf[pl & (m < -0.42)] = S["dirt"]
        surf[(biome == SAVANNA)] = S["coarse_dirt"]
        surf[(biome == SAVANNA) & (m < -0.1)] = S["grass_block"]
        surf[(biome == SAVANNA) & (m2 > 0.35)] = S["red_sand"]
        surf[biome == DESERT] = S["sand"]
        surf[(biome == DESERT) & (m2 > 0.3)] = S["red_sand"]
        surf[biome == ICE] = S["grass_block"]
        surf[(biome == ICE) & (m2 > 0.42)] = S["packed_ice"]
        surf[biome == PEAKS] = S["stone"]
        surf[(biome == PEAKS) & (m > 0.15)] = S["andesite"]
        surf[(biome == PEAKS) & (m < -0.3)] = S["gravel"]
        steep = (self.slope > 1.8) & (biome != DESERT)
        surf[steep] = np.where(m[steep] > 0, S["stone"], S["gravel"])
        surf[self.river] = np.where(m[self.river] > 0, S["gravel"], np.where(biome[self.river] == DESERT, S["sand"], S["mud"]))
        # the worst zones are buried in ash and fallout dust: soft, ragged
        # blobs around each zone's centre rather than its square region
        warp = 38 * fbm2(X / 60, Z / 60, sd + 12, 3)
        heat = np.zeros((n, n))
        for zn in plan["zones"]:
            strength = {"zero": 1.0, "hot": 0.62, "fallout": 0.3}.get(zn["id"])
            if not strength:
                continue
            d = np.hypot(X - (zn["x"] * 192 + 96), Z - (zn["z"] * 192 + 96)) + warp
            heat = np.maximum(heat, strength * smoothstep(150, 40, d))
        self.heat = heat
        ashy = heat + 0.25 * m2 > 0.55
        dusty = (heat + 0.3 * m > 0.32) & ~ashy
        surf[dusty] = S["dust"]
        surf[ashy] = np.where(m[ashy] > 0.45, S["blackstone"], S["ash"])
        surf[crater_mask] = np.where(m[crater_mask] > 0.2, S["blackstone"], S["ash"])
        self.surf = surf
        self.snowy = (biome == ICE) | ((biome == PEAKS) & (self.h > 150)) | ((biome == TAIGA) & (m2 > 0.25))

        self.sites = [s for s in plan["sites"] if not s["blocked"]]

    def _in_city(self, x, z, margin):
        return any(math.hypot(x - c["cx"], z - c["cz"]) < (c["R"] + 0.5) * 32 + margin for c in self.plan["cities"])

    def col(self, x, z):
        return x - self.min, z - self.min

    def save_for_builders(self):
        OUT.mkdir(exist_ok=True)
        self.h.astype("<i2").tofile(OUT / "heights.bin")  # [x][z]
        self.surf.astype(np.uint8).tofile(OUT / "surface.bin")
        wl = np.where(self.wet, self.h + 1, -999).astype("<i2")
        wl.tofile(OUT / "water.bin")
        (OUT / "terrain.json").write_text(json.dumps({"min": self.min, "n": self.n, "surface": SURF_NAMES}))

    # ------------------------------------------------------------ chunks
    def chunk(self, cx, cz, pal):
        """Blocks [x, z, y] (palette ids) and numeric biomes [x, z] of one chunk."""
        P = pal.get
        x0, z0 = cx * 16 - self.min, cz * 16 - self.min
        H = self.h[x0:x0 + 16, z0:z0 + 16]
        surf = self.surf[x0:x0 + 16, z0:z0 + 16]
        biome = self.biome[x0:x0 + 16, z0:z0 + 16]
        zone = self.zone[x0:x0 + 16, z0:z0 + 16]
        city = self.city_w[x0:x0 + 16, z0:z0 + 16]
        wet = self.wet[x0:x0 + 16, z0:z0 + 16]
        rng = _rng(cx, cz, 1, self.seed)
        ys = np.arange(MIN_Y, MIN_Y + HEIGHT)[None, None, :]
        Hc = H[:, :, None]

        STONE, DEEP = P("minecraft:stone"), P("minecraft:deepslate")
        b = np.zeros((16, 16, HEIGHT), dtype=np.uint16)
        wx = np.arange(cx * 16, cx * 16 + 16, dtype=np.float64)[:, None]
        wz = np.arange(cz * 16, cz * 16 + 16, dtype=np.float64)[None, :]
        dsl = (np.round(perlin2(wx / 24, wz / 24, 31) * 4)).astype(np.int32)[:, :, None]
        b[ys <= Hc] = STONE
        b[(ys <= dsl) & (ys <= Hc)] = DEEP

        # soil under the surface
        sub_depth = (3 + np.round(perlin2(wx / 17, wz / 17, 33) * 1.5)).astype(np.int32)[:, :, None]
        sub = (ys < Hc) & (ys >= Hc - sub_depth)
        desertish = np.isin(surf, [S["sand"], S["red_sand"]])[:, :, None]
        rocky = np.isin(surf, [S["stone"], S["andesite"], S["blackstone"], S["tuff"]])[:, :, None]
        b[sub & ~desertish & ~rocky] = P("minecraft:dirt")
        b[sub & desertish] = P("minecraft:sand")
        b[(ys < Hc - sub_depth) & (ys >= Hc - sub_depth - 3) & desertish] = P("minecraft:sandstone")
        surf_ids = np.array([P(n) for n in SURF_NAMES], dtype=np.uint16)
        top = ys == Hc
        b[top] = np.broadcast_to(surf_ids[surf][:, :, None], b.shape)[top]
        ash = P("belowzero:ash")
        under_ash = np.isin(surf, [S["ash"], S["dust"]])[:, :, None] & (ys < Hc) & (ys >= Hc - 2)
        b[under_ash] = P("minecraft:coarse_dirt")

        # bedrock
        b[:, :, 0] = P("minecraft:bedrock")
        for k in range(1, 5):
            b[:, :, k][rng.random((16, 16)) < (5 - k) / 5] = P("minecraft:bedrock")

        # pockets of other rock, dirt and gravel (3D noise on a coarse grid)
        blob = lambda salt, sc: self._noise3(cx, cz, salt, sc, sc * 0.7)
        solid_rock = (b == STONE) | (b == DEEP)
        for name, salt, sc, thr, lo, hi in (
            ("minecraft:dirt", 41, 18, 0.38, -20, 140), ("minecraft:gravel", 42, 16, 0.4, -64, 140),
            ("minecraft:granite", 43, 22, 0.42, 0, 140), ("minecraft:diorite", 44, 22, 0.42, 0, 140),
            ("minecraft:andesite", 45, 22, 0.42, 0, 140), ("minecraft:tuff", 46, 20, 0.36, -64, 4),
            ("minecraft:clay", 47, 14, 0.55, 30, 70),
        ):
            n = blob(salt, sc)
            mask = solid_rock & (n > thr) & (ys >= lo) & (ys <= hi) & (ys < Hc - 4)
            b[mask] = P(name)

        self._ores(b, rng, Hc, P, STONE, DEEP)

        # caves
        carve = self._caves(cx, cz, Hc, city)
        lava = carve & (ys <= -55)
        b[carve & ~lava & (ys > -64)] = 0
        b[lava & (b != P("minecraft:bedrock"))] = P("minecraft:lava")

        # poisoned water in the river beds
        wl = np.where(wet, H + 1, -999)[:, :, None]
        b[(ys > Hc) & (ys <= wl)] = P("minecraft:water")

        self._features(b, cx, cz, H, surf, biome, zone, city, rng, P)
        return b, np.vectorize(BIOME_ID.get)(biome).astype(np.int32)

    def _noise3(self, cx, cz, salt, sxz, sy):
        """3D noise sampled every 4 blocks and interpolated to the chunk."""
        gx = cx * 16 + np.arange(0, 17, 4, dtype=np.float64)
        gz = cz * 16 + np.arange(0, 17, 4, dtype=np.float64)
        gy = MIN_Y + np.arange(0, HEIGHT + 1, 4, dtype=np.float64)
        X, Z, Y = np.meshgrid(gx / sxz, gz / sxz, gy / sy, indexing="ij")
        n = perlin3(X, Y, Z, self.seed % 7919 + salt)
        return _interp(n)

    def _caves(self, cx, cz, Hc, city):
        ys = np.arange(MIN_Y, MIN_Y + HEIGHT)[None, None, :]
        a = self._noise3(cx, cz, 61, 52, 30)
        b = self._noise3(cx, cz, 62, 52, 30)
        spaghetti = (a * a + b * b) < 0.0045
        c = self._noise3(cx, cz, 63, 90, 34)
        depth_w = np.clip(1 - np.abs(ys + 20) / 45.0, 0, 1)
        cheese = c > 0.5 - 0.18 * depth_w
        cheese &= (ys > -58) & (ys < 28)
        wx = np.arange(cx * 16, cx * 16 + 16, dtype=np.float64)[:, None]
        wz = np.arange(cz * 16, cz * 16 + 16, dtype=np.float64)[None, :]
        mouth = (perlin2(wx / 130, wz / 130, 64) > 0.5)[:, :, None] & (city[:, :, None] < 0.05)
        roof = np.where(mouth, Hc + 1, Hc - 7)
        carve = (spaghetti | cheese) & (ys < roof) & (ys > -63)
        # keep a solid floor under the city foundations
        carve &= ~((city[:, :, None] > 0.3) & (ys > Hc - 14))
        return carve

    def _ores(self, b, rng, Hc, P, STONE, DEEP):
        ores = [  # name, deepslate name, veins/chunk, size range, y range
            ("coal_ore", "deepslate_coal_ore", 16, (6, 14), (0, 150)),
            ("copper_ore", "deepslate_copper_ore", 8, (5, 11), (-16, 110)),
            ("iron_ore", "deepslate_iron_ore", 11, (4, 9), (-40, 72)),
            ("gold_ore", "deepslate_gold_ore", 3, (4, 8), (-64, 32)),
            ("redstone_ore", "deepslate_redstone_ore", 5, (4, 8), (-64, 16)),
            ("lapis_ore", "deepslate_lapis_ore", 2, (3, 7), (-48, 32)),
            ("diamond_ore", "deepslate_diamond_ore", 1.3, (2, 7), (-64, -12)),
            ("emerald_ore", "deepslate_emerald_ore", 0.25, (1, 2), (-16, 120)),
        ]
        top = int(Hc.max())
        for name, dname, count, (s0, s1), (y0, y1) in ores:
            n = int(count) + (1 if rng.random() < count - int(count) else 0)
            for _ in range(n):
                self._vein(b, rng, "minecraft:" + name, "minecraft:" + dname, s0, s1, y0, min(y1, top - 3), P, STONE, DEEP)
        if rng.random() < 0.45:
            self._vein(b, rng, "belowzero:uranium_ore", "belowzero:uranium_ore", 2, 5, -60, -22, P, STONE, DEEP)

    def _vein(self, b, rng, name, dname, s0, s1, y0, y1, P, STONE, DEEP):
        if y1 <= y0:
            return
        size = int(rng.integers(s0, s1 + 1))
        c = np.array([rng.integers(1, 15), rng.integers(1, 15), rng.integers(y0 - MIN_Y, y1 - MIN_Y)], dtype=np.int64)
        pts = c + np.round(rng.normal(0, 0.55 + size ** 0.5 * 0.35, (size, 3))).astype(np.int64)
        pts = pts[(pts[:, 0] >= 0) & (pts[:, 0] < 16) & (pts[:, 1] >= 0) & (pts[:, 1] < 16) & (pts[:, 2] > 0) & (pts[:, 2] < HEIGHT)]
        cur = b[pts[:, 0], pts[:, 1], pts[:, 2]]
        a, d = P(name), P(dname)
        b[pts[:, 0], pts[:, 1], pts[:, 2]] = np.where(cur == STONE, a, np.where(cur == DEEP, d, cur))

    def _features(self, b, cx, cz, H, surf, biome, zone, city, rng, P):
        """Dead trees, dry grass, boulders, bones, snow."""
        x0, z0 = cx * 16, cz * 16
        near_site = any(abs(s["x"] - (x0 + 8)) < s["size"] + 14 and abs(s["z"] - (z0 + 8)) < s["size"] + 14
                        for s in self.sites if s["kind"] == "surface")
        air = 0
        Y = lambda y: y - MIN_Y

        def place(x, y, z, name, states=None, only_air=True):
            if 0 <= x < 16 and 0 <= z < 16 and MIN_Y < y < MIN_Y + HEIGHT:
                if not only_air or b[x, z, Y(y)] == air:
                    b[x, z, Y(y)] = P(name, states)

        open_ground = lambda x, z: city[x, z] < 0.02 and b[x, z, Y(int(H[x, z]) + 1)] == air and b[x, z, Y(int(H[x, z]))] != P("minecraft:water")
        if not near_site:
            # dead trees: bare trunks and branches
            dens = {PLAINS: 0.5, SAVANNA: 0.35, TAIGA: 1.4, ICE: 0.3, DESERT: 0.05, PEAKS: 0.1}
            n = rng.poisson(dens[int(biome[8, 8])] * (0.3 if zone[8, 8] >= 2 else 1.0))
            for _ in range(n):
                x, z = int(rng.integers(2, 14)), int(rng.integers(2, 14))
                if not open_ground(x, z) or surf[x, z] in (S["sand"], S["red_sand"], S["packed_ice"], S["stone"]):
                    continue
                log = ("minecraft:spruce_log" if biome[x, z] in (TAIGA, ICE) else
                       "minecraft:dark_oak_log" if zone[x, z] >= 2 else
                       rng.choice(["minecraft:oak_log", "minecraft:birch_log", "minecraft:stripped_oak_log"]))
                y = int(H[x, z]) + 1
                tall = int(rng.integers(4, 9 if biome[x, z] == TAIGA else 7))
                for k in range(tall):
                    place(x, y + k, z, log, {"pillar_axis": "y"})
                for _ in range(int(rng.integers(0, 3))):
                    hy = y + int(rng.integers(2, tall))
                    dx, dz = [(1, 0), (-1, 0), (0, 1), (0, -1)][int(rng.integers(0, 4))]
                    ln = int(rng.integers(1, 3))
                    for s in range(1, ln + 1):
                        place(x + dx * s, hy + (s // 2), z + dz * s, log, {"pillar_axis": "x" if dx else "z"})
                if rng.random() < 0.3:
                    place(x, y + tall, z, "minecraft:web")
            # boulders
            if rng.random() < 0.18:
                x, z = int(rng.integers(3, 13)), int(rng.integers(3, 13))
                if open_ground(x, z):
                    y = int(H[x, z])
                    rock = rng.choice(["minecraft:cobblestone", "minecraft:andesite", "minecraft:mossy_cobblestone", "minecraft:tuff"])
                    r = rng.uniform(1.2, 2.3)
                    for dx in range(-2, 3):
                        for dz in range(-2, 3):
                            for dy in range(0, 3):
                                if dx * dx + dz * dz + (dy * 1.4) ** 2 <= r * r:
                                    place(x + dx, y + dy, z + dz, str(rock), only_air=False)
            # bones of the old world
            if rng.random() < 0.05:
                x, z = int(rng.integers(2, 14)), int(rng.integers(2, 14))
                y = int(H[x, z]) - int(rng.integers(3, 9))
                for k in range(int(rng.integers(2, 6))):
                    place(x + k, y, z, "minecraft:bone_block", {"pillar_axis": "x"}, only_air=False)

        # ground cover
        for _ in range(int(rng.integers(10, 26))):
            x, z = int(rng.integers(0, 16)), int(rng.integers(0, 16))
            if not open_ground(x, z):
                continue
            y = int(H[x, z]) + 1
            s = surf[x, z]
            if s in (S["sand"], S["red_sand"]):
                if rng.random() < 0.3:
                    place(x, y, z, "minecraft:deadbush")
            elif s in (S["grass_block"], S["coarse_dirt"], S["podzol"], S["dirt"]):
                r = rng.random()
                place(x, y, z, "minecraft:short_dry_grass" if r < 0.55 else "minecraft:tall_dry_grass" if r < 0.75 else
                      "minecraft:deadbush" if r < 0.92 else "minecraft:brown_mushroom")
            elif s in (S["ash"], S["dust"]) and rng.random() < 0.08:
                place(x, y, z, "minecraft:deadbush")
        # snow on the cold ground
        snowy = self.snowy[cx * 16 - self.min:cx * 16 - self.min + 16, cz * 16 - self.min:cz * 16 - self.min + 16]
        for x in range(16):
            for z in range(16):
                if snowy[x, z] and city[x, z] < 0.5:
                    y = int(H[x, z]) + 1
                    if b[x, z, Y(y)] == air and b[x, z, Y(y - 1)] not in (P("minecraft:water"), air):
                        b[x, z, Y(y)] = P("minecraft:snow_layer")


def _interp(n):
    """(5, 5, 97) samples every 4 blocks -> (16, 16, 384) trilinear."""
    def w(cells, step):
        m = np.zeros((cells * step, cells + 1))
        for i in range(cells * step):
            t = i / step
            k = int(t)
            f = t - k
            m[i, k] = 1 - f
            if f:
                m[i, k + 1] = f
        return m
    global _WX, _WY
    if "_WX" not in globals():
        _WX, _WY = w(4, 4), w(96, 4)
    return np.einsum("xa,zb,yc,abc->xzy", _WX, _WX, _WY, n, optimize=True)


def load_plan():
    return json.loads((OUT / "plan.json").read_text())


if __name__ == "__main__":
    import time
    t = time.time()
    w = World(load_plan())
    w.save_for_builders()
    print(f"terrain fields {w.n}x{w.n} in {time.time() - t:.1f}s; heights {w.h.min()}..{w.h.max()}, craters {len(w.craters)}")
    import sys
    sys.path.insert(0, str(HERE))
    from chunk import Palette, bp_blocks_dir, custom_blocks
    pal = Palette(custom_blocks(bp_blocks_dir()))
    t = time.time()
    for k in range(8):
        blk, bio = w.chunk(k * 7 - 20, k * 5 - 10, pal)
    print(f"8 chunks in {time.time() - t:.2f}s, palette {len(pal.states)}")
