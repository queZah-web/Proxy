// Hammers crush rock one step down the chain: stone -> gravel -> sand -> dust.
// The crushed block drops instead of the normal drop; the hammer wears down.
import { EquipmentSlot, GameMode, ItemStack, system, world } from "@minecraft/server";
import { CRUSH } from "./sift.js";

const HAMMERS = new Set(["belowzero:stone_hammer", "belowzero:iron_hammer", "belowzero:diamond_hammer"]);

/** Damage the held tool by one point, honouring Unbreaking. */
export function wearHeld(player, amount = 1) {
  if (player.getGameMode() === GameMode.Creative) return;
  const eq = player.getComponent("minecraft:equippable");
  const item = eq?.getEquipment(EquipmentSlot.Mainhand);
  const d = item?.getComponent("minecraft:durability");
  if (!item || !d) return;
  const unbreaking = item.getComponent("minecraft:enchantable")?.getEnchantment("unbreaking")?.level ?? 0;
  if (unbreaking && Math.random() > 1 / (unbreaking + 1)) return;
  if (d.damage + amount >= d.maxDurability) {
    eq.setEquipment(EquipmentSlot.Mainhand, undefined);
    player.playSound("random.break");
    return;
  }
  d.damage += amount;
  eq.setEquipment(EquipmentSlot.Mainhand, item);
}

export function initHammers() {
  world.beforeEvents.playerBreakBlock.subscribe((e) => {
    const out = CRUSH[e.block.typeId];
    if (!out || !e.itemStack || !HAMMERS.has(e.itemStack.typeId)) return;
    e.cancel = true;
    const { block, player } = e;
    const loc = block.location;
    const dim = block.dimension;
    system.run(() => {
      if (!block.isValid || CRUSH[block.typeId] !== out) return;
      block.setType("minecraft:air");
      if (player.getGameMode() !== GameMode.Creative) {
        dim.spawnItem(new ItemStack(out, 1), { x: loc.x + 0.5, y: loc.y + 0.3, z: loc.z + 0.5 });
      }
      dim.playSound("dig.gravel", { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 }, { pitch: 0.7 });
      try {
        dim.spawnParticle("minecraft:basic_smoke_particle", { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 });
      } catch {
        // cosmetic
      }
      wearHeld(player);
    });
  });
}
