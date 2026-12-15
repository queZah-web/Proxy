// =============================================================
//  PHASE 2 — structures & main architecture
//  Pure JS: writes material ids into the Grid built by phase 1.
// =============================================================
import { M, HALF, Y0, YTOP, BASE, SEA, LAYOUT } from "./generator.js";

// ---------- small helpers ----------
function hash(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const cell = (x, y, z, n, s) => hash(Math.floor(x / n), Math.floor(y / n), Math.floor(z / n), s);
const SOFT = new Set(); // filled lazily (air / water / lily)
const soft = (m) => m === M.air || m === M.water || m === M.lily;

export function groundTop(G, x, z) {
  let y = YTOP;
  while (y > Y0 && soft(G.get(x, y, z))) y--;
  return y;
}
// fill downwards from y until hitting solid ground
function support(G, x, y, z, m) {
  for (let yy = y; yy > Y0 && soft(G.get(x, yy, z)); yy--) G.set(x, yy, z, m);
}
function clearAbove(G, x, y, z, h) {
  for (let yy = y; yy < y + h; yy++) G.set(x, yy, z, M.air);
}
const STAIR = { n: "stairs_n", s: "stairs_s", e: "stairs_e", w: "stairs_w" };
const brick = (x, y, z) => {
  const n = hash(x, y, z, 5);
  return n < 0.78 ? M.stone_bricks : n < 0.92 ? M.mossy_stone_bricks : M.cracked_stone_bricks;
};
const whiteStone = (x, y, z) => {
  const n = cell(x, y, z, 2, 9);
  return n < 0.55 ? M.smooth_quartz : n < 0.8 ? M.calcite : M.quartz_bricks;
};
const pathMat = (x, z) => {
  const n = hash(x, 0, z, 77);
  return n < 0.55 ? M.smooth_quartz : n < 0.8 ? M.calcite : M.polished_andesite;
};
// replace the grass/dirt surface of a column with a path block
function pave(G, x, z, m) {
  const y = groundTop(G, x, z);
  const cur = G.get(x, y, z);
  if (cur === M.grass || cur === M.moss || cur === M.dirt || cur === M.coarse_dirt)
    G.set(x, y, z, m ?? pathMat(x, z));
}
function paveRect(G, x1, z1, x2, z2, m) {
  for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) pave(G, x, z, m);
}

// =============================================================
//  1) CENTER SPAWN — platform, stairs, bridges, mystical tree
// =============================================================
function platform(G) {
  const R = LAYOUT.platformR, T = LAYOUT.platformTop;
  for (let x = -R; x <= R; x++)
    for (let z = -R; z <= R; z++) {
      const r = Math.hypot(x, z);
      if (r > R + 0.5) continue;
      let m = M.smooth_quartz;
      if (r > R - 1.5) m = M.quartz_bricks;
      else if (r > R - 3.5) m = M.purple_concrete;
      else if (r > 9 && r < R - 4) {
        const n = cell(x, 0, z, 2, 11), ring = Math.abs(r - 20) < 7 ? 1 : 0.4;
        if (n < 0.22 * ring) m = M.purple_concrete;
        else if (n < 0.3 * ring) m = M.amethyst;
      }
      G.set(x, T, z, m);
      // dark trim band on the side wall
      if (r > R - 1.5) G.set(x, T - 1, z, M.polished_deepslate);
      // balustrade (gaps for stairs / bridges)
      if (r > R - 0.9 && Math.abs(x) > 10 && Math.abs(z) > 6) {
        const post = hash(x, 1, z, 3) < 0.12;
        G.set(x, T + 1, z, post ? M.quartz_pillar : M.purpur);
        if (post) G.set(x, T + 2, z, M.amethyst);
      }
    }
}

