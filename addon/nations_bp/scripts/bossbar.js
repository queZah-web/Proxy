// The bar of a tower's chief at the top of the screen. It travels in the title of
// the dashboard (board.js), five letters: whose bar (a..t), how much of it is lost
// (fifty steps), and the percent. The pictures are the resource pack's (tools/bars.py).
export const NO_BAR = "--   ";
const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", PARTS = 50;
/** @type {Map<string, string>} */
const bars = new Map();
export const barOf = (id) => bars.get(id) ?? NO_BAR;
let paint = (/** @type {any} */ _player) => {};
/** board.js gives the function that sends the title. */
export const onBar = (fn) => (paint = fn);
/** @param {any} player @param {string} [letter] none: away with it @param {number} [part] 0..1 of the health */
export function showBar(player, letter, part = 1) {
  const left = Math.min(1, Math.max(0, part)), text = letter ? letter + LETTERS[Math.min(PARTS - 1, Math.floor((1 - left) * PARTS))] + String(Math.max(1, Math.round(left * 100))).padStart(3) : NO_BAR;
  if (barOf(player.id) === text) return;
  letter ? bars.set(player.id, text) : bars.delete(player.id);
  if (player.isValid) paint(player);
}
export const forgetBar = (id) => bars.delete(id);
