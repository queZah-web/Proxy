// Research: spend Research Data to unlock technologies.
// The knowledge is shared by everyone in the world (one settlement of
// humanity), stored in world property "bz:research".
import { world } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";

export const DATA = "belowzero:research_data";

export const TECHS = [
  // tier 1
  { id: "filters", tier: 1, cost: 3, needs: [], name: "Activated Filters",
    desc: "Mask filters and oxygen tanks last twice as long." },
  { id: "hydroponics", tier: 1, cost: 3, needs: [], name: "Hydroponics",
    desc: "Grow Lamps make crops grow twice as fast." },
  { id: "geology", tier: 1, cost: 4, needs: [], name: "Deep Geology",
    desc: "Analysis Table surveys reach 22 blocks instead of 14." },
  { id: "repair", tier: 1, cost: 3, needs: [], name: "Field Repairs",
    desc: "Repair Kits fix two faults each. Machines break down half as often." },
  // tier 2
  { id: "scrubbers", tier: 2, cost: 6, needs: ["filters"], name: "Efficient Scrubbers",
    desc: "Air Scrubbers and Oxygen Generators use 40% less power." },
  { id: "batteries", tier: 2, cost: 6, needs: ["repair"], name: "Battery Chemistry",
    desc: "Battery Banks store 50% more energy." },
  { id: "medicine", tier: 2, cost: 7, needs: ["hydroponics"], name: "Radiation Medicine",
    desc: "Anti-Rad Pills work 50% better. Medics heal twice as fast." },
  { id: "suit", tier: 2, cost: 7, needs: ["filters"], name: "Reinforced Hazmat",
    desc: "Hazmat suits block 10% more radiation and wear out half as fast." },
  // tier 3
  { id: "rover", tier: 3, cost: 10, needs: ["batteries", "suit"], name: "Rover Engineering",
    desc: "Adds the Exploration Rover blueprint to the Builder Tablet: a sealed vehicle for the surface." },
  { id: "seismic", tier: 3, cost: 8, needs: ["geology"], name: "Seismic Monitoring",
    desc: "Warns you before tremors and cave-ins. Tremors no longer drop rubble on you." },
  { id: "atmosphere", tier: 3, cost: 14, needs: ["scrubbers", "medicine"], name: "Atmospheric Science",
    desc: "The first step of Project REBIRTH: cleaning the sky itself. (Restoration machines arrive in v1.0.)" },
];

let cache;

function load() {
  if (cache) return cache;
  try {
    cache = new Set(JSON.parse(String(world.getDynamicProperty("bz:research") ?? "[]")));
  } catch {
    cache = new Set();
  }
  return cache;
}

export function hasTech(id) {
  return load().has(id);
}

export function unlocked() {
  return [...load()];
}

function unlock(id) {
  load().add(id);
  world.setDynamicProperty("bz:research", JSON.stringify([...load()]));
}

export function available(t) {
  return !hasTech(t.id) && t.needs.every(hasTech);
}

function dataCount(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  let n = 0;
  if (!inv) return 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === DATA) n += it.amount;
  }
  return n;
}

function spend(player, amount) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv || dataCount(player) < amount) return false;
  let left = amount;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== DATA) continue;
    const n = Math.min(left, it.amount);
    left -= n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return true;
}

const ROMAN = ["", "I", "II", "III"];

export function researchSummary() {
  return `${load().size} / ${TECHS.length} technologies`;
}

/** Research page of the terminal. */
export function openResearch(player, back) {
  const have = dataCount(player);
  const form = new ActionFormData()
    .title("§l§2RESEARCH")
    .header(`Research Data: §b${have}`)
    .label("§8Scientists, labs and the Analysis Table produce Research Data.\n§8Knowledge is shared with every survivor in this world.");
  const list = TECHS;
  for (const t of list) {
    const done = hasTech(t.id);
    const open = available(t);
    const mark = done ? "§a[DONE]" : open ? (have >= t.cost ? "§b" : "§7") + `${t.cost} data` : "§8locked";
    form.button(`${done ? "§2" : open ? "§f" : "§8"}§l${ROMAN[t.tier]} ${t.name}\n§r${mark}`);
  }
  form.button("§l< Back");
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined) return;
      const t = list[r.selection];
      if (!t) return back?.(player);
      techDetail(player, t, back);
    })
    .catch(() => {});
}

function techDetail(player, t, back) {
  const done = hasTech(t.id);
  const missing = t.needs.filter((n) => !hasTech(n)).map((n) => TECHS.find((x) => x.id === n)?.name);
  const status = done
    ? "§aResearched."
    : missing.length
      ? `§cRequires: ${missing.join(", ")}`
      : `§7Cost: §b${t.cost} Research Data §8(you have ${dataCount(player)})`;
  new MessageFormData()
    .title(`§l${t.name}`)
    .body(`§8Tier ${ROMAN[t.tier]}\n\n§f${t.desc}\n\n${status}`)
    .button1(done || missing.length ? "§l< Back" : "§lResearch")
    .button2("Close")
    .show(player)
    .then((r) => {
      if (r.selection !== 0) return;
      if (done || missing.length) return openResearch(player, back);
      if (!spend(player, t.cost)) {
        player.sendMessage("§cNot enough Research Data.");
        return openResearch(player, back);
      }
      unlock(t.id);
      world.sendMessage(`§b[Research]§r ${player.name} completed §l${t.name}§r: ${t.desc}`);
      player.playSound("random.levelup", { pitch: 1.2 });
      openResearch(player, back);
    })
    .catch(() => {});
}