// straight staircase going DOWN from (x1..x2, startY) along +dz or +dx
function stairRun(G, { x1, x2, z1, z2, axis, dir, yStart, steps, rail = true }) {
  // axis "z": steps advance along z by dir; width is x1..x2. axis "x": vice versa.
  const climb = axis === "z" ? (dir > 0 ? STAIR.n : STAIR.s) : dir > 0 ? STAIR.w : STAIR.e;
  for (let k = 0; k < steps; k++) {
    const y = yStart - k;
    for (let w = axis === "z" ? x1 : z1; w <= (axis === "z" ? x2 : z2); w++) {
      const x = axis === "z" ? w : (dir > 0 ? x1 : x2) + dir * k;
      const z = axis === "z" ? (dir > 0 ? z1 : z2) + dir * k : w;
      clearAbove(G, x, y + 1, z, 6);
      G.set(x, y, z, M[climb]);
      support(G, x, y - 1, z, M.stone_bricks);
    }
    if (rail) {
      for (const side of [-1, 1]) {
        const w = side < 0 ? (axis === "z" ? x1 : z1) - 1 : (axis === "z" ? x2 : z2) + 1;
        const x = axis === "z" ? w : (dir > 0 ? x1 : x2) + dir * k;
        const z = axis === "z" ? (dir > 0 ? z1 : z2) + dir * k : w;
        G.set(x, y, z, M.quartz_bricks);
        G.set(x, y + 1, z, k % 4 === 0 ? M.amethyst : M.purpur);
        support(G, x, y - 1, z, M.stone_bricks);
      }
    }
  }
}

function centerStairsAndBridges(G) {
  const T = LAYOUT.platformTop;
  const drop = T - BASE; // 12
  // South grand staircase (towards the arena)
  for (let x = -8; x <= 8; x++) for (let z = 28; z <= 35; z++) { G.set(x, T, z, M.smooth_quartz); G.set(x, T + 1, z, M.air); }
  stairRun(G, { x1: -8, x2: 8, z1: 36, axis: "z", dir: 1, yStart: T - 1, steps: drop });
  for (let x = -8; x <= 8; x++) for (let z = 36 + drop - 1; z <= 50; z++) { G.set(x, BASE, z, M.smooth_quartz); support(G, x, BASE - 1, z, M.stone_bricks); }

  // East & West arched bridges over the moat, then stairs down
  for (const s of [1, -1]) {
    const xa = 30, xb = 62;
    for (let i = xa; i <= xb; i++) {
      const x = s * i;
      // arch profile between piers every 10 blocks
      const t = ((i - xa) % 10) / 10; // 0..1 inside a span
      const bottom = Math.round(LAYOUT.moatWater - 4 + 12 * Math.sin(Math.PI * t) ** 0.6);
      for (let z = -4; z <= 4; z++) {
        G.set(x, T, z, Math.abs(z) === 4 ? M.quartz_bricks : z === 0 ? M.purple_concrete : M.smooth_quartz);
        for (let y = bottom; y < T; y++) if (y > LAYOUT.moatWater - 5) G.set(x, y, z, Math.abs(z) === 4 ? M.quartz_bricks : M.stone_bricks);
        clearAbove(G, x, T + 1, z, 5);
      }
      for (const z of [-5, 5]) {
        G.set(x, T, z, M.quartz_bricks);
        G.set(x, T + 1, z, i % 5 === 0 ? M.quartz_pillar : M.purpur);
        if (i % 5 === 0) G.set(x, T + 2, z, M.amethyst);
      }
      if ((i - xa) % 10 === 0) for (let z = -5; z <= 5; z++) support(G, x, T - 1, z, M.quartz_pillar);
    }
    stairRun(G, s > 0
      ? { x1: xb + 1, z1: -4, z2: 4, axis: "x", dir: 1, yStart: T - 1, steps: drop }
      : { x2: -(xb + 1), z1: -4, z2: 4, axis: "x", dir: -1, yStart: T - 1, steps: drop });
  }
}

