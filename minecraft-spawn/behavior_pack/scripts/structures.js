// =============================================================
//  Structures — platform & tree, bridges, mountain sanctuary,
//  arena, harbor & market, gardens. Follows the reference images.
// =============================================================
import { M, Y0, YTOP, BASE, LAYOUT, uv, riverX } from "./generator.js";

function hash(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const cell = (x, y, z, n, s) => hash(Math.floor(x / n), Math.floor(y / n), Math.floor(z / n), s);
const soft = (m) => m === M.air || m === M.water || m === M.lily;
const POOL = LAYOUT.pool;

export function groundTop(G, x, z) {
  let y = YTOP;
  while (y > Y0 && soft(G.get(x, y, z))) y--;
  return y;
}
function support(G, x, y, z, m) {
  for (let yy = y; yy > Y0 && soft(G.get(x, yy, z)); yy--) G.set(x, yy, z, m);
}
function clearAbove(G, x, y, z, h) {
  for (let yy = y; yy < y + h; yy++) G.set(x, yy, z, M.air);
}
const whiteStone = (x, y, z) => {
  const n = cell(x, y, z, 2, 9);
  return n < 0.55 ? M.smooth_quartz : n < 0.8 ? M.calcite : M.quartz_bricks;
};
const pathMat = (x, z) => {
  const n = hash(x, 0, z, 77);
  return n < 0.5 ? M.smooth_quartz : n < 0.75 ? M.calcite : n < 0.9 ? M.polished_andesite : M.quartz_bricks;
};
function pave(G, x, z, m) {
  const y = groundTop(G, x, z);
  const cur = G.get(x, y, z);
  if (cur === M.grass || cur === M.moss || cur === M.dirt) G.set(x, y, z, m ?? pathMat(x, z));
}

// Mirror about the x = z diagonal (left half <-> right half of the images)
const MIRROR = () => ({ [M.stairs_n]: M.stairs_w, [M.stairs_w]: M.stairs_n, [M.stairs_s]: M.stairs_e, [M.stairs_e]: M.stairs_s });
function mirrored(G, swap) {
  const mm = MIRROR();
  return {
    set: (x, y, z, m) => (swap ? G.set(z, y, x, mm[m] ?? m) : G.set(x, y, z, m)),
    get: (x, y, z) => (swap ? G.get(z, y, x) : G.get(x, y, z)),
    support: (x, y, z, m) => (swap ? support(G, z, y, x, m) : support(G, x, y, z, m)),
    clear: (x, y, z, h) => (swap ? clearAbove(G, z, y, x, h) : clearAbove(G, x, y, z, h)),
  };
}

// railing post: purpur rail, every few blocks an amethyst post (lantern added in decor)
function rail(S, x, y, z, k) {
  S.set(x, y, z, M.quartz_bricks);
  S.set(x, y + 1, z, k % 4 === 0 ? M.amethyst : M.purpur);
  S.support(x, y - 1, z, M.stone_bricks);
}

// =============================================================
//  1) CENTER — platform, front stairs, back bridges, tree
// =============================================================
function platform(G) {
  const R = LAYOUT.platformR, T = LAYOUT.platformTop;
  for (let x = -R - 1; x <= R + 1; x++)
    for (let z = -R - 1; z <= R + 1; z++) {
      const r = Math.hypot(x, z);
      if (r > R + 0.5) continue;
      let m = M.smooth_quartz;
      const arm = Math.abs(x) <= 8 || Math.abs(z) <= 8;
      if (r > R - 1.2) m = M.quartz_bricks;
      else if (r > R - 3.5) m = M.purple_concrete;
      else if (r > 8 && r < R - 5) {
        // purple pixel ring around the trunk (2x2 cells, denser in the middle of the ring)
        const n = cell(x, 0, z, 2, 11), w = Math.max(0, 1 - Math.abs(r - 17) / 9);
        if (n < 0.42 * w) m = M.purple_concrete;
        else if (n < 0.52 * w) m = M.amethyst;
        else if (n < 0.58 * w) m = M.purpur;
      }
      G.set(x, T, z, m);
      if (r > R - 1.2) { G.set(x, T - 1, z, M.purple_concrete); G.set(x, T - 2, z, M.polished_deepslate); }
      // stepped purple balustrade
      if (r > R - 0.9 && !arm) {
        const post = Math.round(Math.atan2(z, x) * 30) % 3 === 0;
        G.set(x, T + 1, z, post ? M.amethyst : M.purpur);
        if (post) G.set(x, T + 2, z, M.purpur);
      }
    }
}

function frontStairs(G) {
  const T = LAYOUT.platformTop, drop = T - BASE; // 16 steps
  for (const swap of [false, true]) {
    const S = mirrored(G, swap);
    // stairs go +z (down-left in the images); mirrored copy goes +x
    for (let k = 0; k <= drop; k++) {
      const z = LAYOUT.platformR + k, y = T - k;
      for (let x = -8; x <= 8; x++) {
        S.clear(x, y + 1, z, 6);
        S.set(x, y, z, k === 0 ? M.smooth_quartz : M.stairs_n);
        S.support(x, y - 1, z, M.deepslate_bricks);
      }
      for (const x of [-9, 9]) rail(S, x, y, z, k);
    }
    for (let z = LAYOUT.platformR + drop + 1; z <= LAYOUT.platformR + drop + 4; z++)
      for (let x = -9; x <= 9; x++) { S.set(x, BASE, z, M.smooth_quartz); S.clear(x, BASE + 1, z, 4); }
  }
}

function backBridges(G) {
  const T = LAYOUT.platformTop;
  for (const swap of [false, true]) {
    const S = mirrored(G, swap);
    // bridge goes -x (up-left in the images); mirrored copy goes -z
    for (let i = LAYOUT.platformR - 2; i <= 100; i++) {
      const x = -i;
      const t = ((i - 36) % 16 + 16) % 16 / 16; // 16-block arch spans
      const bottom = Math.round(POOL + 1 + 12 * Math.pow(Math.sin(Math.PI * t), 0.5));
      for (let z = -7; z <= 7; z++) {
        S.clear(x, T + 1, z, 6);
        S.set(x, T, z, Math.abs(z) === 7 ? M.quartz_bricks : z === 0 || Math.abs(z) === 4 ? M.purple_concrete : M.smooth_quartz);
        const water = S.get(x, POOL, z) === M.water || S.get(x, T - 6, z) === M.air;
        for (let y = water ? bottom : T - 3; y < T; y++) S.set(x, y, z, Math.abs(z) >= 6 ? M.quartz_bricks : M.smooth_quartz);
        if (!water) S.support(x, T - 4, z, M.stone_bricks);
        if (t === 0) S.support(x, T - 1, z, M.quartz_pillar); // piers
      }
      if (i > LAYOUT.platformR + 1) for (const z of [-8, 8]) rail(S, x, T, z, i);
    }
    // landing at the mountain foot
    for (let x = -114; x <= -98; x++)
      for (let z = -9; z <= 9; z++) {
        S.clear(x, T + 1, z, 8);
        S.set(x, T, z, whiteStone(x, T, z));
        S.support(x, T - 1, z, M.stone_bricks);
      }
  }
}

function tree(G) {
  const T = LAYOUT.platformTop, by = T + 1;
  const trunkMat = (x, y, z) => {
    const n = cell(x, y, z, 2, 21);
    return n < 0.35 ? M.white_concrete : n < 0.65 ? M.calcite : n < 0.85 ? M.quartz : M.stripped_birch;
  };
  const ball = (cx, cy, cz, r, mfn, ry = r) => {
    for (let x = Math.floor(cx - r); x <= cx + r; x++)
      for (let z = Math.floor(cz - r); z <= cz + r; z++)
        for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
          const d = ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / r) ** 2;
          if (d <= 1) { const m = mfn(x, y, z, d); if (m !== undefined) G.set(x, y, z, m); }
        }
  };
  const line = (a, b, r0, r1, mfn) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let i = 0; i <= len * 2; i++) {
      const t = i / (len * 2);
      ball(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r0 + (r1 - r0) * t, mfn);
    }
  };
  // blocky leaf clumps: mix of oak / azalea / dark oak
  const leaf = (x, y, z, d) => {
    if (d > 0.8 && hash(x, y, z, 31) < 0.3) return undefined;
    const n = cell(x, y, z, 3, 33);
    return n < 0.35 ? M.leaves_oak : n < 0.7 ? M.leaves_azalea : n < 0.92 ? M.leaves_dark : M.leaves_flower;
  };
  // trunk (thick, flared, twisting a little)
  const trunkH = 30;
  for (let y = by; y < by + trunkH; y++) {
    const h = y - by;
    const r = 3.2 + 6 * Math.exp(-h / 4.5);
    const ox = Math.sin(h / 6) * 0.8, oz = Math.cos(h / 7) * 0.6;
    for (let x = -Math.ceil(r) - 1; x <= r + 1; x++)
      for (let z = -Math.ceil(r) - 1; z <= r + 1; z++)
        if (Math.hypot(x - ox, z - oz) <= r) G.set(x, y, z, trunkMat(x, y, z));
  }
  // roots spreading over the platform
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, len = 14 + hash(i, 0, 0, 40) * 6;
    line([Math.cos(a) * 5, by + 3, Math.sin(a) * 5], [Math.cos(a) * len, by - 0.3, Math.sin(a) * len], 2, 0.6, trunkMat);
  }
  const top = by + trunkH;
  // big branches
  const tips = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + hash(i, 0, 0, 41) * 0.4;
    const len = 22 + hash(i, 1, 0, 42) * 10, rise = 4 + hash(i, 2, 0, 43) * 8;
    const start = [Math.cos(a) * 2, top - 8 + (i % 3) * 2, Math.sin(a) * 2];
    const end = [Math.cos(a) * len, top + rise - 2, Math.sin(a) * len];
    line(start, end, 3, 1.2, trunkMat);
    tips.push(end);
  }
  line([0, top - 4, 0], [0, top + 12, 0], 3, 1.5, trunkMat);
  // canopy made of many clumps
  ball(0, top + 12, 0, 15, leaf, 9);
  for (const [x, y, z] of tips) ball(x, y + 3, z, 11 + hash(x | 0, 0, z | 0, 44) * 3, leaf, 7);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2, rr = 16 + hash(i, 5, 0, 45) * 10;
    ball(Math.cos(a) * rr, top + 6 + hash(i, 6, 0, 46) * 8, Math.sin(a) * rr, 9, leaf, 6);
  }
  // beacon at the crown
  let yb = YTOP - 3;
  while (yb > top && G.get(0, yb, 0) === M.air) yb--;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) G.set(x, yb, z, M.iron_block);
  G.set(0, yb + 1, 0, M.beacon);
  for (let y = yb + 2; y <= YTOP; y++) G.set(0, y, 0, M.air);
}

