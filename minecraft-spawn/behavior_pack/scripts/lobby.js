// =============================================================
//  Floating purple lobby (replaces the whole old spawn).
//  - flat ground at y=64 (wipes the old spawn in the 300x300 area)
//  - big central island at y=180 with a golden ring + rune plaza
//  - 8 satellite islands joined by stone and chain bridges
//  - a giant dark rune ring, floating obelisks and crystals
//  - lavender "waterfalls" and purple trees
//  - a spiral staircase all the way down to the ground
// =============================================================
import { M, HALF, SIZE, Y0, YTOP, BASE, hash, fbm, simplifyInterior } from "./generator.js";

export const LY = 180; // central island surface
export const SPAWN_POINT = { x: 0.5, y: LY + 1, z: 22.5 };
const GROUND = BASE; // 64
const RING_Y = 168; // top of the giant ring
const DEG = Math.PI / 180;

let TOP, BUSY; // per-column: island surface y (0 = none) / reserved by a structure
const ci = (x, z) => (x + HALF) * SIZE + (z + HALF);
const inA = (x, z) => x >= -HALF && x < HALF && z >= -HALF && z < HALF;
const topAt = (x, z) => (inA(x, z) ? TOP[ci(x, z)] : 0);
const busy = (x, z) => (inA(x, z) ? BUSY[ci(x, z)] : 1);
const mark = (x, z) => { if (inA(x, z)) BUSY[ci(x, z)] = 1; };
const pick = (list, h) => list[Math.min(list.length - 1, Math.floor(h * list.length))];
const polar = (deg, r) => [Math.round(Math.cos(deg * DEG) * r), Math.round(Math.sin(deg * DEG) * r)];

// satellite islands: angle (0 = east, 90 = south/front), distance, radius, surface y, type
const SATS = [
  { a: 0, d: 74, R: 13, top: LY + 4, type: "tower" },
  { a: 45, d: 74, R: 12, top: LY - 2, type: "dome" },
  { a: 90, d: 70, R: 13, top: LY - 4, type: "gate" },
  { a: 135, d: 74, R: 14, top: LY + 2, type: "pond" },
  { a: 180, d: 74, R: 13, top: LY + 4, type: "tower2" },
  { a: 225, d: 74, R: 11, top: LY - 3, type: "crystal" },
  { a: 270, d: 76, R: 15, top: LY + 6, type: "arches" },
  { a: 315, d: 74, R: 12, top: LY, type: "grove" },
];
for (const s of SATS) [s.x, s.z] = polar(s.a, s.d);
const TOWER = { x: 0, z: 101 }; // spiral staircase down to the ground

// ---------- ground (wipes the old spawn) ----------
function* ground(G) {
  const d = G.d, H = YTOP - Y0 + 1;
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      const b = G.idx(x, Y0, z);
      d.fill(M.air, b, b + H);
      d.fill(M.stone, b, b + (GROUND - 3 - Y0));
      d.fill(M.dirt, b + (GROUND - 3 - Y0), b + (GROUND - Y0));
      d[b + GROUND - Y0] = M.grass;
    }
    if ((x & 15) === 0) yield;
  }
}

// ---------- a floating island (inverted cone of rock) ----------
function island(G, cx, cz, R, top, depth, seed) {
  const ext = Math.ceil(R * 1.2) + 2;
  for (let x = cx - ext; x <= cx + ext; x++)
    for (let z = cz - ext; z <= cz + ext; z++) {
      if (!inA(x, z)) continue;
      const r = Math.hypot(x - cx, z - cz);
      const Rn = R * (1 + 0.13 * fbm(x, z, R * 0.6 + 6, seed));
      if (r > Rn) continue;
      const t = r / Rn;
      let dep = 3 + depth * Math.pow(1 - t, 1.35) + fbm(x, z, 7, seed + 3) * depth * 0.12;
      if (hash(x, 0, z, seed) < 0.05) dep += hash(x, 1, z, seed) * 7; // little stalactites
      dep = Math.max(2, Math.round(dep));
      const bot = top - dep;
      for (let y = bot; y <= top; y++) {
        let m;
        if (y === top) m = M.grass;
        else if (top - y <= 2) m = M.dirt;
        else {
          const h = hash(x, y, z, seed + 5);
          m = top - y < 9 ? pick([M.stone, M.tuff, M.end_stone, M.stone, M.andesite], h)
            : h < 0.08 ? M.amethyst : pick([M.deepslate, M.blackstone, M.end_stone, M.tuff, M.deepslate], (h - 0.08) / 0.92);
        }
        G.set(x, y, z, m);
      }
      TOP[ci(x, z)] = top;
    }
}

function hangClusters(G) {
  for (let x = -HALF; x < HALF; x++)
    for (let z = -HALF; z < HALF; z++) {
      if (!TOP[ci(x, z)] || hash(x, 7, z, 99) > 0.06) continue;
      for (let y = TOP[ci(x, z)] - 3; y > Y0 + 2; y--)
        if (G.get(x, y, z) === M.air) { G.set(x, y, z, M.cluster_down); break; }
    }
}

