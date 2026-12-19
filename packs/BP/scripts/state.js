// Player survival state, persisted as dynamic properties so it survives
// logouts and world reloads.
import { NUTRITION, STATS } from "./config.js";

const KEY = "bz:state";

const DEFAULTS = () => ({
  o2: STATS.o2.start,
  rad: STATS.rad.start,
  thirst: STATS.thirst.start,
  temp: STATS.temp.start,
  protein: NUTRITION.start,
  carbs: NUTRITION.start,
  vitamins: NUTRITION.start,
});

/** In-memory cache; flushed to the player every few seconds. */
const cache = new Map();

export function getState(player) {
  let s = cache.get(player.id);
  if (s) return s;
  const raw = player.getDynamicProperty(KEY);
  s = DEFAULTS();
  if (typeof raw === "string") {
    try {
      Object.assign(s, JSON.parse(raw));
    } catch {
      // corrupted value: keep defaults
    }
  }
  cache.set(player.id, s);
  return s;
}

export function saveState(player) {
  const s = cache.get(player.id);
  if (s) player.setDynamicProperty(KEY, JSON.stringify(s));
}

export function resetState(player, keepRadFraction = 0) {
  const old = getState(player);
  const s = DEFAULTS();
  s.rad = Math.floor(old.rad * keepRadFraction);
  cache.set(player.id, s);
  saveState(player);
  return s;
}

export function forget(playerId) {
  cache.delete(playerId);
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Small helpers for per-player flags that are not part of the stats.
export function getFlag(player, key, fallback = undefined) {
  const v = player.getDynamicProperty(`bz:${key}`);
  return v === undefined ? fallback : v;
}

export function setFlag(player, key, value) {
  player.setDynamicProperty(`bz:${key}`, value);
}