// =============================================================
//  2) MOUNTAIN — twin stairways, portals, summit arches
// =============================================================
// Arch / portal facing +x: back plane at x = bx-2..bx, centered on z = cz.
function portal(S, bx, y, cz, kind) {
  const glass = kind === "cyan" ? M.cyan_glass : M.purple_glass;
  const glow = kind === "cyan" ? M.sea_lantern : M.crying_obsidian;
  const trim = kind === "cyan" ? M.cyan_concrete : M.purpur;
  const archTop = (a) => 10 + Math.round(3 * Math.cos((Math.min(a, 4) / 4) * (Math.PI / 2)));
  for (let a = -6; a <= 6; a++) {
    const z = cz + a, aa = Math.abs(a);
    for (let d = 0; d <= 2; d++) {
      const x = bx - 2 + d; // d=2 is the front face
      const topY = y + archTop(aa) + (aa >= 5 ? 0 : 1);
      for (let yy = y + 1; yy <= y + 16; yy++) {
        let m = M.air;
        if (aa >= 5) m = yy <= y + 10 ? M.quartz_pillar : yy <= y + 12 ? M.quartz_bricks : M.air;
        else if (yy > topY - 2 && yy <= topY) m = M.quartz_bricks;
        else if (yy > topY && yy <= topY + 1 && aa <= 2) m = M.quartz_bricks;
        else if (yy === topY - 2 || (aa === 4 && yy <= topY) || (aa === 3 && yy >= topY - 3 && yy <= topY)) m = trim;
        else if (aa <= 3 && yy <= topY - 3) m = d === 2 ? M.air : d === 1 ? glass : glow;
        if (yy <= topY + 1 || m !== M.air) S.set(x, yy, z, m);
      }
    }
  }
  S.set(bx - 1, y + archTop(0) + 3, cz, M.amethyst);
}

