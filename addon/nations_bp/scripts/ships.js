// Flying ships. The game itself moves them (entities/ship_*.json: steered like the
// happy ghast, on the pilot's own device), so nothing here runs for the flight.
// This file keeps fuel, health and owner, fires the guns and shows the ship's menu.
// One clock, once a second, and only while somebody sits in a ship.
//
// The owner's record holds the truth: p.ship = { k kind, f fuel, h health, t token,
// m who may board, x y z d where it was, s in the hangar }. The entity only knows
// its owner and token; one whose token is no longer the owner's is an old copy and
// vanishes when it loads. So a ship can be called back from anywhere, never doubled.
import { world, system, ItemStack } from "@minecraft/server";
import { SHIPS, FLAGS } from "./shipspec.js";
import { SHIP_BOOM, SHIP_BURN_PCT, SHIP_REPAIR, SHIP_TOP, ICON } from "./config.js";
import { rec, players, savePlayer, ready } from "./store.js";
import { zoneAt, inWorld, OVERWORLD } from "./geo.js";
import { denyBuild, inCombat, pvpAllowed, ownerAt } from "./protect.js";
import { fighting, title } from "./politics.js";
import { inDuel } from "./duel.js";
import { closed, isOff } from "./settings.js";
import { Chest, back, close } from "./chest.js";
import { notice, say, no, cash } from "./notice.js";
import { mail } from "./mail.js";
import { invOf, isPlain, coins, num, giveStack } from "./items.js";
import { iconOf } from "./prices.js";
import { charge } from "./shop.js";

const BALL = "nations:cannonball", RELOAD = 4000;
const IDS = Object.values(SHIPS).map((s) => s.id), kindOf = (id) => id.slice(13);
export const isShip = (e) => !!e && e.typeId.startsWith("nations:ship_");

/* ---------- fuel ---------- */
/** How long things burn; one second of flight of the small ship is 1. */
const FUEL = /** @type {[RegExp, number, string][]} */ ([
  [/^nations:ship_fuel$/, 500, "وقود السفن"], [/^minecraft:coal_block$/, 200, "بلوكة فحم"], [/^minecraft:(coal|charcoal)$/, 20, "فحم"], [/^minecraft:blaze_rod$/, 40, "عصا بليز"],
  [/^minecraft:.*_(log|wood|stem|hyphae)$/, 8, "خشب (جذوع)"], [/^minecraft:.*_planks$/, 2, "ألواح خشب"],
]);
const burnOf = (id) => FUEL.find(([re]) => re.test(id))?.[1] ?? 0;

/* ---------- the ships in use ---------- */
/** @typedef {{e: any, o: string, k: string, guns: number[], at: any, n: number, by: any, crew: Set<string>, low: number}} Ship */
/** entity id -> ship with somebody in it @type {Map<string, Ship>} */
const live = new Map();
/** player id -> ship @type {Map<string, Ship>} */
const aboard = new Map();
/** The shot that bursts right now. The game takes no player as the source of a script's explosion, and spares
 * nearly everybody when the source is a ship (measured); but all its events come within the call. @type {{by: any, s: Ship} | undefined} */
let burst;
/** Hurt by a shot: player id -> who fired, and when. */
const struck = new Map();
/** Balls in the air: id -> what they need when they land. */
const balls = new Map();
/** @type {number | undefined} */
let clock;

export const isAboard = (id) => aboard.has(id);
const ownerOf = (e) => players.get(e.getDynamicProperty("o"));
/** The owner's record of this very ship, or undefined for an old copy. */
function recordOf(e) {
  const r = ownerOf(e)?.ship;
  return r && r.t === e.getDynamicProperty("t") && !r.s ? r : undefined;
}
const pct = (a, b) => Math.max(0, Math.min(100, Math.ceil((a / b) * 100)));
const MODES = ["بس آني", "أهل دولتي", "الكل"];
function mayBoard(player, e) {
  const o = e.getDynamicProperty("o"), p = players.get(o), r = p?.ship;
  if (o === player.id) return true;
  return r?.m === 2 || (r?.m === 1 && !!p.nat && p.nat === players.get(player.id)?.nat);
}
const seats = (e) => e.getComponent("minecraft:rideable");

