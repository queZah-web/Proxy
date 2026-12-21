// Container machines: each one carries an invisible storage entity inside
// its block, so tapping the machine opens a real inventory screen where
// items are moved by touch or drag and the screen stays open while the
// machine works (progress arrow, flame and status update live).
//
// Layout of the 27 slots (3 rows of 9):
//   process machines   inputs 1,10,19 | arrow 12, status 21 | outputs 5-7,14-16,23-25
//   fuel generators    fuel 10,11     | flame 13, status 15
// Every other slot holds a locked, unobtainable UI piece.
import { EquipmentSlot, GameMode, ItemLockMode, ItemStack, system, world } from "@minecraft/server";
import { ITEMS } from "../config.js";
import { canAnalyse, logSample, rollYields } from "../analysis.js";
import { rollSift, SIFTABLE } from "../tools/sift.js";
import { FUELS, MACHINES } from "./machines.js";
import { allMachines, markDirty, removeMachine } from "./registry.js";

export const INV = "belowzero:machine_inv";
const UI = "belowzero:ui_";

const PROCESS = { inputs: [1, 10, 19], outputs: [5, 6, 7, 14, 15, 16, 23, 24, 25], arrow: 12, status: 21 };
const FUEL = { inputs: [10, 11], outputs: [], flame: 13, status: 15 };

/** typeId -> layout + rules */
export const CONTAINER_MACHINES = {
  "belowzero:water_purifier": {
    layout: PROCESS,
    accepts: (id) => id === ITEMS.dirtyWater,
    seconds: (def) => def.secondsPerFlask,
    result: () => ({ [ITEMS.purifiedWater]: 1 }),
  },
  "belowzero:analysis_table": {
    layout: PROCESS,
    accepts: (id) => canAnalyse(id),
    seconds: (def) => def.secondsPerSample,
    result: (id) => rollYields(id),
  },
  "belowzero:mechanical_sieve": {
    layout: PROCESS,
    accepts: (id) => id in SIFTABLE,
    seconds: (def) => def.secondsPerBlock,
    result: (id) => rollSift(SIFTABLE[id], 1.25),
  },
  "belowzero:combustion_generator": {
    layout: FUEL,
    accepts: (id) => id in FUELS,
  },
  "belowzero:rtg_generator": {
    layout: FUEL,
    accepts: (id) => id === ITEMS.uraniumChunk,
  },
};

export const isContainerMachine = (typeId) => typeId in CONTAINER_MACHINES;

/** machine key -> entity id */
const entityOf = new Map();
/** machine key -> last UI signature, so slots are only rewritten on change */
const uiCache = new Map();

function uiItem(kind, name, lore = []) {
  const it = new ItemStack(UI + kind, 1);
  it.lockMode = ItemLockMode.slot;
  it.keepOnDeath = true;
  it.nameTag = name;
  if (lore.length) it.setLore(lore);
  return it;
}

const isUi = (it) => !!it && it.typeId.startsWith(UI);

/** Find the storage entity of a machine, spawning it if missing. */
export function invEntity(m, spawn = true) {
  const id = entityOf.get(m.key);
  if (id) {
    const e = world.getEntity(id);
    if (e?.isValid) return e;
    entityOf.delete(m.key);
  }
  const dim = world.getDimension(m.dim);
  const at = { x: m.x + 0.5, y: m.y - 0.01, z: m.z + 0.5 };
  let found;
  try {
    found = dim.getEntities({ type: INV, location: at, maxDistance: 0.6 })[0];
  } catch {
    return undefined;
  }
  if (!found && spawn) {
    try {
      found = dim.spawnEntity(INV, at);
    } catch {
      return undefined;
    }
    found.setDynamicProperty("bz:mkey", m.key);
    found.nameTag = MACHINES[m.type].name;
    migrate(m, found);
  }
  if (found) entityOf.set(m.key, found.id);
  return found;
}

export function containerOf(m, spawn = true) {
  return invEntity(m, spawn)?.getComponent("minecraft:inventory")?.container;
}