function tree(G) {
  const T = LAYOUT.platformTop, by = T + 1;
  const trunkMat = (x, y, z) => {
    const n = cell(x, y, z, 2, 21);
    return n < 0.4 ? M.white_concrete : n < 0.7 ? M.calcite : n < 0.9 ? M.stripped_birch : M.quartz;
  };
  const ball = (cx, cy, cz, r, mfn, ry = r) => {
    for (let x = Math.floor(cx - r); x <= cx + r; x++)
      for (let z = Math.floor(cz - r); z <= cz + r; z++)
        for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
          const d = ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / r) ** 2;
          if (d <= 1) G.set(x, y, z, mfn(x, y, z, d));
        }
  };
  const line = (a, b, r0, r1, mfn) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let i = 0; i <= len * 2; i++) {
      const t = i / (len * 2);
      ball(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r0 + (r1 - r0) * t, mfn);
    }
  };
  const leaf = (x, y, z, d) => {
    if (d > 0.82 && hash(x, y, z, 31) < 0.35) return G.get(x, y, z); // ragged edge
    const n = cell(x, y, z, 3, 33);
    return n < 0.38 ? M.leaves_oak : n < 0.68 ? M.leaves_azalea : n < 0.9 ? M.leaves_dark : M.leaves_flower;
  };

  // trunk with flared roots
  const trunkH = 32;
  for (let y = by; y < by + trunkH; y++) {
    const h = y - by;
    const r = 3 + 5 * Math.exp(-h / 4) + Math.sin(h / 3) * 0.3;
    for (let x = -Math.ceil(r); x <= r; x++)
      for (let z = -Math.ceil(r); z <= r; z++)
        if (Math.hypot(x + Math.sin(h / 5) * 0.6, z) <= r) G.set(x, y, z, trunkMat(x, y, z));
  }
  // surface roots
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    line([Math.cos(a) * 5, by + 2, Math.sin(a) * 5], [Math.cos(a) * 15, by - 0.4, Math.sin(a) * 15], 1.8, 0.7, trunkMat);
  }
  const top = by + trunkH;
  // branches + leaf clusters
  const tips = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + hash(i, 0, 0, 41) * 0.5;
    const len = 20 + hash(i, 1, 0, 42) * 8, rise = 5 + hash(i, 2, 0, 43) * 7;
    const start = [Math.cos(a) * 2, top - 6 + (i % 3) * 2, Math.sin(a) * 2];
    const end = [Math.cos(a) * len, top + rise - 4, Math.sin(a) * len];
    line(start, end, 2.8, 1.2, trunkMat);
    tips.push(end);
  }
  line([0, top - 4, 0], [0, top + 10, 0], 2.5, 1.2, trunkMat);
  ball(0, top + 10, 0, 15, leaf, 8);
  for (const [x, y, z] of tips) ball(x, y + 2, z, 10 + hash(x | 0, 0, z | 0, 44) * 3, leaf, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    ball(Math.cos(a) * 14, top + 5, Math.sin(a) * 14, 9, leaf, 5);
  }
  // beacon at the crown (beam shoots up through the canopy top)
  let yb = YTOP - 3;
  while (yb > top && G.get(0, yb, 0) === M.air) yb--;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) G.set(x, yb, z, M.iron_block);
  G.set(0, yb + 1, 0, M.beacon);
  for (let y = yb + 2; y <= YTOP; y++) G.set(0, y, 0, M.air);
  LAYOUT.treeTop = top; // used by phase 3 (light strands)
}

// =============================================================
//  2) NORTH MOUNTAIN SANCTUARY — portals, arches, stairways
// =============================================================
function arch(G, cx, y, cz, kind) {
  // frame faces south (+z); back wall at cz-1
  const glass = kind === "cyan" ? M.cyan_glass : M.purple_glass;
  const glow = kind === "cyan" ? M.sea_lantern : M.crying_obsidian;
  const trim = kind === "cyan" ? M.cyan_concrete : M.purpur;
  const archTop = (dx) => 9 + Math.round(3 * Math.cos((dx / 4) * (Math.PI / 2))); // pointed-ish arch
  for (let dx = -5; dx <= 5; dx++) {
    const x = cx + dx;
    for (let dz = -2; dz <= 0; dz++) {
      const z = cz + dz;
      const inner = Math.abs(dx) <= 2;
      const topY = y + archTop(Math.min(Math.abs(dx), 4)) + (Math.abs(dx) >= 4 ? 0 : 1);
      for (let yy = y + 1; yy <= y + 14; yy++) {
        let m = M.air;
        if (Math.abs(dx) === 5 || Math.abs(dx) === 4) m = yy <= y + 9 ? M.quartz_pillar : yy <= topY ? M.quartz_bricks : M.air;
        else if (yy > topY - 2 && yy <= topY) m = M.quartz_bricks;
        else if (yy === topY - 2 || (Math.abs(dx) === 3 && yy <= topY)) m = trim;
        else if (inner && yy <= topY - 3) {
          if (kind === "open") m = dz === -2 ? M.quartz_bricks : M.air;
          else m = dz === 0 ? M.air : dz === -1 ? glass : glow;
        }
        if (m !== M.air || yy <= topY) G.set(x, yy, z, m);
      }
    }
    if (kind !== "open") G.set(x, y + 15, cz - 1, Math.abs(dx) <= 1 ? M.amethyst : M.air);
  }
  G.set(cx, y + 14, cz - 1, M.chiseled_quartz);
}