function setFuel(e, r) {
  e.triggerEvent(r.f > 0 ? "nations:fuel" : "nations:empty");
}
/** Remembers where it is. */
function park(e, r) {
  const l = e.location;
  Object.assign(r, { x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z), d: e.dimension.id.slice(10) });
  savePlayer(e.getDynamicProperty("o"));
}

/** Told by the entity itself when somebody sits down or gets up. */
function riders(e) {
  if (!e.isValid) return;
  const r = recordOf(e);
  if (!r) return void e.remove();
  const on = seats(e).getRiders();
  let s = live.get(e.id);
  for (const p of on) if (!aboard.has(p.id)) {
    if (!mayBoard(p, e) || inDuel(p.id) || isOff("ships")) {
      seats(e).ejectRider(p);
      no(p, isOff("ships") ? "السفن: طافية من الإدارة." : "هاي السفينة مقفولة من صاحبها.");
      continue;
    }
    if (!s) {
      s = { e, o: e.getDynamicProperty("o"), k: r.k, guns: SHIPS[r.k].guns.map(() => 0), at: { ...e.location }, n: 0, by: undefined, crew: new Set(), low: 100 };
      live.set(e.id, s);
      clock ??= system.runInterval(second, 20);
      setFuel(e, r);
      dress(e, ownerOf(e)); // the owner may have joined another nation
    }
    aboard.set(p.id, s);
    s.crew.add(p.id);
    notice(p, on[0]?.id === p.id ? "§bانت القبطان: §fامشي وباوع وين تريد §8| §fالقفز يصعد" : "§bصعدت للسفينة §8| §fامسك قذيفة واستعملها حتى تضرب", 4);
  }
  if (!s) return;
  const left = new Set(on.map((p) => p.id));
  for (const id of s.crew) if (!left.has(id)) out(s, id);
  if (!s.crew.size) rest(s);
}
function out(s, id) {
  s.crew.delete(id);
  aboard.delete(id);
  const p = /** @type {any} */ (world.getEntity(id));
  // nobody dies of stepping out up there; the game still calls them "on the ground" for a moment
  if (p?.isValid && !p.dimension.getBlockBelow(p.location, { maxDistance: 4 })) p.addEffect("slow_falling", 400, { showParticles: false });
}
/** The last one has left. */
function rest(s) {
  live.delete(s.e.id);
  if (!live.size && clock !== undefined) {
    system.clearRun(clock);
    clock = undefined;
  }
  if (!s.e.isValid) return;
  const r = recordOf(s.e);
  if (!r) return;
  s.e.clearVelocity();
  park(s.e, r);
  const { x, z } = s.e.location, kind = zoneAt(Math.floor(x), Math.floor(z), s.e.dimension.id).kind;
  if (kind !== "hub" && kind !== "arena" && kind !== "capital") return;
  // public places stay clear: after a minute it goes to its owner's hangar
  const t = r.t;
  system.runTimeout(() => {
    if (r.t !== t || r.s || live.has(s.e.id)) return;
    hangar(s.o, s.e.isValid ? s.e : undefined);
    mail(s.o, `${ICON.star} §eسفينتك چانت واگفة بمكان عام، ورجعت للمخزن. §f/ship`);
  }, 1200);
}
/** Off the map and into the owner's hangar. */
function hangar(o, e) {
  const p = players.get(o), r = p?.ship;
  if (!r) return;
  r.s = 1;
  r.t = 0;
  savePlayer(o);
  const s = e && live.get(e.id);
  if (e?.isValid) {
    seats(e).ejectRiders();
    if (s) for (const id of [...s.crew]) out(s, id);
    e.remove();
  }
  if (s) {
    live.delete(s.e.id);
    if (!live.size && clock !== undefined) {
      system.clearRun(clock);
      clock = undefined;
    }
  }
}