function pad(S, x1, x2, z1, z2, y) {
  for (let x = x1; x <= x2; x++)
    for (let z = z1; z <= z2; z++) {
      S.set(x, y, z, (x * 3 + z) % 9 === 0 ? M.purple_concrete : whiteStone(x, y, z));
      S.clear(x, y + 1, z, 18);
      S.support(x, y - 1, z, M.stone_bricks);
    }
}

function mountain(G) {
  const T = LAYOUT.platformTop, SY = LAYOUT.summitY;
  for (const swap of [false, true]) {
    const S = mirrored(G, swap);
    // main flight: climbs -z along the left side of the gorge (mirror: -x on the right)
    const x1 = -112, x2 = -100;
    const steps = SY - T;
    for (let k = 0; k < steps; k++) {
      const z = -10 - k, y = T + 1 + k;
      for (let x = x1; x <= x2; x++) {
        S.clear(x, y + 1, z, 7);
        S.set(x, y, z, M.stairs_n);
        S.support(x, y - 1, z, M.stone_bricks);
      }
      const padHere = (y >= 98 && y <= 102) || (y >= 118 && y <= 122);
      if (!padHere) rail(S, x1 - 1, y, z, k);
      rail(S, x2 + 1, y, z, k);
      if (padHere) S.clear(x1 - 1, y + 1, z, 3);
    }
    // walkway to the summit
    for (let z = -10 - steps; z >= -96; z--)
      for (let x = x1 - 1; x <= x2 + 1; x++) {
        S.clear(x, SY + 1, z, 8);
        S.set(x, SY, z, x === x1 - 1 || x === x2 + 1 ? M.quartz_bricks : whiteStone(x, SY, z));
        S.support(x, SY - 1, z, M.stone_bricks);
        if (x === x1 - 1 || x === x2 + 1) S.set(x, SY + 1, z, z % 4 === 0 ? M.amethyst : M.purpur);
      }
    // portal terraces off the outer side of the flight
    const lowZ = -10 - (100 - T - 1), highZ = -10 - (120 - T - 1);
    pad(S, -134, x1 - 1, lowZ - 6, lowZ + 6, 100);
    pad(S, -132, x1 - 1, highZ - 6, highZ + 6, 120);
    portal(S, -132, 100, lowZ, "purple");
    portal(S, -130, 120, highZ, swap ? "purple" : "cyan");
  }
  summit(G);
}