/** Old saves kept counts in m.data: turn them into real items once. */
function migrate(m, e) {
  const c = e.getComponent("minecraft:inventory")?.container;
  if (!c) return;
  const d = m.data;
  const put = (slots, id, n) => {
    for (const s of slots) {
      if (n <= 0) return;
      if (c.getItem(s)) continue;
      const k = Math.min(n, 64);
      c.setItem(s, new ItemStack(id, k));
      n -= k;
    }
  };
  const L = CONTAINER_MACHINES[m.type].layout;
  if (m.type === "belowzero:water_purifier") {
    if (d.input) put(L.inputs, ITEMS.dirtyWater, d.input);
    if (d.output) put(L.outputs, ITEMS.purifiedWater, d.output);
  } else if (m.type === "belowzero:analysis_table") {
    if (d.inputType && d.inputCount) put(L.inputs, d.inputType, d.inputCount);
    for (const [id, n] of Object.entries(d.outputs ?? {})) put(L.outputs, id, n);
  }
  delete d.input;
  delete d.output;
  delete d.inputType;
  delete d.inputCount;
  delete d.outputs;
  markDirty(m);
}

/** Spill everything a player put in, then remove the storage entity. */
export function destroyInv(m, dim) {
  const e = invEntity(m, false);
  entityOf.delete(m.key);
  uiCache.delete(m.key);
  if (!e) return;
  const c = e.getComponent("minecraft:inventory")?.container;
  if (c) {
    for (let i = 0; i < c.size; i++) {
      const it = c.getItem(i);
      if (it && !isUi(it)) dim.spawnItem(it, { x: m.x + 0.5, y: m.y + 0.5, z: m.z + 0.5 });
    }
    c.clearAll();
  }
  e.remove();
}

// ------------------------------------------------------------ processing
function firstInput(c, spec) {
  for (const s of spec.layout.inputs) {
    const it = c.getItem(s);
    if (it && spec.accepts(it.typeId)) return { slot: s, item: it };
  }
  return undefined;
}

function takeOne(c, slot) {
  const it = c.getItem(slot);
  if (!it) return;
  if (it.amount <= 1) c.setItem(slot, undefined);
  else {
    it.amount -= 1;
    c.setItem(slot, it);
  }
}

/** Free room for `n` of `id` in the output slots. */
function room(c, slots, id) {
  let free = 0;
  for (const s of slots) {
    const it = c.getItem(s);
    if (!it) free += 64;
    else if (it.typeId === id && !isUi(it)) free += it.maxAmount - it.amount;
  }
  return free;
}

function addOut(c, slots, id, n) {
  for (const s of slots) {
    if (n <= 0) break;
    const it = c.getItem(s);
    if (it && it.typeId === id && it.amount < it.maxAmount) {
      const k = Math.min(n, it.maxAmount - it.amount);
      it.amount += k;
      c.setItem(s, it);
      n -= k;
    }
  }
  for (const s of slots) {
    if (n <= 0) break;
    if (c.getItem(s)) continue;
    let st;
    try {
      st = new ItemStack(id, 1);
    } catch {
      return 0;
    }
    const k = Math.min(n, st.maxAmount);
    st.amount = k;
    c.setItem(s, st);
    n -= k;
  }
  return n;
}

/** Does a process machine have something to do? (called by the grid) */
export function containerHasWork(m) {
  const spec = CONTAINER_MACHINES[m.type];
  if (!spec?.result) return false;
  const c = containerOf(m);
  if (!c) return false;
  if (!firstInput(c, spec)) return false;
  // Some output slot must be free or stackable.
  return spec.layout.outputs.some((s) => {
    const it = c.getItem(s);
    return !it || (!isUi(it) && it.amount < it.maxAmount);
  });
}