// terrace pad that a portal stands on
function pad(G, cx, y, cz, hw, d1, d2) {
  for (let x = cx - hw; x <= cx + hw; x++)
    for (let z = cz - d1; z <= cz + d2; z++) {
      G.set(x, y, z, (x + z) % 7 === 0 ? M.purple_concrete : whiteStone(x, y, z));
      clearAbove(G, x, y + 1, z, 16);
      support(G, x, y - 1, z, M.stone_bricks);
    }
}

// staircase from (x, yTop, zTop) down towards the south until it reaches ground level
function mountainStairs(G, xc, half, yTop, zTop) {
  let y = yTop - 1, z = zTop + 1;
  while (y > BASE) {
    for (let x = xc - half; x <= xc + half; x++) {
      clearAbove(G, x, y + 1, z, 6);
      G.set(x, y, z, M.stairs_n);
      support(G, x, y - 1, z, M.stone_bricks);
    }
    for (const x of [xc - half - 1, xc + half + 1]) {
      if (G.get(x, y + 1, z) === M.air || G.get(x, y, z) === M.air) {
        G.set(x, y, z, M.quartz_bricks);
        G.set(x, y + 1, z, (z & 3) === 0 ? M.amethyst : M.purpur);
        support(G, x, y - 1, z, M.stone_bricks);
      }
    }
    y--; z++;
  }
  // flat exit path until the trench opens to ground level
  for (let i = 0; i < 60; i++, z++) {
    let open = true;
    for (let x = xc - half; x <= xc + half; x++) {
      if (groundTop(G, x, z) > BASE) open = false;
      clearAbove(G, x, BASE + 1, z, 6);
      G.set(x, BASE, z, pathMat(x, z));
    }
    if (open) break;
  }
}

function sanctuary(G) {
  // summit temple: three arches in the peak, reached by twin stairways
  const SY = 130, cz = -128;
  pad(G, 0, SY, cz, 28, 8, 10);
  arch(G, -14, SY, cz - 4, "open");
  arch(G, 0, SY, cz - 4, "cyan");
  arch(G, 14, SY, cz - 4, "open");
  mountainStairs(G, 18, 2, SY, cz + 10);
  mountainStairs(G, -18, 2, SY, cz + 10);
  // side portals on the mountain terraces
  for (const [px, pz, kind] of [[-90, -110, "purple"], [-50, -110, "cyan"], [50, -110, "purple"], [90, -110, "purple"]]) {
    const y = groundTop(G, px, pz);
    pad(G, px, y, pz, 7, 4, 5);
    arch(G, px, y, pz - 2, kind);
    mountainStairs(G, px, 2, y, pz + 5);
  }
}

// =============================================================
//  3) SOUTH COMBAT ARENA
// =============================================================
const octDist = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) / 1.35);

