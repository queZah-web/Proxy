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
import { say, no } from "./notice.js";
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
      await execute(p);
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

/** Where each was a second ago: under the lobby, elsewhere, or rightly in the End. @type {Map<string, string>} */
const last = new Map();
/** Refused, and not yet seen back in the lobby. */
const sent = new Set();
export const forgetEnder = (id) => (last.delete(id), sent.delete(id));

/** Once a second for each player. The game does not report every way through a portal, so this looks where people are. */
export function guardEnd(player) {
  const id = player.id, dim = player.dimension.id;
  if (dim !== THE_END) {
    // the game may put someone back beside the portal they came through
    if (sent.delete(id) && dim === OVERWORLD && zoneAt(player.location.x, player.location.z).kind !== "hub") arrive(player, "hub");
    last.set(id, dim === OVERWORLD && inHall(player.location) ? "hall" : "out");
    return;
  }
  const from = last.get(id);
  if (from === "end") return;
  if (player.hasTag(BYPASS) || mayEnter(from, player.location)) return void last.set(id, "end");
  sent.add(id);
  arrive(player, "hub");
  no(player, SHUT);
}
