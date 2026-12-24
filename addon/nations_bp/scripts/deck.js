// The deck of a ship at rest, to walk on like a building. The game cannot make an
// entity of this shape solid, so unseen blocks (nations:deck, 1 to 16 sixteenths high)
// are laid under floor, stairs and rails, and taken away before the ship moves. With
// them come unseen buttons (nations:part_*) on the guns, the chest and the helm.
// A block nobody answers for (the server was stopped, the ship is gone) removes itself.
import { system, BlockPermutation } from "@minecraft/server";
import { SHIPS } from "./shipspec.js";

const DECK = "nations:deck", RAIL = 1.15;
/** @typedef {{e: any, id: string, k: string, at: any, yaw: number, dim: any, cells: Map<string, number>, spots: {x: number, y: number, z: number, l: number, f: number}[], parts: any[]}} Deck */
/** ship id -> its deck @type {Map<string, Deck>} */
export const decks = new Map();
/** "x,y,z" -> ship id */
const claims = new Map();
const key = (x, y, z) => `${x},${y},${z}`;

/** Where a place of the ship (left, up, ahead) is in the world, and back. */
/** @param {any} place left, up, ahead */
export function outward(at, yaw, place) {
  const [l, u, f] = place;
  const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: at.x + l * c - f * s, y: at.y + u, z: at.z + l * s + f * c };
}
export function inward(at, yaw, p) {
  const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x = p.x - at.x, z = p.z - at.z;
  return [x * c + z * s, p.y - at.y, z * c - x * s];
}

/** Height of the floor there, or undefined outside the rails. */
function floorAt(spec, l, f) {
  let top;
  const part = spec.hull.find(([a, b]) => f >= a && f < b);
  if (part && Math.abs(l) <= part[2] - 0.2) top = spec.floor;
  for (const [l0, l1, f0, f1, h0, h1] of spec.tops)
    if (l >= l0 && l <= l1 && f >= f0 && f <= f1) top = Math.max(top ?? 0, h0 + ((h1 - h0) * (f - f0)) / (f1 - f0));
  return top;
}
/** All blocks of a deck: cell -> sixteenths, and the places to stand. */
export function plan(spec, at, yaw) {
  const R = Math.ceil(Math.hypot(spec.hull[0][1], spec.hull[0][2])) + 2, X = Math.floor(at.x), Z = Math.floor(at.z);
  const floor = new Map(), cells = new Map(), spots = [];
  for (let x = X - R; x <= X + R; x++) for (let z = Z - R; z <= Z + R; z++) {
    const [l, , f] = inward(at, yaw, { x: x + 0.5, y: at.y, z: z + 0.5 }), h = floorAt(spec, l, f);
    if (h === undefined) continue;
    const top = at.y + h;
    floor.set(`${x},${z}`, top);
    const y = Math.ceil(top - 0.03) - 1;
    cells.set(key(x, y, z), Math.max(1, Math.min(16, Math.round((top - y) * 16))));
    spots.push({ x: x + 0.5, y: top + 0.05, z: z + 0.5, l, f });
  }
  const rails = new Map();
  for (const [at2, top] of floor) {
    const [x, z] = at2.split(",").map(Number);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const n = `${x + a},${z + b}`;
      if (!floor.has(n)) rails.set(n, Math.max(rails.get(n) ?? -999, top));
    }
  }
  for (const [n, top] of rails) {
    const [x, z] = n.split(",").map(Number), y = Math.ceil(top - 0.03) - 1;
    cells.set(key(x, y, z), 16);
    cells.set(key(x, y + 1, z), Math.max(1, Math.min(16, Math.round((top + RAIL - y - 1) * 16))));
  }
  return { cells, spots };
}

/** Lays the deck under a ship that stands still. */
export function layDeck(e, k, yaw) {
  liftDeck(e.id);
  const spec = SHIPS[k], at = { ...e.location }, dim = e.dimension, { cells, spots } = plan(spec, at, yaw);
  /** @type {Deck} */
  const d = { e, id: e.id, k, at, yaw, dim, cells: new Map(), spots, parts: [] };
  decks.set(e.id, d);
  for (const [c, h] of cells) {
    const [x, y, z] = c.split(",").map(Number), pos = { x, y, z };
    if (claims.has(c) || !dim.isChunkLoaded(pos)) continue;
    const b = dim.getBlock(pos);
    if (!b || (!b.isAir && b.typeId !== DECK)) continue;
    b.setPermutation(BlockPermutation.resolve(DECK, { "nations:h": h }));
    d.cells.set(c, h);
    claims.set(c, e.id);
  }
  const part = (kind, place, i) => {
    const pos = outward(at, yaw, place);
    if (!dim.isChunkLoaded(pos)) return;
    const q = dim.spawnEntity(`nations:part_${kind}`, pos);
    q.setDynamicProperty("ship", e.id);
    q.setDynamicProperty("i", i);
    d.parts.push(q);
  };
  spec.mounts.forEach((g, i) => part("gun", g, i));
  part("chest", spec.chest, 0);
  part("helm", spec.helm, 0);
  return d;
}
/** Takes it away again. What sleeps in a far chunk goes when that wakes up. */
export function liftDeck(id) {
  const d = decks.get(id);
  if (!d) return;
  decks.delete(id);
  for (const c of d.cells.keys()) {
    if (claims.get(c) === id) claims.delete(c);
    const [x, y, z] = c.split(",").map(Number), pos = { x, y, z };
    if (!d.dim.isChunkLoaded(pos)) continue;
    const b = d.dim.getBlock(pos);
    if (b?.typeId === DECK) b.setType("minecraft:air");
  }
  for (const q of d.parts) if (q.isValid) q.remove();
}
/** The place to stand nearest to a place of the ship. */
export function spotNear(d, l, f, u) {
  let best, least = Infinity;
  for (const s of d.spots) {
    const far = Math.hypot(s.l - l, s.f - f) + (u === undefined ? 0 : Math.abs(s.y - d.at.y - u) * 3);
    if (far < least) (least = far), (best = s);
  }
  return best && { x: best.x, y: best.y, z: best.z };
}
/** Is somebody at this place on the deck? */
export function onDeck(d, p) {
  const spec = SHIPS[d.k], [l, u, f] = inward(d.at, d.yaw, p);
  return u > spec.floor - 0.6 && u < spec.floor + 5 && Math.abs(l) < spec.hull.reduce((m, h) => Math.max(m, h[2]), 0) + 0.6 && f < spec.hull[0][1] + 1 && f > spec.hull.at(-1)[0] - 1;
}

const born = system.currentTick;
export function registerDeck(registry) {
  registry.registerCustomComponent(DECK, {
    onTick({ block }) {
      if (system.currentTick - born < 400) return; // the ships may still be waking up
      const id = claims.get(key(block.x, block.y, block.z)), d = id && decks.get(id);
      if (d && (d.e.isValid || !d.dim.isChunkLoaded(d.at))) return;
      if (d) liftDeck(id);
      else block.setType("minecraft:air");
    },
  });
}
/** Buttons of a deck that is no more. */
export function strayPart(q) {
  if (!q.isValid) return;
  const d = decks.get(String(q.getDynamicProperty("ship")));
  if (!d?.parts.some((v) => v.id === q.id)) q.remove();
}
export const deckOf = (part) => decks.get(String(part.getDynamicProperty("ship")));
