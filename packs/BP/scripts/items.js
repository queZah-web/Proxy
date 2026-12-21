// Behaviour of the BELOW ZERO items: drinking, pills, flasks, filters,
// the oxygen hand pump and the geiger counter.
import { EquipmentSlot, ItemStack, world } from "@minecraft/server";
import { ITEMS, RADIATION, STATS, THIRST } from "./config.js";
import { sampleEnvironment } from "./environment.js";
import { readGear, refill } from "./equipment.js";
import { readDisk } from "./archives.js";
import { eat } from "./nutrition.js";
import { clamp, getState, saveState } from "./state.js";
import { openTerminal } from "./terminal.js";
import { openTablet } from "./colony/blueprints.js";
import { tryFixLeak } from "./events.js";
import { hasTech } from "./research.js";

const pumpCooldown = new Map();

function effect(player, id, seconds, amplifier = 0) {
  try {
    player.addEffect(id, seconds * 20, { amplifier, showParticles: true });
  } catch {
    // ignore
  }
}

/** Replace one item in the selected hotbar slot with another item. */
function swapOneInHand(player, newTypeId) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const slot = player.selectedSlotIndex;
  const held = inv.getItem(slot);
  if (!held) return;
  if (held.amount <= 1) {
    inv.setItem(slot, new ItemStack(newTypeId, 1));
    return;
  }
  held.amount -= 1;
  inv.setItem(slot, held);
  const leftover = inv.addItem(new ItemStack(newTypeId, 1));
  if (leftover) player.dimension.spawnItem(leftover, player.location);
}

function consumeOneInHand(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const slot = player.selectedSlotIndex;
  const held = inv.getItem(slot);
  if (!held) return;
  if (held.amount <= 1) inv.setItem(slot, undefined);
  else {
    held.amount -= 1;
    inv.setItem(slot, held);
  }
}

// ------------------------------------------------------ consumables
function onConsumed(player, typeId) {
  const s = getState(player);
  switch (typeId) {
    case ITEMS.purifiedWater:
      s.thirst = clamp(s.thirst + THIRST.purifiedGain, 0, STATS.thirst.max);
      player.onScreenDisplay.setActionBar("§9ماء نظيف. §7+ارتواء");
      break;
    case ITEMS.dirtyWater:
      s.thirst = clamp(s.thirst + THIRST.dirtyGain, 0, STATS.thirst.max);
      s.rad = clamp(s.rad + RADIATION.dirtyWaterDose, 0, STATS.rad.max);
      effect(player, "nausea", 8);
      effect(player, "hunger", 10);
      player.onScreenDisplay.setActionBar("§eهذا الماء كان ملوثاً... §7(اغلِه في الفرن أو على نار المخيم)");
      break;
    case "minecraft:potion":
      // Vanilla bottles are filled straight from contaminated sources.
      s.thirst = clamp(s.thirst + 15, 0, STATS.thirst.max);
      s.rad = clamp(s.rad + RADIATION.dirtyWaterDose * 0.75, 0, STATS.rad.max);
      effect(player, "nausea", 6);
      break;
    case ITEMS.firstAid:
      effect(player, "instant_health", 1, 1);
      effect(player, "regeneration", 12, 1);
      try {
        player.removeEffect("poison");
        player.removeEffect("wither");
      } catch {
        // not affected
      }
      player.playSound("random.potion.brewed", { pitch: 1.4 });
      player.onScreenDisplay.setActionBar("§aضُمّدت الجروح. §7+صحة وتجدد");
      break;
    case ITEMS.radPills:
      s.rad = clamp(s.rad - RADIATION.pillsAmount * (hasTech("medicine") ? 1.5 : 1), 0, STATS.rad.max);
      effect(player, "weakness", 15);
      player.onScreenDisplay.setActionBar("§aأخذت حبوب ضد الإشعاع. §7-إشعاع، وضعف مؤقت");
      break;
    default:
      if (!eat(s, typeId)) return;
      break;
  }
  saveState(player);
}

// ----------------------------------------------------------- uses
function fillFlask(player) {
  const hit = player.getBlockFromViewDirection({ includeLiquidBlocks: true, maxDistance: 5 });
  const id = hit?.block?.typeId;
  if (id === "minecraft:water" || id === "minecraft:flowing_water") {
    swapOneInHand(player, ITEMS.dirtyWater);
    player.playSound("bucket.fill_water");
    player.onScreenDisplay.setActionBar("§eامتلأت القارورة - §7الماء ملوث");
  } else if (id === "minecraft:cauldron") {
    player.onScreenDisplay.setActionBar("§7انظر مباشرة إلى مصدر ماء لتملأ القارورة");
  }
}

function useFilter(player) {
  const gear = readGear(player);
  if (!gear.mask) {
    player.onScreenDisplay.setActionBar("§cالبس القناع أولاً لتبدل فلتره");
    return;
  }
  if (refill(player, EquipmentSlot.Head, 900)) {
    consumeOneInHand(player);
    player.playSound("armor.equip_iron");
    player.onScreenDisplay.setActionBar("§aتم تبديل الفلتر: §f100%");
  } else {
    player.onScreenDisplay.setActionBar("§7الفلتر ما زال جديداً");
  }
}

function pumpOxygen(player) {
  const now = Date.now();
  if ((pumpCooldown.get(player.id) ?? 0) > now) return;
  const env = sampleEnvironment(player);
  if (env.air !== "safe") {
    player.onScreenDisplay.setActionBar("§cالمضخة اليدوية تحتاج هواء نظيفاً - عد تحت الأرض");
    return;
  }
  pumpCooldown.set(player.id, now + 2500);
  if (refill(player, EquipmentSlot.Mainhand, 40)) {
    player.playSound("random.pop", { pitch: 0.6 });
    player.onScreenDisplay.setActionBar("§bضخ الهواء في الخزان... §7(+40)");
  } else {
    player.onScreenDisplay.setActionBar("§bالخزان ممتلئ");
  }
}

function readGeiger(player) {
  const env = sampleEnvironment(player);
  const gear = readGear(player);
  const s = getState(player);
  const eff = env.radRate * (1 - gear.protection);
  player.sendMessage(
    `§e[جايجر] §fالمحيط: §e${env.radRate.toFixed(2)} rad/s §7| الممتص: §e${eff.toFixed(2)} rad/s §7| جرعة الجسم: §e${Math.floor(s.rad)} / ${STATS.rad.max}`,
  );
  player.playSound("random.click", { pitch: 2 });
}

export function initItems() {
  world.afterEvents.itemCompleteUse.subscribe((e) => {
    onConsumed(e.source, e.itemStack.typeId);
  });

  world.afterEvents.itemUse.subscribe((e) => {
    const player = e.source;
    switch (e.itemStack.typeId) {
      case ITEMS.emptyFlask:
        fillFlask(player);
        break;
      case ITEMS.filter:
        useFilter(player);
        break;
      case ITEMS.oxygenTank:
        pumpOxygen(player);
        break;
      case ITEMS.geiger:
        readGeiger(player);
        break;
      case ITEMS.pda:
        openTerminal(player);
        break;
      case ITEMS.repairKit:
        if (!tryFixLeak(player)) {
          player.onScreenDisplay.setActionBar("§7لا شيء للإصلاح هنا. §8استخدمها على آلة معطلة أو قرب تسرب.");
        } else if (!hasTech("repair") || Math.random() < 0.5) {
          consumeOneInHand(player);
        }
        break;
      case ITEMS.builderTablet:
        openTablet(player);
        break;
      case ITEMS.dataDisk:
        readDisk(player, e.itemStack);
        break;
    }
  });
}