// summit: wide terrace with a row of four open arches facing the spawn (diagonal)
function summit(G) {
  const SY = LAYOUT.summitY;
  for (let x = -150; x <= -60; x++)
    for (let z = -150; z <= -60; z++) {
      const [u, v] = uv(x, z);
      if (u > -128 || u < -168 || Math.abs(v) > 44) continue;
      G.set(x, SY, z, Math.abs(v) < 2 || (Math.round(u) % 8 === 0) ? M.purple_concrete : whiteStone(x, SY, z));
      clearAbove(G, x, SY + 1, z, 22);
      support(G, x, SY - 1, z, M.stone_bricks);
      // front balustrade over the upper pool
      if (u > -129.5 && Math.abs(v) < 17) { G.set(x, SY + 1, z, hash(x, 0, z, 3) < 0.3 ? M.amethyst : M.purpur); }
      // arches: a wall 3 blocks thick at u = -152, openings every 14 blocks along v
      if (u <= -150.5 && u >= -153.5 && Math.abs(v) <= 30) {
        const a = ((v + 30) % 15 + 15) % 15 - 7.5; // -7.5..7.5 within one arch
        const opening = Math.abs(a) < 5.2;
        const archTop = 10 + Math.round(4 * Math.sqrt(Math.max(0, 1 - (a / 5.2) ** 2)));
        for (let y = SY + 1; y <= SY + 18; y++) {
          let m = M.air;
          if (!opening) m = y <= SY + 13 ? M.quartz_pillar : M.quartz_bricks;
          else if (y > SY + archTop) m = y >= SY + 17 ? M.chiseled_quartz : M.quartz_bricks;
          if (y === SY + 18) m = Math.round(v) % 3 === 0 ? M.quartz_bricks : M.air;
          G.set(x, y, z, m);
        }
      }
      // back wall (dark interior behind the arches)
      if (u < -153.5 && u > -158 && Math.abs(v) <= 30)
        for (let y = SY + 1; y <= SY + 16; y++) G.set(x, y, z, y === SY + 1 ? M.deepslate_tiles : M.polished_deepslate);
    }
}