function second() {
  for (const s of [...live.values()]) {
    try {
      flight(s);
    } catch (e) {
      console.warn(`[nations] ship: ${e}\n${e?.stack ?? ""}`);
    }
  }
}
function flight(s) {
  const { e } = s;
  if (!e.isValid) {
    for (const id of [...s.crew]) out(s, id);
    return rest(s);
  }
  const r = recordOf(e), spec = SHIPS[s.k];
  if (!r) return riders(e);
  if (seats(e).getRiders().length !== s.crew.size) riders(e);
  if (!live.has(e.id)) return;
  const l = { ...e.location }, dim = e.dimension.id, dx = l.x - s.at.x, dy = l.y - s.at.y, dz = l.z - s.at.z;
  const moved = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.6;
  s.at = l;
  if (moved && r.f > 0) {
    r.f = Math.max(0, r.f - (spec.burn * SHIP_BURN_PCT) / 100);
    if (!r.f) {
      setFuel(e, r);
      tellCrew(s, "§cخلص الوقود! السفينة تمشي ببطء، انزل وعبيها.");
    }
  }
  const left = pct(r.f, spec.tank);
  if (r.f && left <= 15 && s.low > 15) tellCrew(s, `§eالوقود قليل: §c${left}%`);
  s.low = left;
  // the end of the world and the sky: turned round before the wall, never past it
  if (dim === OVERWORLD) {
    if (!inWorld(Math.floor(l.x), Math.floor(l.z), dim)) e.teleport({ x: l.x - Math.sign(l.x) * 12, y: l.y, z: l.z - Math.sign(l.z) * 12 });
    else if (!inWorld(Math.floor(l.x + dx * 1.5 + Math.sign(dx) * 4), Math.floor(l.z + dz * 1.5 + Math.sign(dz) * 4), dim)) {
      e.clearVelocity();
      e.applyImpulse({ x: -Math.sign(dx) * (Math.abs(dx) > 1 ? 1 : 0), y: 0, z: -Math.sign(dz) * (Math.abs(dz) > 1 ? 1 : 0) });
      tellCrew(s, "§cنهاية العالم، لف السفينة!");
    }
  }
  if (l.y > SHIP_TOP) {
    e.teleport({ x: l.x, y: SHIP_TOP - 6, z: l.z });
    tellCrew(s, "§cهذا أعلى ارتفاع للسفن.");
  }
  if (++s.n % 15 === 0) park(e, r);
}
const crewOf = (s) => [...s.crew].map((id) => /** @type {any} */ (world.getEntity(id))).filter((p) => p?.isValid);
const tellCrew = (s, text) => crewOf(s).forEach((p) => notice(p, text, 3));

/** The line over the hearts while aboard; hud.js shows it. */
export function shipStatus(id) {
  const s = aboard.get(id), r = s && players.get(s.o)?.ship;
  if (!r) return "";
  const spec = SHIPS[s.k], fuel = pct(r.f, spec.tank), life = pct(r.h, spec.health), now = Date.now();
  return `§f${spec.name} §8| §7الوقود ${fuel > 15 ? "§a" : "§c"}${fuel}% §8| §7الهيكل ${life > 35 ? "§a" : "§c"}${life}% §8| §7المدافع §e${s.guns.filter((t) => t <= now).length}/${s.guns.length}`;
}

