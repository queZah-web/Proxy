// Roads from the lobby to the nations and on to their spawns, and the fence
// round every nation. Everything follows the ground.
import { NATION_HALF, HUB_RADIUS, COURT } from "./config.js";
import { Plan } from "./blocks.js";
import { nationAt } from "./geo.js";
import { STYLE } from "./nations.js";
import { cloth, gateOf } from "./lobby.js";
import { survey, regrade, smooth, key, SEA } from "./terrain.js";
import { noise } from "./arch.js";

const H = NATION_HALF;
/** Gate of a nation in its fence, on the side towards the lobby. */
export const doorOf = (n) => n.door;
const step = (n) => (n.gz ? [0, n.gz] : [n.gx, 0]); // direction into the nation

/** Corner points of the way, before rounding. */
function corners(n) {
  const g = gateOf(n), d = doorOf(n), [sx, sz] = step(n), out = HUB_RADIUS + 5;
  const pts = n.gz ? [[g.x, n.gz * out], [g.x, n.gz * (out + 30)]] : [[n.gx * out, 0], [n.gx * (out + 30), 0]];
  if (n.gx && n.gz) pts.push([n.gx * 250, n.gz * 262], [n.gx * 396, n.gz * 404], [n.gx * 420, n.gz * 408], [d.x, n.gz * 409]);
  else pts.push([sx * 215 + sz * 14, sz * 215 + sx * 14], [sx * 310 - sz * 14, sz * 310 - sx * 14], [sx * 390, sz * 390]);
  pts.push([d.x, d.z], [d.x + sx * 20, d.z + sz * 20]);
  const door = pts.length - 2, end = [n.x - sx * 8, n.z - sz * 8], before = [n.x - sx * 40, n.z - sz * 40];
  const a = pts[pts.length - 1];
  for (const [t, w] of [[0.3, 16], [0.7, -16]]) pts.push([a[0] + (before[0] - a[0]) * t + sz * w, a[1] + (before[1] - a[1]) * t + sx * w]);
  pts.push(before, end);
  return { pts, door };
}
/** The way as a list of points about one block apart. */
export function route(n) {
  const { pts, door } = corners(n);
  /** Chaikin's corner cutting, keeping the ends. */
  const round = (l) => {
    for (let k = 0; k < 4; k++) {
      const m = [l[0]];
      for (let i = 0; i + 1 < l.length; i++) for (const t of [0.25, 0.75]) m.push([l[i][0] + (l[i + 1][0] - l[i][0]) * t, l[i][1] + (l[i + 1][1] - l[i][1]) * t]);
      m.push(l[l.length - 1]);
      l = m;
    }
    return l;
  };
  /** The same line in equal steps of about one block. */
  const even = (l) => {
    let len = 0;
    for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    const m = Math.round(len), out = [l[0]];
    let i = 1, done = 0, part = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]);
    for (let j = 1; j < m; j++) {
      const at = (j * len) / m;
      while (done + part < at && i + 1 < l.length) { done += part; i++; part = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); }
      const t = part ? (at - done) / part : 0;
      out.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]);
    }
    out.push(l[l.length - 1]);
    return out;
  };
  // the door is a fixed point: round both parts on their own
  const a = even(round(pts.slice(0, door + 1))), b = even(round(pts.slice(door)));
  const line = [...a, ...b.slice(1)];
  // the way north runs straight between the two towers and swings out behind them
  if (n.gz < 0 && !n.gx) for (const p of line) if (p[1] > COURT.z0 - 24) p[0] *= smooth(Math.max(0, (COURT.z0 - 1 - p[1]) / 23));
  return { line, door: a.length - 1 };
}

/** Smooth heights along a line, never steeper than `slope`, fixed at the ends (when given). */
export function profile(terrain, y0, y1, slope = 1 / 3, W = 14, round = 2) {
  const n = terrain.length;
  const h = terrain.map((_, i) => {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) (s += terrain[j]), c++;
    return s / c;
  });
  // half way between the gentlest line below the ground and the one above it
  const low = h.slice(), high = h.slice();
  for (let i = 1; i < n; i++) (low[i] = Math.min(low[i], low[i - 1] + slope)), (high[i] = Math.max(high[i], high[i - 1] - slope));
  for (let i = n - 2; i >= 0; i--) (low[i] = Math.min(low[i], low[i + 1] + slope)), (high[i] = Math.max(high[i], high[i + 1] - slope));
  const clamp = (v, y, d) => (y === undefined ? v : Math.max(y - slope * d, Math.min(y + slope * d, v)));
  return low.map((v, i) => Math.round(clamp(clamp((v + high[i]) / 2, y0, i), y1, n - 1 - i) * round) / round);
}