/** One powered second of work for a process machine. */
export function containerWork(m) {
  const spec = CONTAINER_MACHINES[m.type];
  const def = MACHINES[m.type];
  const c = containerOf(m);
  if (!c || !spec?.result) return;
  const input = firstInput(c, spec);
  if (!input) {
    m.data.progress = 0;
    return;
  }
  m.data.progress = (m.data.progress ?? 0) + 1;
  if (m.data.progress < spec.seconds(def)) return;
  const result = spec.result(input.item.typeId);
  for (const [id, n] of Object.entries(result)) {
    if (room(c, spec.layout.outputs, id) < n) return; // wait until emptied
  }
  m.data.progress = 0;
  takeOne(c, input.slot);
  for (const [id, n] of Object.entries(result)) addOut(c, spec.layout.outputs, id, n);
  if (m.type === "belowzero:analysis_table") {
    const dim = world.getDimension(m.dim);
    for (const p of dim.getPlayers({ location: { x: m.x, y: m.y, z: m.z }, maxDistance: 12 })) {
      if (logSample(p, input.item.typeId)) {
        p.sendMessage(`§a[ANALYSIS] New sample logged. §7See Terminal > Analysis Log.`);
      }
    }
  }
}

/**
 * Pull one fuel item into the burner when it runs out.
 * Returns the burn seconds added (0 when there is nothing to burn).
 */
export function refuel(m) {
  const spec = CONTAINER_MACHINES[m.type];
  const c = containerOf(m);
  if (!c || !spec) return 0;
  const input = firstInput(c, spec);
  if (!input) return 0;
  const id = input.item.typeId;
  if (id === "minecraft:lava_bucket") c.setItem(input.slot, new ItemStack("minecraft:bucket", 1));
  else takeOne(c, input.slot);
  if (m.type === "belowzero:rtg_generator") return MACHINES[m.type].fuelPerChunk;
  return FUELS[id] ?? 0;
}

// -------------------------------------------------------------- live UI
function arrowStage(m, spec) {
  const def = MACHINES[m.type];
  const total = spec.seconds ? spec.seconds(def) : 1;
  return Math.max(0, Math.min(8, Math.round(((m.data.progress ?? 0) / total) * 8)));
}

function statusLines(m, extra = []) {
  const def = MACHINES[m.type];
  const lines = [...extra];
  if (m.data.broken) lines.push("§cBROKEN - use a Repair Kit on it");
  else if (!m.enabled) lines.push("§8Switched OFF");
  else if (def.role === "consumer") lines.push(m.data.powered ? "§aRunning" : "§eIdle / no power", `§7Draw: §c${def.draw} E/s`);
  lines.push("§8Sneak + use: settings");
  return lines;
}

/** Rewrite the locked UI slots when something visible changed. */
export function refreshUi(m) {
  const spec = CONTAINER_MACHINES[m.type];
  const c = containerOf(m);
  if (!c || !spec) return;
  const L = spec.layout;
  let sig;
  let pieces;
  if (spec.result) {
    const stage = arrowStage(m, spec);
    const pct = Math.round((stage / 8) * 100);
    const lines = statusLines(m);
    sig = `${stage}|${lines.join("|")}`;
    pieces = { [L.arrow]: uiItem(`arrow_${stage}`, `§fProgress §e${pct}%`), [L.status]: uiItem("fire_0", "§l§2STATUS", lines) };
  } else {
    const def = MACHINES[m.type];
    const fuel = m.data.fuel ?? 0;
    const per = m.type === "belowzero:rtg_generator" ? def.fuelPerChunk : 80;
    const stage = fuel <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((fuel / per) * 4)));
    const fuelText = m.type === "belowzero:rtg_generator" ? `${Math.floor(fuel / 60)} min` : `${fuel} s`;
    const lines = statusLines(m, [`§7Buffer: §e${Math.round(m.energy)} / ${def.capacity} E`, `§7Fuel: §6${fuelText}`]);
    sig = `${stage}|${lines.join("|")}`;
    pieces = { [L.flame]: uiItem(`fire_${stage}`, fuel > 0 ? "§6Burning" : "§8Cold"), [L.status]: uiItem("blank", "§l§2STATUS", lines) };
  }
  if (uiCache.get(m.key) === sig) return;
  const first = !uiCache.has(m.key);
  uiCache.set(m.key, sig);
  const used = new Set([...L.inputs, ...L.outputs]);
  for (let s = 0; s < c.size; s++) {
    if (used.has(s)) continue;
    if (pieces[s]) {
      c.setItem(s, pieces[s]);
      continue;
    }
    if (!first) continue;
    const it = c.getItem(s);
    // A filler slot holding a real item (should not happen): spill it.
    if (it && !isUi(it)) world.getDimension(m.dim).spawnItem(it, { x: m.x + 0.5, y: m.y + 1.2, z: m.z + 0.5 });
    if (!isUi(it) || it.typeId !== UI + "blank") c.setItem(s, uiItem("blank", " "));
  }
}

