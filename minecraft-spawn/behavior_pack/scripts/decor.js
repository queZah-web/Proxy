// =============================================================
//  PHASE 3 — lighting, foliage, decor & final polish
// =============================================================
import { M, HALF, Y0, YTOP, BASE, SEA, LAYOUT, uv } from "./generator.js";

function hash(x, y, z, s) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const PLANTS = () => new Set([M.air, M.water, M.lily, M.flower_red, M.flower_yellow, M.flower_allium,
  M.flower_blue, M.flower_white, M.flower_bluet, M.flower_lily, M.short_grass, M.fern, M.bush, M.bush_flower,
  M.end_rod, M.lantern]);
let SOFT;
const soft = (m) => SOFT.has(m);
function top(G, x, z) {
  let y = YTOP;
  while (y > Y0 && soft(G.get(x, y, z))) y--;
  return y;
}
const isLeaf = (m) => m === M.leaves_oak || m === M.leaves_azalea || m === M.leaves_dark || m === M.leaves_flower;
const octDist = (dx, dz) => Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) / 1.35);

// areas where no trees / bushes should grow (built-up places)
function reserved(x, z) {
  const A = LAYOUT.arena;
  const [u, v] = uv(x, z);
  if (Math.hypot(x, z) < LAYOUT.moatR + 4) return true;
  if (Math.hypot(x - A.x, z - A.z) < A.outerR + 6) return true;
  if (x > 90 && z > -28 && z < 50) return true; // market
  if (u > 30 && u < 72 && Math.abs(v) < 46) return true; // plaza
  if (Math.abs(z) < 11 && x > 40) return true; // avenue
  if (u < -125 && Math.abs(v) < 48) return true; // summit
  if ((x <= -97 && x >= -136 && z < 12 && z > -100) || (z <= -97 && z >= -136 && x < 12 && x > -100)) return true; // stairways
  return false;
}

// ---------- 1) glowing strands under the tree + crystal pedestals ----------
function treeLights(G) {
  const T = LAYOUT.platformTop;
  for (let x = -40; x <= 40; x++)
    for (let z = -40; z <= 40; z++) {
      const r = Math.hypot(x, z);
      if (r < 9 || r > 38 || hash(x, 0, z, 101) > 0.07) continue;
      // find the underside of the canopy
      let y = T + 4;
      while (y < YTOP && !isLeaf(G.get(x, y, z))) y++;
      if (y >= YTOP - 1) continue;
      const len = 4 + Math.floor(hash(x, 1, z, 102) * 12);
      for (let k = 1; k <= len; k++) {
        const yy = y - k;
        if (yy <= T + 3 || G.get(x, yy, z) !== M.air) break;
        G.set(x, yy, z, M.end_rod);
      }
    }
  // cyan crystal pedestals on the platform
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, r = 24;
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    G.set(x, T + 1, z, M.quartz_pillar);
    G.set(x, T + 2, z, M.sea_lantern);
    G.set(x, T + 3, z, M.amethyst_cluster);
  }
}

// ---------- 2) lanterns on every railing post (amethyst caps) ----------
function* railLanterns(G) {
  const base = new Set([M.purpur, M.quartz_pillar, M.quartz_bricks, M.stone_bricks]);
  for (let x = -HALF; x < HALF; x++, yield)
    for (let z = -HALF; z < HALF; z++)
      for (let y = BASE - 10; y < YTOP - 1; y++) {
        if (G.get(x, y, z) !== M.amethyst) continue;
        if (!base.has(G.get(x, y - 1, z)) || G.get(x, y + 1, z) !== M.air) continue;
        if (hash(x, y, z, 111) < 0.7) G.set(x, y + 1, z, M.lantern);
      }
}

// ---------- 3) lamp posts along avenues, plazas and docks ----------
function lampPost(G, x, z) {
  const y = top(G, x, z);
  if (G.get(x, y, z) === M.water) return;
  for (let k = 1; k <= 3; k++) G.set(x, y + k, z, k === 3 ? M.quartz_pillar : M.spruce_fence);
  G.set(x, y + 4, z, M.sea_lantern);
  G.set(x, y + 5, z, M.amethyst_cluster);
}
function lamps(G) {
  for (let x = 52; x <= 92; x += 10) { lampPost(G, x, -8); lampPost(G, x, 8); } // avenue to the market
  for (let z = 54; z <= 82; z += 9) { lampPost(G, -8, z); lampPost(G, 8, z); } // path to the lake
  for (let x = 96; x <= 146; x += 10) { lampPost(G, x, -26); lampPost(G, x, 46); } // market edges
  const A = LAYOUT.arena;
  for (let i = 0; i < 16; i++) { // around the arena
    const a = (i / 16) * Math.PI * 2;
    lampPost(G, Math.round(A.x + Math.cos(a) * (A.outerR + 5)), Math.round(A.z + Math.sin(a) * (A.outerR + 5)));
  }
  // lanterns on dock fence posts
  for (let x = 50; x <= 135; x++)
    for (let z = -100; z <= -20; z++)
      if (G.get(x, SEA + 2, z) === M.spruce_fence && G.get(x, SEA + 3, z) === M.air && hash(x, 0, z, 121) < 0.6)
        G.set(x, SEA + 3, z, M.lantern);
}