/* ---------- putting it down, picking it up ---------- */
const freeItem = (it) => {
  try {
    return JSON.parse(String(it.getDynamicProperty("ship") ?? "{}"));
  } catch {
    return {};
  }
};
/** Is there room for the body of the ship? */
function roomFor(dim, at, box) {
  const [w, h] = box;
  const a = w / 2 - 0.01;
  for (let x = Math.floor(at.x - a); x <= Math.floor(at.x + a); x++) for (let z = Math.floor(at.z - a); z <= Math.floor(at.z + a); z++) for (let y = Math.floor(at.y); y <= Math.floor(at.y + h); y++) {
    const b = dim.getBlock({ x, y, z });
    if (!b || !(b.isAir || b.isLiquid || /short_grass|tall_grass|fern|snow_layer|flower|carpet/.test(b.typeId))) return false;
  }
  return true;
}
function deploy(player) {
  if (closed(player, "ships")) return;
  const inv = invOf(player), slot = player.selectedSlotIndex, item = inv.getItem(slot), k = item && kindOf(item.typeId), spec = SHIPS[k];
  if (!spec || aboard.has(player.id) || inDuel(player.id)) return;
  const p = rec(player), c = inCombat(player.id);
  if (p.ship) return no(player, "عندك سفينة طالعة. رجعها أول من §f/ship");
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (player.dimension.id !== OVERWORLD) return no(player, "السفن تطير بالعالم العادي بس.");
  // in front, clear of the player: on the block looked at, else level with the feet
  const b = player.getBlockFromViewDirection({ maxDistance: 9, includeLiquidBlocks: true })?.block.location, v = player.getViewDirection(), me = player.location, yaw = (player.getRotation().y * Math.PI) / 180;
  const far = Math.max(spec.box[0] / 2 + 1.5, b ? Math.hypot(b.x + 0.5 - me.x, b.z + 0.5 - me.z) : 0), at = { x: me.x - Math.sin(yaw) * far, y: (b && v.y < 0 ? b.y + 1 : Math.floor(me.y)) + 0.1, z: me.z + Math.cos(yaw) * far };
  const why = denyBuild(player, Math.floor(at.x), Math.floor(at.z));
  if (why) return notice(player, why.replace("ما تكدر تبني أو تكسر بيه", "طلع السفينة برّه"));
  const up = [0, 1, 2, 3].find((d) => roomFor(player.dimension, { ...at, y: at.y + d }, spec.box));
  if (up === undefined) return no(player, `المكان ضيق، تحتاج ${Math.ceil(spec.box[0])}×${Math.ceil(spec.box[0])} فارغة.`);
  at.y += up;
  const d = freeItem(item), r = { k, f: d.f ?? spec.tank / 4, h: d.h ?? spec.health, m: 1, t: 0, x: 0, y: 0, z: 0, d: "overworld" };
  p.ship = r;
  if (!launch(player, r, at)) {
    delete p.ship;
    return no(player, "ما صار، جرب مكان ثاني.");
  }
  inv.setItem(slot, undefined);
  say(player, "§aسفينتك جاهزة §8| §fاضغط عليها حتى تصعد");
}
function launch(player, r, at) {
  const e = player.dimension.spawnEntity(SHIPS[r.k].id, at, { initialRotation: player.getRotation().y });
  if (!e?.isValid) return false;
  r.t = Date.now();
  delete r.s;
  e.setDynamicProperty("o", player.id);
  e.setDynamicProperty("t", r.t);
  e.nameTag = "";
  dress(e, rec(player));
  setFuel(e, r);
  park(e, r);
  player.playSound("random.anvil_use", { volume: 0.5, pitch: 0.7 });
  return true;
}
/** The flag at the stern is the owner's nation. */
function dress(e, p) {
  e.setProperty("nations:nat", FLAGS.indexOf(p.nat) + 1);
}
/** The ship as an item again, with what is left in it. */
function pack(player) {
  const p = rec(player), r = p.ship;
  if (!r) return;
  if (r.h <= 0) return no(player, "السفينة محطمة، صلحها أول.");
  if (!invOf(player).emptySlotsCount) return no(player, "حقيبتك ممتلئة.");
  const s = [...live.values()].find((v) => v.o === player.id), c = inCombat(player.id);
  if (c) return no(player, `انت بقتال! انتظر ${c} ثانية.`);
  if (s && [...s.crew].some((id) => inCombat(id))) return no(player, "ركابها بقتال، انتظر شوية.");
  hangar(player.id, r.s ? undefined : nearShip(r));
  const spec = SHIPS[r.k], item = new ItemStack(spec.id, 1);
  item.setDynamicProperty("ship", JSON.stringify({ f: Math.floor(r.f), h: r.h }));
  item.setLore([`§r§7الوقود: §f${pct(r.f, spec.tank)}%`, `§r§7الهيكل: §f${pct(r.h, spec.health)}%`]);
  delete p.ship;
  savePlayer(player.id);
  giveStack(player, item);
  say(player, `§aرجعت ${spec.name} لحقيبتك`);
}
/** The entity of a record, if it is loaded. */
function nearShip(r) {
  for (const s of live.values()) if (s.e.isValid && s.e.getDynamicProperty("t") === r.t) return s.e;
  const dim = world.getDimension(OVERWORLD), at = { x: r.x, y: r.y, z: r.z };
  if (!dim.isChunkLoaded(at)) return undefined; // removed by its token when it loads
  return dim.getEntities({ type: SHIPS[r.k].id, location: at, maxDistance: 24 }).find((e) => e.getDynamicProperty("t") === r.t);
}

