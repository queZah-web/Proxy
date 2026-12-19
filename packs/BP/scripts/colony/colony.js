// Settlement management: the Colony Core, its people, stockpile and days.
//
// One settlement per player, stored in world property "bz:colony:<id>".
// Each in-game day the settlement eats, drinks, works and changes morale.
import { system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { FOOD_VALUES } from "../nutrition.js";
import { getState } from "../state.js";
import { gridNear } from "../power/grid.js";
import { LOOT } from "../structures/loot.js";
import { give, prettyName } from "./inv.js";
import { PROFESSIONS, SURVIVOR, connectColony, describe, initSurvivor } from "./survivors.js";
import { openMarket } from "./market.js";
import { hasTech } from "../research.js";

const KEY = "bz:colony:";
const CORE = "belowzero:colony_core";
export const COLONY = {
  radius: 28, // members are kept within this distance of the core
  bedRadius: 10, // beds counted around the core
  guardRange: 20,
  maxMembers: 12,
  leaveMorale: 15,
};

/** @type {Map<string, any>} */
const cache = new Map();

function blank() {
  return { core: null, members: [], stock: { water: 0, food: 0 }, output: {}, day: world.getDay(), research: 0, log: [] };
}

export function colonyOf(ownerId) {
  if (!ownerId) return undefined;
  const id = String(ownerId);
  if (cache.has(id)) return cache.get(id);
  const raw = world.getDynamicProperty(KEY + id);
  if (raw === undefined) return undefined;
  try {
    const c = JSON.parse(String(raw));
    cache.set(id, c);
    return c;
  } catch {
    return undefined;
  }
}

function save(ownerId, c) {
  cache.set(String(ownerId), c);
  world.setDynamicProperty(KEY + ownerId, JSON.stringify(c));
}

function allColonies() {
  const out = [];
  for (const k of world.getDynamicPropertyIds()) {
    if (!k.startsWith(KEY)) continue;
    const owner = k.slice(KEY.length);
    const c = colonyOf(owner);
    if (c) out.push([owner, c]);
  }
  return out;
}

function log(c, text) {
  c.log.unshift(`§8Day ${world.getDay()}§r ${text}`);
  c.log.length = Math.min(c.log.length, 12);
}

function addOutput(c, typeId, n) {
  if (n <= 0) return;
  c.output[typeId] = (c.output[typeId] ?? 0) + n;
}

function coreDim(c) {
  try {
    return world.getDimension(c.core.dim);
  } catch {
    return undefined;
  }
}

/** Is the core's chunk loaded (and the core still there)? */
function coreLoaded(c) {
  if (!c.core) return false;
  const dim = coreDim(c);
  try {
    const b = dim?.getBlock(c.core);
    return b?.typeId === CORE;
  } catch {
    return false;
  }
}

function ownerPlayer(ownerId) {
  return world.getAllPlayers().find((p) => p.id === ownerId);
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ------------------------------------------------------------ members
export function recruit(player, entity) {
  let c = colonyOf(player.id);
  if (!c?.core) return player.sendMessage("§eYou need a Colony Core first.");
  if (c.members.length >= COLONY.maxMembers) return player.sendMessage("§eYour settlement is full.");
  const d = describe(entity);
  const profIndex = PROFESSIONS.indexOf(d.prof);
  c.members.push({ id: entity.id, name: d.name, prof: profIndex, skill: d.skill, morale: 60, missing: 0 });
  initSurvivor(entity, { prof: profIndex, name: d.name, skill: d.skill, owner: player.id });
  try {
    entity.triggerEvent("belowzero:settle");
  } catch {
    // event missing on an old pack
  }
  const dim = coreDim(c);
  if (dim) {
    // The survivor follows the radio beacon home (we skip the long walk).
    entity.teleport({ x: c.core.x + 0.5, y: c.core.y + 1, z: c.core.z + 1.5 }, { dimension: dim });
  }
  log(c, `§a${d.name} (${d.prof.name}) joined the settlement.`);
  save(player.id, c);
  player.sendMessage(`§a${d.name} joined your settlement and is heading to the Colony Core.`);
  player.playSound("random.levelup", { volume: 0.6, pitch: 1.4 });
}

function release(ownerId, c, member, reason) {
  c.members = c.members.filter((m) => m.id !== member.id);
  const e = world.getEntity(member.id);
  if (e?.isValid) {
    e.setDynamicProperty("bz:owner", undefined);
    initSurvivor(e, { prof: member.prof, name: member.name, skill: member.skill });
    try {
      e.triggerEvent("belowzero:unsettle");
    } catch {
      // ignore
    }
  }
  log(c, reason);
  save(ownerId, c);
}

export function dismiss(player, entity) {
  const c = colonyOf(player.id);
  const m = c?.members.find((x) => x.id === entity.id);
  if (!c || !m) return;
  release(player.id, c, m, `§7${m.name} was dismissed.`);
  player.sendMessage(`§7${m.name} left your settlement.`);
}

// --------------------------------------------------------------- core
const pendingPlacer = new Map(); // block key -> player id (before -> after place)
const bkey = (dimId, p) => `${dimId}|${p.x},${p.y},${p.z}`;

export function registerColonyComponent(startup) {
  startup.blockComponentRegistry.registerCustomComponent("belowzero:colony", {
    beforeOnPlayerPlace(e) {
      const player = e.player;
      if (!player) return;
      const c = colonyOf(player.id);
      if (c?.core) {
        e.cancel = true;
        const at = c.core;
        system.run(() =>
          player.sendMessage(`§eYou already have a Colony Core at ${at.x}, ${at.y}, ${at.z}. Break it first to move.`),
        );
        return;
      }
      pendingPlacer.set(bkey(e.dimension.id, e.block.location), player.id);
    },
    onPlace(e) {
      const k = bkey(e.dimension.id, e.block.location);
      const owner = pendingPlacer.get(k);
      pendingPlacer.delete(k);
      if (!owner) return;
      const loc = e.block.location;
      const dimId = e.dimension.id;
      system.run(() => {
        const c = colonyOf(owner) ?? blank();
        c.core = { dim: dimId, x: loc.x, y: loc.y, z: loc.z };
        c.day = world.getDay();
        log(c, "§eColony Core online. Broadcasting on the survivor band.");
        save(owner, c);
        for (const m of c.members) {
          const ent = world.getEntity(m.id);
          if (ent?.isValid) ent.teleport({ x: loc.x + 0.5, y: loc.y + 1, z: loc.z + 1.5 }, { dimension: e.dimension });
        }
        ownerPlayer(owner)?.sendMessage(
          "§aColony Core online.§r Find survivors in old shelters, labs, metro tunnels and radio towers and invite them.",
        );
      });
    },
    onBreak(e) {
      const loc = e.block.location;
      const dimId = e.dimension.id;
      system.run(() => {
        for (const [owner, c] of allColonies()) {
          if (c.core && c.core.dim === dimId && c.core.x === loc.x && c.core.y === loc.y && c.core.z === loc.z) {
            c.core = null;
            log(c, "§cThe Colony Core went offline. Work has stopped.");
            save(owner, c);
            ownerPlayer(owner)?.sendMessage("§cYour Colony Core went offline. Place it again to restart the settlement.");
          }
        }
      });
    },
    onPlayerInteract(e) {
      const player = e.player;
      if (!player) return;
      const loc = e.block.location;
      const dimId = e.dimension.id;
      system.run(() => {
        const owned = allColonies().find(
          ([, c]) => c.core && c.core.dim === dimId && c.core.x === loc.x && c.core.y === loc.y && c.core.z === loc.z,
        );
        if (!owned) {
          // A core placed by command or before tracking: claim it.
          const c = colonyOf(player.id) ?? blank();
          if (c.core) return player.sendMessage("§eThis Colony Core is not connected. You already run another one.");
          c.core = { dim: dimId, x: loc.x, y: loc.y, z: loc.z };
          save(player.id, c);
          return coreMenu(player, player.id, c);
        }
        const [owner, c] = owned;
        if (owner !== player.id) return visitorMenu(player, owner, c);
        coreMenu(player, owner, c);
      });
    },
  });
}

// ------------------------------------------------------------ economy
/** Meals a food item is worth for the stockpile (half-meal steps). */
export function mealValue(typeId) {
  const v = FOOD_VALUES[typeId];
  if (!v) return 0;
  const sum = v[0] + v[1] + v[2];
  if (sum < 15) return 0;
  return Math.max(0.5, Math.round(sum / 15) / 2);
}

const WATER_ITEMS = { "belowzero:purified_water_flask": [1, "belowzero:empty_flask"], "minecraft:potion": [1, "minecraft:glass_bottle"] };

function deposit(player, c) {
  let food = 0;
  let water = 0;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  const returns = {};
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (!it) continue;
    const w = WATER_ITEMS[it.typeId];
    const meal = mealValue(it.typeId);
    if (w) {
      water += w[0] * it.amount;
      returns[w[1]] = (returns[w[1]] ?? 0) + it.amount;
      inv.setItem(i, undefined);
    } else if (meal > 0) {
      food += meal * it.amount;
      inv.setItem(i, undefined);
    }
  }
  for (const [id, n] of Object.entries(returns)) give(player, id, n);
  c.stock.water += water;
  c.stock.food += food;
  player.sendMessage(
    water || food
      ? `§aStored ${water} water and ${food} meals in the settlement stockpile.`
      : "§7You carry no clean water or food worth storing. (Rotten flesh is not accepted.)",
  );
}

function collect(player, c) {
  const entries = Object.entries(c.output).filter(([, n]) => n > 0);
  if (!entries.length) return player.sendMessage("§7Nothing to collect yet. Your people work during the day.");
  for (const [id, n] of entries) give(player, id, Math.floor(n));
  player.sendMessage("§aCollected: " + entries.map(([id, n]) => `${Math.floor(n)} ${prettyName(id)}`).join(", "));
  c.output = {};
}

// ------------------------------------------------------------- the day
function countBeds(c) {
  const dim = coreDim(c);
  if (!dim) return 0;
  let beds = 0;
  const r = COLONY.bedRadius;
  for (let x = -r; x <= r; x++)
    for (let z = -r; z <= r; z++)
      for (let y = -3; y <= 4; y++) {
        try {
          const b = dim.getBlock({ x: c.core.x + x, y: c.core.y + y, z: c.core.z + z });
          if ((b?.typeId === "minecraft:bed" || b?.typeId === "minecraft:straw_bed") && b.permutation.getState("head_piece_bit"))
            beds++;
        } catch {
          // out of world
        }
      }
  return beds;
}

function hasPower(c) {
  if (!c.core) return false;
  const g = gridNear(c.core.dim, c.core, 16);
  return !!g && (g.energy > 0 || g.production > 0);
}

/** Survey the settlement's needs. Used by the menu and the day. */
export function assess(c, loaded = coreLoaded(c)) {
  const n = c.members.length;
  const beds = loaded ? countBeds(c) : (c.lastBeds ?? 0);
  const powered = loaded ? hasPower(c) : !!c.lastPower;
  const guards = c.members.filter((m) => PROFESSIONS[m.prof].id === "guard").length;
  return { n, beds, powered, guards, waterDays: n ? c.stock.water / n : Infinity, foodDays: n ? c.stock.food / n : Infinity };
}

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function rollLoot(table) {
  const t = LOOT[table];
  const total = t.entries.reduce((a, e) => a + e[3], 0);
  let r = Math.random() * total;
  const e = t.entries.find((en) => (r -= en[3]) < 0) ?? t.entries[0];
  return [e[0], rnd(e[1], e[2])];
}

/** Advance one in-game day. Exported for tests. */
export function processDay(owner, c) {
  const loaded = coreLoaded(c);
  const a = assess(c, loaded);
  c.lastBeds = a.beds;
  c.lastPower = a.powered;
  const n = a.n;
  if (!n) return;

  // 1. Eat and drink. Each cook stretches the rations (up to 40% saved).
  const cooks = c.members.filter((m) => PROFESSIONS[m.prof].id === "cook");
  const saving = Math.min(0.4, cooks.reduce((sum, m) => sum + 0.08 + m.skill * 0.04, 0));
  const meals = Math.round(n * (1 - saving) * 2) / 2;
  const fed = c.stock.food >= meals;
  const watered = c.stock.water >= n;
  c.stock.food = Math.max(0, c.stock.food - meals);
  c.stock.water = Math.max(0, c.stock.water - n);

  // 2. Morale.
  let delta = 0;
  delta += fed ? 4 : -9;
  delta += watered ? 4 : -12;
  delta += a.beds >= n ? 4 : -Math.round((10 * (n - a.beds)) / n);
  delta += a.powered ? 3 : -3;
  delta += a.guards > 0 ? 2 : 0;
  delta += n >= 4 ? 2 : 0; // community
  delta += cooks.length && fed ? 2 : 0; // a hot meal
  // Morale moves slowly: there is always time to fix a crisis.
  delta = Math.max(-12, Math.min(10, delta));
  for (const m of c.members) m.morale = Math.max(0, Math.min(100, m.morale + delta + rnd(-2, 2)));

  // 3. Work.
  const report = [];
  for (const m of c.members) {
    const prof = PROFESSIONS[m.prof].id;
    const eff = (m.morale >= 70 ? 1.25 : m.morale < 30 ? 0.5 : 1) * (fed && watered ? 1 : 0.5);
    const s = m.skill;
    const out = (x) => Math.max(0, Math.round(x * eff));
    switch (prof) {
      case "farmer":
        c.stock.food += out(1.5 + s);
        addOutput(c, "minecraft:bread", out(s * 0.7));
        if (Math.random() < 0.3) addOutput(c, "minecraft:wheat_seeds", out(2));
        break;
      case "technician":
        c.stock.water += out((a.powered ? 2 : 1) + s);
        break;
      case "engineer":
        addOutput(c, "belowzero:circuit_board", out(s * 0.7));
        addOutput(c, "belowzero:copper_coil", out(s));
        if (a.powered && Math.random() < 0.25 * s) addOutput(c, "belowzero:machine_frame", 1);
        break;
      case "medic":
        addOutput(c, "belowzero:rad_pills", out(s * 0.7));
        addOutput(c, "belowzero:mask_filter", out(s * 0.5));
        break;
      case "scout": {
        const trips = out(s);
        for (let i = 0; i < trips; i++) {
          const [id, k] = rollLoot(Math.random() < 0.6 ? "ruins" : "shelter");
          addOutput(c, id, k);
        }
        if (Math.random() < 0.08) {
          m.morale -= 15;
          report.push(`§6${m.name} came back hurt from the surface.`);
        }
        break;
      }
      case "trader":
        addOutput(c, "belowzero:trade_chip", out(1 + s * 1.5));
        break;
      case "scientist":
        if (a.powered) {
          addOutput(c, "belowzero:research_data", out(s));
          c.research += out(s);
        } else report.push(`§7${m.name} cannot run experiments without power.`);
        break;
      case "miner": {
        addOutput(c, "minecraft:raw_iron", out(1 + s));
        addOutput(c, "minecraft:raw_copper", out(1 + s * 1.5));
        addOutput(c, "minecraft:coal", out(2 + s));
        if (Math.random() < 0.15 * s) addOutput(c, "minecraft:raw_gold", out(1 + s));
        if (Math.random() < 0.05 * s) addOutput(c, "minecraft:diamond", 1);
        if (Math.random() < 0.04 * s) addOutput(c, "belowzero:uranium_chunk", 1);
        if (Math.random() < 0.05) {
          m.morale -= 10;
          report.push(`§6${m.name} was caught in a small cave-in.`);
        }
        break;
      }
      case "cook":
        addOutput(c, "belowzero:fungal_ration", out(s));
        break;
      case "hunter":
        c.stock.food += out(1 + s * 0.8);
        addOutput(c, "minecraft:leather", out(s * 0.7));
        if (Math.random() < 0.3) addOutput(c, "minecraft:arrow", out(4));
        break;
      default:
        break; // guards work all day around the core
    }
  }

  // 4. Experience: people get better at their job over time.
  if (fed && watered) {
    for (const m of c.members) {
      m.xp = (m.xp ?? 0) + (m.morale >= 50 ? 1 : 0.5);
      const next = m.skill === 1 ? 8 : m.skill === 2 ? 20 : Infinity;
      if (m.xp >= next) {
        m.skill++;
        m.xp = 0;
        report.push(`§a${m.name} became a better ${PROFESSIONS[m.prof].name} (skill ${m.skill}).`);
        const e = world.getEntity(m.id);
        if (e?.isValid) e.setDynamicProperty("bz:skill", m.skill);
      }
    }
  }

  // 5. Report and departures.
  if (!fed) report.push("§cThe settlement went hungry.");
  if (!watered) report.push("§cThe settlement ran out of clean water.");
  if (a.beds < n) report.push(`§6Only ${a.beds} beds for ${n} people.`);
  for (const m of [...c.members]) {
    if (m.morale < COLONY.leaveMorale) release(owner, c, m, `§c${m.name} lost hope and left the settlement.`);
  }
  for (const r of report) log(c, r);
  log(c, `Day passed. Morale change ${delta >= 0 ? "§a+" : "§c"}${delta}§r.`);

  const p = ownerPlayer(owner);
  if (p) {
    p.sendMessage(`§e[Settlement]§r A day has passed. ${report.length ? report.join(" ") : "§aAll is well."}`);
  }
}

// ------------------------------------------------------------- the tick
let lastTick = 0;

/** Called every second from main.js. */
export function colonyTick() {
  lastTick++;
  const day = world.getDay();
  for (const [owner, c] of allColonies()) {
    let dirty = false;
    // New day(s): process at most three missed days.
    if (c.core && day > c.day) {
      const missed = Math.min(3, day - c.day);
      for (let i = 0; i < missed; i++) processDay(owner, c);
      c.day = day;
      dirty = true;
    }
    if (!coreLoaded(c)) {
      if (dirty) save(owner, c);
      continue;
    }
    const dim = coreDim(c);
    const core = { x: c.core.x + 0.5, y: c.core.y + 1, z: c.core.z + 0.5 };

    // Keep members home, spot missing ones.
    if (lastTick % 5 === 0) {
      for (const m of [...c.members]) {
        const e = world.getEntity(m.id);
        if (!e?.isValid) {
          m.missing = (m.missing ?? 0) + 1;
          if (m.missing >= 60) {
            release(owner, c, m, `§c${m.name} is missing and presumed dead.`);
          }
          dirty = true;
          continue;
        }
        if (m.missing) {
          m.missing = 0;
          dirty = true;
        }
        if (dist(e.location, core) > COLONY.radius) e.teleport({ x: core.x, y: core.y, z: core.z + 1 }, { dimension: dim });
      }
    }

    // Guards defend the settlement.
    // Hunters help, at half strength.
    const guards = c.members.filter((m) => ["guard", "hunter"].includes(PROFESSIONS[m.prof].id));
    if (guards.length && lastTick % 2 === 0 && dim) {
      const power = guards.reduce((sum, g) => sum + (2 + g.skill * 2) * (PROFESSIONS[g.prof].id === "guard" ? 1 : 0.5), 0);
      const threats = dim.getEntities({ location: core, maxDistance: COLONY.guardRange, families: ["mutant"] });
      for (const t of threats.slice(0, guards.length * 2)) {
        try {
          t.applyDamage(power);
          dim.spawnParticle("minecraft:critical_hit_emitter", { x: t.location.x, y: t.location.y + 1, z: t.location.z });
        } catch {
          // already gone
        }
      }
      if (threats.length) dim.playSound("random.bow", core, { volume: 0.5 });
    }

    // Medics treat radiation for anyone resting near the core.
    const medics = c.members.filter((m) => PROFESSIONS[m.prof].id === "medic");
    if (medics.length && dim) {
      const heal = medics.reduce((sum, m) => sum + 0.4 + m.skill * 0.3, 0) * (hasTech("medicine") ? 2 : 1);
      for (const p of dim.getPlayers({ location: core, maxDistance: 12 })) {
        const s = getState(p);
        if (s.rad > 0) s.rad = Math.max(0, s.rad - heal);
      }
    }
    if (dirty) save(owner, c);
  }
}

/** A colony member died: remove them. */
export function initColonyEvents() {
  world.afterEvents.entityDie.subscribe(
    ({ deadEntity }) => {
      const owner = deadEntity.getDynamicProperty("bz:owner");
      const c = colonyOf(owner);
      const m = c?.members.find((x) => x.id === deadEntity.id);
      if (!c || !m) return;
      c.members = c.members.filter((x) => x !== m);
      log(c, `§c${m.name} died.`);
      save(String(owner), c);
      ownerPlayer(String(owner))?.sendMessage(`§c[Settlement] ${m.name} has died.`);
    },
    { entityTypes: [SURVIVOR] },
  );
}

// -------------------------------------------------------------- menus
function moraleAvg(c) {
  if (!c.members.length) return 0;
  return Math.round(c.members.reduce((s, m) => s + m.morale, 0) / c.members.length);
}

function moraleColor(v) {
  return v >= 70 ? "§a" : v >= 40 ? "§e" : v >= 20 ? "§6" : "§c";
}

export function colonySummary(c) {
  const a = assess(c);
  const days = (x) => (x === Infinity ? "-" : x.toFixed(1));
  return [
    `§7Population:§r ${a.n}/${COLONY.maxMembers}   §7Morale:§r ${moraleColor(moraleAvg(c))}${moraleAvg(c)}`,
    `§7Water:§r ${c.stock.water} §8(${days(a.waterDays)} days)   §7Food:§r ${c.stock.food} §8(${days(a.foodDays)} days)`,
    `§7Beds:§r ${a.beds >= a.n ? "§a" : "§c"}${a.beds}§r/${a.n}   §7Power:§r ${a.powered ? "§aonline" : "§cnone"}   §7Guards:§r ${a.guards}`,
    `§7Research:§r ${c.research}`,
  ].join("\n");
}

function coreMenu(player, owner, c) {
  const hasTrader = c.members.some((m) => PROFESSIONS[m.prof].id === "trader");
  const pending = Object.values(c.output).reduce((s, n) => s + Math.floor(n), 0);
  const form = new ActionFormData()
    .title("§l§eCOLONY CORE")
    .header("SETTLEMENT STATUS")
    .label(colonySummary(c))
    .divider()
    .button("§lStore water & food\n§r§8from your inventory", "textures/ui/bz/btn_guide")
    .button(`§lCollect production\n§r§8${pending} items waiting`, "textures/ui/bz/btn_manual")
    .button("§lResidents", "textures/ui/bz/btn_colony")
    .button(hasTrader ? "§lMarket" : "§7Market\n§8needs a Trader", "textures/ui/bz/btn_market")
    .button("§lSettlement log", "textures/ui/bz/btn_archives");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      switch (r.selection) {
        case 0:
          deposit(player, c);
          save(owner, c);
          break;
        case 1:
          collect(player, c);
          save(owner, c);
          break;
        case 2:
          residentsMenu(player, owner, c);
          break;
        case 3:
          if (hasTrader) openMarket(player);
          else player.sendMessage("§eInvite a Trader to open the market.");
          break;
        case 4:
          new ActionFormData()
            .title("§lSETTLEMENT LOG")
            .label(c.log.length ? c.log.join("\n") : "§7Nothing has happened yet.")
            .button("Back")
            .show(player)
            .then((x) => !x.canceled && coreMenu(player, owner, c))
            .catch(() => {});
          break;
      }
    })
    .catch(() => {});
}

