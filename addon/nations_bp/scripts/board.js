// The dashboard, in the manner of the owner's SMP add-on: a dark panel at the
// middle of the right side with the player's own numbers. The wealth of the nations
// stands in the lobby and in their spawns (holo.js). The client draws them (ui/hud_screen.json); the server sends two short
// texts, and only when something in them has changed.
//
// They travel as a title, which the resource pack keeps off the middle of the
// screen: it hides every title that starts with "nd~".
//   title:    nd~ <right panel: a..d by width, e..h the same beside the touch buttons, 0 off>
//             <a..i: how far the notification has faded, - none> <the chief's bar, 5> <a..j, p: the strength of the arm, - none> <a..t: the saturation, 1 to 20, - none> <the notification>
//   subtitle: the values of the right panel, a line each, shown as they are.
// JSON UI reads a cut piece like "4,123,456" as the number 4, so money is either
// not cut at all (subtitle) or cut with a colour code already in front (ui.py).
// Only the last part of the title can hold Arabic: cutting counts bytes.
import { barOf, onBar, forgetBar } from "./bossbar.js";
import { world } from "@minecraft/server";
import { NATIONS } from "./config.js";
import { byId } from "./geo.js";
import { nations, players, rec, meta, savePlayer } from "./store.js";
import { pad, exact, commas } from "./look.js";
import { chargeOf, onCharge, forgetStrike } from "./strike.js";
import { noteOf, onNotice } from "./notice.js";
import { isOff } from "./settings.js";

/** a..h in the order of NATIONS, "-" without a nation: the passport has a picture for each. */
const CODE = Object.fromEntries(NATIONS.map((n, i) => [n.id, "abcdefgh"[i]]));
export const codeOf = (nat) => CODE[nat] ?? "-";

/** What a nation owns: its treasury and the money of its people. */
export const wealth = new Map(NATIONS.map((n) => [n.id, 0]));
/** @type {string[]} richest first */
export let order = NATIONS.map((n) => n.id);
let people = 0;

/** Once every few seconds, one time for everybody. */
export function count() {
  for (const n of NATIONS) wealth.set(n.id, nations[n.id].treasury);
  for (const p of players.values()) if (p.nat && wealth.has(p.nat)) wealth.set(p.nat, (wealth.get(p.nat) ?? 0) + p.money);
  order = NATIONS.map((n) => n.id).sort((a, b) => (wealth.get(b) ?? 0) - (wealth.get(a) ?? 0));
  people = world.getAllPlayers().length;
}
export const rankOf = (nat) => (nat ? `${order.indexOf(nat) + 1}/${NATIONS.length}` : "-");

/** The columns of the passport. */
export const columns = (p) =>
  codeOf(p.nat) + p.role + pad(`$${exact(p.money)}`, 14) + pad(`$${exact(nations[p.nat].treasury)}`, 14) + pad(rankOf(p.nat), 5) + pad(`${p.kills}/${p.deaths}`, 10);

const RANK = ["§aمواطن", "§bوزير", "§6الرئيس"];
const played = (min) => (min >= 1440 ? `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h` : min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);
/** The lines of the right panel; their names stand in ui.py in the same order. */
function values(p) {
  const n = byId[p.nat];
  return [
    `§8» §f${p.name}`,
    n ? `${n.glyph} ${n.c}${n.name}` : "§6اختار دولتك",
    n ? RANK[p.role] : "§7-",
    `§a$${commas(p.money)}`,
    n ? `§6$${commas(nations[p.nat].treasury)}` : "§7-",
    `§c${p.kills}`,
    `§c${p.deaths}`,
    `§c${(p.kills / Math.max(1, p.deaths)).toFixed(2)}`,
    `§b${played(Math.floor((p.time ?? 0) / 60))}`,
    `§b${people}`,
  ];
}
/** The panel is as wide as its money needs: a..d in ui.py. */
const widthOf = (p) => (p.aside ? "efgh" : "abcd")[Math.min(3, Math.max(0, Math.ceil((Math.max(commas(p.money).length, p.nat ? commas(nations[p.nat].treasury).length : 0) - 7) / 3)))];

/** How far the golden outline round the food goes (vital.js). */
const fed = (player, p) => (p.noSat || isOff("regen") ? "-" : ("-abcdefghijklmnopqrst"[Math.max(0, Math.min(20, Math.ceil(player.getComponent("minecraft:player.saturation")?.currentValue ?? 0)))]));

/** @type {Map<string, {text: string, at: number}>} */
const sent = new Map();
export const forgetBoard = (id) => {
  sent.delete(id);
  forgetBar(id);
  forgetStrike(id);
};
const AGAIN = 40000;

export function board(player) {
  const p = rec(player);
  p.time = (p.time ?? 0) + 1; // called once a second
  if (p.time % 300 === 0) savePlayer(player.id);
  draw(player, p);
}
export function draw(player, p = rec(player)) {
  const note = noteOf(player.id), off = p.noRight || meta.noRight;
  const title = `nd~${off ? "0" : widthOf(p)}${note.step}${barOf(player.id)}${chargeOf(player.id)}${fed(player, p)}§r${note.text}`;
  const subtitle = off ? " " : values(p).join("\n");
  const text = title + subtitle, last = sent.get(player.id), now = Date.now();
  if (last && last.text === text && now - last.at < AGAIN) return;
  sent.set(player.id, { text, at: now });
  // stays longer than the pause until the next one, so it never blinks
  player.onScreenDisplay.setTitle(title, { subtitle, fadeInDuration: 0, stayDuration: 1200, fadeOutDuration: 0 });
}

onNotice((player) => draw(player));
onBar((player) => draw(player));
onCharge((player) => draw(player));