/* ---------- fuel, repair and the menu ---------- */
function fill(player, r, test, spec = SHIPS[r.k]) {
  const inv = invOf(player);
  let used = 0;
  for (let i = 0; i < inv.size && r.f < spec.tank - 1; i++) {
    const it = inv.getItem(i), b = it && test(it.typeId) && isPlain(it) ? burnOf(it.typeId) : 0;
    if (!b) continue;
    const n = Math.min(it.amount, Math.ceil((spec.tank - r.f) / b));
    r.f = Math.min(spec.tank, r.f + n * b);
    used += n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return used;
}
function refuel(player, e, r, test) {
  const spec = SHIPS[r.k];
  if (r.f >= spec.tank - 1) return no(player, "الخزان ممتلئ.");
  const n = fill(player, r, test);
  if (!n) return no(player, "ما عندك وقود: فحم، خشب، عصا بليز، أو وقود السفن.");
  if (e?.isValid) {
    setFuel(e, r);
    savePlayer(e.getDynamicProperty("o"));
  } else savePlayer(player.id);
  notice(player, `§a✔ الوقود §f${pct(r.f, spec.tank)}% §8| §7استهلكت ${n}`, 3);
  player.playSound("block.furnace.lit", { volume: 0.8 });
}
const repairCost = (r) => Math.ceil(((1 - r.h / SHIPS[r.k].health) * SHIP_REPAIR) / 100) * 100;

/** The menu of the ship the player sits in or looks at, else of their own. */
export function openShip(player, e = aboard.get(player.id)?.e) {
  const mine = !e?.isValid || e.getDynamicProperty("o") === player.id, p = mine ? rec(player) : ownerOf(e), r = p?.ship, c = new Chest("§0§lالسفينة"), again = () => openShip(player, e?.isValid ? e : undefined);
  if (!r) return about(player);
  const spec = SHIPS[r.k], inv = invOf(player), here = e?.isValid || r.s, sit = aboard.has(player.id);
  const have = FUEL.map(([re, , name]) => {
    let n = 0, id = "";
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (it && re.test(it.typeId) && isPlain(it)) (n += it.amount), (id ||= it.typeId);
    }
    return { re, name, n, id };
  });
  c.set(4, { icon: iconOf(spec.id), green: true, name: `§6§l${spec.name}`, lore: [`المقاعد: §f${spec.seats}`, `المدافع: §f${spec.guns.length}`, `السرعة: §f${spec.pace} بلوكة بالثانية`, r.s ? (r.h > 0 ? "§eبالمخزن" : "§cمحطمة، بالمخزن") : `المكان: §f${r.x} ${r.y} ${r.z}`] });
  c.set(20, { icon: "textures/items/coal", name: "§e§lالوقود", lore: [`§f${pct(r.f, spec.tank)}%`, `يكفي §f${Math.floor(r.f / ((spec.burn * SHIP_BURN_PCT) / 100) / 60)} دقيقة طيران`, "§8ينصرف بس من تتحرك"] });
  if (here) {
    c.set(21, { icon: "textures/smp/pane_lime", name: "§a§lعبي من حقيبتك", lore: ["كل أنواع الوقود اللي عندك", "§eاضغط للتعبئة"], run: () => (still(player, e, r) && refuel(player, e, r, (id) => burnOf(id) > 0), again()) });
    have.forEach((f, i) => c.set(29 + i, { icon: iconOf(f.id || ["nations:ship_fuel", "minecraft:coal_block", "minecraft:coal", "minecraft:blaze_rod", "minecraft:oak_log", "minecraft:oak_planks"][i]), amount: Math.max(1, f.n), name: `§f${f.name}`, lore: [`عندك: §f${f.n}`, `الوحدة: §f${FUEL[i][1]} §7من §f${num(spec.tank)}`, f.n ? "§eاضغط للتعبئة منه" : "§8ما عندك"], run: () => (still(player, e, r) && refuel(player, e, r, (id) => f.re.test(id)), again()) }));
  }
  const cost = repairCost(r);
  c.set(24, { icon: iconOf("minecraft:anvil"), name: "§b§lالهيكل", lore: [`§f${pct(r.h, spec.health)}%`, ...(cost ? [`التصليح: ${coins(cost)}`, "§eاضغط للتصليح"] : ["§aما بيها ضرر"])], run: () => {
    const c2 = inCombat(player.id);
    if (!cost || !still(player, e, r)) return again();
    if (c2) no(player, `انت بقتال! انتظر ${c2} ثانية.`);
    else if (charge(player, cost)) {
      r.h = spec.health;
      savePlayer(mine ? player.id : e.getDynamicProperty("o"));
      cash(player, -cost, "تصليح السفينة");
    }
    return again();
  } });
  c.set(23, { icon: iconOf(BALL), name: "§c§lالمدافع", lore: ["امسك قذيفة مدفع واستعملها", "وانت جوا السفينة، تضرب وين تباوع.", "القذائف من المتجر أو تنصنع"] });
  if (mine) {
    c.set(40, { icon: "textures/items/name_tag", name: "§d§lمنو يصعد؟", lore: [`هسه: §f${MODES[r.m]}`, "§eاضغط للتغيير"], run: () => {
      r.m = (r.m + 1) % 3;
      savePlayer(player.id);
      return again();
    } });
    if (r.h > 0) c.set(42, { icon: "textures/items/ender_pearl", name: "§a§lرجعها للحقيبة", lore: ["من أي مكان، بوقودها ودمها", "§eاضغط"], run: () => pack(player) });
  }
  if (sit) c.set(49, { icon: "textures/nations/passport", name: "§6§lالجواز", run: () => passport(player) });
  return c.set(53, close).glass().show(player);
}
/** The menu may be older than the ship. */
const still = (player, e, r) => (e ? e.isValid && recordOf(e) === r : rec(player).ship === r) || (no(player, "السفينة مو موجودة."), false);
/** main.js gives the way back to the passport. */
let passport = (/** @type {any} */ _p) => {};
export const onPassport = (fn) => (passport = fn);

