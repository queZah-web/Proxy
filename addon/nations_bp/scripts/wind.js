// Netherite flies like diamond. Netherite armour resists knockback, so a Wind Charge
// (and the Wind Burst of a mace) throws its wearer much lower than diamond does. This
// adds the missing push, with the rule of the owner's SMP add-on (and its numbers for the charge):
// three or more netherite pieces, and no Blast Protection.
// Runs only when a wind charge bursts or a mace smashes: nothing is watched in between.
import { world, system, EquipmentSlot } from "@minecraft/server";
import { meta, ready } from "./store.js";

const REACH = 2.45, SIDE = 0.35, UNDER = 0.6, GLIDING = 0.55;
/** Upward speed that Wind Burst I, II and III give a player in diamond, as measured on the server. */
const BURST = [0, 1.1, 1.63, 2.06];
/** @type {[EquipmentSlot, string][]} */
const ARMOR = [[EquipmentSlot.Head, "helmet"], [EquipmentSlot.Chest, "chestplate"], [EquipmentSlot.Legs, "leggings"], [EquipmentSlot.Feet, "boots"]];

const enchants = (/** @type {any} */ item) => item?.getComponent("minecraft:enchantable")?.getEnchantments() ?? [];
/** Three netherite pieces and no Blast Protection. */
export function heavy(player) {
  const worn = player.getComponent("minecraft:equippable");
  if (!worn) return false;
  let n = 0;
  for (const [slot, piece] of ARMOR) {
    const item = worn.getEquipment(slot);
    if (!item) continue;
    if (item.typeId === `minecraft:netherite_${piece}`) n++;
    if (enchants(item).some((e) => e.type.id.replace("minecraft:", "") === "blast_protection")) return false;
  }
  return n >= 3;
}
const glide = (player, v) => (player.isGliding ? v * GLIDING : v);

function burst(dim, at, source) {
  for (const p of dim.getPlayers({ location: at, maxDistance: REACH })) {
    if (!heavy(p)) continue;
    const l = p.location, dx = l.x - at.x, dz = l.z - at.z, near = 1 - Math.hypot(dx, l.y - at.y, dz) / REACH;
    if (near <= 0) continue;
    const up = glide(p, (0.49 + (p.isOnGround ? 0 : p.isInWater ? 0.14 : 0.19)) * near), flat = Math.hypot(dx, dz);
    let x = 0, z = 0;
    if (p.isSprinting || flat >= UNDER) {
      if (p.isSprinting || source?.id === p.id) {
        const yaw = (p.getRotation().y * Math.PI) / 180;
        x = -Math.sin(yaw);
        z = Math.cos(yaw);
      } else if (flat > 0.1) {
        x = dx / flat;
        z = dz / flat;
      }
    }
    p.applyImpulse({ x: x * up * SIDE, y: up, z: z * up * SIDE });
  }
}

export function installWind() {
  const hit = (/** @type {any} */ ev) => {
    // the charge is gone by now (isValid is false), but its type can still be read
    if (ready && !meta.noWind && ev.projectile?.typeId === "minecraft:wind_charge_projectile") burst(ev.dimension, ev.location, ev.source);
  };
  world.afterEvents.projectileHitBlock.subscribe(hit);
  world.afterEvents.projectileHitEntity.subscribe(hit);
  // a mace with Wind Burst that connects throws its owner up
  world.afterEvents.entityHurt.subscribe(({ damageSource: { cause, damagingEntity: p } }) => {
    if (!ready || meta.noWind || cause !== "maceSmash" || p?.typeId !== "minecraft:player" || !p.isValid) return;
    const mace = /** @type {any} */ (p.getComponent("minecraft:equippable"))?.getEquipment(EquipmentSlot.Mainhand);
    const level = mace?.typeId === "minecraft:mace" ? enchants(mace).find((e) => e.type.id.replace("minecraft:", "") === "wind_burst")?.level ?? 0 : 0;
    if (!level || !heavy(p)) return;
    // the game gives its own, weaker push a moment later: wait for it, then fill it up to the full one
    const fill = (/** @type {number} */ left) => {
      if (!p.isValid) return;
      const up = p.getVelocity().y, missing = glide(p, BURST[Math.min(3, level)]) - up;
      if (up <= 0) return void (left && system.runTimeout(() => fill(left - 1), 1));
      if (missing > 0) p.applyImpulse({ x: 0, y: missing, z: 0 });
    };
    system.runTimeout(() => fill(4), 1);
  });
}
