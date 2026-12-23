// Notifications, in the manner of the owner's SMP add-on: one coloured line just
// above the hearts, gone again after a moment with a soft fade. Money earned or
// spent within that moment adds up in the same line.
//
// The line travels at the end of the dashboards' title (board.js), because that is
// what the resource pack can place and fade (ui/hud_screen.json, nations_note).
// No clock runs for it: every line brings its own few timers and takes them along.
import { system } from "@minecraft/server";

/** Fading frames, two ticks each; the first letter means fully visible. */
export const STEPS = "abcdefghi";
/** @type {Map<string, {text: string, step: number, sum: number}>} */
const notes = new Map();
let paint = (/** @type {any} */ _player) => {};
/** board.js gives the function that sends the title. */
export const onNotice = (fn) => (paint = fn);
/** What the title carries: a letter for the fade, and the text. */
export const noteOf = (id) => {
  const n = notes.get(id);
  return n ? { step: STEPS[n.step], text: n.text } : { step: "-", text: "" };
};
export const isNoticed = (id) => notes.has(id);
export const forgetNotice = (id) => notes.delete(id);

/** @param {any} player @param {string} text @param {number} [sec] how long before it fades */
export function notice(player, text, sec = 2.5, sum = 0) {
  const n = { text: text.replace(/\n/g, " "), step: 0, sum };
  notes.set(player.id, n);
  paint(player);
  const fade = () => {
    if (notes.get(player.id) !== n) return; // a newer line took its place
    if (!player.isValid || ++n.step >= STEPS.length) notes.delete(player.id);
    else system.runTimeout(fade, 2);
    if (player.isValid) paint(player);
  };
  system.runTimeout(fade, Math.round(sec * 20));
}

export function say(player, text, good = true) {
  notice(player, text.startsWith("§a") ? `§a✔ ${text.slice(2)}` : text);
  player.playSound(good ? "random.orb" : "note.bass", { volume: 0.6 });
}
export const no = (player, text) => say(player, `§c✘ ${text}`, false);

const commas = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, ",");
/** "+$1,234" for money earned, "-$300" for money spent, and what it was for. */
export function cash(player, amount, what) {
  const last = notes.get(player.id), sum = amount + (last && last.sum * amount > 0 ? last.sum : 0);
  notice(player, `${sum > 0 ? "§a+" : "§c-"}$${commas(Math.abs(sum))} §7${what}`, 2.5, sum);
  player.playSound("random.orb", { volume: 0.6 });
}
/** For texts that come with their own colour: red ones are refusals. */
export const tell = (player, text) => (text.startsWith("§c") ? no(player, text.slice(2)) : notice(player, text));