/** Without a ship: what there is, and how to get one. */
function about(player) {
  const c = new Chest("§0§lالسفن الطائرة");
  Object.values(SHIPS).forEach((s, i) => c.set(20 + i * 2, { icon: iconOf(s.id), name: `§6§l${s.name}`, lore: [`المقاعد: §f${s.seats}`, `المدافع: §f${s.guns.length}`, `السرعة: §f${s.pace} بلوكة بالثانية`, `الهيكل: §f${s.health}`, "§8من المتجر (قسم السفن) أو تنصنع"] }));
  c.set(40, { icon: "textures/items/book_normal", name: "§eشلون تشتغل؟", lore: ["امسك السفينة واستعملها على الأرض.", "اضغط عليها حتى تصعد.", "امشي وباوع وين تريد، والقفز يصعد.", "الانحناء ينزلك منها."] });
  return c.set(53, close).glass().show(player);
}

/* ---------- guns ---------- */
function fire(player) {
  const s = aboard.get(player.id);
  if (!s?.e.isValid) return no(player, "القذائف تنضرب من السفينة. §f/ship");
  if (closed(player, "ships")) return;
  const now = Date.now(), l = s.e.location, zone = zoneAt(Math.floor(l.x), Math.floor(l.z), s.e.dimension.id);
  if (zone.kind === "hub" || zone.kind === "arena" || zone.kind === "capital") return no(player, "المدافع مقفولة فوگ الأماكن المحمية.");
  // the loaded gun whose mouth is furthest along the way the player looks
  const v = player.getViewDirection(), yaw = (s.e.getRotation().y * Math.PI) / 180, cos = Math.cos(yaw), sin = Math.sin(yaw);
  let best = -1, most = -Infinity, from = l;
  SHIPS[s.k].guns.forEach(([a, up, f], i) => {
    if (s.guns[i] > now) return;
    const dx = a * cos - f * sin, dz = a * sin + f * cos, k = dx * v.x + dz * v.z;
    if (k > most) (most = k), (best = i), (from = { x: l.x + dx, y: l.y + up, z: l.z + dz });
  });
  if (best < 0) return notice(player, `§eالمدافع تتعبى، انتظر ${Math.ceil((Math.min(...s.guns) - now) / 1000)} ثانية`, 1.2);
  const inv = invOf(player), slot = player.selectedSlotIndex, held = inv.getItem(slot);
  if (held?.typeId !== BALL) return;
  // clear of the own hull, then towards the point the player looks at
  const box = SHIPS[s.k].box[0] / 2 + 0.8;
  let start = { x: from.x + v.x * 0.6, y: from.y + v.y * 0.6, z: from.z + v.z * 0.6 };
  for (let i = 0; i < 12 && Math.max(Math.abs(start.x - l.x), Math.abs(start.z - l.z)) < box && start.y > l.y - 0.8 && start.y < l.y + SHIPS[s.k].box[1] + 0.8; i++) start = { x: start.x + v.x * 0.6, y: start.y + v.y * 0.6, z: start.z + v.z * 0.6 };
  const dim = s.e.dimension;
  if (!dim.isChunkLoaded(start)) return;
  const eye = player.getHeadLocation(), seen = dim.getBlockFromRay(eye, v, { maxDistance: 80 })?.block, far = seen ? Math.max(8, Math.hypot(seen.x + 0.5 - eye.x, seen.y + 0.5 - eye.y, seen.z + 0.5 - eye.z)) : 80;
  const to = { x: eye.x + v.x * far - start.x, y: eye.y + v.y * far - start.y, z: eye.z + v.z * far - start.z }, len = Math.hypot(to.x, to.y, to.z), speed = 2.6;
  // a little higher for the fall on the way
  const aim = { x: (to.x / len) * speed, y: (to.y / len) * speed + (0.02 * len) / speed / 2, z: (to.z / len) * speed };
  const ball = dim.spawnEntity(BALL, start), shot = ball.getComponent("minecraft:projectile");
  shot.owner = player;
  shot.shoot(aim);
  balls.set(ball.id, { s, by: player, dim });
  const id = ball.id;
  system.runTimeout(() => {
    balls.delete(id);
    if (ball.isValid) ball.remove();
  }, 100);
  s.guns[best] = now + RELOAD;
  if (held.amount > 1) {
    held.amount--;
    inv.setItem(slot, held);
  } else inv.setItem(slot, undefined);
  s.e.playAnimation(`animation.nations.ship_${s.k}.fire${best + 1}`);
  dim.playSound("random.explode", start, { volume: 1.5, pitch: 1.5 });
  try {
    dim.spawnParticle("minecraft:large_explosion", start);
  } catch {} // only for the eye
}
function land(ev) {
  const b = balls.get(ev.projectile?.id);
  if (!b) return;
  balls.delete(ev.projectile.id);
  if (ev.projectile.isValid) ev.projectile.remove();
  const at = ev.location;
  if (!b.dim.isChunkLoaded(at) || ["hub", "arena"].includes(zoneAt(Math.floor(at.x), Math.floor(at.z), b.dim.id).kind)) return; // nothing bursts at the lobby, the towers and the rings
  burst = b;
  try {
    b.dim.createExplosion(at, SHIP_BOOM, { breaksBlocks: true, causesFire: false, allowUnderwater: true });
  } finally {
    burst = undefined;
  }
}
/** The player who sank somebody with a shot a moment ago. */
export function shotBy(id) {
  const h = struck.get(id);
  return h && system.currentTick - h.t < 3 ? h.by : undefined;
}
/** May the shot that bursts now break the block of this zone? Only in a war, and only if the admin allows it. */
export function siege(zone) {
  if (!burst || isOff("siege") || (zone.kind !== "nation" && zone.kind !== "sector")) return false;
  const nat = players.get(burst.by.id)?.nat;
  return !!nat && fighting(nat, ownerAt(zone));
}