// =============================================================
//  3) ARENA (front corner)
// =============================================================
function arena(G) {
  const A = LAYOUT.arena, ax = A.x, az = A.z;
  for (let x = ax - A.outerR - 2; x <= ax + A.outerR + 2; x++)
    for (let z = az - A.outerR - 2; z <= az + A.outerR + 2; z++) {
      const dx = x - ax, dz = z - az, r = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
      // local u (towards front corner) / v (towards right corner)
      const lu = (dx + dz) * Math.SQRT1_2, lv = (dx - dz) * Math.SQRT1_2;
      if (r < A.floorR - 1) {
        // mosaic: rings + three white spokes + gold accents + crystal center
        let m;
        if (r < 2.5) m = M.amethyst;
        else if (r < 4.5) m = M.gold_block;
        else {
          const band = Math.floor((r - 4.5) / 2.5) % 5;
          m = [M.deepslate_tiles, M.smooth_quartz, M.red_terracotta, M.polished_andesite, M.smooth_quartz][band];
          const la = Math.atan2(lv, -lu); // 0 = towards the platform
          for (const a0 of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
            let da = Math.abs(la - a0); da = Math.min(da, Math.PI * 2 - da);
            if (da * r < 1.3) m = M.quartz;
          }
          if (band === 2 && Math.round(ang * 24) % 4 === 0) m = M.gold_block;
        }
        G.set(x, A.floor, z, m);
      } else if (r < A.floorR + 1) {
        // inner podium wall with purple panels and dark tunnels
        const tunnel = Math.abs(((ang * 4) / Math.PI) % 2) < 0.12;
        for (let y = A.floor; y <= A.floor + 3; y++)
          G.set(x, y, z, tunnel && y > A.floor && y < A.floor + 3 ? M.air
            : y === A.floor + 3 ? M.quartz_bricks : Math.round(ang * 20) % 5 === 0 && y === A.floor + 2 ? M.purple_glass : M.deepslate_bricks);
      } else if (r < A.seatR) {
        const y = groundTop(G, x, z);
        G.set(x, y, z, (y - A.floor) % 2 ? M.smooth_quartz : M.light_gray_concrete);
        G.set(x, y - 1, z, M.stone_bricks);
      } else if (r < A.outerR) {
        // outer wall with windows, gates on the +x and +z sides, walkway on top
        const gate = (Math.abs(dz) < 4 && dx > 0) || (Math.abs(dx) < 4 && dz > 0);
        const perim = Math.round(ang * 28);
        for (let y = A.floor; y <= 74; y++) {
          let m = y < BASE + 2 ? M.deepslate_bricks : (hash(x, y, z, 7) < 0.7 ? M.quartz_bricks : M.smooth_quartz);
          if (r > A.outerR - 1.2 && y >= BASE + 3 && y <= BASE + 6 && perim % 4 === 0) m = y === BASE + 3 ? M.crying_obsidian : M.purple_glass;
          if (gate && y >= BASE + 1 && y <= BASE + 6) m = r > A.outerR - 1.2 ? M.iron_bars : M.air;
          if (y === 74) m = M.smooth_quartz;
          if (y === 73) m = M.polished_deepslate;
          G.set(x, y, z, m);
        }
        if (r > A.outerR - 1.2) {
          G.set(x, 75, z, perim % 3 === 0 ? M.quartz_pillar : M.quartz_bricks);
          // colonnade on the back half (towards the platform)
          if (lu < 0) {
            if (perim % 3 === 0) for (let y = 76; y <= 80; y++) G.set(x, y, z, M.quartz_pillar);
            G.set(x, 81, z, M.quartz_bricks);
          }
        }
        if (lu < 0 && r < A.outerR - 1.2 && r > A.outerR - 3.5) G.set(x, 81, z, M.smooth_quartz);
      }
    }
  // four towers: front, back, left, right (diagonals of the grid)
  const d = Math.round(A.outerR * 0.71);
  for (const [sx, sz] of [[1, 1], [-1, -1], [-1, 1], [1, -1]]) tower(G, ax + sx * d, az + sz * d);
  // gate arches
  for (const [gx, gz, alongX] of [[ax + A.outerR - 1, az, false], [ax, az + A.outerR - 1, true]])
    for (let i = -5; i <= 5; i++)
      for (let y = BASE + 7; y <= BASE + 9; y++) {
        const x = alongX ? gx + i : gx, z = alongX ? gz : gz + i;
        if (Math.abs(i) >= 4 || y === BASE + 9) G.set(x, y, z, y === BASE + 9 && Math.abs(i) <= 1 ? M.amethyst : M.quartz_bricks);
      }
}

function tower(G, cx, cz) {
  const y0 = LAYOUT.arena.floor - 2, top = 90;
  for (let x = cx - 4; x <= cx + 4; x++)
    for (let z = cz - 4; z <= cz + 4; z++) {
      const ex = Math.abs(x - cx) === 4, ez = Math.abs(z - cz) === 4, edge = ex || ez, corner = ex && ez;
      for (let y = y0; y <= top; y++) {
        let m = edge ? (y < BASE + 2 || y > top - 6 ? M.deepslate_bricks : M.quartz_bricks) : y === top - 5 || y === 75 ? M.polished_deepslate : M.air;
        if (corner && y > BASE + 1 && y <= top - 6) m = M.quartz_pillar;
        const mid = Math.abs(x - cx) <= 1 || Math.abs(z - cz) <= 1;
        if (edge && !corner && mid && (y - BASE) % 8 >= 3 && (y - BASE) % 8 <= 5 && y < top - 7) m = M.purple_glass;
        if (y === top && edge && (x + z) % 2) m = M.air;
        G.set(x, y, z, m);
      }
    }
  // amethyst crown
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) G.set(x, top - 4, z, M.amethyst);
  for (let y = top - 3; y <= top - 1; y++) G.set(cx, y, cz, M.amethyst);
  G.set(cx, top, cz, M.amethyst_cluster);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { G.set(cx + dx, top - 3, cz + dz, M.amethyst); G.set(cx + dx, top - 2, cz + dz, M.amethyst_cluster); }
}

