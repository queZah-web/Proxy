// Teleports with a short wait, cancelled by moving or fighting.
import { world, system } from "@minecraft/server";
import { TELEPORT_SEC } from "./config.js";
import { OVERWORLD } from "./geo.js";
import { inCombat } from "./protect.js";
import { notice } from "./store.js";
import { siteSpawn } from "./sites.js";

const waiting = new Set();

export function arrive(player, site) {
  const to = siteSpawn(site);
  if (!to) return false;
  // spread arrivals over a few blocks, so a full server does not stack up
  const wide = site === "hub" ? 3 : 2;
  const off = () => Math.floor(Math.random() * (wide * 2 + 1)) - wide;
  player.teleport({ x: to.x + off(), y: to.y, z: to.z + off() }, { dimension: world.getDimension(OVERWORLD), rotation: { x: 0, y: to.yaw } });
  return true;
}

export function travel(player, site) {
  if (!siteSpawn(site)) return player.sendMessage("§eالمكان بعده قيد البناء، حاول بعد شوية.");
  const c = inCombat(player.id);
  if (c) return player.sendMessage(`§cانت بقتال! انتظر ${c} ثانية.`);
  if (waiting.has(player.id)) return;
  waiting.add(player.id);
  const from = player.location;
  let left = TELEPORT_SEC;
  const run = system.runInterval(() => {
    const stop = (msg) => {
      system.clearRun(run);
      waiting.delete(player.id);
      if (msg) player.sendMessage(msg);
    };
    if (!player.isValid) {
      system.clearRun(run);
      waiting.delete(player.id);
      return;
    }
    const l = player.location;
    if (Math.hypot(l.x - from.x, l.y - from.y, l.z - from.z) > 1.5) return stop("§cتحركت، انلغى الانتقال.");
    if (inCombat(player.id)) return stop("§cدخلت بقتال، انلغى الانتقال.");
    if (left > 0) {
      notice(player, `§bالانتقال بعد §f${left--}§b... لا تتحرك`);
      return;
    }
    stop("");
    arrive(player, site);
    player.playSound("mob.endermen.portal");
  }, 20);
}