/* ---------- blows ---------- */
/** Before-event of every hit. True: it was about a ship and nothing else has to look at it. */
export function shipHurt(ev, fight) {
  const b = ev.hurtEntity, by = burst?.by;
  if (isShip(b)) {
    ev.cancel = true; // its health is ours to keep
    const man = by ?? ev.damageSource.damagingEntity;
    if (man?.typeId === "minecraft:player" && man.isValid) damage(b, man, ev.damage, fight);
    return true;
  }
  if (!burst) return false;
  if (!b.isValid) return true; // something the same shot has already broken
  if (!by.isValid || inDuel(b.id)) ev.cancel = true;
  else if (b.typeId === "minecraft:player") {
    if (aboard.get(b.id) === burst.s || (b.id !== by.id && !pvpAllowed(by, b))) ev.cancel = true;
    else if (b.id !== by.id) {
      if (aboard.has(b.id)) ev.damage /= 4; // the hull takes the worst of it
      struck.set(b.id, { by, t: system.currentTick });
      fight(by, b);
    }
  } else if (!b.matches({ families: ["monster"] }) && denyBuild(by, Math.floor(b.location.x), Math.floor(b.location.z))) ev.cancel = true;
  return true;
}
function damage(e, by, amount, fight) {
  const r = recordOf(e), o = e.getDynamicProperty("o");
  if (!r || o === by.id || aboard.get(by.id)?.e.id === e.id || !pvpAllowed(by, e, players.get(o)?.nat)) return;
  r.h = Math.max(0, r.h - amount);
  const s = live.get(e.id);
  system.run(() => {
    if (!e.isValid) return;
    for (const p of s ? crewOf(s) : []) fight(by, p);
    e.dimension.playSound("mob.irongolem.hit", e.location, { volume: 1, pitch: 0.7 });
    if (r.h > 0 || recordOf(e) !== r) return;
    const at = e.location, name = players.get(o)?.name, nat = players.get(o)?.nat;
    e.dimension.playSound("random.explode", at, { volume: 2, pitch: 0.7 });
    try {
      e.dimension.spawnParticle("minecraft:huge_explosion_emitter", at);
    } catch {} // only for the eye
    hangar(o, e);
    if (by.isValid) world.sendMessage(`${ICON.sword} ${title(players.get(by.id)?.nat)} §f${by.name} §7أسقط ${SHIPS[r.k].name} مال ${title(nat)} §f${name}`);
    mail(o, "§cسفينتك تحطمت ورجعت للمخزن. §7صلحها من §f/ship");
  });
}