// =============================================================
//  4) HARBOR, PERGOLA TERRACE & MARKET (right / front-right)
// =============================================================
function harbor(G) {
  const deck = POOL + 1;
  const plank = (x, z) => (hash(x, 0, z, 91) < 0.8 ? M.spruce_planks : M.dark_oak_planks);
  const dock = (x1, z1, x2, z2) => {
    for (let x = x1; x <= x2; x++)
      for (let z = z1; z <= z2; z++) {
        if (G.get(x, POOL, z) !== M.water && G.get(x, deck, z) !== M.air) continue;
        G.set(x, deck, z, plank(x, z));
        const post = (x === x1 || x === x2 || x % 5 === 0) && (z === z1 || z === z2 || z % 5 === 0) && (x === x1 || x === x2 || z === z1 || z === z2);
        if (post) { support(G, x, deck - 1, z, M.spruce_log); G.set(x, deck + 1, z, M.spruce_fence); }
      }
  };
  // cross-shaped pier from the market quay, plus side jetties
  dock(76, -82, 81, -24);
  dock(58, -60, 118, -55);
  dock(110, -70, 114, -45);
  dock(60, -42, 72, -39);
  for (const [bx, bz] of [[86, -50], [86, -44], [96, -50], [64, -72]]) {
    for (let x = bx; x <= bx + 4; x++)
      for (let z = bz; z <= bz + 2; z++) {
        const rim = x === bx || x === bx + 4 || z === bz || z === bz + 2;
        G.set(x, POOL, z, M.dark_oak_planks);
        G.set(x, POOL + 1, z, rim ? M.spruce_planks : M.air);
      }
  }
  ship(G, 96, -82);
}

function ship(G, sx, cz) {
  const L = 34, W = POOL;
  for (let i = 0; i < L; i++) {
    const x = sx + i;
    const bow = i > L - 9 ? (L - i) / 9 : 1, stern = i < 3 ? 0.85 : 1;
    const hw = 5 * Math.sqrt(bow) * stern;
    for (let y = W - 4; y <= W + 4; y++) {
      const w = hw - Math.max(0, W + 1 - y) * 0.6;
      if (w < 0.5) continue;
      for (let z = Math.round(cz - w); z <= Math.round(cz + w); z++) {
        const shell = Math.abs(z - cz) > w - 1.2 || y === W - 4;
        if (y === W + 3) G.set(x, y, z, shell ? M.dark_oak_planks : M.spruce_planks);
        else if (y === W + 4) G.set(x, y, z, shell ? M.spruce_fence : M.air);
        else G.set(x, y, z, shell ? (y === W + 1 ? M.purple_concrete : M.dark_oak_planks) : M.air);
      }
    }
  }
  for (let x = sx; x <= sx + 6; x++)
    for (let z = cz - 4; z <= cz + 4; z++) {
      const wall = x === sx || x === sx + 6 || Math.abs(z - cz) === 4;
      for (let y = W + 4; y <= W + 6; y++) G.set(x, y, z, wall ? (y === W + 5 && x === sx + 6 ? M.purple_glass : M.dark_oak_planks) : M.air);
      G.set(x, W + 7, z, wall ? M.spruce_fence : M.spruce_planks);
    }
  for (const [mx, h, half] of [[sx + 13, 26, 7], [sx + 23, 21, 6]]) {
    for (let y = W + 4; y <= W + 4 + h; y++) G.set(mx, y, cz, M.spruce_log);
    for (let y = W + 8; y <= W + h; y++) {
      const w = half - Math.max(0, y - (W + h - 5));
      for (let z = cz - w; z <= cz + w; z++) if (z !== cz) G.set(mx + 1, y, z, (y - W) % 5 === 0 || Math.abs(z - cz) === w ? M.purple_wool : M.white_wool);
    }
    G.set(mx, W + 5 + h, cz, M.purple_wool); G.set(mx + 1, W + 5 + h, cz, M.purple_wool); G.set(mx + 2, W + 5 + h, cz, M.purple_wool);
  }
  for (let i = 0; i < 8; i++) G.set(sx + L + i, W + 4 + Math.floor(i / 2), cz, M.spruce_fence);
}

function pergola(G, cx, cz, y) {
  for (let x = cx - 6; x <= cx + 6; x++)
    for (let z = cz - 5; z <= cz + 5; z++) {
      G.set(x, y, z, whiteStone(x, y, z));
      clearAbove(G, x, y + 1, z, 8);
      const post = (x === cx - 6 || x === cx + 6 || x === cx) && (z === cz - 5 || z === cz + 5);
      if (post) for (let yy = y + 1; yy <= y + 5; yy++) G.set(x, yy, z, M.quartz_pillar);
      if (z === cz - 5 || z === cz + 5 || x % 2 === 0) G.set(x, y + 6, z, M.smooth_quartz);
      // wisteria and leaves draped over the top
      if (hash(x, 1, z, 95) < 0.45) G.set(x, y + 7, z, hash(x, 2, z, 96) < 0.5 ? M.leaves_azalea : M.cherry_leaves);
      if ((z === cz - 5 || z === cz + 5) && hash(x, 3, z, 97) < 0.4) G.set(x, y + 5, z + (z < cz ? -1 : 1), M.purple_wool);
    }
}