// ---------- the giant rune ring ----------
function* ring(G) {
  const R1 = 117, R2 = 126, mid = 121.5;
  for (let x = -HALF; x < HALF; x++) {
    for (let z = -HALF; z < HALF; z++) {
      const r = Math.hypot(x, z);
      if (r < R1 - 0.5 || r > R2 + 0.5) continue;
      const ang = Math.atan2(z, x);
      for (let y = RING_Y - 3; y <= RING_Y; y++) G.set(x, y, z, y === RING_Y - 3 ? M.blackstone : M.blackstone_bricks);
      // trim
      if (r < R1 + 0.5 || r > R2 - 0.5) { G.box(x, RING_Y - 2, z, x, RING_Y, z, M.polished_blackstone); G.set(x, RING_Y + 1, z, M.polished_blackstone); }
      // rune glyphs on the top
      const s = (ang + Math.PI) * mid, g = Math.floor(s / 7), u = Math.floor(s - g * 7), v = Math.floor(r - (R1 + 1.5));
      if (u >= 1 && u <= 5 && v >= 0 && v <= 5 && hash(g, u, v, 41) < 0.5) G.set(x, RING_Y, z, M.pearl_froglight);
      else if (u === 0 && v >= 0 && v <= 5) G.set(x, RING_Y, z, M.purple_glass);
      // glowing band on the outer and inner faces
      if ((r > R2 - 0.5 || r < R1 + 0.5) && Math.floor(s) % 4 === 0) G.set(x, RING_Y - 1, z, M.crying_obsidian);
    }
    if ((x & 15) === 0) yield;
  }
}

// ---------- floating obelisks ----------
function obelisk(G, cx, cz, yc, hh, w0, seed) {
  for (let y = yc - hh; y <= yc + hh; y++) {
    const t = (y - (yc - hh)) / (2 * hh);
    const w = w0 * Math.pow(Math.sin(Math.PI * t), 0.7);
    const wi = Math.floor(w);
    for (let dx = -wi; dx <= wi; dx++)
      for (let dz = -wi; dz <= wi; dz++) {
        const k = Math.abs(dx) + Math.abs(dz);
        if (k > w) continue;
        let m = k > w - 1 ? M.obsidian : M.blackstone;
        if (k > w - 1 && (dx === 0 || dz === 0) && t > 0.18 && t < 0.82) m = y % 3 === 0 ? M.pearl_froglight : M.amethyst;
        if (k > w - 1 && t > 0.46 && t < 0.54) m = M.amethyst;
        G.set(cx + dx, y, cz + dz, m);
      }
  }
  // small rocks floating under it
  for (let i = 0; i < 3; i++) {
    const ox = Math.round((hash(i, 1, seed, 5) - 0.5) * 6), oz = Math.round((hash(i, 2, seed, 5) - 0.5) * 6);
    const y = yc - hh - 4 - i * 4, s = 1 - (i > 1 ? 1 : 0);
    G.box(cx + ox, y, cz + oz, cx + ox + s, y + s, cz + oz + s, i === 0 ? M.amethyst : M.blackstone);
  }
}

function crystal(G, cx, cy, cz, s, core) {
  for (let dy = -2 * s; dy <= 2 * s; dy++)
    for (let dx = -s; dx <= s; dx++)
      for (let dz = -s; dz <= s; dz++)
        if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) / 2 <= s)
          G.set(cx + dx, cy + dy, cz + dz, dx === 0 && dz === 0 && Math.abs(dy) < s && core ? M.pearl_froglight : (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) / 2 > s - 1 ? M.amethyst : M.budding_amethyst));
}

function areaFree(G, cx, cy, cz, rx, ry) {
  for (let x = cx - rx; x <= cx + rx; x += 2)
    for (let z = cz - rx; z <= cz + rx; z += 2)
      for (let y = cy - ry; y <= cy + ry; y += 2) if (G.get(x, y, z) !== M.air) return false;
  return true;
}

// ---------- purple trees ----------
function purpleTree(G, x, y, z, s, seed) {
  const h = 4 + Math.round(2 * s);
  for (let i = 1; i <= h; i++) G.set(x, y + i, z, M.cherry_log);
  const cy = y + h + 1, rx = 2.6 + 1.6 * s, ry = 1.8 + 0.9 * s;
  const R = Math.ceil(rx) + 1;
  for (let dx = -R; dx <= R; dx++)
    for (let dz = -R; dz <= R; dz++)
      for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
        const e = (dx * dx + dz * dz) / (rx * rx) + (dy * dy) / (ry * ry);
        const hh = hash(x + dx, cy + dy, z + dz, seed);
        if (e > 1 - (hh - 0.5) * 0.35) continue;
        if (G.get(x + dx, cy + dy, z + dz) !== M.air) continue;
        G.set(x + dx, cy + dy, z + dz, hh < 0.62 ? M.cherry_leaves : hh < 0.85 ? M.purple_wool : M.magenta_wool);
      }
  // hanging wisteria strands
  for (let dx = -R; dx <= R; dx++)
    for (let dz = -R; dz <= R; dz++) {
      if (hash(x + dx, 3, z + dz, seed) > 0.3) continue;
      let yy = cy + 2;
      while (yy > cy - 3 && G.get(x + dx, yy, z + dz) !== M.cherry_leaves && G.get(x + dx, yy, z + dz) !== M.purple_wool) yy--;
      if (yy <= cy - 3) continue;
      const n = 1 + Math.floor(hash(x + dx, 4, z + dz, seed) * 3);
      for (let k = 1; k <= n; k++) {
        if (G.get(x + dx, yy - k, z + dz) !== M.air || yy - k <= y + 2) break;
        G.set(x + dx, yy - k, z + dz, k === n ? M.purple_wool : M.cherry_leaves);
      }
    }
  G.set(x, cy, z, M.cherry_log);
}