/* ---------- clicks ---------- */
const lastPut = new Map();
/** An item of ours in use, in the air or on a block. True: it was one. */
export function shipItem(player, id) {
  if (!id?.startsWith("nations:ship_") && id !== BALL && !(aboard.has(player.id) && burnOf(id ?? ""))) return false;
  if (system.currentTick - (lastPut.get(player.id) ?? -9) < 4) return true; // a click on a block may tell it twice
  lastPut.set(player.id, system.currentTick);
  if (id === BALL) fire(player);
  else if (IDS.includes(id)) deploy(player);
  else if (burnOf(id)) {
    const s = aboard.get(player.id), r = s && recordOf(s.e);
    if (r) refuel(player, s.e, r, (v) => v === id);
    else no(player, "اضغط بيه على سفينتك، أو استعمله وانت جواها.");
  }
  return true;
}
/** Before-event of a click on an entity. True: it was a ship. */
export function shipClick(ev) {
  const { player, target } = ev;
  if (!isShip(target)) return false;
  const id = ev.itemStack?.typeId, r = ready ? recordOf(target) : undefined, ok = r && mayBoard(player, target);
  if (r && ok && !player.isSneaking && !burnOf(id ?? "") && !inCombatOnly(player) && !isOff("ships")) return true; // sits down
  ev.cancel = true;
  system.run(() => {
    if (!player.isValid || !target.isValid || !ready) return;
    if (!r) return target.remove();
    if (closed(player, "ships")) return;
    if (!ok) return no(player, `هاي سفينة §f${ownerOf(target)?.name}§c، ومقفولة.`);
    if (player.isSneaking) return void openShip(player, target);
    if (burnOf(id ?? "")) return refuel(player, target, r, (v) => v === id);
    no(player, "ما تكدر تصعد من هنا.");
  });
  return true;
}
/** The ring where nobody may run from a fight is no place to take off from. */
const inCombatOnly = (player) => {
  const l = player.location;
  return zoneAt(Math.floor(l.x), Math.floor(l.z), player.dimension.id).kind === "arena" && inCombat(player.id) > 0;
};

export function forgetShip(id) {
  const s = aboard.get(id);
  lastPut.delete(id);
  struck.delete(id);
  if (!s) return;
  s.crew.delete(id);
  aboard.delete(id);
  if (!s.crew.size) rest(s);
}
export function installShips() {
  world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity }) => ready && riders(entity), { entityTypes: IDS, eventTypes: ["nations:board", "nations:leave"] });
  world.afterEvents.projectileHitBlock.subscribe(land);
  world.afterEvents.projectileHitEntity.subscribe(land);
  // an old copy of a ship that was called back in the meantime
  world.afterEvents.entityLoad.subscribe(({ entity }) => {
    if (!isShip(entity)) return;
    const look = () => {
      if (!entity.isValid) return;
      if (!ready) return void system.runTimeout(look, 20);
      const r = recordOf(entity);
      if (!r) entity.remove();
      else {
        dress(entity, ownerOf(entity));
        riders(entity);
      }
    };
    look();
  });
}
