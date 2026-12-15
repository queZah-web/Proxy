// Turns a section of the voxel grid into as few axis-aligned boxes as possible.
// Each layer is merged into rectangles (rows along X, then stacked along Z),
// then identical rectangles on consecutive layers are merged along Y.
// Yields { x1, y1, z1, x2, y2, z2, m } in world coordinates, bottom-up.
import { Y0, YTOP } from "./generator.js";

export const MAX_VOLUME = 32768; // Bedrock /fill limit

export function* sectionBoxes(G, x1, z1, x2, z2) {
  let active = new Map(); // key -> {x1,x2,z1,z2,m,y1}
  const emit = [];
  for (let y = Y0; y <= YTOP + 1; y++) {
    const rects = new Map();
    if (y <= YTOP) {
      // rows along X
      let open = new Map(); // "xs,xe,m" -> z start
      const closeRow = (keep, z) => {
        for (const [k, zs] of open) {
          if (!keep.has(k)) {
            const [xs, xe, m] = k.split(",").map(Number);
            rects.set(`${xs},${xe},${zs},${z - 1},${m}`, { x1: xs, x2: xe, z1: zs, z2: z - 1, m });
            open.delete(k);
          }
        }
      };
      for (let z = z1; z <= z2 + 1; z++) {
        const row = new Set();
        if (z <= z2) {
          let xs = x1, cur = G.get(x1, y, z);
          for (let x = x1 + 1; x <= x2 + 1; x++) {
            const m = x <= x2 ? G.get(x, y, z) : -1;
            if (m !== cur) {
              row.add(`${xs},${x - 1},${cur}`);
              xs = x; cur = m;
            }
          }
        }
        closeRow(row, z);
        for (const k of row) if (!open.has(k)) open.set(k, z);
      }
    }
    // merge along Y
    const next = new Map();
    for (const [k, r] of rects) {
      const a = active.get(k);
      const vol = (r.x2 - r.x1 + 1) * (r.z2 - r.z1 + 1);
      if (a && vol * (y - a.y1 + 1) <= MAX_VOLUME) { next.set(k, a); active.delete(k); }
      else next.set(k, { ...r, y1: y });
    }
    for (const a of active.values()) yield { x1: a.x1, y1: a.y1, z1: a.z1, x2: a.x2, y2: y - 1, z2: a.z2, m: a.m };
    active = next;
    yield null; // progress tick
  }
}