function lampPost(G, x, y, z) {
  G.box(x, y + 1, z, x, y + 2, z, M.dark_oak_fence);
  G.set(x, y + 3, z, M.lantern);
  mark(x, z);
}

// ---------- central island ----------
function centralPlaza(G) {
  const y = LY;
  for (let x = -19; x <= 19; x++)
    for (let z = -19; z <= 19; z++) {
      const r = Math.hypot(x, z);
      if (r > 18.5) continue;
      mark(x, z);
      let m = M.polished_blackstone;
      if (r > 17.5) m = M.gold_block;
      else if (r > 13.5 && r <= 16.5) {
        const s = (Math.atan2(z, x) + Math.PI) * 15, g = Math.floor(s / 5), u = Math.floor(s - g * 5), v = Math.floor(r - 13.5);
        m = u === 0 ? M.gold_block : hash(g, u, v, 17) < 0.45 ? M.ochre_froglight : M.polished_blackstone;
      } else if (r > 12.5 && r <= 13.5) m = M.gold_block;
      else if (r > 6.5 && r <= 7.5) m = M.gilded_blackstone;
      else if (r <= 6.5 && (x + z) % 2 === 0) m = M.blackstone_bricks;
      G.set(x, y, z, m);
    }
  // beacon on a pedestal
  G.box(-1, y + 1, -1, 1, y + 1, 1, M.iron_block);
  G.set(0, y + 2, 0, M.beacon);
  for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) G.set(dx, y + 1, dz, M.amethyst_cluster);
  // the golden ring, held up by four dark pillars
  const RY = y + 10;
  for (let x = -12; x <= 12; x++)
    for (let z = -12; z <= 12; z++) {
      const r = Math.hypot(x, z);
      if (r < 9.5 || r > 11.5) continue;
      const a = Math.floor((Math.atan2(z, x) + Math.PI) * 10.5);
      G.set(x, RY, z, a % 6 === 0 ? M.glowstone : M.gold_block);
      if (r > 10.5) G.set(x, RY + 1, z, a % 2 === 0 ? M.gold_block : M.air);
      if (r < 10.5) G.set(x, RY - 1, z, a % 4 === 0 ? M.ochre_froglight : M.air);
    }
  for (const a of [45, 135, 225, 315]) {
    const [px, pz] = polar(a, 10.5);
    G.box(px, y + 1, pz, px, RY - 2, pz, M.polished_blackstone);
    G.set(px, y + 1, pz, M.chiseled_blackstone);
    G.set(px, RY - 1, pz, M.gold_block);
    G.set(px, y + 5, pz, M.amethyst);
  }
}

function radialPaths(G) {
  for (let i = 0; i < 8; i++) {
    const a = i * 45 * DEG, ux = Math.cos(a), uz = Math.sin(a);
    for (let x = -50; x <= 50; x++)
      for (let z = -50; z <= 50; z++) {
        const t = x * ux + z * uz, d = Math.abs(x * uz - z * ux);
        if (t < 17 || d > 2.5 || !topAt(x, z) || topAt(x, z) !== LY) continue;
        G.set(x, LY, z, d <= 0.6 ? M.cut_sandstone : d <= 1.6 ? M.smooth_sandstone : M.end_bricks);
        mark(x, z);
      }
    for (let r = 22; r <= 36; r += 7) {
      for (const sd of [-3, 3]) {
        const x = Math.round(ux * r - uz * sd), z = Math.round(uz * r + ux * sd);
        if (topAt(x, z) === LY && G.get(x, LY + 1, z) === M.air) lampPost(G, x, LY, z);
      }
    }
  }
}

function house(G, hx, hz, seed) {
  const y = LY, h = 4;
  for (let x = hx - 6; x <= hx + 6; x++) for (let z = hz - 6; z <= hz + 6; z++) mark(x, z);
  G.box(hx - 4, y, hz - 4, hx + 4, y, hz + 4, M.end_bricks);
  G.box(hx - 4, y + 1, hz - 4, hx + 4, y + h, hz + 4, M.cut_sandstone);
  G.box(hx - 3, y + 1, hz - 3, hx + 3, y + h, hz + 3, M.air);
  G.box(hx - 4, y + 1, hz - 4, hx + 4, y + 1, hz + 4, M.end_bricks); // base course
  G.box(hx - 3, y + 1, hz - 3, hx + 3, y + 1, hz + 3, M.air);
  for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) G.box(hx + cx, y + 1, hz + cz, hx + cx, y + h, hz + cz, M.dark_oak_log);
  // windows on every side
  for (const [dx, dz, ax] of [[0, -4, 1], [0, 4, 1], [-4, 0, 0], [4, 0, 0]]) {
    for (let k = -1; k <= 1; k++)
      G.set(hx + dx + (ax ? k : 0), y + 3, hz + dz + (ax ? 0 : k), M.purple_glass);
  }
  // door facing the centre
  const [dx, dz] = Math.abs(hx) > Math.abs(hz) ? [-Math.sign(hx) * 4, 0] : [0, -Math.sign(hz) * 4];
  G.box(hx + dx, y + 1, hz + dz, hx + dx, y + 3, hz + dz, M.air);
  if (dx) G.box(hx + dx, y + 1, hz - 1, hx + dx, y + 2, hz + 1, M.air);
  else G.box(hx - 1, y + 1, hz + dz, hx + 1, y + 2, hz + dz, M.air);
  G.set(hx, y + h, hz, M.shroomlight);
  // stepped dark roof
  for (let k = 0; k <= 5; k++) {
    const r = 5 - k;
    G.box(hx - r, y + h + 1 + k, hz - r, hx + r, y + h + 1 + k, hz + r, M.deepslate_tiles);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.set(hx + sx * r, y + h + 1 + k, hz + sz * r, M.polished_blackstone);
  }
  G.box(hx, y + h + 7, hz, hx, y + h + 9, hz, M.polished_blackstone);
  G.set(hx, y + h + 10, hz, M.amethyst);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.set(hx + sx * 5, y + h, hz + sz * 5, M.lantern);
}