const WIDE = 13; // how far the ground is touched beside the way
/** Columns near the line: key -> [x, z, distance, index of the nearest point]. */
export function band(line, wide = WIDE) {
  const m = new Map();
  line.forEach(([px, pz], i) => {
    const cx = Math.round(px), cz = Math.round(pz);
    for (let x = cx - wide; x <= cx + wide; x++) for (let z = cz - wide; z <= cz + wide; z++) {
      const d = Math.hypot(x - px, z - pz), k = key(x, z), old = m.get(k);
      if (d <= wide && (!old || d < old[2])) m.set(k, [x, z, d, i]);
    }
  });
  return m;
}

/* ---------- the way ---------- */
export function drawWay(p, n, map, { line, door }, y0, y1) {
  const S = STYLE[n.id], cells = [...band(line).values()].filter(([x, z]) => (nationAt(x, z) ?? n) === n), dry = line.map(([x, z]) => Math.max(SEA + 1, map.get(key(Math.round(x), Math.round(z)))?.[0] ?? SEA + 1));
  const deep = line.map(([x, z]) => map.get(key(Math.round(x), Math.round(z)))?.[0] ?? SEA);
  const h = profile(dry, y0, y1), half = 3.4, foot = 1.6;
  const bridge = (i) => Math.floor(h[i]) - deep[i] > 5 || (deep[i] < SEA - 1);
  // shoulders first, the pavement on top of them
  for (const [x, z, d, i] of cells) {
    const inside = i > door, w = inside ? foot : half, y = Math.floor(h[i]);
    if (d <= w + 1) continue;
    if (i === 0 || i === line.length - 1) continue;
    if (bridge(i) || d > (inside ? 6.5 : WIDE)) continue;
    const g = map.get(key(x, z))?.[0] ?? y;
    regrade(p, map, x, z, Math.round(y + (g - y) * smooth((d - w - 1) / ((inside ? 6 : WIDE) - w - 1))));
  }
  for (const [x, z, d, i] of cells) {
    const inside = i > door, w = inside ? foot : half, v = noise(x, 21, z), y = Math.floor(h[i]), over = h[i] > y;
    if (d > w + 1) continue;
    if (bridge(i)) {
      const [, high] = map.get(key(x, z)) ?? [y, y];
      p.box(x, y + 1, z, x, Math.max(high, y + 6), z, "air");
      p.box(x, y, z, x, y, z, d > w ? S.base : inside ? "spruce_planks" : v < 0.3 ? "cobblestone" : "stone_bricks");
      if (d > w) p.set(x, y + 1, z, S.wall);
      else if (over) p.set(x, y + 1, z, inside ? "spruce_slab" : "stone_brick_slab");
      if (d < 1.2 && i % 16 < 2) p.box(x, Math.min(y - 1, (map.get(key(x, z))?.[0] ?? y) + 1), z, x, y - 1, z, "stone_bricks");
      map.set(key(x, z), [y, y]);
      continue;
    }
    const top = d > w ? "" : inside ? (v < 0.4 ? "gravel" : v < 0.7 ? "coarse_dirt" : v < 0.85 ? "cobblestone" : "dirt_with_roots") : d > w - 0.9 ? "polished_andesite" : v < 0.2 ? "andesite" : v < 0.32 ? "cobblestone" : v < 0.4 ? "mossy_stone_bricks" : v < 0.48 ? "cracked_stone_bricks" : "stone_bricks";
    regrade(p, map, x, z, y, top, 6);
    if (over && d <= w) p.set(x, y + 1, z, inside ? "cobblestone_slab" : v < 0.2 ? "andesite_slab" : "stone_brick_slab");
  }
  // lamps on both sides, in pairs; the nation's colours on the last ones
  for (let i = 10; i < line.length - 12; i += i < door ? 18 : 26) {
    if (Math.abs(i - door) < 9) continue;
    const inside = i > door, [ax, az] = line[i - 1], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, off = inside ? 3 : 5;
    for (const s of inside ? [(Math.floor(i / 26) & 1) * 2 - 1] : [-1, 1]) {
      const x = Math.round(line[i][0] - ((bz - az) / L) * off * s), z = Math.round(line[i][1] + ((bx - ax) / L) * off * s), y = Math.floor(h[i]);
      if (bridge(i)) { if (!inside) p.box(x, y - 1, z, x, y, z, "stone_bricks"); else continue; }
      else regrade(p, map, x, z, y, S.base, 5);
      p.set(x, y + 1, z, S.base).box(x, y + 2, z, x, y + 3, z, S.wall).set(x, y + 4, z, "lantern");
    }
  }
  return h;
}

/* ---------- the fence ---------- */
/** Local (along, across) of a side -> world. Side k is the plan's +z side after k turns. */
const sidePoint = (n, k, m, d) => new Plan(n.x, 0, n.z, k).xz(m, d);
/** Columns the fence of a nation needs: three deep. */
export function* fenceColumns(n) {
  for (let k = 0; k < 4; k++) for (let m = -H; m <= H; m++) for (let d = H - 2; d <= H; d++) yield /** @type {[number, number]} */ (sidePoint(n, k, m, d));
}
/**
 * Two high with lit posts every eight blocks, and a carpet in the nation's
 * colours along the inside. Over water it stands on a low causeway on piers.
 */
