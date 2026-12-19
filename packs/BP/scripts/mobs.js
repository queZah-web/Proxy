// Mutated creatures: their attacks do more than damage.
import { world } from "@minecraft/server";
import { clamp, getState } from "./state.js";

const ON_HIT = {
  "belowzero:ghoul": { rad: 12, effects: [["hunger", 8, 0]], message: "§2The ghoul's touch burns with radiation." },
  "belowzero:crawler": { rad: 4, effects: [["poison", 4, 0], ["slowness", 3, 0]] },
};

export function initMobs() {
  world.afterEvents.entityHurt.subscribe((e) => {
    const victim = /** @type {import("@minecraft/server").Player} */ (e.hurtEntity);
    if (victim.typeId !== "minecraft:player") return;
    const attacker = e.damageSource.damagingEntity;
    const fx = attacker && ON_HIT[attacker.typeId];
    if (!fx) return;
    const s = getState(victim);
    s.rad = clamp(s.rad + fx.rad, 0, 1000);
    for (const [id, sec, amp] of fx.effects) {
      try {
        victim.addEffect(id, sec * 20, { amplifier: amp });
      } catch {
        // ignore
      }
    }
    if (fx.message && Math.random() < 0.25) victim.onScreenDisplay.setActionBar(fx.message);
  });
}
