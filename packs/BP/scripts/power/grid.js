// The power grid. Every second:
//  1. machines in loaded chunks are grouped into grids (nodes link when
//     they are within each other's range: no cables needed, pylons reach far)
//  2. generators produce, consumers draw by priority, batteries buffer
//  3. powered machines do their work and publish their area effects
import { world } from "@minecraft/server";
import { rollYields } from "../analysis.js";
import { getState } from "../state.js";
import { isStorm, sunHeight } from "../weather.js";
import { MACHINES } from "./machines.js";
import { allMachines, markDirty, removeMachine } from "./registry.js";
import { hasTech } from "../research.js";

/** Area effects of powered machines, rebuilt every tick. */
let effects = [];
/** machine key -> stats of the grid it belongs to. */
let gridOfMachine = new Map();
/** All grids of the last tick, for the terminal. */
let lastGrids = [];

// ------------------------------------------------------------ queries
export function machineEffectsAt(dimId, loc) {
  let scrubbed = false;
  let heat = 0;
  let rad = 0;
  for (const e of effects) {
    if (e.dim !== dimId) continue;
    const d = Math.hypot(loc.x - (e.x + 0.5), loc.y - (e.y + 0.5), loc.z - (e.z + 0.5));
    if (d > e.radius) continue;
    if (e.kind === "scrub") scrubbed = true;
    if (e.kind === "heat") heat = Math.max(heat, 0.8 * (1 - d / (e.radius + 1)) + 0.2);
    if (e.kind === "rad") rad += e.strength * (1 - d / (e.radius + 1));
  }
  return { scrubbed, heat, rad };
}

/**
 * Take `amount` E straight from the storage of the machine's grid (used by
 * one-off actions like a geological survey). Returns false if short.
 */
export function drawEnergy(machineKey, amount) {
  const g = gridOfMachine.get(machineKey);
  if (!g || g.energy < amount) return false;
  let left = amount;
  const stores = g.nodes.filter((m) => capOf(m) > 0);
  stores.sort((a, b) => (MACHINES[a.type].role === "generator" ? -1 : 1) - (MACHINES[b.type].role === "generator" ? -1 : 1));
  for (const m of stores) {
    const take = Math.min(m.energy, left);
    m.energy -= take;
    left -= take;
    markDirty(m);
    if (left <= 0) break;
  }
  g.energy -= amount - left;
  return left <= 0;
}

export function gridStatsOf(machineKey) {
  return gridOfMachine.get(machineKey);
}

/** The grid whose closest node is within 10 blocks of `loc`. */
export function gridNear(dimId, loc, maxDist = 10) {
  let best;
  let bestD = maxDist;
  for (const m of allMachines()) {
    if (m.dim !== dimId) continue;
    const d = Math.hypot(loc.x - m.x - 0.5, loc.y - m.y - 0.5, loc.z - m.z - 0.5);
    if (d <= bestD) {
      const g = gridOfMachine.get(m.key);
      if (g) {
        best = g;
        bestD = d;
      }
    }
  }
  return best;
}

export function gridsNear(dimId, loc, maxDist = 64) {
  return lastGrids.filter((g) => g.dim === dimId && g.nodes.some((m) => Math.hypot(loc.x - m.x, loc.z - m.z) <= maxDist));
}

// -------------------------------------------------------------- helpers
function setOn(dim, m, on) {
  const def = MACHINES[m.type];
  if (def.role !== "consumer" && m.type !== "belowzero:combustion_generator") return;
  if (m.data.on === on) return;
  try {
    const block = dim.getBlock(m);
    if (!block) return;
    block.setPermutation(block.permutation.withState("belowzero:on", on));
    m.data.on = on;
    markDirty(m);
  } catch {
    // block changed under us; the validator will clean it up
  }
}

