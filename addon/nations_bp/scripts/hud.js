// What players see all the time: the status line above the hotbar and glowing
// borders. The ranking at the side covers the touch controls, so it is off
// unless an admin turns it on.
import { world, MolangVariableMap, DisplaySlotId, ObjectiveSortOrder } from "@minecraft/server";
import { NATIONS, SHOW_BORDERS, ICON } from "./config.js";
import { zoneAt, wallsNear, byId, OVERWORLD } from "./geo.js";
import { rec, meta, isQuiet } from "./store.js";
import { title, warOf, power } from "./politics.js";
import { ownerAt } from "./protect.js";
import { plots } from "./store.js";
import { plotAt, ownerName, marking, showing } from "./plots.js";
import { building, SITES, siteReady } from "./sites.js";

const lastZone = new Map(), hints = new Map();
export const forgetHud = (id) => {
  lastZone.delete(id);
  hints.delete(id);
  marking.delete(id);
  showing.delete(id);
};

export function zoneName(zone) {
  if (zone.kind === "hub") return `${ICON.globe} §bاللوبي`;
  if (zone.kind === "open") return "§6أرض مفتوحة";
  if (zone.kind === "arena") return `${ICON.sword} ${zone.arena.soft ? "§a" : "§c"}${zone.arena.name}`;
  if (zone.kind === "void") return "§8الفراغ";
  if (zone.kind === "wild") return zone.key.endsWith("nether") ? "§cالنذر" : "§dالإند";
  if (zone.kind === "capital") return `${title(zone.nation.id)} §7- السبون`;
  const owner = ownerAt(zone);
  return zone.kind === "sector" ? `${owner ? title(owner) : "§aأراضي حرة"} §8[${zone.sector}]` : title(owner);
}

const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function hintFor(zone, owner, nat) {
  if (zone.kind === "arena") return zone.arena.soft ? "§aما تخسر أغراضك إذا متت" : "§cإذا متت تطيح أغراضك";
  if (zone.kind === "hub") return "§aمنطقة محمية";
  if (zone.kind === "open") return "§cبدون حماية: القتال والتكسير مسموح";
  if (zone.kind === "capital") return "§7السبون محمي، ابنِ حوله";
  if (!owner) return "§7تكدر تبني وتقاتل";
  return owner === nat ? "§aأرض دولتك" : "§7البناء لمواطنيها بس";
}

export function hud(player) {
  const { x, z } = player.location, zone = zoneAt(Math.floor(x), Math.floor(z), player.dimension.id);
  const p = rec(player), owner = ownerAt(zone), key = `${zone.kind === "sector" ? (owner ?? "free") : zone.key}`;
  const before = lastZone.get(player.id);
  if (before !== key) {
    lastZone.set(player.id, key);
    if (before !== undefined && zone.kind !== "void") hints.set(player.id, { text: hintFor(zone, owner, p.nat), until: Date.now() + 4000 });
  }
  if (isQuiet(player.id)) return;
  const w = p.nat && warOf(p.nat), plot = zone.kind === "nation" && plotAt(zone.nation.id, Math.floor(x), Math.floor(z));
  let line = `${zoneName(zone)}§r  §8|  ${ICON.coin} §e${p.money}`;
  if (plot) line += `  §8|  ${ICON.shield} ${plot.on ? "§a" : "§7"}${ownerName(plot)}`;
  if (w) line += `  §8|  ${ICON.sword} ${byId[w.a].glyph}§c${w.sa}§7-§c${w.sb}${byId[w.b].glyph} §f${clock(w.ends - Date.now())}`;
  else if (building) line += `  §8|  §7بناء العالم ${SITES.filter(siteReady).length}/${SITES.length}`;
  else if (!p.nat) line += "  §8|  §6اختار دولتك من الجواز";
  // on entering a place, one small line over the status says what counts there
  const hint = hints.get(player.id);
  if (hint && hint.until > Date.now()) line = `${hint.text}§r\n${line}`;
  else if (hint) hints.delete(player.id);
  player.onScreenDisplay.setActionBar(line);
}

