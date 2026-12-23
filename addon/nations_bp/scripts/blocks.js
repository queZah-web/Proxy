// Collects building instructions as boxes, then runs them tile by tile with a
// temporary ticking area, a few per tick, so the server never freezes.
import { world, system, BlockVolume, BlockPermutation } from "@minecraft/server";
import { spec } from "./spec.js";
import { OVERWORLD } from "./geo.js";

const MAX_VOLUME = 32768;
const perms = new Map();
/** What fillBlocks should place: a plain id, or a permutation when states matter. */
function placeable(t) {
  if (!t.states) return t.id;
  let p = perms.get(t.key);
  if (!p) perms.set(t.key, (p = BlockPermutation.resolve(t.id, t.states)));
  return p;
}

export class Plan {
  constructor(ox, oy, oz, turn = 0, ops = []) {
    this.o = [ox, oy, oz];
    this.turn = turn;
    /** @type {{a:number[], b:number[], t:ReturnType<typeof spec>, only?:string[], text?:string}[]} */
    this.ops = ops;
    /** Petals and the like, placed at the end where there is soil. @type {[number, number, number, number | string][]} */
    this.late = [];
  }
  /** Local x, z -> world, turned clockwise by quarter turns. */
  xz(x, z) {
    const [ox, , oz] = this.o;
    return this.turn === 0 ? [ox + x, oz + z] : this.turn === 1 ? [ox - z, oz + x] : this.turn === 2 ? [ox - x, oz - z] : [ox + z, oz - x];
  }
  /** Same list of ops, shifted (and turned) origin. */
  at(dx, dy, dz, turn = 0) {
    const [x, z] = this.xz(dx, dz);
    const p = new Plan(x, this.o[1] + dy, z, (this.turn + turn) % 4);
    p.ops = this.ops;
    p.late = this.late;
    return p;
  }
  box(x0, y0, z0, x1, y1, z1, t, only) {
    const [ax, az] = this.xz(x0, z0), [bx, bz] = this.xz(x1, z1), oy = this.o[1];
    this.ops.push({
      a: [Math.min(ax, bx), oy + Math.min(y0, y1), Math.min(az, bz)],
      b: [Math.max(ax, bx), oy + Math.max(y0, y1), Math.max(az, bz)],
      t: spec(t, this.turn),
      only,
    });
    return this;
  }
  set(x, y, z, t) {
    return this.box(x, y, z, x, y, z, t);
  }
  /** Wall sign; the text is written once the block stands. */
  sign(x, y, z, dir, text) {
    this.set(x, y, z, `wall_sign@${dir}`);
    this.ops[this.ops.length - 1].text = text;
    return this;
  }
  /** Four walls. */
  walls(x0, y0, z0, x1, y1, z1, t) {
    this.box(x0, y0, z0, x1, y1, z0, t).box(x0, y0, z1, x1, y1, z1, t);
    return this.box(x0, y0, z0, x0, y1, z1, t).box(x1, y0, z0, x1, y1, z1, t);
  }
  /** Filled disc / cylinder; pass inner to make it a ring. */
  cyl(cx, cz, r, y0, y1, t, inner = -1) {
    const R = Math.floor(r);
    for (let dz = -R; dz <= R; dz++) {
      const w = Math.floor(Math.sqrt(r * r - dz * dz));
      if (inner >= Math.abs(dz)) {
        const v = Math.floor(Math.sqrt(inner * inner - dz * dz));
        if (v < w) {
          this.box(cx - w, y0, cz + dz, cx - v - 1, y1, cz + dz, t);
          this.box(cx + v + 1, y0, cz + dz, cx + w, y1, cz + dz, t);
        }
      } else this.box(cx - w, y0, cz + dz, cx + w, y1, cz + dz, t);
    }
    return this;
  }
  /** Shape turned round the Y axis: radius(y) for each layer, hollow. */
  lathe(cx, cz, y0, radii, t, thick = 1.5) {
    radii.forEach((r, i) => {
      const next = radii[i + 1] ?? 0;
      this.cyl(cx, cz, r, y0 + i, y0 + i, typeof t === "function" ? t(i) : t, Math.min(next, r - thick) > 0.5 ? Math.min(next, r - thick) : -1);
    });
    return this;
  }
  dome(cx, cz, r, y0, t) {
    const radii = [];
    for (let i = 0; i <= r; i++) radii.push(Math.sqrt(Math.max(0.3, (r + 0.4) ** 2 - i * i)));
    return this.lathe(cx, cz, y0, radii, t);
  }
}

