// Collects building instructions as boxes, then runs them tile by tile with a
// temporary ticking area, a few per tick, so the server never freezes.
import { world, system, BlockVolume } from "@minecraft/server";
import { OVERWORLD } from "./geo.js";

const MAX_VOLUME = 32768;
const full = (b) => (b.includes(":") ? b : `minecraft:${b}`);

export class Plan {
  constructor(ox, oy, oz) {
    this.o = [ox, oy, oz];
    /** @type {{a:number[], b:number[], t:string, only?:string[]}[]} */
    this.ops = [];
  }
  /** Same list of ops, shifted origin. */
  at(dx, dy, dz) {
    const p = new Plan(this.o[0] + dx, this.o[1] + dy, this.o[2] + dz);
    p.ops = this.ops;
    return p;
  }
  box(x0, y0, z0, x1, y1, z1, t, only) {
    const [ox, oy, oz] = this.o;
    this.ops.push({
      a: [ox + Math.min(x0, x1), oy + Math.min(y0, y1), oz + Math.min(z0, z1)],
      b: [ox + Math.max(x0, x1), oy + Math.max(y0, y1), oz + Math.max(z0, z1)],
      t: full(t),
      only,
    });
    return this;
  }
  set(x, y, z, t) {
    return this.box(x, y, z, x, y, z, t);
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

const COST_PER_TICK = 24000;

function* runTile(dim, plan, box, fail) {
  let cost = 0;
  for (const op of plan.ops)
    for (const [from, to] of pieces(op, ...box)) {
      try {
        dim.fillBlocks(new BlockVolume(from, to), op.t, op.only ? { blockFilter: { includeTypes: op.only } } : undefined);
      } catch (e) {
        fail(e);
        return;
      }
      cost += 400 + (to.x - from.x + 1) * (to.y - from.y + 1) * (to.z - from.z + 1);
      if (cost > COST_PER_TICK) {
        cost = 0;
        yield;
      }
    }
}

let areaSeq = 0;
/** Load an area, run fn, unload. Areas are removed even when fn throws. */
export async function withArea(dim, x0, z0, x1, z1, fn) {
  const id = `nations_${areaSeq++}`;
  const mgr = world.tickingAreaManager;
  if (mgr.hasTickingArea(id)) mgr.removeTickingArea(id);
  const opt = { dimension: dim, from: { x: x0, y: 0, z: z0 }, to: { x: x1, y: 0, z: z1 } };
  for (let i = 0; !mgr.hasCapacity(opt); i++) {
    if (i > 30) throw new Error("no free ticking-area capacity");
    await system.waitTicks(40);
  }
  await mgr.createTickingArea(id, opt);
  try {
    return await fn();
  } finally {
    if (mgr.hasTickingArea(id)) mgr.removeTickingArea(id);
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
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const { a, b } of plan.ops) {
    x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[2]);
    x1 = Math.max(x1, b[0]); z1 = Math.max(z1, b[2]);
  }
  const T = 64;
  const tiles = [];
  for (let x = Math.floor(x0 / T) * T; x <= x1; x += T)
    for (let z = Math.floor(z0 / T) * T; z <= z1; z += T) tiles.push([x, z, x + T - 1, z + T - 1]);
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    await withArea(dim, t[0], t[1], t[2], t[3], async () => {
      let err;
      await job(runTile(dim, plan, t, (e) => (err = e)));
      if (err) throw err;
    });
    onProgress((i + 1) / tiles.length);
  }
}
