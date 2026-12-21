// Hand sieves (wooden and iron). Use a sieve with a siftable block in hand
// to load it, then keep using it to sift. Every use also works the loaded
// sieves next to it (a 3x3 field), and a held stack fills empty neighbours.
import { EquipmentSlot, GameMode, system } from "@minecraft/server";
import { rollSift, SIFTABLE, stacksOf } from "./sift.js";

const CLICKS = { "belowzero:sieve": 6, "belowzero:iron_sieve": 4 };
const MULT = { "belowzero:sieve": 1, "belowzero:iron_sieve": 1.5 };
/** block key -> clicks done on the current load */
const progress = new Map();
const cooldown = new Map();

const keyOf = (b) => `${b.dimension.id}|${b.location.x},${b.location.y},${b.location.z}`;

function neighbours(block) {
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      try {
        const b = dx || dz ? block.offset({ x: dx, y: 0, z: dz }) : block;
        if (b && b.typeId in CLICKS) out.push(b);
      } catch {
        // unloaded edge
      }
    }
  }
  return out;
}

const contentOf = (b) => /** @type {number} */ (b.permutation.getState("belowzero:content") ?? 0);

function setLoad(b, content, level) {
  b.setPermutation(b.permutation.withState("belowzero:content", content).withState("belowzero:level", level));
}

function fill(player, block) {
  const eq = player.getComponent("minecraft:equippable");
  const held = eq?.getEquipment(EquipmentSlot.Mainhand);
  const content = held ? SIFTABLE[held.typeId] : undefined;
  if (!held || !content) return false;
  const creative = player.getGameMode() === GameMode.Creative;
  let left = held.amount;
  let used = 0;
  for (const b of neighbours(block)) {
    if (left <= 0) break;
    if (contentOf(b) !== 0) continue;
    setLoad(b, content, 3);
    progress.set(keyOf(b), 0);
    left--;
    used++;
  }
  if (!used) return false;
  if (!creative) {
    if (left <= 0) eq.setEquipment(EquipmentSlot.Mainhand, undefined);
    else {
      held.amount = left;
      eq.setEquipment(EquipmentSlot.Mainhand, held);
    }
  }
  player.playSound("dig.gravel", { pitch: 1.2, volume: 0.7 });
  return true;
}

function sift(player, block) {
  let worked = 0;
  for (const b of neighbours(block)) {
    const content = contentOf(b);
    if (!content) continue;
    worked++;
    const k = keyOf(b);
    const clicks = (progress.get(k) ?? 0) + 1;
    const need = CLICKS[b.typeId];
    const c = b.center();
    if (clicks >= need) {
      progress.delete(k);
      setLoad(b, 0, 0);
      for (const st of stacksOf(rollSift(content, MULT[b.typeId]))) {
        b.dimension.spawnItem(st, { x: c.x, y: b.location.y + 1.05, z: c.z });
      }
    } else {
      progress.set(k, clicks);
      setLoad(b, content, Math.max(1, 3 - Math.floor((clicks / need) * 3)));
    }
    try {
      b.dimension.spawnParticle("minecraft:basic_smoke_particle", { x: c.x, y: b.location.y + 0.8, z: c.z });
    } catch {
      // cosmetic
    }
  }
  if (worked) player.playSound("step.sand", { pitch: 0.8 + Math.random() * 0.4, volume: 0.6 });
  return worked > 0;
}

export function registerSieveComponent(startup) {
  startup.blockComponentRegistry.registerCustomComponent("belowzero:sieve", {
    onPlayerInteract(e) {
      const player = e.player;
      if (!player) return;
      const now = Date.now();
      if ((cooldown.get(player.id) ?? 0) > now) return;
      cooldown.set(player.id, now + 120);
      const block = e.block;
      system.run(() => {
        if (!block.isValid || !(block.typeId in CLICKS)) return;
        if (!fill(player, block)) sift(player, block);
      });
    },
    onBreak(e) {
      progress.delete(keyOf(e.block));
    },
  });
}
