// News for a player who may be offline: told at once, or on the next visit.
import { world } from "@minecraft/server";
import { players, savePlayer } from "./store.js";

export function mail(pid, text) {
  const on = world.getAllPlayers().find((p) => p.id === pid);
  if (on) {
    on.sendMessage(text);
    return on.playSound("random.levelup", { volume: 0.5 });
  }
  const p = players.get(pid);
  if (!p) return;
  p.mail = [...(p.mail ?? []), text].slice(-10);
  savePlayer(pid);
}
export function readMail(player) {
  const p = players.get(player.id);
  if (!p?.mail) return;
  for (const m of p.mail) player.sendMessage(m);
  delete p.mail;
  savePlayer(player.id);
}