function residentsMenu(player, owner, c) {
  const form = new ActionFormData().title("§lRESIDENTS");
  if (!c.members.length) form.label("§7Nobody lives here yet.\n\nSurvivors wait in old shelters, labs, metro tunnels and radio towers. Talk to them to invite them.");
  for (const m of c.members) {
    const p = PROFESSIONS[m.prof];
    form.button(`${p.color}§l${m.name}§r  §8${p.name} ${"*".repeat(m.skill)}\n${moraleColor(m.morale)}morale ${Math.round(m.morale)}`);
  }
  form.button("Back");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      const m = c.members[r.selection];
      if (!m) return coreMenu(player, owner, c);
      memberOptions(player, owner, c, m);
    })
    .catch(() => {});
}

function memberOptions(player, owner, c, m) {
  const p = PROFESSIONS[m.prof];
  new ModalFormData()
    .title(`§l${m.name}`)
    .label(`${p.color}${p.name}§r  skill ${m.skill}/3\n§8${p.desc}`)
    .toggle("Call to the Colony Core", { defaultValue: true })
    .toggle("§cDismiss from settlement", { defaultValue: false })
    .show(player)
    .then((r) => {
      if (r.canceled || !r.formValues) return;
      const [call, fire] = r.formValues.filter((v) => typeof v === "boolean");
      if (fire) {
        release(owner, c, m, `§7${m.name} was dismissed.`);
        return player.sendMessage(`§7${m.name} left your settlement.`);
      }
      if (call) {
        const e = world.getEntity(m.id);
        const dim = coreDim(c);
        if (e?.isValid && dim) e.teleport({ x: c.core.x + 0.5, y: c.core.y + 1, z: c.core.z + 1.5 }, { dimension: dim });
        else player.sendMessage(`§7${m.name} is out of reach right now.`);
      }
    })
    .catch(() => {});
}

function visitorMenu(player, owner, c) {
  const name = ownerPlayer(owner)?.name ?? "another survivor";
  new ActionFormData()
    .title("§l§eCOLONY CORE")
    .header(`Settlement of ${name}`)
    .label(colonySummary(c))
    .button("Close")
    .show(player)
    .catch(() => {});
}

connectColony({ colonyOf, recruit, dismiss, openMarket });