function spire(G, sx, sz) {
  const y = LY, H = 32;
  for (let x = sx - 8; x <= sx + 8; x++) for (let z = sz - 8; z <= sz + 8; z++) if (Math.hypot(x - sx, z - sz) <= 7.5) mark(x, z);
  for (let x = sx - 7; x <= sx + 7; x++)
    for (let z = sz - 7; z <= sz + 7; z++) {
      const r = Math.hypot(x - sx, z - sz), a = Math.atan2(z - sz, x - sx);
      if (r <= 6.5) G.set(x, y, z, M.polished_blackstone);
      if (r <= 4.6) {
        for (let yy = y + 1; yy <= y + H; yy++) {
          let m = M.blackstone_bricks;
          if (r > 3.6 && yy % 8 === 0) m = M.gold_block;
          else if (r > 3.6 && Math.round(a / (Math.PI / 4)) * (Math.PI / 4) - a < 0.12 && Math.round(a / (Math.PI / 4)) * (Math.PI / 4) - a > -0.12 && yy % 8 > 2 && yy % 8 < 7) m = M.purple_glass;
          G.set(x, yy, z, m);
        }
      }
      // balcony
      if (r <= 6.5) G.set(x, y + H - 5, z, r > 4.6 ? M.polished_blackstone : M.blackstone_bricks);
      if (r > 5.5 && r <= 6.5) G.set(x, y + H - 4, z, M.dark_oak_fence);
    }
  // cone roof
  for (let k = 0; k <= 14; k++) {
    const rr = 6 - k * 0.42;
    for (let x = sx - 6; x <= sx + 6; x++)
      for (let z = sz - 6; z <= sz + 6; z++)
        if (Math.hypot(x - sx, z - sz) <= rr) G.set(x, y + H + 1 + k, z, k % 4 === 3 ? M.polished_blackstone : M.purple_terracotta);
  }
  G.set(sx, y + H + 16, sz, M.amethyst);
  G.set(sx, y + H + 17, sz, M.end_rod);
  // door toward the centre
  const dx = -Math.sign(sx), dz = -Math.sign(sz);
  const ux = Math.abs(sx) > Math.abs(sz) ? dx : 0, uz = ux ? 0 : dz;
  for (let k = 3; k <= 5; k++) G.box(sx + ux * k, y + 1, sz + uz * k, sx + ux * k, y + 3, sz + uz * k, M.air);
}

// ---------- satellite structures ----------
function wizardTower(G, s, dark) {
  const { x: cx, z: cz, top: y } = s, H = 22;
  for (let x = cx - 6; x <= cx + 6; x++)
    for (let z = cz - 6; z <= cz + 6; z++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r <= 5.5) { G.set(x, y, z, r > 4.5 ? M.end_bricks : M.polished_blackstone); mark(x, z); }
      if (r <= 4.2)
        for (let yy = y + 1; yy <= y + H; yy++) {
          let m = dark ? M.polished_blackstone : M.blackstone_bricks;
          if (r > 3.2 && (yy - y) % 7 === 0) m = M.gold_block;
          else if (r > 3.2 && (x === cx || z === cz) && (yy - y) % 7 >= 3 && (yy - y) % 7 <= 5) m = M.purple_glass;
          G.set(x, yy, z, m);
        }
    }
  // roof: wide brim then a tall cone
  for (let k = 0; k <= 13; k++) {
    const rr = 6.2 - k * 0.45;
    for (let x = cx - 7; x <= cx + 7; x++)
      for (let z = cz - 7; z <= cz + 7; z++)
        if (Math.hypot(x - cx, z - cz) <= rr) G.set(x, y + H + 1 + k, z, dark ? (k % 3 === 2 ? M.amethyst : M.deepslate_tiles) : (k % 3 === 2 ? M.purpur : M.purple_terracotta));
  }
  G.set(cx, y + H + 15, cz, M.amethyst);
  G.set(cx, y + H + 16, cz, M.end_rod);
  // door toward the centre
  const ux = -Math.sign(cx), uz = -Math.sign(cz);
  const [ax, az] = Math.abs(cx) > Math.abs(cz) ? [ux, 0] : [0, uz];
  for (let k = 3; k <= 4; k++) G.box(cx + ax * k, y + 1, cz + az * k, cx + ax * k, y + 3, cz + az * k, M.air);
  G.set(cx + ax * 5, y + 4, cz + az * 5, M.lantern);
  G.set(cx + ax * 5, y + 3, cz + az * 5, M.dark_oak_fence);
}