const RANGE = 20;
const LOBBY = [0.2, 1, 0.6]; // green: you are safe on the inner side
const GREY = [0.8, 0.8, 0.8];
const rgb = (zone) => byId[ownerAt(zone) ?? ""]?.rgb ?? GREY;
const colours = new Map();
/** @param {number[]} c */
function molang(c) {
  const [r, g, b] = c;
  const k = `${r},${g},${b}`;
  let m = colours.get(k);
  if (!m) {
    m = new MolangVariableMap();
    m.setColorRGB("variable.color", { red: r, green: g, blue: b });
    colours.set(k, m);
  }
  return m;
}

/** Only sent to the player who is close, and only where the owner changes. */
export function borderGlow(player) {
  if (!SHOW_BORDERS || !meta.borders || player.dimension.id !== OVERWORLD) return;
  const { x, y, z } = player.location;
  for (const w of wallsNear(x, z, RANGE)) {
    const along = w.axis === "x" ? z : x, onLow = (w.axis === "x" ? x : z) < w.at;
    for (let k = -3; k <= 3; k++) {
      const v = Math.round(along / 4) * 4 + k * 4;
      const a = w.axis === "x" ? zoneAt(w.at - 1, v) : zoneAt(v, w.at - 1);
      const b = w.axis === "x" ? zoneAt(w.at, v) : zoneAt(v, w.at);
      const oa = ownerAt(a) ?? a.kind, ob = ownerAt(b) ?? b.kind;
      if (oa === ob) continue;
      const far = onLow ? b : a; // the wall shows the colour of the land you would enter
      const spot = w.axis === "x" ? { x: w.at, y, z: v } : { x: v, y, z: w.at };
      if (!player.dimension.isChunkLoaded(spot)) continue;
      for (const h of [0.5, 3.5])
        player.spawnParticle(`nations:border_${w.axis}`, { ...spot, y: y + h }, molang(far.kind === "void" ? [1, 0.1, 0.1] : a.kind === "hub" || b.kind === "hub" ? LOBBY : rgb(far)));
    }
  }
}

/** Outline of a rectangle, only the part near the player. */
function outline(player, q, colour) {
  const { x, y, z } = player.location, R = 28, m = molang(colour);
  const put = (axis, at, v) => {
    const spot = axis === "x" ? { x: at, y: y + 1, z: v } : { x: v, y: y + 1, z: at };
    if (Math.abs(spot.x - x) <= R && Math.abs(spot.z - z) <= R && player.dimension.isChunkLoaded(spot)) player.spawnParticle(`nations:border_${axis}`, spot, m);
  };
  for (let v = q.b + 1; v <= q.d; v += 4) for (const at of [q.a, q.c + 1]) put("x", at, v);
  for (let v = q.a + 1; v <= q.c; v += 4) for (const at of [q.b, q.d + 1]) put("z", at, v);
}
/** Private plots: seen while marking one out, or for a while after asking. */
export function plotGlow(player) {
  const nat = rec(player).nat, from = marking.get(player.id);
  if (!nat || player.dimension.id !== OVERWORLD) return;
  if (from) {
    const x = Math.floor(player.location.x), z = Math.floor(player.location.z);
    outline(player, { a: Math.min(x, from.x), b: Math.min(z, from.z), c: Math.max(x, from.x), d: Math.max(z, from.z) }, [1, 0.9, 0.2]);
  }
  if ((showing.get(player.id) ?? 0) < Date.now()) return;
  for (const p of plots[nat]) outline(player, p, p.o === player.id ? [0.2, 1, 0.4] : p.on ? [1, 0.25, 0.2] : GREY);
}

export function ranking() {
  const id = "nations_power", board = world.scoreboard;
  if (!meta.ranking) {
    // worlds from before this was a choice still have it on screen
    if (board.getObjectiveAtDisplaySlot(DisplaySlotId.Sidebar)?.objective.id === id) board.clearObjectiveAtDisplaySlot(DisplaySlotId.Sidebar);
    return;
  }
  const o = board.getObjective(id) ?? board.addObjective(id, `${ICON.crown} §6أقوى الدول`);
  for (const n of NATIONS) o.setScore(`${n.glyph} ${n.c}${n.name}`, power(n.id));
  board.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: o, sortOrder: ObjectiveSortOrder.Descending });
}