/** Boxes of this op inside a tile, split to the engine's per-call volume. */
function* pieces(op, x0, z0, x1, z1) {
  const ax = Math.max(op.a[0], x0), az = Math.max(op.a[2], z0);
  const bx = Math.min(op.b[0], x1), bz = Math.min(op.b[2], z1);
  if (ax > bx || az > bz) return;
  const layers = Math.max(1, Math.floor(MAX_VOLUME / ((bx - ax + 1) * (bz - az + 1))));
  for (let y = op.a[1]; y <= op.b[1]; y += layers)
    yield [{ x: ax, y, z: az }, { x: bx, y: Math.min(op.b[1], y + layers - 1), z: bz }];
}

// Work until this much of the tick is used, so fast hosts build faster and slow
// ones stay smooth. The volume cap is a second guard.
export const BUDGET_MS = 14;
const COST_PER_TICK = 200000;

function* runTile(dim, ops, box, fail) {
  let cost = 0, start = Date.now();
  for (const op of ops)
    for (const [from, to] of pieces(op, ...box)) {
      try {
        dim.fillBlocks(new BlockVolume(from, to), placeable(op.t), op.only ? { blockFilter: { includeTypes: op.only } } : undefined);
        if (op.text) dim.getBlock(from)?.getComponent("minecraft:sign")?.setText(op.text);
      } catch (e) {
        fail(e);
        return;
      }
      cost += 400 + (to.x - from.x + 1) * (to.y - from.y + 1) * (to.z - from.z + 1);
      if (cost > COST_PER_TICK || Date.now() - start >= BUDGET_MS) {
        cost = 0;
        yield;
        start = Date.now();
      }
    }
}

let areaSeq = 0;
/** Load an area; resolves to a function that unloads it again. */
export async function openArea(dim, x0, z0, x1, z1) {
  const mgr = world.tickingAreaManager;
  const opt = { dimension: dim, from: { x: x0, y: 0, z: z0 }, to: { x: x1, y: 0, z: z1 } };
  // An area opened in the same moment as a neighbour is closed sometimes never
  // reports back, so give up after a while and ask again.
  for (let tries = 0; tries < 8; tries++) {
    const id = `nations_${areaSeq++}`;
    for (let i = 0; !mgr.hasCapacity(opt); i++) {
      if (i > 120) throw new Error("no free ticking-area capacity");
      await system.waitTicks(20);
    }
    const loading = mgr.createTickingArea(id, opt).then(() => true);
    loading.catch(() => {}); // a late failure of an abandoned try
    const ok = await Promise.race([loading, system.waitTicks(tries ? 600 : 200).then(() => false)]);
    if (ok)
      return () => {
        if (mgr.hasTickingArea(id)) mgr.removeTickingArea(id);
      };
    if (mgr.hasTickingArea(id)) mgr.removeTickingArea(id);
    await system.waitTicks(10);
  }
  throw new Error(`area ${x0},${z0} does not load`);
}
/** Load an area, run fn, unload even when fn throws. */
export async function withArea(dim, x0, z0, x1, z1, fn) {
  const close = await openArea(dim, x0, z0, x1, z1);
  try {
    return await fn();
  } finally {
    close();
  }
}

/** Areas left behind by a crash or a server stop. Call once at load. */
export function dropStaleAreas() {
  for (const a of world.tickingAreaManager.getAllTickingAreas())
    if (a.identifier.startsWith("nations_")) world.tickingAreaManager.removeTickingArea(a);
}

/** One generator step per tick: predictable load whatever the player count. */
export const job = (gen) =>
  new Promise((done, fail) => {
    const id = system.runInterval(() => {
      try {
        if (gen.next().done) {
          system.clearRun(id);
          done(undefined);
        }
      } catch (e) {
        system.clearRun(id);
        fail(e);
      }
    }, 1);
  });

