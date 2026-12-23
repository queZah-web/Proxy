// The two dashboards. The client draws them (ui/hud_screen.json): right, the
// player's own numbers; left, the nations by wealth. The server only sends one
// short line, and only when a number in it has changed.
//
// The line travels as a title, which the resource pack keeps off the middle of
// the screen: it hides every title that starts with "nd~".
import { world } from "@minecraft/server";
import { NATIONS } from "./config.js";
import { nations, players, rec, meta } from "./store.js";
import { pad, exact, short } from "./look.js";

/** a..h in the order of NATIONS, "-" without a nation: the pack has a picture for each. */
const CODE = Object.fromEntries(NATIONS.map((n, i) => [n.id, "abcdefgh"[i]]));
export const codeOf = (nat) => CODE[nat] ?? "-";

/** What a nation owns: its treasury and the money of its people. */
export const wealth = new Map(NATIONS.map((n) => [n.id, 0]));
/** @type {string[]} richest first */
export let order = NATIONS.map((n) => n.id);
let left = "", people = 0;

/** Once every few seconds, one time for everybody. */
export function count() {
  for (const n of NATIONS) wealth.set(n.id, nations[n.id].treasury);
  for (const p of players.values()) if (p.nat && wealth.has(p.nat)) wealth.set(p.nat, (wealth.get(p.nat) ?? 0) + p.money);
  order = NATIONS.map((n) => n.id).sort((a, b) => (wealth.get(b) ?? 0) - (wealth.get(a) ?? 0));
  left = `ns~1${order.map((id) => codeOf(id) + pad(short(wealth.get(id) ?? 0), 7)).join("")}`;
  people = world.getAllPlayers().length;
}
export const rankOf = (nat) => (nat ? `${order.indexOf(nat) + 1}/${NATIONS.length}` : "-");

/** The columns the dashboard and the passport share. */
export const columns = (p) =>
  codeOf(p.nat) + (p.nat ? p.role : "-") + pad(exact(p.money), 10) + pad(p.nat ? exact(nations[p.nat].treasury) : "-", 10) +
  pad(rankOf(p.nat), 5) + pad(`${p.kills}/${p.deaths}`, 10);

/** @type {Map<string, {text: string, at: number}>} */
const sent = new Map();
export const forgetBoard = (id) => sent.delete(id);
const AGAIN = 40000;

export function board(player) {
  const p = rec(player);
  const right = p.noRight ? "nd~0" : `nd~1${columns(p)}${pad(people, 7)}${p.name}`;
  const side = p.noLeft || meta.noBoard ? "ns~0" : left;
  const text = right + side, last = sent.get(player.id), now = Date.now();
  if (last && last.text === text && now - last.at < AGAIN) return;
  sent.set(player.id, { text, at: now });
  // stays longer than the pause until the next one, so it never blinks
  player.onScreenDisplay.setTitle(right, { subtitle: side, fadeInDuration: 0, stayDuration: 1200, fadeOutDuration: 0 });
}