function dome(G, s) {
  const { x: cx, z: cz, top: y } = s;
  for (let x = cx - 7; x <= cx + 7; x++)
    for (let z = cz - 7; z <= cz + 7; z++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r <= 6.5) { G.set(x, y, z, r <= 1.5 ? M.gold_block : r > 5.5 ? M.end_bricks : (x + z) % 2 ? M.polished_blackstone : M.blackstone_bricks); mark(x, z); }
    }
  for (let i = 0; i < 8; i++) {
    const [px, pz] = polar(i * 45, 5.5);
    G.box(cx + px, y + 1, cz + pz, cx + px, y + 5, cz + pz, M.purpur_pillar);
  }
  for (let dx = -7; dx <= 7; dx++)
    for (let dz = -7; dz <= 7; dz++)
      for (let dy = 0; dy <= 7; dy++) {
        const e = Math.hypot(dx, dz, dy * 1.1);
        if (e <= 6.6 && e > 5.6) G.set(cx + dx, y + 6 + dy, cz + dz, dy === 0 ? M.purpur : M.purple_glass);
      }
  G.set(cx, y + 14, cz, M.amethyst);
  G.set(cx, y + 15, cz, M.end_rod);
  G.set(cx, y + 1, cz, M.ochre_froglight);
  G.set(cx, y + 2, cz, M.amethyst_cluster);
  G.set(cx, y + 13, cz, M.pearl_froglight);
}

function gate(G, s) {
  const { x: cx, z: cz, top: y } = s;
  // path across the island to the staircase
  for (let z = cz - 13; z <= cz + 16; z++)
    for (let x = cx - 2; x <= cx + 2; x++)
      if (topAt(x, z) === y) { G.set(x, y, z, Math.abs(x - cx) <= 1 ? M.smooth_sandstone : M.end_bricks); mark(x, z); }
  // an arch over the path
  archShape(G, cx, y, cz + 4, 3, 7, M.polished_blackstone, M.air, "x");
  for (const sx of [-6, 6]) { lampPost(G, cx + sx, y, cz - 4); lampPost(G, cx + sx, y, cz + 9); }
}

// arch in the plane of the given axis ("x": spans along x at fixed z)
function archShape(G, cx, y, cz, half, h, mat, fill, axis) {
  for (let k = -half - 2; k <= half + 2; k++)
    for (let yy = y + 1; yy <= y + h + half + 2; yy++) {
      const ak = Math.abs(k);
      const inner = ak <= half && (yy <= y + h || Math.hypot(ak, yy - (y + h)) <= half);
      const outer = ak <= half + 2 && (yy <= y + h || Math.hypot(ak, yy - (y + h)) <= half + 2);
      if (!outer) continue;
      const [x, z] = axis === "x" ? [cx + k, cz] : [cx, cz + k];
      for (let t = -1; t <= 1; t++) {
        const [xx, zz] = axis === "x" ? [x, z + t] : [x + t, z];
        if (inner) { if (t === 0) G.set(xx, yy, zz, fill); else G.set(xx, yy, zz, M.air); }
        else G.set(xx, yy, zz, t === 0 ? (hash(xx, yy, zz, 3) < 0.15 ? M.amethyst : mat) : M.air);
      }
      if (!inner && t0(yy, y, h, half, ak)) G.set(x, yy, z, M.pearl_froglight);
      mark(x, z);
    }
  function t0(yy, y0, hh, hf, ak) { return ak === hf + 1 && yy === y0 + hh; }
}

function arches(G, s) {
  const { x: cx, z: cz, top: y } = s;
  for (let x = cx - 16; x <= cx + 16; x++)
    for (let z = cz - 4; z <= cz + 4; z++) if (topAt(x, z) === y) { G.set(x, y, z, M.polished_blackstone); mark(x, z); }
  archShape(G, cx, y, cz, 4, 10, M.blackstone_bricks, M.magenta_glass, "x");
  archShape(G, cx - 11, y, cz + 1, 2, 6, M.blackstone_bricks, M.purple_glass, "x");
  archShape(G, cx + 11, y, cz + 1, 2, 6, M.blackstone_bricks, M.purple_glass, "x");
  // steps from the bridge up to the arches
  for (let x = cx - 2; x <= cx + 2; x++)
    for (let z = cz + 4; z <= cz + 12; z++) if (topAt(x, z) === y) { G.set(x, y, z, Math.abs(x - cx) <= 1 ? M.smooth_sandstone : M.end_bricks); mark(x, z); }
  for (const sx of [-4, 4]) { crystal(G, cx + sx * 2, y + 3, cz + 7, 1, false); }
}

function pond(G, s) {
  const { x: cx, z: cz, top: y } = s;
  for (let x = cx - 7; x <= cx + 7; x++)
    for (let z = cz - 7; z <= cz + 7; z++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r > 6.5) continue;
      mark(x, z);
      if (r > 5.5) { G.set(x, y, z, M.end_bricks); G.set(x, y + 1, z, (x + z) % 3 === 0 ? M.end_bricks : M.air); continue; }
      G.set(x, y - 2, z, M.end_stone);
      G.set(x, y - 1, z, M.water);
      G.set(x, y, z, M.water);
      if (hash(x, 1, z, 8) < 0.12) G.set(x, y + 1, z, M.lily);
    }
  G.box(cx, y - 1, cz, cx, y + 2, cz, M.amethyst);
  G.set(cx, y + 3, cz, M.pearl_froglight);
}

function crystalIsle(G, s) {
  const { x: cx, z: cz, top: y } = s;
  crystal(G, cx, y + 7, cz, 3, true);
  for (let i = 0; i < 5; i++) {
    const [ox, oz] = polar(i * 72 + 20, 6);
    crystal(G, cx + ox, y + 3 + (i % 2), cz + oz, 1 + (i % 2), i % 2 === 0);
  }
  for (let x = cx - 8; x <= cx + 8; x++) for (let z = cz - 8; z <= cz + 8; z++) if (Math.hypot(x - cx, z - cz) < 7.5) mark(x, z);
}