function arena(G) {
  const A = LAYOUT.arena, ax = A.x, az = A.z;
  for (let x = ax - A.outerR - 2; x <= ax + A.outerR + 2; x++)
    for (let z = az - A.outerR - 2; z <= az + A.outerR + 2; z++) {
      const dx = x - ax, dz = z - az, od = octDist(dx, dz);
      // mosaic floor
      if (od < A.floorR) {
        const r = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
        let m;
        if (od >= A.floorR - 2) m = M.deepslate_bricks;
        else if (r < 2.5) m = M.amethyst;
        else if (r < 4.5) m = M.gold_block;
        else {
          const band = Math.floor((r - 4.5) / 3) % 4;
          m = [M.deepslate_tiles, M.smooth_quartz, M.polished_andesite, M.red_terracotta][band];
          // three bright spokes
          for (const a0 of [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]) {
            let da = Math.abs(ang - a0); da = Math.min(da, Math.PI * 2 - da);
            if (da * r < 1.2 && r < A.floorR - 4) m = M.quartz;
          }
          if (band === 1 && hash(x, 0, z, 61) < 0.06) m = M.gold_block;
        }
        G.set(x, A.floor, z, m);
      }
      // seating tiers (alternating white / gray)
      else if (od < A.outerR - 6) {
        const y = groundTop(G, x, z);
        const tier = y - A.floor;
        G.set(x, y, z, tier % 2 ? M.smooth_quartz : M.light_gray_concrete);
        G.set(x, y - 1, z, M.stone_bricks);
      }
      // walkway ring + arcade
      else if (od < A.outerR - 2) {
        G.set(x, BASE, z, pathMat(x, z));
        const ring = od >= A.outerR - 6 && od < A.outerR - 5;
        const perim = Math.round(Math.atan2(dz, dx) * 40);
        if (ring && perim % 4 === 0) for (let y = BASE + 1; y <= BASE + 7; y++) G.set(x, y, z, M.quartz_pillar);
        G.set(x, BASE + 8, z, M.quartz_bricks);
      }
      // outer wall with glowing purple windows and gates
      else if (od < A.outerR + 1) {
        const gate = (Math.abs(dz) < 4 && Math.abs(dx) > 30) || (Math.abs(dx) < 5 && dz < -30);
        const perim = Math.round(Math.atan2(dz, dx) * 40);
        for (let y = BASE - 6; y <= BASE + 10; y++) {
          let m = y < BASE + 1 ? M.deepslate_bricks : brick(x, y, z) === M.stone_bricks ? M.quartz_bricks : M.smooth_quartz;
          if (y === BASE + 9) m = M.polished_deepslate;
          if (y === BASE + 10) m = perim % 2 === 0 ? M.quartz_bricks : M.air; // crenellations
          if (!gate && y >= BASE + 3 && y <= BASE + 6 && Math.abs(perim % 8) === 4) m = y === BASE + 3 ? M.crying_obsidian : M.purple_glass;
          if (gate && y >= BASE + 1 && y <= BASE + 6) m = Math.abs(dx) < 5 ? M.air : M.iron_bars;
          G.set(x, y, z, m);
        }
      }
    }
  // four corner towers with amethyst crowns
  const d = Math.round((A.outerR + 1) / 1.35 * 0.95);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower(G, ax + sx * d, az + sz * d);
  // north gate arch towards the spawn
  for (let x = ax - 6; x <= ax + 6; x++)
    for (let y = BASE + 7; y <= BASE + 13; y++) {
      const edge = Math.abs(x - ax) >= 5 || y >= BASE + 12;
      for (const z of [az - A.outerR, az - A.outerR - 1]) if (edge) G.set(x, y, z, y === BASE + 13 ? M.amethyst : M.quartz_bricks);
    }
  paveRect(G, -30, 49, 30, az - A.outerR - 2);
}

function tower(G, cx, cz) {
  const y0 = BASE - 6, h = 26;
  for (let x = cx - 4; x <= cx + 4; x++)
    for (let z = cz - 4; z <= cz + 4; z++) {
      const edge = Math.abs(x - cx) === 4 || Math.abs(z - cz) === 4;
      const corner = Math.abs(x - cx) === 4 && Math.abs(z - cz) === 4;
      for (let y = y0; y <= BASE + h; y++) {
        let m = edge ? (y < BASE + 2 || y > BASE + h - 5 ? M.deepslate_bricks : M.quartz_bricks) : y === BASE + h - 4 ? M.polished_deepslate : M.air;
        if (corner && y <= BASE + h - 5) m = M.quartz_pillar;
        const mid = Math.abs(x - cx) <= 1 || Math.abs(z - cz) <= 1;
        if (edge && !corner && mid && (y - BASE) % 7 >= 3 && (y - BASE) % 7 <= 5 && y < BASE + h - 6) m = M.purple_glass;
        if (y === BASE + h && edge && (x + z) % 2) m = M.air;
        G.set(x, y, z, m);
      }
    }
  // crystal crown
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) G.set(x, BASE + h - 3, z, M.amethyst);
  G.set(cx, BASE + h - 2, cz, M.amethyst);
  G.set(cx, BASE + h - 1, cz, M.amethyst);
  G.set(cx, BASE + h, cz, M.amethyst_cluster);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) G.set(cx + dx, BASE + h - 2, cz + dz, M.amethyst_cluster);
}

