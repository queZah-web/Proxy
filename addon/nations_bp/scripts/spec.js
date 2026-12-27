// Short block names used by the builders:
//   stone_stairs@s    climbs towards the south      stone_stairs@s^   upside down
//   stone_slab^       top half                      oak_log%x         lying along x
//   bamboo^ bamboo~   large / small leaves
//   lantern~          hanging                       spruce_trapdoor@s! open, against the north side
//   nations:panel_iraq@s#2,1   flag tile, column 2, row 1, facing south
// Directions and axes turn together with the plan that uses them.
const TURN = "swne"; // clockwise
const STAIR = { e: 0, w: 1, s: 2, n: 3 };
const NAME = { s: "south", w: "west", n: "north", e: "east" };
const FACE = { n: 2, s: 3, w: 4, e: 5 };
const cache = new Map();

/** @returns {{id:string, states:Record<string, any>|undefined, key:string}} */
export function spec(text, turn = 0) {
  const k = text + turn;
  let r = cache.get(k);
  if (r) return r;
  const m = /^([a-z_:]+(?:_\d+)?)(?:@([nsew]))?(?:%([xz]))?(?:#(\d+),(\d+))?([\^!~]*)$/.exec(text);
  if (!m) throw new Error(`bad block spec ${text}`);
  const name = m[1], id = name.includes(":") ? name : `minecraft:${name}`;
  const dir = m[2] && TURN[(TURN.indexOf(m[2]) + turn) % 4], flags = m[6];
  /** @type {Record<string, any>} */
  const s = {};
  if (/_stairs$/.test(name)) {
    s.weirdo_direction = STAIR[dir ?? "n"];
    s.upside_down_bit = flags.includes("^");
  } else if (/_slab$/.test(name)) s["minecraft:vertical_half"] = flags.includes("^") ? "top" : "bottom";
  else if (/trapdoor$/.test(name)) {
    s.direction = STAIR[dir ?? "n"];
    s.open_bit = flags.includes("!");
    s.upside_down_bit = flags.includes("^");
  } else if (/_leaves$|^azalea_leaves/.test(name)) s.persistent_bit = true;
  else if (name === "bamboo") {
    s.age_bit = true; // does not grow any further
    s.bamboo_stalk_thickness = "thick";
    s.bamboo_leaf_size = flags.includes("^") ? "large_leaves" : flags.includes("~") ? "small_leaves" : "no_leaves";
  }
  else if (/lantern$/.test(name) && !/sea_|jack/.test(name)) s.hanging = flags.includes("~");
  else if (/^(ladder|barrel|end_rod|wall_banner|.*wall_sign|.*_button)$/.test(name)) s.facing_direction = dir ? FACE[dir] : 1;
  else if (/^cave_vines/.test(name)) s.growing_plant_age = 25; // full length: never grows again
  else if (name === "chiseled_bookshelf") Object.assign(s, { direction: "swne".indexOf(dir ?? "s"), books_stored: 45 });
  else if (/candle$/.test(name)) Object.assign(s, { candles: 2, lit: true });
  else if (name === "campfire" || name === "soul_campfire") Object.assign(s, { extinguished: false, "minecraft:cardinal_direction": NAME[dir ?? "s"] });
  else if (name === "end_portal_frame") Object.assign(s, { end_portal_eye_bit: flags.includes("!"), "minecraft:cardinal_direction": NAME[dir ?? "s"] });
  else if (name === "chorus_flower") s.age = 5; // full grown
  else if (dir) s["minecraft:cardinal_direction"] = NAME[dir];
  if (m[3]) s.pillar_axis = turn % 2 ? (m[3] === "x" ? "z" : "x") : m[3];
  if (m[4]) {
    s["nations:col"] = Number(m[4]);
    s["nations:row"] = Number(m[5]);
  }
  const has = Object.keys(s).length > 0;
  r = { id, states: has ? s : undefined, key: has ? `${id}${JSON.stringify(s)}` : id };
  cache.set(k, r);
  return r;
}
