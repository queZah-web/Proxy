// The way to the End. Two switches of /opr, both shut unless an admin opens
// them: the portal under the lobby, and all the others in the world. While
// shut, no eye goes into a frame and whoever arrives all the same is sent back.
import { world, system } from "@minecraft/server";
import { OVERWORLD, zoneAt } from "./geo.js";
import { Plan, execute } from "./blocks.js";
import { meta, saveMeta, ready } from "./store.js";
import { isOff, onSwitch } from "./settings.js";
import { HALL, drawSeal } from "./endhall.js";
import { building } from "./sites.js";
import { arrive } from "./travel.js";
import { notice, say, no } from "./notice.js";
import { BYPASS } from "./protect.js";

export const THE_END = "minecraft:the_end";
const SHUT = "بوابة الإيند مغلقة من الإدارة.";
/** Is this place inside the hall under the lobby? */
export const inHall = (l) => Math.hypot(l.x - HALL.x, l.z - HALL.z) <= HALL.r + 3 && l.y < (meta.sites.hub?.y ?? 0) - 3;

/** May somebody be in the End who was there ("hall", "out", or unknown after joining) a second ago? */
export function mayEnter(from, to) {
  if (isOff("end") && isOff("ends")) return false;
  if (!isOff("ends") || !from) return true;
  // only the lobby's portal is open: other portals also lead to the platform, a visit to a friend does not
  return from === "hall" || Math.hypot(to.x - 100, to.z) > 12;
}

/** Nobody may stand in the portal while it turns to stone. */
function stepBack() {
  const hub = meta.sites.hub.y, T = hub + HALL.portal;
  for (const p of world.getAllPlayers()) {
    const l = p.location;
    if (p.dimension.id === OVERWORLD && Math.max(Math.abs(l.x - HALL.x - 0.5), Math.abs(l.z - HALL.z - 0.5)) < 2.4 && l.y > T - 2 && l.y < T + 2.5) p.teleport({ x: HALL.x + 0.5, y: hub + HALL.floor + 1, z: HALL.z - 10.5 });
  }
}

let busy = false;
/** Makes the portal look the way its switch says. */
export async function syncSeal() {
  if (busy) return;
  busy = true;
  try {
    while ((meta.extras ?? 0) >= 3 && !!meta.endOpen === isOff("end")) {
      if (building) { await system.waitTicks(20); continue; }
      const open = !isOff("end"), p = new Plan(0, meta.sites.hub.y, 0);
      drawSeal(p, open);
      if (!open) stepBack();
      await execute(p);
      if (!open) stepBack(); // whoever jumped in while it was closing
      meta.endOpen = open;
      saveMeta();
      for (const player of world.getAllPlayers()) {
        say(player, open ? "§dانفتحت بوابة الإيند! §7انزل من درج اللوبي" : "§dانغلقت بوابة الإيند");
        if (open) player.playSound("block.end_portal.spawn", { volume: 0.5 });
      }
    }
  } catch (e) {
    console.warn(`[nations] seal: ${e}`);
  } finally {
    busy = false;
  }
}

export function installEnder() {
  onSwitch(syncSeal);
  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    if (ev.itemStack?.typeId !== "minecraft:ender_eye" || ev.block.typeId !== "minecraft:end_portal_frame") return;
    const l = ev.block.location;
    if (ready && !isOff("ends") && !(ev.block.dimension.id === OVERWORLD && inHall(l))) return;
    ev.cancel = true;
    if (ev.isFirstEvent) system.run(() => no(ev.player, SHUT));
  });
}

/** Where each was a second ago: "hall" under the lobby, "out" elsewhere; in the End "in" and the way they came. @type {Map<string, string>} */
const last = new Map();
/** Taken out, and not yet seen back in the lobby. */
const sent = new Set();
/** Seconds left in the End after their way was shut. @type {Map<string, number>} */
const leaving = new Map();
export const forgetEnder = (id) => (last.delete(id), sent.delete(id), leaving.delete(id));
const LEAVE_SEC = 5;

/** May somebody stay who came by this way? Those whose way is not known stay while any is open. */
const mayStay = (way) => (way === "in hall" ? !isOff("end") : way === "in out" ? !isOff("ends") : !isOff("end") || !isOff("ends"));

function takeOut(player) {
  player.getComponent("minecraft:riding")?.entityRidingOn?.getComponent("minecraft:rideable")?.ejectRider(player);
  sent.add(player.id);
  player.addEffect("resistance", 200, { amplifier: 4, showParticles: false }); // whatever hit or threw them there ends there
  arrive(player, "hub");
}

/** Once a second for each player. The game does not report every way through a portal, so this looks where people are. */
export function guardEnd(player) {
  const id = player.id, dim = player.dimension.id;
  if (dim !== THE_END) {
    leaving.delete(id);
    // the game may put someone back beside the portal they came through
    if (sent.delete(id) && dim === OVERWORLD && (inHall(player.location) || zoneAt(player.location.x, player.location.z).kind !== "hub")) arrive(player, "hub");
    last.set(id, dim === OVERWORLD && inHall(player.location) ? "hall" : "out");
    return;
  }
  const from = last.get(id);
  if (player.hasTag(BYPASS)) return void (leaving.delete(id), last.set(id, from?.startsWith("in") ? from : `in ${from ?? ""}`));
  if (!from?.startsWith("in")) {
    // by a friend's side while only the lobby's portal is open: as good as through it
    if (mayEnter(from, player.location)) return void last.set(id, from === "out" && isOff("ends") ? "in hall" : `in ${from ?? ""}`);
    takeOut(player);
    return no(player, SHUT);
  }
  if (mayStay(from)) return void leaving.delete(id);
  // the way was shut behind them: a few seconds, then home. The dead come back by themselves.
  if ((player.getComponent("minecraft:health")?.currentValue ?? 1) <= 0) return;
  const left = leaving.get(id) ?? LEAVE_SEC;
  if (left > 0) {
    leaving.set(id, left - 1);
    return notice(player, `§dانغلقت بوابة الإيند §8| §7ترجع للوبي بعد §f${left}`, 1.5);
  }
  takeOut(player); // tried again every second until they are out
  say(player, "§dانغلقت بوابة الإيند §8| §aرجعت للوبي بكل أغراضك");
}
