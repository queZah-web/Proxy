// Furniture and greenery, used in the houses of the lobby and in the halls of
// the towers. Local coordinates like arch.js; "@s" pieces look towards +z.
// Nothing here grows, burns or falls: vines are at full length, leaves persist.
import { noise, blob } from "./arch.js";

const both = (fn) => { for (const s of [-1, 1]) fn(s); };

/** Glowing berries hanging from (x, top, z). The block over them has to be a full one: they fall off leaves. */
export function berries(p, x, top, z, n) {
  if (n > 1) p.box(x, top, z, x, top - n + 2, z, "cave_vines_body_with_berries");
  return p.set(x, top - n + 1, z, "cave_vines_head_with_berries");
}
/** Lantern on a chain; top is the block below the ceiling. */
export function hanging(p, x, top, z, n = 2, light = "lantern~") {
  if (n > 1) p.box(x, top, z, x, top - n + 2, z, "iron_chain");
  return p.set(x, top - n + 1, z, light);
}
/** Leaves under the ceiling with berries out of them. r = spread. */
export function canopy(p, x, top, z, r, len = 3, leaf = "azalea_leaves") {
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    const d = Math.hypot(a, b), v = noise(x + a, 101, z + b);
    if (d > r + 0.3 || (d > r - 1 && v < 0.35)) continue;
    p.set(x + a, top, z + b, v > 0.72 ? "azalea_leaves_flowered" : leaf);
    if (noise(x + a, 102, z + b) < 0.2) p.set(x + a, top, z + b, "moss_block"), berries(p, x + a, top - 1, z + b, 1 + Math.floor(noise(x + a, 103, z + b) * len));
  }
  return p;
}
/** Potted tree in the manner of a wooden planter: kind picks the plant. */
export function planter(p, x, z, kind = 0, y = 0) {
  const [wood, plant] = [["bamboo", 0], ["dark_oak", 1], ["spruce", 2], ["birch", 3], ["mangrove", 4], ["cherry", 5]][kind % 6];
  p.set(x, y + 1, z, "grass_block");
  for (const [a, b, d] of [[0, 1, "s"], [0, -1, "n"], [1, 0, "e"], [-1, 0, "w"]]) p.set(x + a, y + 1, z + b, `${wood}_trapdoor@${d}!`);
  if (plant === 0) p.set(x, y + 2, z, "azalea_leaves_flowered").set(x, y + 3, z, "azalea_leaves_flowered");
  else if (plant === 1) p.set(x, y + 2, z, "flowering_azalea");
  else if (plant === 2) p.set(x, y + 2, z, "spruce_fence").set(x, y + 3, z, "cherry_leaves").set(x, y + 4, z, "cherry_leaves");
  else if (plant === 3) p.set(x, y + 2, z, "azalea");
  else if (plant === 4) p.set(x, y + 2, z, "poppy");
  else p.set(x, y + 2, z, "allium");
  return p;
}
/** Row of flowers in a wooden trough along x. */
export function trough(p, x0, x1, z, y = 0, wood = "spruce", set = ["poppy", "oxeye_daisy", "allium", "cornflower", "pink_tulip"]) {
  p.box(x0, y + 1, z, x1, y + 1, z, "grass_block").box(x0, y + 1, z + 1, x1, y + 1, z + 1, `${wood}_trapdoor@s!`);
  for (let x = x0; x <= x1; x++) p.set(x, y + 2, z, noise(x, 104, z) < 0.25 ? "azalea" : set[Math.floor(noise(x, 105, z) * set.length)]);
  return p;
}
/** Couch for n, its back to -z. */
export function sofa(p, x, z, n, wood = "spruce", cloth = "white") {
  p.box(x, 1, z, x + n - 1, 1, z, `${wood}_stairs@n`);
  p.set(x - 1, 1, z, `${wood}_trapdoor@w!`).set(x + n, 1, z, `${wood}_trapdoor@e!`);
  return cloth ? p.box(x, 1, z + 1, x + n - 1, 1, z + 1, `${cloth}_carpet`) : p;
}
export function table(p, x, z, top = "brown", leg = "spruce_fence") {
  return p.set(x, 1, z, leg).set(x, 2, z, `${top}_carpet`);
}
/** Rug with a border and a pattern in the middle. */
export function rug(p, x0, z0, x1, z1, a, b, c = b) {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const e = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    p.set(x, 1, z, `${e % 3 === 0 ? a : e % 3 === 1 ? b : c}_carpet`);
  }
  return p;
}
/** Kitchen row along x, back to -z, with shelves over it. */
export function kitchen(p, x, z, wood = "spruce") {
  ["barrel", "furnace@s", "smoker@s", "cauldron", "crafting_table", "blast_furnace@s", "barrel"].forEach((b, i) => p.set(x + i, 1, z, b));
  p.box(x, 3, z, x + 6, 3, z, `${wood}_slab^`);
  for (const i of [0, 2, 5]) p.set(x + i, 4, z, ["decorated_pot", "candle", "barrel"][i % 3]);
  p.set(x + 3, 4, z, "lantern").set(x + 6, 4, z, "candle");
  return p.box(x + 1, 4, z, x + 1, 4, z, "decorated_pot");
}
/** Bed made of wool, head to -z. */
export function couchBed(p, x, z, colour = "red", wood = "spruce") {
  p.box(x, 1, z, x + 1, 1, z, "white_wool").box(x, 1, z + 1, x + 1, 1, z + 2, `${colour}_wool`).box(x, 1, z + 3, x + 1, 1, z + 3, `${wood}_trapdoor@s!`);
  both((s) => p.set(s < 0 ? x - 1 : x + 2, 1, z, "barrel").set(s < 0 ? x - 1 : x + 2, 2, z, s < 0 ? "lantern" : "candle"));
  return p;
}
/** Shelves of books, h high, broken up by candles and pots. */
export function books(p, x0, x1, z, h = 3, y = 0) {
  for (let x = x0; x <= x1; x++) for (let v = 1; v <= h; v++) { const n = noise(x, 106 + v, z); p.set(x, y + v, z, n < 0.12 ? "chiseled_bookshelf@s" : n < 0.18 ? "barrel" : "bookshelf"); }
  return p;
}
/** Stone hearth with a chimney breast, back to -z, 5 wide. */
export function hearth(p, x, z, h = 6, stone = "stone_bricks") {
  p.box(x - 2, 1, z, x + 2, h, z, stone).box(x - 2, 1, z + 1, x - 2, 3, z + 1, stone).box(x + 2, 1, z + 1, x + 2, 3, z + 1, stone).box(x - 1, 1, z, x + 1, 2, z, "air");
  p.box(x - 1, 1, z, x + 1, 1, z, "campfire").box(x - 2, 4, z + 1, x + 2, 4, z + 1, "stone_brick_slab").box(x - 1, 3, z + 1, x + 1, 3, z + 1, "stone_brick_stairs@n^");
  return p.box(x - 1, 1, z + 1, x + 1, 1, z + 1, "iron_bars").set(x - 2, 5, z + 1, "candle").set(x + 2, 5, z + 1, "candle").set(x, 5, z + 1, "decorated_pot");
}
/** Bench on chains, hanging from height top. */
export function swing(p, x, top, z, wood = "spruce") {
  both((s) => p.box(x + s, 2, z, x + s, top, z, "iron_chain"));
  return p.box(x - 1, 1, z, x + 1, 1, z, `${wood}_stairs@n`);
}
/** Wooden arch over a way along z: half width w, h high, green on top. */
export function pergola(p, w, h, z0, z1, post = "stripped_spruce_log", wood = "spruce", bloom = "azalea_leaves") {
  for (let z = z0; z <= z1; z += Math.max(3, z1 - z0)) both((s) => p.box(s * w, 1, z, s * w, h, z, post).set(s * (w - 1), h, z, `${wood}_stairs@${s > 0 ? "e" : "w"}^`).set(s * (w - 1), h - 1, z, `${wood}_fence`).set(s * (w - 1), h - 2, z, "lantern~"));
  p.box(-w - 1, h + 1, z0 - 1, w + 1, h + 1, z1 + 1, `${wood}_slab`);
  for (let x = -w; x <= w; x++) for (let z = z0; z <= z1; z++) {
    const v = noise(x + p.o[0], 107, z + p.o[2]);
    p.set(x, h + 1, z, v < 0.3 ? "azalea_leaves_flowered" : bloom);
    if (v > 0.55) p.set(x, h + 2, z, bloom);
    if (Math.abs(x) < w - 1 && noise(x + p.o[0], 108, z + p.o[2]) < 0.3) p.set(x, h + 1, z, "moss_block"), berries(p, x, h, z, 1 + (Math.abs(x) > 1 ? 1 : 0));
  }
  return p;
}
/** Broad steps of planks between lantern posts, climbing towards -z from z = 0; rise r. */
export function sakuraSteps(p, w, r, wood = "mangrove") {
  for (let i = 0; i < r; i++) {
    p.box(-w, i, -i, w, i, -i, `${wood}_planks`).box(-w, i + 1, -i, w, i + 1, -i, `${wood}_stairs@n`).box(-w, i + 2, -i, w, i + 6, -i, "air");
    if (i) p.box(-w, 0, -i, w, i, -i, `${wood}_planks`);
    both((s) => {
      p.box(s * (w + 1), 0, -i, s * (w + 1), i + 1, -i, "stripped_dark_oak_log").set(s * (w + 1), i + 2, -i, i % 2 ? "lantern" : "dark_oak_fence");
      p.box(s * (w + 2), 0, -i, s * (w + 4), i + 1, -i, "grass_block").box(s * (w + 5), 0, -i, s * (w + 5), i + 1, -i, "mossy_stone_bricks");
      for (let k = 2; k <= 4; k++) p.set(s * (w + k), i + 2, -i, ["pink_petals", "azalea", "short_grass", "allium", "pink_petals"][Math.floor(noise(s * k, 109, i) * 5)]);
    });
  }
  return p;
}
/** Thick old trunk with roots, r = 1..2. */
export function trunk(p, x, z, r, h, wood = "dark_oak") {
  p.cyl(x, z, r + 0.4, 1, h, `${wood}_wood`);
  for (let i = 0; i < 9; i++) { const a = (i * 2 * Math.PI) / 9, d = r + 1; p.box(Math.round(x + d * Math.cos(a)), 1, Math.round(z + d * Math.sin(a)), Math.round(x + d * Math.cos(a)), 1 + (i % 3), Math.round(z + d * Math.sin(a)), `${wood}_wood`); }
  return p;
}