// =============================================================
//  4) EAST HARBOR & MARKET
// =============================================================
function harbor(G) {
  const deck = SEA + 1;
  const plank = (x, z) => (hash(x, 0, z, 91) < 0.8 ? M.spruce_planks : M.dark_oak_planks);
  const dock = (x1, z1, x2, z2) => {
    for (let x = x1; x <= x2; x++)
      for (let z = z1; z <= z2; z++) {
        if (G.get(x, deck, z) !== M.air && G.get(x, deck - 1, z) !== M.water) continue;
        G.set(x, deck, z, plank(x, z));
        const post = (x === x1 || x === x2 || x % 6 === 0) && (z === z1 || z === z2);
        if (post) { support(G, x, deck - 1, z, M.spruce_log); G.set(x, deck + 1, z, M.spruce_fence); }
      }
  };
  // stairs from the quay down to the docks
  stairRun(G, { x1: 44, z1: 4, z2: 8, axis: "x", dir: 1, yStart: BASE, steps: BASE - deck + 1 });
  dock(56, 4, 92, 8);
  dock(86, -8, 92, 20);
  dock(56, 30, 80, 33);
  dock(56, -26, 74, -23);
  // rowboats
  for (const [bx, bz] of [[66, 12], [74, 12], [70, 26], [64, -20]]) {
    for (let x = bx; x <= bx + 4; x++)
      for (let z = bz; z <= bz + 2; z++) {
        const rim = x === bx || x === bx + 4 || z === bz || z === bz + 2;
        G.set(x, SEA, z, M.dark_oak_planks);
        G.set(x, SEA + 1, z, rim ? M.spruce_planks : M.air);
      }
  }
  ship(G, 88, 42);
}

function ship(G, sx, cz) {
  const L = 34;
  for (let i = 0; i < L; i++) {
    const x = sx + i;
    const bow = i > L - 8 ? (L - i) / 8 : 1, stern = i < 3 ? 0.85 : 1;
    const hw = 4.5 * Math.sqrt(bow) * stern;
    for (let y = SEA - 4; y <= SEA + 4; y++) {
      const w = hw - Math.max(0, SEA + 1 - y) * 0.6;
      if (w < 0.5) continue;
      for (let z = Math.round(cz - w); z <= Math.round(cz + w); z++) {
        const shell = Math.abs(z - cz) > w - 1.2 || y === SEA - 4;
        if (y === SEA + 3) G.set(x, y, z, shell ? M.dark_oak_planks : M.spruce_planks); // deck
        else if (y === SEA + 4) G.set(x, y, z, shell ? M.spruce_fence : M.air);
        else G.set(x, y, z, shell ? (y === SEA + 1 ? M.purple_concrete : M.dark_oak_planks) : M.air);
      }
    }
  }
  // stern castle
  for (let x = sx; x <= sx + 5; x++)
    for (let z = cz - 3; z <= cz + 3; z++) {
      const wall = x === sx || x === sx + 5 || Math.abs(z - cz) === 3;
      for (let y = SEA + 4; y <= SEA + 6; y++) G.set(x, y, z, wall ? (y === SEA + 5 && x === sx ? M.purple_glass : M.dark_oak_planks) : M.air);
      G.set(x, SEA + 7, z, wall ? M.spruce_fence : M.spruce_planks);
    }
  // masts + sails (white with purple stripes)
  for (const [mx, h, half] of [[sx + 11, 24, 6], [sx + 19, 20, 5]]) {
    for (let y = SEA + 4; y <= SEA + 4 + h; y++) G.set(mx, y, cz, M.spruce_log);
    for (let y = SEA + 8; y <= SEA + h; y++) {
      const w = half - Math.max(0, (y - (SEA + h - 4))) ;
      for (let z = cz - w; z <= cz + w; z++) {
        if (z === cz) continue;
        G.set(mx + 1, y, z, (y - SEA) % 5 === 0 ? M.purple_wool : M.white_wool);
      }
    }
    G.set(mx, SEA + 5 + h, cz, M.purple_wool);
    G.set(mx + 1, SEA + 5 + h, cz, M.purple_wool);
  }
  // bowsprit
  for (let i = 0; i < 7; i++) G.set(sx + L + i, SEA + 4 + Math.floor(i / 2), cz, M.spruce_fence);
}

