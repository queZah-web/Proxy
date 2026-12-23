// What players see all the time: action bar, zone titles, glowing borders
// and the ranking on the side of the screen.
import { world, MolangVariableMap, DisplaySlotId, ObjectiveSortOrder } from "@minecraft/server";
import { NATIONS, SHOW_BORDERS, ICON } from "./config.js";
import { zoneAt, wallsNear, byId, OVERWORLD } from "./geo.js";
import { rec, meta, isQuiet } from "./store.js";
import { title, warOf, power } from "./politics.js";
import { ownerAt } from "./protect.js";
import { building, SITES, siteReady } from "./sites.js";

const lastZone = new Map();
export const forgetHud = (id) => lastZone.delete(id);

export function zoneName(zone) {
  if (zone.kind === "hub") return `${ICON.globe} ${zone.lobby ? "§bاللوبي" : "§bالمنطقة المحايدة"}`;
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

export function hud(player) {
  const { x, z } = player.location, zone = zoneAt(Math.floor(x), Math.floor(z), player.dimension.id);
  const p = rec(player), owner = ownerAt(zone), key = `${zone.kind === "sector" ? (owner ?? "free") : zone.lobby ? "lobby" : zone.key}`;
  const before = lastZone.get(player.id);
  if (before !== key) {
    lastZone.set(player.id, key);
    if (before !== undefined && zone.kind !== "void") {
      const sub = zone.kind === "arena" ? (zone.arena.soft ? "§aكيب انفنتوري: ما تخسر أغراضك" : "§cبدون كيب: تموت = تطيح أغراضك") : zone.kind === "hub" ? "§7منطقة أمان" : zone.kind === "capital" ? "§7منطقة محمية" : owner ? (owner === p.nat ? "§aأرضك" : "§7حدود دولة ثانية") : "§7تكدر تبني وتقاتل";
      player.onScreenDisplay.setTitle(zoneName(zone), { fadeInDuration: 5, stayDuration: 30, fadeOutDuration: 10, subtitle: sub });
    }
  }
  if (isQuiet(player.id)) return;
  const w = p.nat && warOf(p.nat);
  let line = `${zoneName(zone)}§r  §8|  ${ICON.coin} §e${p.money}`;
  if (w) line += `  §8|  ${ICON.sword} ${byId[w.a].glyph}§c${w.sa}§7-§c${w.sb}${byId[w.b].glyph} §f${clock(w.ends - Date.now())}`;
  else if (building) line += `  §8|  §7بناء العالم ${SITES.filter(siteReady).length}/${SITES.length}`;
  else if (!p.nat) line += "  §8|  §6اختار دولتك من الجواز";
  player.onScreenDisplay.setActionBar(line);
}

const RANGE = 20;
const GREY = [0.8, 0.8, 0.8];
const rgb = (zone) => byId[ownerAt(zone) ?? ""]?.rgb ?? (zone.kind === "hub" ? [0.3, 0.9, 1] : GREY);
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
        player.spawnParticle(`nations:border_${w.axis}`, { ...spot, y: y + h }, molang(far.kind === "void" ? [1, 0.1, 0.1] : rgb(far)));
    }
  }
}

export function ranking() {
  const id = "nations_power";
  const o = world.scoreboard.getObjective(id) ?? world.scoreboard.addObjective(id, `${ICON.crown} §6§lأقوى الدول`);
  for (const n of NATIONS) o.setScore(`${n.glyph} ${n.c}${n.name}`, power(n.id));
  world.scoreboard.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, { objective: o, sortOrder: ObjectiveSortOrder.Descending });
}