function linked(a, b) {
  const r = Math.max(MACHINES[a.type].range, MACHINES[b.type].range);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

function buildGrids(nodes) {
  const parent = nodes.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (linked(nodes[i], nodes[j])) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  nodes.forEach((n, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(n);
  });
  return [...groups.values()];
}

// ------------------------------------------------------- research mods
/** Energy a machine can store (Battery Chemistry adds 50% to batteries). */
export function capOf(m) {
  const c = MACHINES[m.type].capacity ?? 0;
  return m.type === "belowzero:battery_bank" && hasTech("batteries") ? Math.round(c * 1.5) : c;
}

/** Power a consumer draws (Efficient Scrubbers: -40% for air machines). */
function drawOf(m) {
  const d = MACHINES[m.type].draw;
  const air = m.type === "belowzero:air_scrubber" || m.type === "belowzero:oxygen_generator";
  return air && hasTech("scrubbers") ? Math.round(d * 0.6 * 10) / 10 : d;
}

// ------------------------------------------------------------ generators
function generate(dim, m, newEffects) {
  const def = MACHINES[m.type];
  if (def.radiation && (m.data.fuel ?? 0) > 0) {
    newEffects.push({ dim: m.dim, x: m.x, y: m.y, z: m.z, kind: "rad", radius: def.effectRadius, strength: def.radiation });
  }
  if (m.data.broken) {
    setOn(dim, m, false);
    return 0;
  }
  if (m.energy >= capOf(m)) return 0;
  let out = 0;
  if (m.type === "belowzero:combustion_generator") {
    const burning = (m.data.fuel ?? 0) > 0 && m.enabled;
    setOn(dim, m, burning);
    if (!burning) return 0;
    m.data.fuel -= 1;
    out = def.output;
  } else if (m.type === "belowzero:rtg_generator") {
    if ((m.data.fuel ?? 0) <= 0) return 0;
    m.data.fuel -= 1;
    out = def.output;
  } else if (m.type === "belowzero:solar_panel") {
    let sky = 0;
    try {
      sky = dim.getSkyLightLevel({ x: m.x, y: m.y + 1, z: m.z }) / 15;
    } catch {
      sky = 0;
    }
    const sun = Math.max(0, sunHeight());
    out = def.output * Math.sqrt(sun) * sky * (isStorm() ? 0.25 : 1);
    m.data.lastOutput = Math.round(out * 10) / 10;
  }
  const added = Math.min(out, capOf(m) - m.energy);
  m.energy += added;
  markDirty(m);
  return added;
}

// ------------------------------------------------------------- consumers
function playersOn(players, m) {
  return players.filter((p) => {
    const l = p.location;
    return Math.floor(l.x) === m.x && Math.floor(l.z) === m.z && l.y >= m.y + 0.9 && l.y <= m.y + 2;
  });
}

function hasWork(m, players) {
  const def = MACHINES[m.type];
  if (!m.enabled || m.data.broken) return false;
  switch (m.type) {
    case "belowzero:oxygen_generator":
      return (m.data.o2 ?? 0) < def.o2Max;
    case "belowzero:water_purifier":
      return (m.data.input ?? 0) > 0 && (m.data.output ?? 0) < def.maxOutput;
    case "belowzero:decon_shower":
      return playersOn(players, m).length > 0;
    case "belowzero:analysis_table":
      return (m.data.inputCount ?? 0) > 0 && outputTotal(m) < def.maxOutput;
    default:
      return true;
  }
}

export function outputTotal(m) {
  return Object.values(m.data.outputs ?? {}).reduce((a, b) => a + b, 0);
}

function growCrops(dim, m, radius) {
  for (let n = 0; n < 6; n++) {
    const x = m.x + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
    const z = m.z + Math.floor(Math.random() * (radius * 2 + 1)) - radius;
    // The lamp hangs from the ceiling: look down for the first non-air block.
    for (let y = m.y - 1; y >= m.y - 6; y--) {
      let block;
      try {
        block = dim.getBlock({ x, y, z });
      } catch {
        break;
      }
      if (!block || block.typeId === "minecraft:air") continue;
      if (Math.random() < 0.5) {
        try {
          const g = block.permutation.getState("growth");
          if (typeof g === "number" && g < 7) block.setPermutation(block.permutation.withState("growth", g + 1));
        } catch {
          // already fully grown (max growth is lower for this plant) or not a crop
        }
      }
      break;
    }
  }
}

function work(dim, m, players, newEffects) {
  const def = MACHINES[m.type];
  switch (m.type) {
    case "belowzero:air_scrubber":
      newEffects.push({ dim: m.dim, x: m.x, y: m.y, z: m.z, kind: "scrub", radius: def.effectRadius });
      break;
    case "belowzero:heater":
      newEffects.push({ dim: m.dim, x: m.x, y: m.y, z: m.z, kind: "heat", radius: def.effectRadius });
      break;
    case "belowzero:oxygen_generator":
      m.data.o2 = Math.min(def.o2Max, (m.data.o2 ?? 0) + def.o2PerSecond);
      break;
    case "belowzero:water_purifier":
      m.data.progress = (m.data.progress ?? 0) + 1;
      if (m.data.progress >= def.secondsPerFlask) {
        m.data.progress = 0;
        m.data.input -= 1;
        m.data.output = (m.data.output ?? 0) + 1;
      }
      break;
    case "belowzero:decon_shower":
      for (const p of playersOn(players, m)) {
        const s = getState(p);
        s.rad = Math.max(0, s.rad - def.radPerSecond);
        try {
          dim.spawnParticle("minecraft:water_splash_particle_manual", { x: m.x + 0.5, y: m.y + 2.2, z: m.z + 0.5 });
        } catch {
          // particle id differs between versions; purely cosmetic
        }
        if (Math.random() < 0.3) p.playSound("random.fizz", { volume: 0.4, pitch: 1.4 });
      }
      break;
    case "belowzero:grow_lamp":
      growCrops(dim, m, def.effectRadius);
      if (hasTech("hydroponics")) growCrops(dim, m, def.effectRadius);
      break;
    case "belowzero:analysis_table":
      m.data.progress = (m.data.progress ?? 0) + 1;
      if (m.data.progress >= def.secondsPerSample) {
        m.data.progress = 0;
        m.data.inputCount -= 1;
        const out = (m.data.outputs ??= {});
        for (const [item, n] of Object.entries(rollYields(m.data.inputType))) out[item] = (out[item] ?? 0) + n;
        if (m.data.inputCount <= 0) m.data.inputType = undefined;
      }
      break;
  }
  markDirty(m);
}

// ----------------------------------------------------------------- tick
export function gridTick() {
  const byDim = new Map();
  const toRemove = [];
  for (const m of allMachines()) {
    const dim = world.getDimension(m.dim);
    let loaded = false;
    try {
      loaded = dim.isChunkLoaded(m);
    } catch {
      loaded = false;
    }
    if (!loaded) continue;
    // Validate: the block may have been removed by an explosion, a piston, /fill...
    let typeId;
    try {
      typeId = dim.getBlock(m)?.typeId;
    } catch {
      continue;
    }
    if (typeId !== m.type) {
      toRemove.push(m.key);
      continue;
    }
    if (!byDim.has(m.dim)) byDim.set(m.dim, { dim, nodes: [] });
    byDim.get(m.dim).nodes.push(m);
  }
  for (const k of toRemove) removeMachine(k);

  const newEffects = [];
  const newGridOf = new Map();

  const grids = [];
  const allPlayers = world.getAllPlayers();

  for (const [dimId, { dim, nodes }] of byDim) {
    const players = allPlayers.filter((p) => p.dimension.id === dimId);
    for (const group of buildGrids(nodes)) {
      let production = 0;
      for (const m of group) if (MACHINES[m.type].role === "generator") production += generate(dim, m, newEffects);

      const stores = group.filter((m) => capOf(m) > 0);
      const capacity = stores.reduce((a, m) => a + capOf(m), 0);
      const before = stores.reduce((a, m) => a + m.energy, 0);
      let pool = before;

      const consumers = group
        .filter((m) => MACHINES[m.type].role === "consumer")
        .sort((a, b) => MACHINES[a.type].priority - MACHINES[b.type].priority);
      let demand = 0;
      let unpowered = 0;
      for (const m of consumers) {
        const def = MACHINES[m.type];
        const wants = hasWork(m, players);
        const draw = drawOf(m);
        if (wants) demand += draw;
        const powered = wants && pool >= draw;
        if (powered) {
          pool -= draw;
          work(dim, m, players, newEffects);
        } else if (wants) {
          unpowered++;
        }
        if (m.data.powered !== powered) {
          m.data.powered = powered;
          markDirty(m);
        }
        setOn(dim, m, powered);
      }

      // Take what was used from generator buffers first, then batteries.
      let used = before - pool;
      const gens = stores.filter((m) => MACHINES[m.type].role === "generator");
      const bats = stores.filter((m) => MACHINES[m.type].role === "storage");
      for (const m of [...gens, ...bats]) {
        if (used <= 0) break;
        const take = Math.min(m.energy, used);
        m.energy -= take;
        used -= take;
        markDirty(m);
      }
      // Move what generators hold into batteries so they keep producing.
      for (const g of gens) {
        for (const b of bats) {
          const space = capOf(b) - b.energy;
          if (space <= 0 || g.energy <= 0) continue;
          const move = Math.min(space, g.energy);
          g.energy -= move;
          b.energy += move;
          markDirty(g);
          markDirty(b);
        }
      }

      const stats = {
        dim: dimId,
        nodes: group,
        energy: Math.round(pool),
        capacity,
        production: Math.round(production * 10) / 10,
        demand,
        unpowered,
      };
      grids.push(stats);
      for (const m of group) newGridOf.set(m.key, stats);
    }
  }

  effects = newEffects;
  gridOfMachine = newGridOf;
  lastGrids = grids;
}