function market(G) {
  const X1 = 52, X2 = 128, Z1 = 66, Z2 = 124;
  for (let x = X1; x <= X2; x++)
    for (let z = Z1; z <= Z2; z++) if (groundTop(G, x, z) === BASE) pave(G, x, z);
  const colors = [M.purple_wool, M.blue_wool];
  let k = 0;
  for (const sz of [76, 96]) {
    for (const sx of [60, 74, 88, 102, 116]) {
      if (groundTop(G, sx + 2, sz + 2) !== BASE) continue;
      const stripe = colors[k++ % 2];
      for (let x = sx; x <= sx + 5; x++)
        for (let z = sz; z <= sz + 4; z++) {
          const corner = (x === sx || x === sx + 5) && (z === sz || z === sz + 4);
          if (corner) for (let y = BASE + 1; y <= BASE + 3; y++) G.set(x, y, z, M.spruce_fence);
          if (z === sz + 4 && !corner) G.set(x, BASE + 1, z, M.spruce_planks); // counter
          if (z === sz && !corner) G.set(x, BASE + 1, z, M.barrel);
          G.set(x, BASE + 4, z, x % 2 ? stripe : M.white_wool); // striped canopy
          if (z === sz + 4 || z === sz) G.set(x, BASE + 4, z + (z === sz ? -1 : 1), x % 2 ? stripe : M.white_wool);
        }
    }
  }
  // fountain
  const fx = 90, fz = 116;
  for (let x = fx - 4; x <= fx + 4; x++)
    for (let z = fz - 4; z <= fz + 4; z++) {
      const r = Math.hypot(x - fx, z - fz);
      if (r > 4.4) continue;
      G.set(x, BASE, z, M.stone_bricks);
      G.set(x, BASE + 1, z, r > 3.4 ? M.quartz_bricks : M.water);
    }
  for (let y = BASE + 1; y <= BASE + 4; y++) G.set(fx, y, fz, M.quartz_pillar);
  G.set(fx, BASE + 5, fz, M.water);
  // paths: east bridge -> harbor quay -> market
  paveRect(G, 75, -3, 140, 3);
  paveRect(G, 36, -3, 48, 12);
  paveRect(G, 60, 3, 66, 70);
  // terraced pergola gardens north of the harbor
  for (const [px, pz] of [[72, -52], [100, -46]]) pergola(G, px, pz);
}

function pergola(G, cx, cz) {
  const y = groundTop(G, cx, cz);
  for (let x = cx - 5; x <= cx + 5; x++)
    for (let z = cz - 4; z <= cz + 4; z++) {
      G.set(x, y, z, whiteStone(x, y, z));
      support(G, x, y - 1, z, M.stone_bricks);
      clearAbove(G, x, y + 1, z, 6);
      const post = (x === cx - 5 || x === cx + 5 || x === cx) && (z === cz - 4 || z === cz + 4);
      if (post) for (let yy = y + 1; yy <= y + 4; yy++) G.set(x, yy, z, M.quartz_pillar);
      if (z === cz - 4 || z === cz + 4 || x % 2 === 0) G.set(x, y + 5, z, M.smooth_quartz);
    }
}

// =============================================================
//  5) WEST GARDENS — gazebos, bridges, waterwheel, stepping stones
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
      // 8 pillars
      if (Math.abs(r - 4.5) < 0.6 && ((x - cx) === 0 || (z - cz) === 0 || Math.abs(x - cx) === Math.abs(z - cz)))
        for (let yy = y + 1; yy <= y + 5; yy++) G.set(x, yy, z, M.quartz_pillar);
      // stepped dome roof
      for (let k = 0; k < 5; k++) if (r <= 5.5 - k) G.set(x, y + 6 + k, z, k === 0 ? M.quartz_bricks : M.white_concrete);
    }
  G.set(cx, y + 11, cz, M.chiseled_quartz);
}