// ---------- 4) trees ----------
function ball(G, cx, cy, cz, r, ry, fn) {
  for (let x = Math.floor(cx - r); x <= cx + r; x++)
    for (let z = Math.floor(cz - r); z <= cz + r; z++)
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
        const d = ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / r) ** 2;
        if (d <= 1 && G.get(x, y, z) === M.air && !(d > 0.75 && hash(x, y, z, 131) < 0.3)) G.set(x, y, z, fn(x, y, z));
      }
}
function oakTree(G, x, y, z) {
  const h = 5 + Math.floor(hash(x, 0, z, 141) * 3);
  for (let k = 1; k <= h; k++) G.set(x, y + k, z, M.oak_log);
  ball(G, x, y + h, z, 3.6, 3, (a, b, c) => (hash(a, b, c, 142) < 0.6 ? M.leaves_oak : M.leaves_dark));
}
function purpleTree(G, x, y, z) {
  const h = 5 + Math.floor(hash(x, 0, z, 151) * 3);
  const lean = hash(x, 1, z, 152) < 0.5 ? 1 : -1;
  for (let k = 1; k <= h; k++) G.set(x + (k > h - 2 ? lean : 0), y + k, z, M.dark_oak_log);
  const cx = x + lean, cy = y + h;
  ball(G, cx, cy, z, 4, 2.6, (a, b, c) => {
    const n = hash(a, b, c, 153);
    return n < 0.45 ? M.purple_wool : n < 0.8 ? M.cherry_leaves : M.magenta_wool;
  });
  // hanging wisteria strands
  for (let dx = -4; dx <= 4; dx++)
    for (let dz = -4; dz <= 4; dz++) {
      if (hash(cx + dx, 0, z + dz, 154) > 0.3) continue;
      let yy = cy + 2;
      while (yy > cy - 3 && G.get(cx + dx, yy, z + dz) === M.air) yy--;
      const m = G.get(cx + dx, yy, z + dz);
      if (m !== M.purple_wool && m !== M.cherry_leaves && m !== M.magenta_wool) continue;
      const len = 1 + Math.floor(hash(cx + dx, 1, z + dz, 155) * 3);
      for (let k = 1; k <= len; k++)
        if (G.get(cx + dx, yy - k, z + dz) === M.air) G.set(cx + dx, yy - k, z + dz, k === len ? M.purple_wool : M.cherry_leaves);
        else break;
    }
}
function flatGrass(G, x, z, r) {
  const y = top(G, x, z);
  if (G.get(x, y, z) !== M.grass && G.get(x, y, z) !== M.moss) return -1;
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    const t = top(G, x + dx, z + dz);
    if (Math.abs(t - y) > 1) return -1;
  }
  for (let k = 1; k <= 9; k++) if (G.get(x, y + k, z) !== M.air) return -1;
  return y;
}
function trees(G) {
  const placed = [];
  for (let i = 0; i < 9000 && placed.length < 90; i++) {
    const x = Math.floor(hash(i, 0, 0, 161) * 280) - 140, z = Math.floor(hash(i, 1, 0, 162) * 280) - 140;
    if (reserved(x, z)) continue;
    if (placed.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 100)) continue;
    const y = flatGrass(G, x, z, 2);
    if (y < 0) continue;
    if (hash(x, 2, z, 163) < 0.35) purpleTree(G, x, y, z); else oakTree(G, x, y, z);
    placed.push([x, z]);
  }
}

// ---------- 5) bushes, grass & flowers ----------
function* groundCover(G) {
  const flowers = [M.flower_red, M.flower_yellow, M.flower_allium, M.flower_blue, M.flower_white, M.flower_bluet, M.flower_lily];
  for (let x = -HALF + 1; x < HALF - 1; x++, yield)
    for (let z = -HALF + 1; z < HALF - 1; z++) {
      const y = top(G, x, z);
      if (G.get(x, y, z) !== M.grass || G.get(x, y + 1, z) !== M.air) continue;
      const n = hash(x, 3, z, 171);
      const near = reserved(x, z) ? 0.35 : 1; // fewer plants in built-up areas
      if (n < 0.006 * near && !reserved(x, z)) {
        G.set(x, y + 1, z, hash(x, 4, z, 172) < 0.4 ? M.bush_flower : M.bush);
      } else if (n < 0.022 * near) {
        // flowers in small clusters (purple/blue themed)
        const patch = Math.floor(hash(Math.floor(x / 6), 0, Math.floor(z / 6), 173) * flowers.length);
        G.set(x, y + 1, z, flowers[patch]);
      } else if (n < 0.12 * near) {
        G.set(x, y + 1, z, hash(x, 5, z, 174) < 0.8 ? M.short_grass : M.fern);
      }
    }
}