export function drawFence(p, n, map, doorY) {
  const S = STYLE[n.id], [main, accent] = n.color.map((c) => c.replace("_concrete", "_carpet")), door = doorOf(n);
  const N = H * 2, at = (i) => { const k = Math.floor(i / N) % 4; return sidePoint(n, k, H - (i % N), H); };
  // once round, starting at a corner
  const total = N * 4, pts = Array.from({ length: total }, (_, i) => at(i)), near = pts.map(([x, z]) => Math.max(Math.abs(x - door.x), Math.abs(z - door.z)));
  const ground = pts.map(([x, z], i) => (near[i] <= 9 ? doorY : Math.max(SEA + 1, map.get(key(x, z))?.[0] ?? SEA + 1)));
  // twice round, so the ends meet
  const twice = profile([...ground, ...ground], undefined, undefined, 1, 2, 1), h = pts.map((_, i) => (i < N ? twice[i + total] : twice[i]));
  for (let i = 0; i < total; i++) if (near[i] <= 6) h[i] = doorY;
  const inward = (x, z, by) => [Math.max(n.x - H + by, Math.min(n.x + H - by, x)), Math.max(n.z - H + by, Math.min(n.z + H - by, z))];
  const seen = new Set();
  const base = (x, z, y, block, tall) => {
    const k = key(x, z);
    if (seen.has(k)) return;
    seen.add(k);
    const [g, high] = map.get(k) ?? [y, y];
    p.box(x, y + 1, z, x, Math.max(high, y + tall), z, "air");
    if (g < SEA - 1) {
      p.box(x, y - 1, z, x, y - 1, z, S.base);
      if ((x + z) % 8 === 0) p.box(x, g + 1, z, x, y - 2, z, S.base);
    } else if (g < y) p.box(x, g + 1, z, x, y - 1, z, S.base);
    p.set(x, y, z, block);
  };
  for (let i = 0; i < total; i++) {
    const [x, z] = pts[i], y = h[i];
    if (near[i] <= 5) continue; // the gate
    const post = i % 8 === 0;
    base(x, z, y, S.base, 5);
    const k = i % N, corner = k < 3 || k > N - 3;
    if (!corner) {
      const [a, b] = inward(x, z, 1), [c, d] = inward(x, z, 2);
      base(a, b, y, S.base, 5);
      p.set(a, y + 1, b, i % 8 < 4 ? main : accent);
      // a soft edge towards the land
      const [g] = map.get(key(c, d)) ?? [y];
      if (!seen.has(key(c, d)) && g > SEA && Math.abs(g - y) <= 3 && g !== y) { seen.add(key(c, d)); regrade(p, map, c, d, Math.round((g + y) / 2)); }
    }
    if (post) p.box(x, y + 1, z, x, y + 3, z, S.base).set(x, y + 2, z, n.color[(i / 8) & 1]).set(x, y + 4, z, "lantern");
    else p.set(x, y + 1, z, S.wall).set(x, y + 2, z, S.rail);
  }
  drawDoor(new Plan(door.x, doorY, door.z, n.turn), p, n);
}

/** Simple gate: two pillars, a beam with a little roof, the flag on both sides. */
function drawDoor(q, p, n) {
  q.ops = p.ops;
  const S = STYLE[n.id], [c, d] = n.color;
  q.box(-5, -3, -1, 5, -1, 1, S.base).box(-5, 0, -1, 5, 0, 1, S.base).box(-3, 0, -1, 3, 0, 1, "polished_andesite").box(-5, 1, -1, 5, 12, 1, "air");
  for (const s of [-1, 1]) {
    q.box(s * 4, 1, -1, s * 5, 7, 1, S.base).box(s * 4, 3, -1, s * 5, 3, 1, c).box(s * 4, 4, -1, s * 5, 4, 1, d).set(s * 4, 8, 0, S.base).set(s * 5, 8, 0, "lantern");
    for (const z of [-1, 1]) q.box(s * 4, 8, z, s * 5, 8, z, S.slab);
    q.set(s * 3, 6, 0, S.rail).set(s * 3, 5, 0, "lantern~");
  }
  q.box(-3, 7, -1, 3, 7, 1, S.base).box(-3, 8, 0, 3, 11, 0, "stripped_dark_oak_log").box(-4, 12, -1, 4, 12, 1, S.slab).box(4, 9, 0, 4, 11, 0, S.base).box(-4, 9, 0, -4, 11, 0, S.base);
  cloth(q.at(0, 0, 1), -3, 8, 0, n.id);
  cloth(q.at(0, 0, -1, 2), -3, 8, 0, n.id);
  // name boards
  q.sign(-5, 2, 2, "s", `§l${n.name}`).sign(5, 2, 2, "s", `§l${n.name}\n§0البناء للمواطنين فقط`);
}
