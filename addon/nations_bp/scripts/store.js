// In-memory state, saved to world dynamic properties in small batches so
// 60 players never cause a burst of writes in one tick.
import { world, system } from "@minecraft/server";
import { NATIONS, START_MONEY } from "./config.js";

const dirty = new Set();
/** @type {Map<string, any>} */
export const players = new Map();
/** @type {Record<string, any>} */
export const nations = {};
/** sector key -> nation id @type {Record<string,string>} */
export const claims = {};
/** @type {{wars:any[], history:Record<string,number>, sites:Record<string,any>, borders:boolean, extras:number, noBoard:boolean, noPurse:boolean, noWind:boolean}} */
export const meta = { wars: [], history: {}, sites: {}, borders: true, extras: 0, noBoard: false, noPurse: false, noWind: false };
/** nation id -> private plots, see plots.js @type {Record<string, any[]>} */
export const plots = {};
/** auction listings, see auction.js @type {Map<string, any>} */
export const listings = new Map();
/** placed spawners, see spawners.js @type {Map<string, any>} */
export const gens = new Map();
export let ready = false;

const read = (key) => {
  const raw = world.getDynamicProperty(key);
  if (typeof raw !== "string") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    console.warn(`[nations] bad save data in ${key}, ignored`);
    return undefined;
  }
};
const source = (key) => {
  if (key === "claims") return claims;
  if (key === "meta") return meta;
  if (key.startsWith("z:")) return plots[key.slice(2)];
  if (key.startsWith("a:")) return listings.get(key.slice(2));
  if (key.startsWith("g:")) return gens.get(key.slice(2));
  return key[0] === "p" ? players.get(key.slice(2)) : nations[key.slice(2)];
};
const write = (key) => {
  const value = source(key);
  world.setDynamicProperty(key, value === undefined ? undefined : JSON.stringify(value));
};

export function load() {
  for (const n of NATIONS) {
    plots[n.id] = read(`z:${n.id}`) ?? [];
    nations[n.id] = {
      treasury: 0, tax: 5, president: "", allies: [], asks: [], wins: 0, losses: 0, note: "", coreAt: 0,
      ...read(`n:${n.id}`),
    };
  }
  for (const key of world.getDynamicPropertyIds())
    for (const [mark, map] of /** @type {[string, Map<string, any>][]} */ ([["p:", players], ["a:", listings], ["g:", gens]])) {
      const v = key.startsWith(mark) && read(key);
      if (v) map.set(key.slice(2), v);
    }
  Object.assign(claims, read("claims"));
  Object.assign(meta, read("meta"));
  ready = true;
  system.runInterval(() => {
    let n = 0;
    for (const key of dirty) {
      dirty.delete(key);
      write(key);
      if (++n >= 4) break;
    }
  }, 5);
}

export function flushAll() {
  for (const key of dirty) write(key);
  dirty.clear();
}

export const saveNation = (id) => dirty.add(`n:${id}`);
export const savePlayer = (id) => dirty.add(`p:${id}`);
export const savePlots = (id) => dirty.add(`z:${id}`);
export const saveListing = (id) => dirty.add(`a:${id}`);
export const saveGen = (key) => dirty.add(`g:${key}`);
export const saveClaims = () => dirty.add("claims");
export const saveMeta = () => dirty.add("meta");

/** Player record, created on first sight. nat "" = no nation; role 0 citizen, 1 minister, 2 president. */
export function rec(player) {
  let p = players.get(player.id);
  if (!p) {
    p = { name: player.name, nat: "", role: 0, money: START_MONEY, kills: 0, deaths: 0, seen: Date.now(), left: 0, fresh: 1 };
    players.set(player.id, p);
    savePlayer(player.id);
  }
  return p;
}

/* Everything a player is told on screen goes to the action bar, just above the
 * hotbar: never a title across the view. A message holds the status line back. */
const quiet = new Map();
export const isQuiet = (id) => (quiet.get(id) ?? 0) > Date.now();
export function notice(player, text, sec = 1.6) {
  quiet.set(player.id, Date.now() + sec * 1000);
  player.onScreenDisplay.setActionBar(text);
}
export const forgetNotice = (id) => quiet.delete(id);