function terraceGardens(G) {
  const y = BASE + 12;
  pergola(G, 72, -118, y);
  pergola(G, 100, -126, y);
  pergola(G, 128, -114, y);
  // balustrade along the terrace edge above the harbor
  for (let x = 46; x <= 148; x++)
    for (let z = -110; z <= -92; z++)
      if (groundTop(G, x, z) === y && groundTop(G, x, z + 1) < y - 2) {
        G.set(x, y + 1, z, x % 4 === 0 ? M.quartz_pillar : M.quartz_bricks);
        if (x % 4 === 0) G.set(x, y + 2, z, M.amethyst);
      }
  // stairs from the market up to the terrace (east edge)
  for (let k = 0; k < 12; k++) {
    const z = -88 - k, yy = BASE + 1 + k;
    for (let x = 142; x <= 147; x++) { clearAbove(G, x, yy + 1, z, 5); G.set(x, yy, z, M.stairs_n); support(G, x, yy - 1, z, M.stone_bricks); }
  }
}

function market(G) {
  for (let x = 94; x <= 148; x++)
    for (let z = -24; z <= 46; z++) {
      const ra = Math.hypot(x - LAYOUT.arena.x, z - LAYOUT.arena.z);
      if (ra > LAYOUT.arena.outerR + 2) pave(G, x, z);
    }
  // two rows of striped stalls
  const colors = [M.purple_wool, M.blue_wool];
  let k = 0;
  for (const sz of [-12, 6]) {
    for (const sx of [98, 110, 122, 134]) {
      const stripe = colors[k++ % 2];
      for (let x = sx; x <= sx + 6; x++)
        for (let z = sz; z <= sz + 5; z++) {
          const corner = (x === sx || x === sx + 6) && (z === sz || z === sz + 5);
          if (corner) for (let y = BASE + 1; y <= BASE + 3; y++) G.set(x, y, z, M.spruce_fence);
          if (z === sz + 5 && !corner) G.set(x, BASE + 1, z, M.spruce_planks);
          if (z === sz && !corner) G.set(x, BASE + 1, z, x % 2 ? M.barrel : M.spruce_planks);
          G.set(x, BASE + 4, z, x % 2 ? stripe : M.white_wool);
        }
      for (let x = sx; x <= sx + 6; x++) for (const z of [sz - 1, sz + 6]) G.set(x, BASE + 4, z, x % 2 ? stripe : M.white_wool);
    }
  }
  // fountain
  const fx = 124, fz = 32;
  for (let x = fx - 4; x <= fx + 4; x++)
    for (let z = fz - 4; z <= fz + 4; z++) {
      const r = Math.hypot(x - fx, z - fz);
      if (r > 4.4) continue;
      G.set(x, BASE, z, M.stone_bricks);
      G.set(x, BASE + 1, z, r > 3.4 ? M.quartz_bricks : M.water);
    }
  for (let y = BASE + 1; y <= BASE + 3; y++) G.set(fx, y, fz, M.quartz_pillar);
  G.set(fx, BASE + 4, fz, M.water);
}

// =============================================================
//  5) GARDENS (left) — gazebos, river bridges, waterwheel, stepping stones
// =============================================================
function gazebo(G, cx, cz) {
  const y = groundTop(G, cx, cz);
  for (let x = cx - 6; x <= cx + 6; x++)
    for (let z = cz - 6; z <= cz + 6; z++) {
      const r = Math.hypot(x - cx, z - cz);
      if (r > 6) continue;
      G.set(x, y, z, r > 5 ? M.quartz_bricks : whiteStone(x, y, z));
      support(G, x, y - 1, z, M.stone_bricks);
      clearAbove(G, x, y + 1, z, 12);
      if (Math.abs(r - 4.5) < 0.6 && (x === cx || z === cz || Math.abs(x - cx) === Math.abs(z - cz)))
        for (let yy = y + 1; yy <= y + 5; yy++) G.set(x, yy, z, M.quartz_pillar);
      for (let k = 0; k < 5; k++) if (r <= 5.8 - k * 1.1) G.set(x, y + 6 + k, z, k === 0 ? M.quartz_bricks : M.white_concrete);
    }
  G.set(cx, y + 11, cz, M.chiseled_quartz);
}