function westGardens(G) {
  const wc = (z) => -100 + 8 * Math.sin(z / 23);
  gazebo(G, -72, -62);
  gazebo(G, -72, -8);
  gazebo(G, -130, 2);
  // wooden bridges across the channel
  for (const bz of [-58, -10, 52]) {
    let x1 = Math.round(wc(bz)), x2 = x1;
    const surf = groundTop(G, x1, bz);
    while (x1 > -HALF + 2 && (G.get(x1, groundTop(G, x1, bz) + 1, bz) === M.water || G.get(x1, groundTop(G, x1, bz), bz) === M.water)) x1--;
    while (x2 < 0 && (G.get(x2, groundTop(G, x2, bz) + 1, bz) === M.water || G.get(x2, groundTop(G, x2, bz), bz) === M.water)) x2++;
    let y = 0;
    for (let x = x1; x <= x2; x++) y = Math.max(y, groundTop(G, x, bz));
    for (let x = x1; x <= x2; x++)
      for (let z = bz - 1; z <= bz + 1; z++) {
        G.set(x, y + 1, z, M.spruce_planks);
        if (z !== bz) G.set(x, y + 2, z, M.spruce_fence);
      }
    for (const x of [x1, x2]) for (const z of [bz - 1, bz + 1]) G.set(x, y + 3, z, M.spruce_fence);
    void surf;
  }
  // stepping stones across the lower lake
  for (const sz of [72, 104]) {
    for (let x = -132; x <= -70; x += 3) {
      const z = sz + Math.round(Math.sin(x / 6) * 3);
      for (let dx = 0; dx <= 1; dx++)
        for (let dz = 0; dz <= 1; dz++) {
          const tx = x + dx, tz = z + dz;
          const top = groundTop(G, tx, tz);
          const w = G.get(tx, top + 1, tz);
          if (w !== M.water && w !== M.lily) continue;
          let wy = top + 1;
          while (G.get(tx, wy + 1, tz) === M.water) wy++;
          G.set(tx, wy + 1, tz, M.air);
          for (let yy = top + 1; yy <= wy; yy++) G.set(tx, yy, tz, yy === wy ? M.calcite : M.stone);
        }
    }
  }
  // waterwheel at the drop between the middle and lower channel
  const cz = 24, cy = BASE - 2, cx = Math.round(wc(cz)) + 16;
  for (let dz = -7; dz <= 7; dz++)
    for (let dy = -7; dy <= 7; dy++) {
      const r = Math.hypot(dz, dy);
      if (r > 7.4) continue;
      const rim = r > 6.2;
      const spoke = dy === 0 || dz === 0 || Math.abs(dy) === Math.abs(dz);
      const paddle = rim && (Math.round(Math.atan2(dy, dz) * 8 / Math.PI) & 1) === 0;
      for (const x of [cx, cx + 1]) {
        if (rim) G.set(x, cy + dy, cz + dz, paddle ? M.dark_oak_planks : M.spruce_planks);
        else if (spoke && r > 1.5) G.set(x, cy + dy, cz + dz, M.spruce_log);
        else if (r <= 1.5) G.set(x, cy + dy, cz + dz, M.dark_oak_planks);
      }
    }
  for (let x = cx + 2; x <= cx + 6; x++) G.set(x, cy, cz, M.spruce_log); // axle
  // small mill house on the bank
  for (let x = cx + 5; x <= cx + 11; x++)
    for (let z = cz - 4; z <= cz + 4; z++) {
      const g = groundTop(G, cx + 8, cz);
      const wall = x === cx + 5 || x === cx + 11 || Math.abs(z - cz) === 4;
      for (let y = g + 1; y <= g + 6; y++) G.set(x, y, z, wall ? (y === g + 3 && z === cz ? M.air : M.spruce_planks) : M.air);
      for (let k = 0; k < 4; k++) if (Math.abs(z - cz) <= 4 - k) G.set(x, g + 7 + k, z, M.dark_oak_planks);
      support(G, x, g, z, M.stone_bricks);
    }
  // path from the west bridge to the gardens
  paveRect(G, -74, -3, -60, 3);
}

// =============================================================
export function* phase2(G) {
  platform(G); yield;
  centerStairsAndBridges(G); yield;
  sanctuary(G); yield;
  arena(G); yield;
  harbor(G); yield;
  market(G); yield;
  westGardens(G); yield;
  tree(G); yield; // last, so nothing cuts through the canopy
}
void SOFT;