function grove(G, s) {
  const { x: cx, z: cz, top: y } = s;
  purpleTree(G, cx, y, cz, 1.6, 77);
  for (let x = cx - 4; x <= cx + 4; x++) for (let z = cz - 4; z <= cz + 4; z++) mark(x, z);
  for (const [dx, dz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) lampPost(G, cx + dx, y, cz + dz);
}

// ---------- bridges ----------
function bridge(G, a, b, kind) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const stone = kind === "stone";
  const arch = stone ? 2.2 : -1.6;
  for (let x = Math.min(a.x, b.x) - 4; x <= Math.max(a.x, b.x) + 4; x++)
    for (let z = Math.min(a.z, b.z) - 4; z <= Math.max(a.z, b.z) + 4; z++) {
      const px = x - a.x, pz = z - a.z, s = px * ux + pz * uz, t = s / L, d = Math.abs(px * uz - pz * ux);
      if (t < 0 || t > 1 || d > 2.5) continue;
      const onIsland = topAt(x, z);
      let y = Math.round(a.y + (b.y - a.y) * t + arch * Math.sin(Math.PI * t));
      if (onIsland) {
        if (d <= 1.5) { G.set(x, onIsland, z, stone ? (d <= 0.6 ? M.cut_sandstone : M.end_bricks) : M.dark_oak_planks); mark(x, z); }
        continue;
      }
      mark(x, z);
      if (d <= 1.5) {
        G.set(x, y, z, stone ? (d <= 0.6 ? M.cut_sandstone : M.end_bricks) : M.dark_oak_planks);
        if (stone) {
          const depth = 1 + Math.round(4 * Math.pow(2 * t - 1, 2));
          G.box(x, y - depth, z, x, y - 1, z, M.blackstone_bricks);
        } else G.set(x, y - 1, z, M.dark_oak_log);
      } else {
        if (stone) {
          G.box(x, y - 1 - Math.round(4 * Math.pow(2 * t - 1, 2)), z, x, y + 1, z, M.blackstone_bricks);
          G.set(x, y + 1, z, M.polished_blackstone);
          if (Math.round(s) % 6 === 0 && d > 2) G.set(x, y + 2, z, M.lantern);
        } else {
          G.set(x, y, z, M.dark_oak_log);
          G.set(x, y + 1, z, M.dark_oak_fence);
          if (Math.round(s) % 5 === 0 && d > 2) {
            G.set(x, y + 2, z, M.iron_chain);
            for (let k = 1; k <= 3; k++) G.set(x, y - k, z, M.iron_chain);
          }
        }
      }
    }
}

// ---------- the spiral staircase down to the ground ----------
function spiral(G, cx, cz, topY) {
  // landing plaza on the ground
  for (let x = cx - 16; x <= cx + 16; x++)
    for (let z = cz - 16; z <= cz + 16; z++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r > 15.5) continue;
      G.set(x, GROUND, z, r > 14.5 ? M.end_bricks : r > 11.5 ? M.smooth_sandstone : M.polished_blackstone);
      mark(x, z);
    }
  for (let i = 0; i < 8; i++) { const [px, pz] = polar(i * 45 + 22.5, 13); lampPost(G, cx + px, GROUND, cz + pz); }
  // central pillar
  for (let x = cx - 3; x <= cx + 3; x++)
    for (let z = cz - 3; z <= cz + 3; z++)
      for (let y = GROUND; y <= topY; y++) {
        const face = (Math.abs(x - cx) === 3 || Math.abs(z - cz) === 3) && (x === cx || z === cz);
        G.set(x, y, z, face ? (y % 4 === 0 ? M.pearl_froglight : M.amethyst) : M.blackstone_bricks);
      }
  // top platform (hole over the first flight)
  for (let x = cx - 7; x <= cx + 7; x++)
    for (let z = cz - 7; z <= cz + 7; z++) {
      const lx = x - cx, lz = z - cz;
      if (Math.abs(lx) <= 3 && lz >= 4) continue;
      const edge = Math.abs(lx) === 7 || Math.abs(lz) === 7;
      G.set(x, topY, z, edge ? M.polished_blackstone : Math.max(Math.abs(lx), Math.abs(lz)) <= 1 ? M.gold_block : M.end_bricks);
      TOP[ci(x, z)] = topY;
      mark(x, z);
    }
  G.box(cx - 4, topY + 1, cz + 4, cx - 4, topY + 1, cz + 7, M.dark_oak_fence);
  G.box(cx + 4, topY + 1, cz + 7, cx + 4, topY + 1, cz + 7, M.dark_oak_fence);
  // flights: S (walk -x), W (walk -z), N (walk +x), E (walk +z) and corner landings
  const sides = [
    { cell: (i, w) => [3 - i, 4 + w], rail: (i) => [3 - i, 7], st: M.end_stairs_e, corner: [-1, 1] },
    { cell: (i, w) => [-4 - w, 3 - i], rail: (i) => [-7, 3 - i], st: M.end_stairs_s, corner: [-1, -1] },
    { cell: (i, w) => [-3 + i, -4 - w], rail: (i) => [-3 + i, -7], st: M.end_stairs_w, corner: [1, -1] },
    { cell: (i, w) => [4 + w, -3 + i], rail: (i) => [7, -3 + i], st: M.end_stairs_n, corner: [1, 1] },
  ];
  let L = topY;
  for (let f = 0; L > GROUND; f++) {
    const sd = sides[f % 4];
    for (let i = 0; i < 7; i++) {
      const y = L - i;
      for (let w = 0; w < 3; w++) {
        const [lx, lz] = sd.cell(i, w);
        G.set(cx + lx, y, cz + lz, sd.st);
        G.set(cx + lx, y - 1, cz + lz, M.end_bricks);
      }
      const [rx, rz] = sd.rail(i);
      G.set(cx + rx, y, cz + rz, M.polished_blackstone);
      G.set(cx + rx, y + 1, cz + rz, M.dark_oak_fence);
    }
    L -= 7;
    const [sx, sz] = sd.corner;
    for (let a = 4; a <= 7; a++)
      for (let b = 4; b <= 7; b++) {
        const x = cx + sx * a, z = cz + sz * b;
        if (a === 7 || b === 7) {
          G.set(x, L, z, M.polished_blackstone);
          if (L > GROUND) G.set(x, L + 1, z, a === 7 && b === 7 ? M.polished_blackstone : M.dark_oak_fence);
          if (L > GROUND && a === 7 && b === 7) G.set(x, L + 2, z, M.lantern);
        } else {
          G.set(x, L, z, L === GROUND ? M.polished_blackstone : M.end_bricks);
          if (L > GROUND) G.set(x, L - 1, z, M.end_bricks);
        }
      }
  }
}

