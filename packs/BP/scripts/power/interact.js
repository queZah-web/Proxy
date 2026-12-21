// Registers the machine block component and handles everything a player
// does with a machine: feeding fuel, cranking, filling, collecting, menus.
import { EquipmentSlot, ItemStack, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS } from "../config.js";
import { getState, clamp } from "../state.js";
import { runSurvey, SURVEY_COST, surveyText } from "../analysis.js";
import { capOf, drawEnergy, gridStatsOf } from "./grid.js";
import { initContainers } from "./containers.js";
import { hasTech } from "../research.js";
import { MACHINES } from "./machines.js";
import { addMachine, getMachine, keyOf, markDirty, removeMachine } from "./registry.js";

const crankCooldown = new Map();

function heldItem(player) {
  return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
}

function setHeld(player, item) {
  player.getComponent("minecraft:equippable")?.setEquipment(EquipmentSlot.Mainhand, item);
}

function takeFromHand(player, count) {
  const item = heldItem(player);
  if (!item) return;
  if (item.amount <= count) setHeld(player, undefined);
  else {
    item.amount -= count;
    setHeld(player, item);
  }
}

function give(player, typeId, count) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  let left = count;
  while (left > 0) {
    const n = Math.min(left, 16);
    const rest = inv?.addItem(new ItemStack(typeId, n));
    if (rest) player.dimension.spawnItem(rest, player.location);
    left -= n;
  }
}

function bar(v, max, n = 20) {
  const f = max > 0 ? Math.round((Math.max(0, v) / max) * n) : 0;
  return `§a${"|".repeat(f)}§8${"|".repeat(n - f)}`;
}

function gridLines(m) {
  const g = gridStatsOf(m.key);
  if (!g) return ["§8الشبكة: جارٍ الربط..."];
  const pct = g.capacity > 0 ? Math.round((g.energy / g.capacity) * 100) : 0;
  return [
    "§l§aشبكة الطاقة§r",
    `§7المخزون: §e${g.energy} / ${g.capacity} E §7(${pct}%)`,
    `${bar(g.energy, g.capacity)}`,
    `§7الإنتاج: §a+${g.production} E/s §7| الطلب: §c-${g.demand} E/s`,
    `§7العقد المرتبطة: §f${g.nodes.length}${g.unpowered ? ` §c| ${g.unpowered} آلة بلا طاقة` : ""}`,
  ];
}