function gardens(G) {
  gazebo(G, -130, 2);
  gazebo(G, -128, 52);
  // rope bridges over the river
  for (const bz of [18, 50, 76]) {
    const cx = Math.round(riverX(bz));
    let x1 = cx, x2 = cx;
    while (G.get(x1, groundTop(G, x1, bz) + 1, bz) === M.water || G.get(x1, groundTop(G, x1, bz), bz) === M.water || G.get(x1, groundTop(G, x1, bz), bz) === M.lily) x1--;
    while (G.get(x2, groundTop(G, x2, bz) + 1, bz) === M.water || G.get(x2, groundTop(G, x2, bz), bz) === M.water || G.get(x2, groundTop(G, x2, bz), bz) === M.lily) x2++;
    const y = Math.max(groundTop(G, x1, bz), groundTop(G, x2, bz));
    for (let x = x1; x <= x2; x++) {
      const sag = Math.round(1.5 * Math.sin(((x - x1) / Math.max(1, x2 - x1)) * Math.PI));
      for (let z = bz - 1; z <= bz + 1; z++) {
        G.set(x, y + 1 - sag, z, M.spruce_planks);
        if (z !== bz) G.set(x, y + 2 - sag, z, M.spruce_fence);
      }
    }
    for (const x of [x1, x2]) for (const z of [bz - 1, bz + 1]) { G.set(x, y + 2, z, M.spruce_fence); G.set(x, y + 3, z, M.spruce_fence); }
  }
  // waterwheel at the lower river drop (z ~ 62)
  const wz = 62, wy = LAYOUT.lake + 3, wx = Math.round(riverX(wz)) + 11;
  for (let dz = -7; dz <= 7; dz++)
    for (let dy = -7; dy <= 7; dy++) {
      const r = Math.hypot(dz, dy);
      if (r > 7.4) continue;
      const rim = r > 6.2, spoke = dy === 0 || dz === 0 || Math.abs(dy) === Math.abs(dz);
      const paddle = rim && (Math.round((Math.atan2(dy, dz) * 8) / Math.PI) & 1) === 0;
      for (const x of [wx, wx + 1]) {
        if (rim) G.set(x, wy + dy, wz + dz, paddle ? M.dark_oak_planks : M.spruce_planks);
        else if (spoke && r > 1.5) G.set(x, wy + dy, wz + dz, M.spruce_log);
        else if (r <= 1.5) G.set(x, wy + dy, wz + dz, M.dark_oak_planks);
      }
    }
  for (let x = wx + 2; x <= wx + 5; x++) G.set(x, wy, wz, M.spruce_log);
  // stepping stones across the lake (white, a few purple)
  for (let i = 0; i < 140; i++) {
    const x = -112 + Math.floor(hash(i, 0, 0, 201) * 100), z = 86 + Math.floor(hash(i, 1, 0, 202) * 54);
    const purple = hash(i, 2, 0, 203) < 0.15;
    for (let dx = 0; dx <= 1; dx++)
      for (let dz = 0; dz <= 1; dz++) {
        const tx = x + dx, tz = z + dz;
        if (G.get(tx, LAYOUT.lake, tz) !== M.water) continue;
        G.set(tx, LAYOUT.lake + 1, tz, M.air);
        G.set(tx, LAYOUT.lake, tz, purple ? M.purpur : M.calcite);
        for (let y = LAYOUT.lake - 1; y > LAYOUT.lake - 6 && G.get(tx, y, tz) === M.water; y--) G.set(tx, y, tz, M.stone);
      }
  }
}

// =============================================================
//  6) PATHS
// =============================================================
function paths(G) {
  const A = LAYOUT.arena;
  for (let x = -20; x <= 148; x++)
    for (let z = -20; z <= 148; z++) {
      const [u, v] = uv(x, z);
      const ra = Math.hypot(x - A.x, z - A.z);
      // plaza between the front stairs and the arena + ring around the arena
      if ((u > 34 && u < 70 && Math.abs(v) < 44) || (ra > A.outerR && ra < A.outerR + 4)) pave(G, x, z);
    }
  // avenue from the right stairs to the market
  for (let x = 50; x <= 100; x++) for (let z = -6; z <= 6; z++) pave(G, x, z);
  // path from the left stairs towards the lake and gardens
  for (let z = 50; z <= 82; z++) for (let x = -6; x <= 6; x++) pave(G, x, z);
  for (let x = -70; x <= 0; x++) for (let z = 66; z <= 72; z++) pave(G, x, z);
}

// =============================================================
export function* phase2(G) {
  mountain(G); yield;
  platform(G); yield;
  frontStairs(G); yield;
  backBridges(G); yield;
  arena(G); yield;
  harbor(G); yield;
  terraceGardens(G); yield;
  market(G); yield;
  gardens(G); yield;
  paths(G); yield;
  tree(G); yield; // last, so nothing cuts through the canopy
}