export async function execute(plan, onProgress = (_) => {}) {
  const dim = world.getDimension(OVERWORLD);
  // sort the ops by 64 x 64 tile; long thin plans leave most tiles empty, and
  // only the chunks really touched are loaded
  const T = 64;
  /** @type {Map<string, {ops: any[], box: number[], area: number[]}>} */
  const byTile = new Map();
  for (const op of plan.ops) {
    const { a, b } = op;
    for (let tx = Math.floor(a[0] / T); tx <= Math.floor(b[0] / T); tx++) for (let tz = Math.floor(a[2] / T); tz <= Math.floor(b[2] / T); tz++) {
      const k = `${tx},${tz}`, X = tx * T, Z = tz * T;
      let t = byTile.get(k);
      if (!t) byTile.set(k, (t = { ops: [], box: [X, Z, X + T - 1, Z + T - 1], area: [Infinity, Infinity, -Infinity, -Infinity] }));
      t.ops.push(op);
      const r = t.area;
      r[0] = Math.min(r[0], Math.max(X, a[0])); r[1] = Math.min(r[1], Math.max(Z, a[2]));
      r[2] = Math.max(r[2], Math.min(X + T - 1, b[0])); r[3] = Math.max(r[3], Math.min(Z + T - 1, b[2]));
    }
  }
  const tiles = [...byTile.values()].map((t) => ({ ...t, seen: /** @type {[any, string][]} */ ([]) }));
  await eachTile(dim, tiles, async (t, i) => {
    const spots = samples(t), was = spots.map((l) => dim.getBlock(l)?.typeId);
    let err;
    await job(runTile(dim, t.ops, t.box, (e) => (err = e)));
    if (err) throw err;
    // what really changed is what can be looked for later
    spots.forEach((l, k) => { const now = dim.getBlock(l)?.typeId; if (now && now !== was[k] && !PASSING.test(now)) t.seen.push([l, now]); });
    onProgress((i + 1) / tiles.length);
  });
  // Seldom a chunk comes back from disk as it was before the work: look once more, and build such a tile again.
  let left = tiles.filter((t) => t.seen.length);
  for (let round = 0; round < 3 && left.length; round++) {
    await system.waitTicks(20);
    const again = [];
    await eachTile(dim, left, async (t) => {
      if (t.seen.every(([l, id]) => dim.getBlock(l)?.typeId === id)) return;
      again.push(t);
      await job(runTile(dim, t.ops, t.box, (e) => { throw e; }));
    });
    left = again;
  }
}

/** Things that grow, fall or get trodden on prove nothing. */
const PASSING = /air|water|lava|grass|leaves|vine|petals|sapling|flower|tulip|bamboo|fire|snow|sand|gravel|copper|lightning|button|door|dirt/;
/** Up to a dozen places of every chunk this tile works on. */
function samples({ ops, box: [x0, z0, x1, z1] }) {
  const per = new Map(), out = [];
  for (let i = ops.length - 1; i >= 0; i--) {
    const { a, b } = ops[i];
    if (b[0] - a[0] > 24 || b[2] - a[2] > 24) continue;
    const x = Math.min(Math.max(a[0], x0), x1), z = Math.min(Math.max(a[2], z0), z1), k = `${x >> 4},${z >> 4}`, n = per.get(k) ?? 0;
    if (n >= 12 || x > b[0] || z > b[2]) continue;
    per.set(k, n + 1);
    out.push({ x, y: a[1], z });
  }
  return out;
}

/** Loading is slow and building is quick: keep the next few tiles loading. */
async function eachTile(dim, tiles, work) {
  const AHEAD = 6;
  /** @type {Promise<() => void>[]} */
  const loads = [];
  const want = (n) => {
    while (loads.length < Math.min(n, tiles.length)) {
      const p = openArea(dim, .../** @type {[number, number, number, number]} */ (tiles[loads.length].area));
      p.catch(() => {}); // reported when its turn comes
      loads.push(p);
    }
  };
  let i = 0;
  try {
    for (; i < tiles.length; i++) {
      want(i + AHEAD);
      const close = await loads[i];
      try {
        await work(tiles[i], i);
      } finally {
        close();
      }
    }
  } finally {
    for (const p of loads.slice(i + 1)) p.then((close) => close(), () => {});
  }
}