function machineBody(m) {
  const def = MACHINES[m.type];
  const d = m.data;
  const lines = [];
  switch (m.type) {
    case "belowzero:hand_crank_generator":
      lines.push(`§7المخزون: §e${Math.round(m.energy)} / ${def.capacity} E`, "§8اضغطه مراراً لتدويره.", "§8التدوير يعطّشك.");
      break;
    case "belowzero:combustion_generator":
      lines.push(
        `§7المخزون: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7الوقود: §f${d.fuel ?? 0} ث §7(${(d.fuel ?? 0) > 0 ? "§6مشتعل" : "§8بارد"}§7)`,
        "§8اضغطه وضع فحماً أو خشباً أو عبوات وقود في خانات الوقود.",
      );
      break;
    case "belowzero:solar_panel":
      lines.push(
        `§7المخزون: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7الإنتاج الآن: §a${d.lastOutput ?? 0} E/s §7(الأقصى ${def.output})`,
        "§8يحتاج سماء مفتوحة وضوء نهار. العواصف تخفض الإنتاج 75%.",
      );
      break;
    case "belowzero:rtg_generator":
      lines.push(
        `§7المخزون: §e${Math.round(m.energy)} / ${def.capacity} E`,
        `§7الوقود: §a${Math.floor((d.fuel ?? 0) / 60)} دقيقة §7(${def.output} E/s ليلاً ونهاراً)`,
        "§8اضغطه وضع قطع اليورانيوم في خانات الوقود.",
        `§c! يشع ضمن ${def.effectRadius} بلوكات ما دام فيه وقود.`,
      );
      break;
    case "belowzero:battery_bank":
      lines.push(`§7الشحن: §e${Math.round(m.energy)} / ${capOf(m)} E`, bar(m.energy, capOf(m)));
      break;
    case "belowzero:power_pylon":
      lines.push(`§7يربط الآلات حتى §f${def.range}§7 بلوك.`);
      break;
    case "belowzero:air_scrubber":
      lines.push(`§7يبقي الهواء صالحاً ضمن §f${def.effectRadius}§7 بلوكات.`, "§8مفيد لمواقع السطح. لا يوقف الإشعاع.");
      break;
    case "belowzero:oxygen_generator":
      lines.push(`§7الأكسجين المخزن: §b${d.o2 ?? 0} / ${def.o2Max}`, bar(d.o2 ?? 0, def.o2Max), "§8اضغطه وبيدك خزان أكسجين لتعبئته.");
      break;
    case "belowzero:decon_shower":
      lines.push(`§7قف عليه ليزيل §f${def.radPerSecond}§7 rad/s.`, "§8يستهلك الطاقة فقط أثناء الاستخدام.");
      break;
    case "belowzero:heater":
      lines.push(`§7يدفئ كل من ضمن §f${def.effectRadius}§7 بلوكات.`);
      break;
    case "belowzero:water_purifier":
      lines.push("§7يحول الماء الملوث إلى ماء نقي.", "§8اضغطه: القوارير الملوثة يساراً، والنقية تخرج يميناً.");
      break;
    case "belowzero:analysis_table":
      lines.push("§7يفكك العينات (حجر، حصى، خام...) إلى مكوناتها.", "§8اضغطها: العينات يساراً، والنتائج يميناً.");
      break;
    case "belowzero:mechanical_sieve":
      lines.push("§7ينخل التراب والحصى والرمل والغبار والرماد وحده.", "§8اضغطه: البلوكات يساراً، والمكتشفات يميناً.");
      break;
    case "belowzero:grow_lamp":
      lines.push(`§7يسرع المحاصيل تحته (نصف قطر §f${def.effectRadius}§7).`, "§8علّقه في السقف فوق مزرعتك.");
      break;
  }
  if (def.role === "consumer") {
    lines.push(`§7الاستهلاك: §c${def.draw} E/s §7| الحالة: ${!m.enabled ? "§8مطفأة" : d.powered ? "§aتعمل" : "§eمتوقفة / بلا طاقة"}`);
  }
  return [...lines, "", ...gridLines(m)].join("\n");
}

function openMachineMenu(player, m) {
  const def = MACHINES[m.type];
  const form = new ActionFormData().title(`§l§2${def.name}`).body(machineBody(m));
  const actions = [];
  if (def.role === "consumer" || m.type === "belowzero:combustion_generator") {
    form.button(m.enabled ? "§l§4إطفاء" : "§l§2تشغيل");
    actions.push("toggle");
  }
  if (m.type === "belowzero:analysis_table") {
    form.button(`§lمسح جيولوجي §8(${SURVEY_COST} E)`);
    actions.push("survey");
  }
  form.button("§lإغلاق");
  actions.push("close");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      const live = getMachine(m.dim, m);
      if (!live) return;
      const a = actions[r.selection];
      if (a === "toggle") {
        live.enabled = !live.enabled;
        markDirty(live);
        player.playSound("random.click");
      } else if (a === "survey") {
        startSurvey(player, live);
      }
    })
    .catch(() => {});
}

function startSurvey(player, m) {
  if (!drawEnergy(m.key, SURVEY_COST)) {
    player.onScreenDisplay.setActionBar(`§cالطاقة المخزنة لا تكفي (تحتاج ${SURVEY_COST} E)`);
    return;
  }
  player.playSound("beacon.activate", { pitch: 1.6, volume: 0.6 });
  player.onScreenDisplay.setActionBar("§eجارٍ مسح الصخر... §7(بضع ثوانٍ)");
  const dim = player.dimension;
  runSurvey(dim, { x: m.x, y: m.y, z: m.z }, (report) => {
    if (!player.isValid) return;
    player.playSound("random.orb", { pitch: 1.2 });
    new ActionFormData()
      .title("§l§2المسح الجيولوجي")
      .body(surveyText(report))
      .button("§lإغلاق")
      .show(player)
      .catch(() => {});
  });
}