// ---------- 6) hanging vines / wisteria on cliffs and terraces ----------
function* cliffDrapes(G) {
  const rock = new Set([M.grass, M.moss, M.stone, M.andesite, M.cobble, M.mossy_cobble, M.tuff, M.dirt, M.mossy_stone_bricks, M.stone_bricks]);
  for (let x = -HALF + 1; x < HALF - 1; x++, yield)
    for (let z = -HALF + 1; z < HALF - 1; z++) {
      const t = top(G, x, z);
      if (!rock.has(G.get(x, t, z))) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        const nt = top(G, nx, nz);
        if (nt > t - 4) continue;
        if (hash(x * 3 + dx, 6, z * 3 + dz, 181) > 0.22) continue;
        const purple = hash(Math.floor(x / 9), 7, Math.floor(z / 9), 182) < 0.3;
        const len = 2 + Math.floor(hash(x, 8, z, 183) * Math.min(7, t - nt - 1));
        for (let k = 0; k < len; k++) {
          const y = t - k;
          if (G.get(nx, y, nz) !== M.air) break;
          G.set(nx, y, nz, purple ? (k === len - 1 ? M.purple_wool : M.cherry_leaves) : (k % 3 === 2 ? M.leaves_azalea : M.leaves_oak));
        }
      }
    }
}

// ---------- 7) props: barrels, crates, hay, arena racks ----------
function props(G) {
  // crates & barrels on the docks and quay
  for (const [x, z] of [[77, -30], [78, -30], [77, -31], [80, -58], [81, -58], [112, -58], [113, -57], [62, -41], [63, -41], [100, -24], [101, -24]]) {
    const y = top(G, x, z);
    G.set(x, y + 1, z, hash(x, 0, z, 191) < 0.5 ? M.barrel : M.hay_block);
    if (hash(x, 1, z, 192) < 0.4) G.set(x, y + 2, z, M.barrel);
  }
  // crates on the pergola terrace
  for (const [x, z] of [[84, -112], [85, -112], [114, -120], [140, -108]]) G.set(x, BASE + 13, z, M.barrel);
  // arena: weapon racks and barrels around the floor, crystal posts on the wall top
  const A = LAYOUT.arena;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const x = Math.round(A.x + Math.cos(a) * (A.floorR - 3)), z = Math.round(A.z + Math.sin(a) * (A.floorR - 3));
    if (i % 3 === 0) G.set(x, A.floor + 1, z, M.barrel);
    else { G.set(x, A.floor + 1, z, M.spruce_fence); G.set(x, A.floor + 2, z, M.iron_bars); }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const x = Math.round(A.x + Math.cos(a) * (A.outerR - 2.5)), z = Math.round(A.z + Math.sin(a) * (A.outerR - 2.5));
    if (G.get(x, 75, z) !== M.air) continue;
    G.set(x, 75, z, M.quartz_pillar);
    G.set(x, 76, z, M.sea_lantern);
    G.set(x, 77, z, M.amethyst_cluster);
  }
}

// ---------- 8) final polish: make sure walkways are clear ----------
function* polish(G) {
  const walk = new Set([M.stairs_n, M.stairs_s, M.stairs_e, M.stairs_w, M.smooth_quartz, M.calcite, M.polished_andesite, M.spruce_planks]);
  const clutter = new Set([M.leaves_oak, M.leaves_azalea, M.leaves_dark, M.cherry_leaves, M.purple_wool, M.magenta_wool,
    M.short_grass, M.fern, M.bush, M.bush_flower, M.flower_red, M.flower_yellow, M.flower_allium, M.flower_blue,
    M.flower_white, M.flower_bluet, M.flower_lily]);
  const T = LAYOUT.platformTop;
  for (let x = -HALF; x < HALF; x++, yield)
    for (let z = -HALF; z < HALF; z++)
      for (let y = BASE - 12; y < YTOP - 3; y++) {
        if (!walk.has(G.get(x, y, z))) continue;
        // keep the tree canopy over the platform; clear everything else in head room
        if (Math.hypot(x, z) < LAYOUT.platformR + 1 && y >= T) continue;
        for (let k = 1; k <= 3; k++) if (clutter.has(G.get(x, y + k, z))) G.set(x, y + k, z, M.air);
      }
}

export function* phase3(G) {
  SOFT = PLANTS();
  treeLights(G); yield;
  yield* railLanterns(G);
  lamps(G); yield;
  trees(G); yield;
  yield* cliffDrapes(G);
  yield* groundCover(G);
  props(G); yield;
  yield* polish(G);
}
