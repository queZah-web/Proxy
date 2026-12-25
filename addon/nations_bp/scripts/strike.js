// Striking as in Java Edition: after a blow the arm needs a moment (SWING_MS, a second)
// to gather its full strength. A blow before that does less, by Java's own rule:
// 20% + 80% x (share of the time gone by)². Swinging at the air or taking another
// thing in hand starts it anew. Java's small sword under the crosshair fills up meanwhile,
// and once it is full a green cross stands there while somebody is within reach.
//
// Nothing runs for those who do not fight: a blow brings its own timer, which ends with the fight.
// Measured on a real server: the hurt event comes first, the swing right after it in
// the same tick; the damage already counts armour, enchantments and critical hits; and
// the health in that event has the damage taken off as it was before anybody changed it.
import { world, system } from "@minecraft/server";
import { SWING_MS } from "./config.js";
import { isOff } from "./settings.js";
import { isAboard } from "./ships.js";

const MELEE = new Set(["entityAttack", "maceSmash"]);
/** A click lands a tick or two early or late over the network. */
const SLACK = 2;
/** The sword's pictures (ui.py): so many tenths of it, and the full one with the cross. */
const FILL = "abcdefghij", STRIKE = "p";
/** So long after the last blow it still counts as a fight. */
const FIGHT = 200, REACH = 3;
const span = () => Math.max(1, SWING_MS / 50);

/** player id -> the tick of the last blow @type {Map<string, number>} */
const last = new Map();
/** player id -> the picture shown now, and whose turn it is to change it @type {Map<string, {f: string}>} */
const shown = new Map();
export const chargeOf = (id) => shown.get(id)?.f ?? "-";
let paint = (/** @type {any} */ _player) => {};
/** board.js gives the function that sends the title. */
export const onCharge = (fn) => (paint = fn);

/** 0..1: how much of the arm's strength is back. */
export const ready01 = (id) => Math.min(1, (system.currentTick - (last.get(id) ?? -1e6) + SLACK) / span());

/** Somebody alive in front of the eye, near enough to be struck? */
const facing = (player) => player.getEntitiesFromViewDirection({ maxDistance: REACH }).some(({ entity: e }) => e.typeId === "minecraft:player" || e.matches({ families: ["mob"] }));

function show(player) {
  const s = { f: FILL[0] }, id = player.id, from = system.currentTick;
  shown.set(id, s);
  paint(player);
  const turn = () => {
    if (shown.get(id) !== s) return; // a newer blow took over
    const gone = system.currentTick - from, full = gone >= span();
    if (!player.isValid || gone > FIGHT || isOff("strike")) shown.delete(id);
    else {
      const f = full ? (facing(player) ? STRIKE : "-") : FILL[Math.floor((gone / span()) * FILL.length)];
      system.runTimeout(turn, full ? 4 : 2);
      if (f === s.f) return;
      s.f = f;
    }
    if (player.isValid) paint(player);
  };
  system.runTimeout(turn, 2);
}
function spend(player) {
  if (last.get(player.id) === system.currentTick) return;
  last.set(player.id, system.currentTick);
  system.run(() => player.isValid && show(player));
}

let cut = 0, melee = false;
/** What this hurt event's damage was lowered by: the health read inside the event does not know of it yet. */
export const spared = () => cut;
/** Blows at tower monsters weigh more, as there are fewer of them now: the towers stay as hard as they were. */
export const weight = () => (melee ? Math.max(1, Math.min(2, SWING_MS / 500)) : 1);

/** First of all in the hurt event, for every one of them. */
export function strike(ev) {
  cut = 0;
  const a = ev.damageSource.damagingEntity;
  melee = a?.typeId === "minecraft:player" && MELEE.has(ev.damageSource.cause) && !isOff("strike");
  if (!melee) return;
  const now = blows.get(a.id), t = now?.at === system.currentTick ? now.t : ready01(a.id), was = ev.damage;
  blows.set(a.id, { at: system.currentTick, t }); // one blow may hurt several
  if (t < 1) cut = was - (ev.damage = was * (0.2 + 0.8 * t * t));
  spend(a);
}
/** @type {Map<string, {at: number, t: number}>} */
const blows = new Map();

export function forgetStrike(id) {
  last.delete(id);
  blows.delete(id);
  shown.delete(id);
}
export function installStrike() {
  world.afterEvents.playerSwingStart.subscribe(({ player, swingSource }) => {
    if (swingSource === "Attack" && !isOff("strike") && !isAboard(player.id)) spend(player);
  });
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player }) => {
    // only within a fight: who builds or trades does not need the sword
    if (!isOff("strike") && !isAboard(player.id) && system.currentTick - (last.get(player.id) ?? -1e6) < FIGHT) spend(player);
  });
}