/** Push items that do not belong into the input slots back out. */
function ejectWrong(m) {
  const spec = CONTAINER_MACHINES[m.type];
  const c = containerOf(m, false);
  if (!c) return;
  for (const s of spec.layout.inputs) {
    const it = c.getItem(s);
    if (it && !isUi(it) && !spec.accepts(it.typeId)) {
      c.setItem(s, undefined);
      world.getDimension(m.dim).spawnItem(it, { x: m.x + 0.5, y: m.y + 1.2, z: m.z + 0.5 });
    }
  }
}

/** Called every second by the grid for each loaded container machine. */
export function containerTick(m) {
  if (!invEntity(m)) return;
  ejectWrong(m);
  refreshUi(m);
}

// --------------------------------------------------- dismantle and menus
const hits = new Map();

const findMachine = (key) => (typeof key === "string" ? [...allMachines()].find((x) => x.key === key) : undefined);

/**
 * Wire the storage entities: sneak + use opens the machine menu, a Repair
 * Kit fixes a broken machine (callbacks avoid an import cycle), and hitting
 * it a few times dismantles it.
 * @param {(player: import("@minecraft/server").Player, m: any) => void} openMenu
 * @param {(player: import("@minecraft/server").Player, m: any) => void} repair
 */
export function initContainers(openMenu, repair) {
  world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
    if (e.target.typeId !== INV) return;
    const key = e.target.getDynamicProperty("bz:mkey");
    const player = e.player;
    const target = e.target;
    const kit = e.itemStack?.typeId === ITEMS.repairKit;
    if (!player.isSneaking && !kit) return;
    e.cancel = true;
    system.run(() => {
      const m = findMachine(key);
      if (!m) {
        if (target.isValid) target.remove();
        return;
      }
      if (kit && m.data.broken) repair(player, m);
      else openMenu(player, m);
    });
  });

  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
    if (hitEntity.typeId !== INV || damagingEntity.typeId !== "minecraft:player") return;
    const player = /** @type {import("@minecraft/server").Player} */ (damagingEntity);
    const key = hitEntity.getDynamicProperty("bz:mkey");
    const m = findMachine(key);
    const dim = hitEntity.dimension;
    if (!m) {
      hitEntity.remove();
      return;
    }
    const creative = player.getGameMode() === GameMode.Creative;
    const held = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    const pick = held?.hasTag("minecraft:is_pickaxe");
    const need = creative ? 1 : pick ? 3 : 6;
    const now = Date.now();
    const h = hits.get(key);
    const n = h && now - h.t < 1500 ? h.n + 1 : 1;
    hits.set(/** @type {string} */ (key), { n, t: now });
    dim.playSound("dig.stone", { x: m.x + 0.5, y: m.y + 0.5, z: m.z + 0.5 }, { pitch: 0.8 + n * 0.08 });
    if (n < need) {
      player.onScreenDisplay.setActionBar(`§7Dismantling... §f${"|".repeat(n)}§8${"|".repeat(need - n)}`);
      return;
    }
    hits.delete(key);
    destroyInv(m, dim);
    try {
      const block = dim.getBlock(m);
      if (block?.typeId === m.type) block.setType("minecraft:air");
    } catch {
      // unloaded
    }
    if (!creative) dim.spawnItem(new ItemStack(m.type, 1), { x: m.x + 0.5, y: m.y + 0.5, z: m.z + 0.5 });
    removeMachine(m.key);
    dim.playSound("random.break", { x: m.x + 0.5, y: m.y + 0.5, z: m.z + 0.5 });
  });
}

/** For the registry cleanup path (machine block destroyed by other means). */
export function cleanupMachine(m) {
  try {
    destroyInv(m, world.getDimension(m.dim));
  } catch {
    // chunk unloaded: the entity is removed next time it is found orphaned
  }
}

