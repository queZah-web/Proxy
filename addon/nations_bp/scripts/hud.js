// The notice on entering a place, the status line of a war, and the glowing
// borders. The numbers are on the dashboards: board.js.
import { world, MolangVariableMap, DisplaySlotId } from "@minecraft/server";
import { SHOW_BORDERS, ICON } from "./config.js";
import { zoneAt, wallsNear, byId, OVERWORLD } from "./geo.js";
import { rec, meta } from "./store.js";
import { notice, isNoticed } from "./notice.js";
import { commas } from "./look.js";
import { title, warOf } from "./politics.js";
import { ownerAt } from "./protect.js";
import { plots } from "./store.js";
import { plotAt, ownerName, marking, showing } from "./plots.js";
import { status } from "./trial.js";
import { duelStatus } from "./duel.js";
import { shipStatus } from "./ships.js";
import { building, SITES, siteReady } from "./sites.js";

const lastZone = new Map();
export const forgetHud = (id) => {
  lastZone.delete(id);
  marking.delete(id);
  showing.delete(id);
};

export function zoneName(zone) {
  if (zone.tower) return `${ICON.star} ${zone.tower.c}${zone.tower.name}`;
  if (zone.key === "event") return `${ICON.star} §dساحة الفعاليات`;
  if (zone.kind === "hub") return zone.key === "court" ? `${ICON.star} §6ساحة الأبراج` : `${ICON.globe} §bاللوبي`;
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
  if (zone.kind === "capital") return "§7السبون محمي، ابن حوله";
  if (!owner) return "§7تكدر تبني وتقاتل";
  return owner === nat ? "§aأرض دولتك" : "§7البناء لمواطنيها بس";
}

export function hud(player) {
  const { x, z } = player.location, zone = zoneAt(Math.floor(x), Math.floor(z), player.dimension.id);
  const p = rec(player), owner = ownerAt(zone), plot = zone.kind === "nation" && plotAt(zone.nation.id, Math.floor(x), Math.floor(z));
  const key = `${zone.kind === "sector" ? (owner ?? "free") : zone.key}${plot ? `#${plot.a},${plot.b}` : ""}`, before = lastZone.get(player.id);
  // entering a place is told once, and never over something more important
  if (before !== key && !isNoticed(player.id)) {
    lastZone.set(player.id, key);
    if (before !== undefined && zone.kind !== "void")
      notice(player, plot && plot.o !== player.id ? `${ICON.shield} §7منطقة §f${ownerName(plot)} §8| ${plot.on ? "§cمحمية" : "§aمفتوحة"}` : `${zoneName(zone)} §8| ${hintFor(zone, owner, p.nat)}`, 3);
  }
  // the status line is only there while there is something to follow
  const w = p.nat && warOf(p.nat), line = [];
  const trial = status(player.id) || duelStatus(player.id) || shipStatus(player.id);
  if (trial) line.push(trial);
  else if (p.noRight || meta.noRight) line.push(`§a$${commas(p.money)}`); // else it is on the dashboard
  if (w && !trial) line.push(`${ICON.sword} ${byId[w.a].glyph}§c${w.sa}§7-§c${w.sb}${byId[w.b].glyph} §f${clock(w.ends - Date.now())}`);
  else if (building && !trial) line.push(`§7بناء العالم ${SITES.filter(siteReady).length}/${SITES.length}`);
  if (line.length) player.onScreenDisplay.setActionBar(line.join("  §8|  "));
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

/** The old scoreboard at the side is replaced by the dashboards (board.js). */
export function dropOldRanking() {
  if (world.scoreboard.getObjectiveAtDisplaySlot(DisplaySlotId.Sidebar)?.objective.id === "nations_power") world.scoreboard.clearObjectiveAtDisplaySlot(DisplaySlotId.Sidebar);
}
