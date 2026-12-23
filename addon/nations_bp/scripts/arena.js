// The two arenas. "soft": a would-be death is stopped before it happens, so
// nothing is ever dropped. "hard": normal deaths, and no running away.
import { world, system } from "@minecraft/server";
import { ARENAS, ICON } from "./config.js";
import { zoneAt } from "./geo.js";
import { meta } from "./store.js";

export const arenaAt = (e) => {
  const { x, y, z } = e.location, zone = zoneAt(Math.floor(x), Math.floor(z), e.dimension.id);
  // the seats and the sky above the walls are not the arena
  return zone.kind === "arena" && y < (meta.sites.hub?.y ?? 0) + 12 ? zone.arena : undefined;
};

const near = (a, msg) => {
  for (const p of world.getAllPlayers()) if (Math.hypot(p.location.x - a.x, p.location.z - a.z) < 45) p.sendMessage(msg);
};

/** Outside the south gate of the arena. */
export const exitOf = (a) => ({ x: a.x + 0.5, y: meta.sites.hub.y + 1, z: a.z + 36.5 });

/** Losing in the soft arena: healed and set down at the gate, bag untouched. */
function knockOut(loser, a, killer) {
  if (!loser.isValid) return;
  const hp = loser.getComponent("minecraft:health");
  hp?.resetToMaxValue();
  loser.extinguishFire(false);
  loser.teleport(exitOf(a), { rotation: { x: 0, y: 180 } });
  loser.playSound("random.totem", { volume: 0.5 });
  loser.onScreenDisplay.setTitle("§eخسرت الجولة", { fadeInDuration: 0, stayDuration: 40, fadeOutDuration: 10, subtitle: "§aأغراضك كلها وياك" });
  if (killer?.isValid) {
    killer.getComponent("minecraft:health")?.resetToMaxValue();
    near(a, `${ICON.sword} §a${killer.name} §7غلب §f${loser.name}`);
  }
}

const down = new Set();
/** Before-event: true when this hit would kill somebody in the soft arena. */
export function softSave(ev) {
  const p = ev.hurtEntity;
  if (p.typeId !== "minecraft:player") return false;
  if (down.has(p.id)) return true;
  const a = arenaAt(p);
  if (!a?.soft) return false;
  // measured on a real server: inside this event the health already has the
  // damage taken off (below zero for a deadly hit), and cancelling restores it
  const left = p.getComponent("minecraft:health")?.currentValue ?? 20;
  if (left >= 0.5) return false;
  down.add(p.id);
  const by = ev.damageSource.damagingEntity;
  const killer = by?.typeId === "minecraft:player" && by.id !== p.id ? by : undefined;
  system.run(() => {
    try {
      knockOut(p, a, killer);
    } finally {
      system.runTimeout(() => down.delete(p.id), 10);
    }
  });
  return true;
}

/** Called once a second per player: nobody leaves the hard arena mid-fight. */
const inside = new Map();
export function holdFighters(player, fighting) {
  const a = arenaAt(player), last = inside.get(player.id);
  if (a && !a.soft) {
    inside.set(player.id, { ...player.location });
    return;
  }
  if (!last) return;
  if (fighting && zoneAt(Math.floor(player.location.x), Math.floor(player.location.z), player.dimension.id).kind === "hub") {
    player.teleport(last);
    player.onScreenDisplay.setTitle("§cما تكدر تهرب!", { fadeInDuration: 0, stayDuration: 25, fadeOutDuration: 5, subtitle: "§7كمّل القتال أو انتظر 15 ثانية بدون ضرب" });
  } else inside.delete(player.id);
}
export function forgetArena(id) {
  inside.delete(id);
  down.delete(id);
}

export function hardKill(dead, killer) {
  const a = ARENAS.find((v) => !v.soft);
  near(a, `${ICON.crown} §c${killer} §7قضى على §f${dead}`);
}
