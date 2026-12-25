// Health comes back as in Java Edition, by the food: with a full bar and saturation
// left, up to a heart each second, paid with the saturation; with nine drumsticks or
// more, half a heart every four seconds; with less, none. The game itself knows
// saturation and exhaustion the same way as Java (measured: every 4 of exhaustion take
// one of saturation, or one of food once that is gone), so only the healing is done here
// and Bedrock's own, which has no quick one, is off (game rule naturalRegeneration).
//
// Only whoever is hurt has a timer, and it ends as soon as they are well.
// The saturation is drawn as a golden outline round the drumsticks (board.js, ui.py).
import { world, system, Difficulty } from "@minecraft/server";
import { isOff, onSwitch } from "./settings.js";
import { draw } from "./board.js";

/** Ticks between two looks at somebody hurt; Java's quick healing has the same step. */
const BEAT = 10, SLOW = 80, HUNGRY = 40;
/** player id -> Java's food timer @type {Map<string, {n: number}>} */
const hurt = new Map();
const part = (player, name) => player.getComponent(`minecraft:${name}`);
const live = (player) => player.isValid && !isOff("regen");

/** One look: Java's FoodData.tick, ten of its ticks at a time. Returns the ticks until the next, 0 when well (or dead). */
function step(player, s) {
  const hp = part(player, "health"), now = hp?.currentValue ?? 0;
  if (now <= 0 || now >= hp.effectiveMax) return 0;
  const heal = (n) => hp.setCurrentValue(Math.min(hp.effectiveMax, now + n));
  const food = part(player, "player.hunger").currentValue;
  s.n += BEAT;
  if (world.getDifficulty() === Difficulty.Peaceful) {
    if (s.n >= 20) (s.n = 0), heal(1);
    return BEAT;
  }
  if (food < 18) return (s.n = 0), HUNGRY;
  const tired = part(player, "player.exhaustion"), tire = (n) => tired.setCurrentValue(Math.min(tired.effectiveMax, tired.currentValue + n));
  const full = food >= 20 ? Math.min(6, part(player, "player.saturation").currentValue) : 0;
  if (full > 0) {
    s.n = 0;
    heal(full / 6);
    tire(full);
    system.runTimeout(() => player.isValid && draw(player), 2); // the outline goes down at once
  } else if (s.n >= SLOW) {
    s.n = 0;
    heal(1);
    tire(6);
  }
  return BEAT;
}
/** Somebody lost health, or came in hurt. */
function tend(player) {
  const id = player.id;
  if (hurt.has(id) || !live(player)) return;
  const s = { n: 0 };
  hurt.set(id, s);
  const turn = () => {
    if (hurt.get(id) !== s) return;
    const wait = live(player) ? step(player, s) : 0;
    if (wait) system.runTimeout(turn, wait);
    else hurt.delete(id);
  };
  system.runTimeout(turn, BEAT);
}
export const forgetVital = (id) => hurt.delete(id);
export const hurting = () => hurt.size;

export function installVital() {
  const rule = () => {
    const own = isOff("regen");
    if (world.gameRules.naturalRegeneration !== own) world.gameRules.naturalRegeneration = own;
    if (!own) for (const p of world.getAllPlayers()) tend(p); // ends by itself for the healthy
  };
  system.run(rule);
  onSwitch(rule);
  world.afterEvents.entityHealthChanged.subscribe(({ entity, oldValue, newValue }) => {
    if (newValue < oldValue) tend(/** @type {any} */ (entity));
  }, { entityTypes: ["minecraft:player"] });
  world.afterEvents.playerSpawn.subscribe(({ player }) => tend(player));
  world.afterEvents.itemCompleteUse.subscribe(({ source }) => void system.runTimeout(() => source.isValid && draw(source), 2)); // eaten
}