// ---------- lavender "waterfalls" (glass, never floods anything) ----------
function fall(G, cx, cz, top, deg, seed) {
  const ux = Math.cos(deg * DEG), uz = Math.sin(deg * DEG);
  let re = 4;
  while (topAt(Math.round(cx + ux * re), Math.round(cz + uz * re)) === top && re < 60) re++;
  for (let r = re - 6; r <= re + 1.5; r += 0.5)
    for (let w = -1.5; w <= 1.5; w += 0.5) {
      const x = Math.round(cx + ux * r - uz * w), z = Math.round(cz + uz * r + ux * w);
      if (topAt(x, z) === top) { G.set(x, top, z, Math.abs(w) <= 1 ? M.purple_glass : M.amethyst); mark(x, z); continue; }
      if (topAt(x, z)) continue;
      const len = 26 + Math.floor(hash(x, 5, z, seed) * 20);
      for (let k = 0; k <= len; k++) {
        const h = hash(x, top - k, z, seed);
        if (G.get(x, top - k, z) !== M.air) continue;
        G.set(x, top - k, z, h < 0.12 ? M.pearl_froglight : h < 0.6 ? M.purple_glass : M.magenta_glass);
      }
    }
}

// ---------- railings around every island edge ----------
function rails(G) {
  let n = 0;
  for (let x = -HALF + 1; x < HALF - 1; x++)
    for (let z = -HALF + 1; z < HALF - 1; z++) {
      const T = TOP[ci(x, z)];
      if (!T || G.get(x, T + 1, z) !== M.air || G.get(x, T, z) === M.air) continue;
      let edge = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (topAt(x + dx, z + dz)) continue;
        let open = true;
        for (let y = T - 2; y <= T + 2; y++) if (G.get(x + dx, y, z + dz) !== M.air) open = false;
        if (open) edge = true;
      }
      if (!edge) continue;
      G.set(x, T + 1, z, M.dark_oak_fence);
      if (++n % 9 === 0) G.set(x, T + 2, z, M.lantern);
    }
}

// ---------- grass, flowers, moss ----------
function cover(G, x, y, z) {
  if (G.get(x, y, z) !== M.grass || G.get(x, y + 1, z) !== M.air || busy(x, z)) return;
  if (fbm(x, z, 9, 61) > 0.35) G.set(x, y, z, M.moss);
  const h = hash(x, y, z, 62);
  const m = h < 0.07 ? M.short_grass : h < 0.09 ? M.fern : h < 0.105 ? M.flower_allium : h < 0.115 ? M.flower_blue
    : h < 0.122 ? M.flower_lily : h < 0.128 ? M.flower_bluet : h < 0.133 ? M.amethyst_cluster : h < 0.14 ? M.moss_carpet : 0;
  if (m) G.set(x, y + 1, z, m);
}

