// The mod's own looks for forms. The resource pack (ui/server_form.json) draws a
// form by the mark its title starts with; without the pack it is a plain form.
import { ActionFormData } from "@minecraft/server-ui";

export const LIST = "nl~", PASS = "np~";
/** Texts are written for light buttons; these buttons are dark. */
const BRIGHT = { 0: "f", 1: "f", 2: "a", 4: "c", 8: "7" };
export const bright = (/** @type {string} */ t) => t.replace(/§([01248])/g, (_, c) => `§${BRIGHT[c]}`);

/** A list menu in the mod's look: same calls as ActionFormData. */
export class List extends ActionFormData {
  title(/** @type {any} */ t) { return super.title(LIST + t); }
  button(/** @type {any} */ t, /** @type {string | undefined} */ icon) { return super.button(bright(t), icon); }
}

/** Numbers and nations travel in columns of a fixed width, ASCII only. */
export const pad = (v, n) => String(v).slice(0, n).padEnd(n);
/** Exact with commas while it fits, then 12.34M. */
export function exact(n) {
  if (n < 1e7) return String(n).replace(/\B(?=(\d{3})+$)/g, ",");
  return short(n);
}
export function short(n) {
  for (const [k, s] of /** @type {[number, string][]} */ ([[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]]))
    if (n >= k) return `${(Math.floor((n / k) * 100) / 100).toFixed(n >= k * 100 ? 0 : n >= k * 10 ? 1 : 2)}${s}`;
  return String(n);
}