/* ---------- whole rooms ---------- */
/** Fills a room of the inner size -a..a by -b..b, door at +z; the way in stays free. */
export function furnish(p, a, b, kind, wood = "spruce", cloth = "white") {
  const side = (s) => p.at(s * a, 0, 0, s < 0 ? 3 : 1); // back against the west or east wall, looking in
  both((s) => planter(p, s * (a - 1), b - 1, s > 0 ? 1 : 0));
  if (kind === "kitchen") {
    kitchen(p, -a, -b, wood);
    p.box(a - 1, 1, -b, a, 1, -b, "barrel").set(a, 2, -b, "decorated_pot").set(a - 1, 2, -b, "candle");
    rug(p, a - 3, -b + 2, a - 1, -b + 4, "green", "white");
    p.box(a - 2, 1, -b + 3, a - 2, 1, -b + 3, `${wood}_fence`).set(a - 2, 2, -b + 3, "brown_carpet");
    berries(p, a, 4, -b + 1, 2);
    berries(p, -a, 4, 1, 1);
  } else if (kind === "bedroom") {
    books(p, -a, -a + 2, -b, 3);
    couchBed(p, a - 2, -b, "red", wood);
    rug(p, -a, -b + 2, -a + 2, -b + 4, "pink", "white");
    table(p, -a + 1, -b + 3, "white", `${wood}_fence`);
    berries(p, -a, 4, -b + 1, 2);
  } else if (kind === "hall") {
    hearth(p, 0, -b, 5);
    rug(p, -a + 2, -b + 3, a - 2, 1, "red", "orange", "white");
    both((s) => {
      sofa(p.at(s * (a - 4), 0, -3, s < 0 ? 3 : 1), -1, 0, 3, wood, "");
      books(side(s), -b + 6, b - 3, 0, 3);
      table(p, s * 2, -2, "brown", `${wood}_fence`);
      p.set(s * (a - 1), 1, -b, "decorated_pot");
      hanging(p, s * (a - 3), 5, 0, 2);
      planter(p, s * 5, -b + 1, s > 0 ? 3 : 5);
    });
  } else if (kind === "shrine") {
    // a quiet room in a pagoda: altar at the back, shelves and cushions at the sides
    p.box(-1, 1, -a, 1, 1, -a, `${wood}_planks`).set(0, 2, -a, "gold_block").set(-1, 2, -a, "candle").set(1, 2, -a, "candle");
    rug(p, -1, -a + 1, 1, a, "red", "orange");
    both((s) => {
      books(p, s < 0 ? -a : a - 1, s < 0 ? -a + 1 : a, -a, 2);
      sofa(side(s), -1, 0, 3, wood, "");
    });
  }
  return p;
}
/** Glass house over a garden: half sizes a, b, walls h high; way in at +z. */
export function conservatory(p, a, b, h = 5, wood = "dark_oak") {
  const F = `stripped_${wood}_log`, G = "glass", up = (x) => h + 1 + Math.round(Math.sqrt(Math.max(0, 1 - (x / (a + 0.6)) ** 2)) * a * 0.75);
  p.box(-a - 1, 0, -b - 1, a + 1, 0, b + 1, "stone_bricks").box(-a - 2, 1, -b - 2, a + 2, h + a + 2, b + 2, "air");
  for (let x = -a + 1; x < a; x++) for (let z = -b + 1; z < b; z++) { const v = noise(x, 110, z); p.set(x, 0, z, Math.abs(x) < 2 ? (v < 0.4 ? "mossy_cobblestone" : "cobblestone") : v < 0.5 ? "moss_block" : v < 0.75 ? "grass_block" : "podzol"); }
  p.walls(-a, 1, -b, a, h, b, G).walls(-a, 1, -b, a, 1, b, "mossy_stone_bricks").walls(-a, h + 1, -b, a, h + 1, b, F);
  for (let x = -a; x <= a; x++) {
    const y = up(x), low = Math.max(h + 1, Math.min(up(Math.abs(x) + 1), y - 1) + 1);
    if (x > -a && x < a) p.box(x, low, -b, x, y, b, G).box(x, h + 2, -b, x, y, -b, G).box(x, h + 2, b, x, y, b, G);
    for (let z = -b; z <= b; z += 4) if (x > -a && x < a) p.box(x, low, z, x, y, z, F);
  }
  p.box(0, up(0), -b, 0, up(0), b, F);
  both((s) => p.box(s * a, h + 2, -b, s * a, up(a), b, G));
  for (let z = -b; z <= b; z += 4) both((s) => p.box(s * a, 1, z, s * a, h, z, F));
  for (const x of [-a, -3, 3, a]) for (const z of [-b, b]) p.box(x, 1, z, x, h, z, F);
  p.box(-1, 1, b, 1, 3, b, "air").box(-2, 1, b, -2, 4, b, F).box(2, 1, b, 2, 4, b, F).box(-1, 4, b, 1, 4, b, F);
  // the old tree, its crown under the roof
  trunk(p, -3, -b + 3, 0.6, h, wood);
  canopy(p, -3, h + 1, -b + 3, 3, 3);
  canopy(p, 3, h + 1, -b + 3, 2, 2);
  both((s) => {
    p.box(s * (a - 3), 0, 1, s * (a - 1), 0, 3, "water").box(s * (a - 3), -1, 1, s * (a - 1), -1, 3, "mossy_cobblestone").set(s * (a - 2), -1, 2, "sea_lantern").set(s * (a - 1), 1, 1, "waterlily");
    planter(p, s * (a - 2), b - 2, s > 0 ? 1 : 0);
    hanging(p, s * 2, up(2) - 1, 1, up(2) - 5);
  });
  swing(p, 3, h + 1, -1, wood);
  p.box(2, h + 1, -1, 4, h + 1, -1, F);
  for (const [x, z, f] of /** @type {[number, number, string][]} */ ([[3, -3, "azalea"], [4, -4, "flowering_azalea"], [-5, 0, "fern"], [5, 0, "short_grass"], [-4, 4, "fern"]])) if (Math.abs(x) < a && Math.abs(z) < b) p.set(x, 0, z, "moss_block").set(x, 1, z, f);
  return p;
}