export function* generate(G) {
  TOP = new Int16Array(SIZE * SIZE);
  BUSY = new Uint8Array(SIZE * SIZE);
  yield* ground(G);

  // terrain of every island
  island(G, 0, 0, 42, LY, 50, 11);
  yield;
  SATS.forEach((s, i) => island(G, s.x, s.z, s.R, s.top, s.R * 1.7 + 6, 20 + i));
  // small floating islets between the satellites and the ring
  const islets = [];
  for (let i = 0; i < 14; i++) {
    const a = i * (360 / 14) + 9 + hash(i, 0, 0, 31) * 10, d = 96 + hash(i, 1, 0, 31) * 12;
    const [x, z] = polar(a, d);
    if (Math.abs(x) < 16 && z > 80) continue; // keep the staircase clear
    const R = 3 + Math.floor(hash(i, 2, 0, 31) * 3), top = LY - 14 + Math.floor(hash(i, 3, 0, 31) * 26);
    island(G, x, z, R, top, R * 2 + 3, 50 + i);
    islets.push({ x, z, R, top, i });
  }
  yield;
  yield* simplifyInterior(G);
  hangClusters(G);
  yield;

  // giant rune ring + obelisks
  yield* ring(G);
  for (let i = 0; i < 10; i++) {
    const [x, z] = polar(i * 36 + 18, 137);
    obelisk(G, x, z, 190 + Math.round((hash(i, 0, 0, 71) - 0.5) * 14), 20, 4.2, i);
  }
  yield;

  // central island
  centralPlaza(G);
  radialPaths(G);
  for (const a of [22.5, 112.5, 202.5, 292.5]) { const [x, z] = polar(a, 29); house(G, x, z, a); }
  { const [x, z] = polar(247.5, 27); spire(G, x, z); }
  yield;

  // satellites
  for (const s of SATS) {
    if (s.type === "tower") wizardTower(G, s, false);
    else if (s.type === "tower2") wizardTower(G, s, true);
    else if (s.type === "dome") dome(G, s);
    else if (s.type === "gate") gate(G, s);
    else if (s.type === "pond") pond(G, s);
    else if (s.type === "crystal") crystalIsle(G, s);
    else if (s.type === "arches") arches(G, s);
    else if (s.type === "grove") grove(G, s);
  }
  yield;

  // bridges from the centre to every satellite
  for (const s of SATS) {
    const ux = Math.cos(s.a * DEG), uz = Math.sin(s.a * DEG);
    const a = { x: Math.round(ux * 32), z: Math.round(uz * 32), y: LY };
    const b = { x: Math.round(s.x - ux * (s.R - 5)), z: Math.round(s.z - uz * (s.R - 5)), y: s.top };
    bridge(G, a, b, s.a % 90 === 0 ? "stone" : "chain");
  }
  // gate island -> staircase
  const gs = SATS[2];
  bridge(G, { x: 0, z: gs.z + 6, y: gs.top }, { x: TOWER.x, z: TOWER.z - 5, y: gs.top }, "stone");
  spiral(G, TOWER.x, TOWER.z, gs.top);
  yield;

  // waterfalls
  for (const a of [67.5, 157.5, 247.5 + 12, 337.5]) fall(G, 0, 0, LY, a, Math.round(a));
  fall(G, SATS[3].x, SATS[3].z, SATS[3].top, 135, 9);
  fall(G, SATS[7].x, SATS[7].z, SATS[7].top, 315, 10);
  yield;

  rails(G);
  yield;

  // trees on the central island and the satellites
  for (let gx = -44; gx <= 44; gx += 8)
    for (let gz = -44; gz <= 44; gz += 8) {
      const x = gx + Math.floor(hash(gx, 1, gz, 81) * 5) - 2, z = gz + Math.floor(hash(gx, 2, gz, 81) * 5) - 2;
      const r = Math.hypot(x, z);
      if (r < 20 || topAt(x, z) !== LY || hash(gx, 3, gz, 81) < 0.25) continue;
      let ok = true;
      for (let dx = -3; dx <= 3 && ok; dx++) for (let dz = -3; dz <= 3; dz++) if (busy(x + dx, z + dz) || topAt(x + dx, z + dz) !== LY) { ok = false; break; }
      if (ok) purpleTree(G, x, LY, z, 0.6 + hash(gx, 4, gz, 81) * 0.7, gx * 31 + gz);
    }
  for (const s of SATS)
    for (let i = 0; i < 6; i++) {
      const [ox, oz] = polar(i * 60 + s.a + 30, s.R - 4);
      const x = s.x + ox, z = s.z + oz;
      let ok = topAt(x, z) === s.top;
      for (let dx = -2; dx <= 2 && ok; dx++) for (let dz = -2; dz <= 2; dz++) if (busy(x + dx, z + dz) || topAt(x + dx, z + dz) !== s.top) { ok = false; break; }
      if (ok && hash(i, 5, s.a, 83) < 0.7) purpleTree(G, x, s.top, z, 0.4 + hash(i, 6, s.a, 83) * 0.4, i * 7 + s.a);
    }
  for (const it of islets) {
    if (it.i % 3 === 0) crystal(G, it.x, it.top + 4, it.z, 2, true);
    else if (G.get(it.x, it.top, it.z) === M.grass) purpleTree(G, it.x, it.top, it.z, 0.3, it.i * 13);
  }
  yield;

  // floating crystals
  for (let i = 0, n = 0; i < 120 && n < 30; i++) {
    const a = hash(i, 0, 0, 91) * 360, d = 50 + hash(i, 1, 0, 91) * 95;
    const [x, z] = polar(a, d);
    const y = 150 + Math.floor(hash(i, 2, 0, 91) * 75), s = 1 + Math.floor(hash(i, 3, 0, 91) * 3);
    if (Math.abs(x) + s > HALF - 2 || Math.abs(z) + s > HALF - 2 || y + 2 * s > YTOP - 1) continue;
    if (!areaFree(G, x, y, z, s + 3, 2 * s + 4)) continue;
    crystal(G, x, y, z, s, s > 1);
    n++;
  }

  // ground: purple trees and flowers around the staircase
  for (let i = 0; i < 40; i++) {
    const x = Math.floor((hash(i, 0, 0, 95) - 0.5) * 270), z = Math.floor((hash(i, 1, 0, 95) - 0.5) * 270);
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 20 || G.get(x, GROUND + 1, z) !== M.air) continue;
    purpleTree(G, x, GROUND, z, 0.6 + hash(i, 2, 0, 95) * 0.8, i * 17);
  }
  for (let x = -HALF; x < HALF; x++)
    for (let z = -HALF; z < HALF; z++) {
      const T = TOP[ci(x, z)];
      if (T) cover(G, x, T, z);
      else if (hash(x, 9, z, 97) < 0.35) cover(G, x, GROUND, z);
    }
}