// ------------------------------------------------------ interaction
function repair(player, m) {
  m.data.broken = false;
  markDirty(m);
  // Field Repairs research: every kit is good for two jobs.
  if (!hasTech("repair") || Math.random() < 0.5) takeFromHand(player, 1);
  player.playSound("random.anvil_use", { pitch: 1.4, volume: 0.6 });
  player.onScreenDisplay.setActionBar(`§aتم إصلاح ${MACHINES[m.type].name}.`);
}

function interact(player, m) {
  const def = MACHINES[m.type];
  const held = heldItem(player);
  const sneaking = player.isSneaking;

  // Broken machines (random event) need a Repair Kit first.
  if (m.data.broken) {
    if (held?.typeId === ITEMS.repairKit) {
      repair(player, m);
    } else {
      player.onScreenDisplay.setActionBar(`§c${def.name} معطلة §7- استخدم عليها §fعدة إصلاح§7.`);
      player.playSound("note.bass", { pitch: 0.6 });
    }
    return;
  }

  // Sneak + use always opens the menu.
  if (!sneaking) {
    if (m.type === "belowzero:hand_crank_generator") {
      const now = Date.now();
      if ((crankCooldown.get(player.id) ?? 0) > now) return;
      crankCooldown.set(player.id, now + 250);
      if (m.energy >= def.capacity) {
        player.onScreenDisplay.setActionBar("§eالمخزون ممتلئ - اربطه ببنك بطاريات");
        return;
      }
      m.energy = Math.min(def.capacity, m.energy + def.crank);
      markDirty(m);
      const s = getState(player);
      s.thirst = clamp(s.thirst - 0.3, 0, 100);
      player.playSound("block.grindstone.use", { pitch: 1.3, volume: 0.5 });
      player.onScreenDisplay.setActionBar(`§eجارٍ التدوير... §f${Math.round(m.energy)} / ${def.capacity} E`);
      return;
    }

    if (m.type === "belowzero:oxygen_generator" && held?.typeId === ITEMS.oxygenTank) {
      const d = held.getComponent("minecraft:durability");
      const stored = m.data.o2 ?? 0;
      if (!d || d.damage === 0) {
        player.onScreenDisplay.setActionBar("§bالخزان ممتلئ أصلاً");
        return;
      }
      const move = Math.min(d.damage, stored);
      if (move <= 0) {
        player.onScreenDisplay.setActionBar("§cلا يوجد أكسجين مخزن - المولد يحتاج طاقة");
        return;
      }
      d.damage -= move;
      setHeld(player, held);
      m.data.o2 = stored - move;
      markDirty(m);
      player.playSound("random.fizz", { pitch: 0.8 });
      player.onScreenDisplay.setActionBar(`§bتمت تعبئة الخزان §7(+${move})`);
      return;
    }
  }

  openMachineMenu(player, m);
}

// ------------------------------------------------------ registration
export function initMachineInteraction() {
  initContainers(openMachineMenu, repair);
}

export function registerMachineComponent(startup) {
  startup.blockComponentRegistry.registerCustomComponent("belowzero:machine", {
    onPlace(e) {
      const type = e.block.typeId;
      const dimId = e.dimension.id;
      const loc = e.block.location;
      system.run(() => addMachine(type, dimId, loc));
      // container machines get their storage entity on the next grid tick
    },
    onBreak(e) {
      const key = keyOf(e.dimension.id, e.block.location);
      system.run(() => removeMachine(key));
    },
    onPlayerInteract(e) {
      const player = e.player;
      if (!player) return;
      const block = e.block;
      const dimId = e.dimension.id;
      const loc = block.location;
      const type = block.typeId;
      system.run(() => {
        const m = getMachine(dimId, loc) ?? addMachine(type, dimId, loc);
        interact(player, m);
      });
    },
  });
}
