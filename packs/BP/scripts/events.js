// Random events: the shelter is never completely safe.
//
// Every player gets an event every 10-20 minutes (if enabled in the
// terminal's Settings). Which one depends on where they are and what
// they have built: power surges and breakdowns need machines, hull
// breaches and tremors happen underground, raids and arrivals need a
// settlement. Fallout surges hit the whole surface.
import { system, world } from "@minecraft/server";
import { showWarning } from "./hud.js";
import { getFlag } from "./state.js";
import { hasTech } from "./research.js";
import { MACHINES } from "./power/machines.js";
import { allMachines, markDirty } from "./power/registry.js";
import { gridNear } from "./power/grid.js";
import { colonyOf, COLONY } from "./colony/colony.js";
import { spawnStranded } from "./colony/survivors.js";
import { box, chest, set } from "./structures/builder.js";

const MIN_GAP = 12000; // ticks between events per player (10 min)
const MAX_GAP = 24000; // (20 min)
const LEAK_SECONDS = 150;
const SURGE_SECONDS = 180;

/** @type {{dim: string, x: number, y: number, z: number, until: number, owner: string}[]} */
const leaks = [];
let surgeUntil = 0;

const now = () => system.currentTick;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// ------------------------------------------------------ queries (environment)
export function leakNear(dimId, loc, radius = 5) {
  return leaks.some((l) => l.dim === dimId && Math.hypot(l.x - loc.x, l.y - loc.y, l.z - loc.z) <= radius);
}

export function falloutMultiplier() {
  return now() < surgeUntil ? 2 : 1;
}

export function surgeActive() {
  return now() < surgeUntil;
}

export function eventsEnabled(player) {
  return getFlag(player, "events", true) !== false;
}

// ------------------------------------------------------------ the events
function nearbyMachines(player, radius = 24) {
  const out = [];
  for (const m of allMachines()) {
    if (m.dim !== player.dimension.id) continue;
    if (Math.hypot(m.x - player.location.x, m.y - player.location.y, m.z - player.location.z) <= radius) out.push(m);
  }
  return out;
}

function alert(player, title, detail, message, sound = "note.pling") {
  showWarning(player, title, detail);
  player.sendMessage(message);
  try {
    player.playSound(sound, { volume: 0.8 });
  } catch {
    // sound id differs between versions
  }
}

const EVENTS = {
  outage: {
    weight: (p) => {
      const g = gridNear(p.dimension.id, p.location, 24);
      return g && g.energy > 50 ? 3 : 0;
    },
    fire(p) {
      const g = gridNear(p.dimension.id, p.location, 24);
      if (!g) return;
      for (const m of g.nodes) {
        if (m.energy > 0) {
          m.energy = 0;
          markDirty(m);
        }
      }
      alert(p, "§c! POWER SURGE", "§7The batteries of your grid were drained", "§c[Event]§r A power surge drained every battery in your grid. Life support may go down: check your generators.", "random.fizz");
    },
  },
  breakdown: {
    weight: (p) => (nearbyMachines(p).some((m) => !m.data.broken && ["generator", "consumer"].includes(MACHINES[m.type].role)) ? (hasTech("repair") ? 1.5 : 3) : 0),
    fire(p) {
      const list = nearbyMachines(p).filter((m) => !m.data.broken && ["generator", "consumer"].includes(MACHINES[m.type].role));
      if (!list.length) return;
      const m = list[Math.floor(Math.random() * list.length)];
      m.data.broken = true;
      markDirty(m);
      const dim = p.dimension;
      try {
        dim.spawnParticle("minecraft:large_explosion", { x: m.x + 0.5, y: m.y + 1, z: m.z + 0.5 });
      } catch {
        // cosmetic
      }
      alert(
        p,
        "§6! MACHINE FAULT",
        `§7${MACHINES[m.type].name} at ${m.x}, ${m.y}, ${m.z}`,
        `§6[Event]§r Your §f${MACHINES[m.type].name}§r broke down at ${m.x}, ${m.y}, ${m.z}. Use a §fRepair Kit§r on it.`,
        "random.break",
      );
    },
  },
  leak: {
    weight: (p) => (p.location.y < 50 && !leaks.some((l) => l.owner === p.id) ? 2 : 0),
    fire(p) {
      const a = Math.random() * Math.PI * 2;
      const r = rnd(2, 4);
      const l = {
        dim: p.dimension.id,
        x: Math.floor(p.location.x + Math.cos(a) * r) + 0.5,
        y: Math.floor(p.location.y) + 1.5,
        z: Math.floor(p.location.z + Math.sin(a) * r) + 0.5,
        until: now() + LEAK_SECONDS * 20,
        owner: p.id,
      };
      leaks.push(l);
      alert(
        p,
        "§c! HULL BREACH",
        "§7Toxic gas is seeping in",
        "§c[Event]§r HULL BREACH! Toxic gas is seeping into your shelter. Use a §fRepair Kit§r near the leak (green smoke), wear your mask, or get out until it vents.",
        "random.fizz",
      );
    },
  },
  tremor: {
    weight: (p) => (p.location.y < 40 ? 2 : 0),
    fire(p) {
      if (hasTech("seismic")) {
        alert(p, "§e! SEISMIC ALERT", "§7Tremor in 5 seconds", "§e[Seismic monitor]§r Tremor detected. Brace!");
        system.runTimeout(() => p.isValid && tremor(p, true), 100);
      } else {
        tremor(p, false);
      }
    },
  },
  surge: {
    weight: () => (surgeActive() ? 0 : 1),
    fire() {
      surgeUntil = now() + SURGE_SECONDS * 20;
      world.sendMessage("§c[Event]§r FALLOUT SURGE! A cloud of fallout is passing over: surface radiation is doubled for 3 minutes. Stay below ground.");
      for (const pl of world.getAllPlayers()) showWarning(pl, "§c! FALLOUT SURGE", "§7Surface radiation x2 for 3 min");
    },
  },
  raid: {
    weight: (p) => (settlement(p)?.c.members.length ? 2 : 0),
    fire(p) {
      const s = settlement(p);
      if (!s) return;
      const count = Math.min(7, 3 + Math.floor(world.getDay() / 6));
      for (let i = 0; i < count; i++) {
        const pos = spotAround(s.dim, s.c.core, rnd(12, 18));
        try {
          s.dim.spawnEntity(Math.random() < 0.75 ? "belowzero:ghoul" : "belowzero:crawler", pos);
        } catch {
          // spawn failed (unloaded)
        }
      }
      alert(p, "§4! RAID", `§7${count} mutants attack your settlement`, `§4[Event]§r ${count} mutants are attacking your settlement! Your guards will fight, but they need help.`, "mob.zombie.say");
    },
  },
  arrival: {
    weight: (p) => {
      const s = settlement(p);
      return s && s.c.members.length < COLONY.maxMembers ? 1 : 0;
    },
    fire(p) {
      const s = settlement(p);
      if (!s) return;
      const e = spawnStranded(s.dim, spotAround(s.dim, s.c.core, 3));
      if (!e) return;
      alert(p, "§a! NEW ARRIVAL", "§7A survivor reached your settlement", "§a[Event]§r A survivor followed your radio beacon and is waiting at your Colony Core. Talk to them!", "random.levelup");
    },
  },
};

function settlement(p) {
  const c = colonyOf(p.id);
  if (!c?.core) return undefined;
  try {
    const dim = world.getDimension(c.core.dim);
    if (dim.getBlock(c.core)?.typeId !== "belowzero:colony_core") return undefined;
    return { c, dim };
  } catch {
    return undefined;
  }
}

/** A standing spot about `r` blocks from `c` (2 blocks of air on a floor). */
function spotAround(dim, c, r) {
  for (let tries = 0; tries < 12; tries++) {
    const a = Math.random() * Math.PI * 2;
    const x = Math.floor(c.x + Math.cos(a) * r);
    const z = Math.floor(c.z + Math.sin(a) * r);
    for (let dy = -3; dy <= 3; dy++) {
      const y = c.y + dy;
      try {
        const feet = dim.getBlock({ x, y, z });
        const head = dim.getBlock({ x, y: y + 1, z });
        const floor = dim.getBlock({ x, y: y - 1, z });
        if (feet?.isAir && head?.isAir && floor && !floor.isAir && !floor.isLiquid) return { x: x + 0.5, y, z: z + 0.5 };
      } catch {
        // unloaded
      }
    }
  }
  return { x: c.x + 0.5, y: c.y + 1, z: c.z + 1.5 };
}

const DIRS8 = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];

function tremor(p, warned) {
  const dim = p.dimension;
  try {
    p.runCommand("camerashake add @s 0.5 4 positional");
  } catch {
    // command unavailable
  }
  try {
    p.playSound("ambient.cave", { volume: 1, pitch: 0.5 });
  } catch {
    // ignore
  }
  // Rubble falls from the ceiling (not with a seismic warning).
  if (!warned) {
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(p.location.x) + rnd(-3, 3);
      const z = Math.floor(p.location.z) + rnd(-3, 3);
      for (let dy = 2; dy <= 5; dy++) {
        const y = Math.floor(p.location.y) + dy;
        try {
          const b = dim.getBlock({ x, y, z });
          const above = dim.getBlock({ x, y: y + 1, z });
          if (b?.isAir && above && !above.isAir && !above.isLiquid) {
            set(dim, { x, y, z }, "minecraft:gravel");
            break;
          }
        } catch {
          break;
        }
      }
    }
  }
  // Sometimes the quake cracks open a sealed cavity with old supplies.
  let found = "";
  if (Math.random() < 0.4) {
    const a = Math.floor(Math.random() * 8);
    const ang = (a * Math.PI) / 4;
    const d = rnd(14, 22);
    const cx = Math.floor(p.location.x + Math.cos(ang) * d);
    const cz = Math.floor(p.location.z + Math.sin(ang) * d);
    const cy = Math.floor(p.location.y);
    try {
      if (dim.isChunkLoaded({ x: cx, y: cy, z: cz })) {
        box(dim, { x: cx - 2, y: cy, z: cz - 2 }, { x: cx + 2, y: cy + 2, z: cz + 2 }, "minecraft:air");
        chest(dim, { x: cx, y: cy, z: cz + 1 }, "shelter");
        set(dim, { x: cx, y: cy + 2, z: cz - 1 }, "minecraft:lantern", { hanging: true });
        found = ` It cracked open a sealed cavity about ${d} m ${DIRS8[a]} of you.`;
      }
    } catch {
      // ignore
    }
  }
  alert(p, "§e! TREMOR", "§7The ground is shaking", `§e[Event]§r A tremor shakes the tunnels.${found}`);
}

// ------------------------------------------------------- repair a leak
/** Called when a player uses a Repair Kit in the air. */
export function tryFixLeak(player) {
  const i = leaks.findIndex(
    (l) => l.dim === player.dimension.id && Math.hypot(l.x - player.location.x, l.y - player.location.y - 1, l.z - player.location.z) <= 4.5,
  );
  if (i < 0) return false;
  leaks.splice(i, 1);
  player.sendMessage("§a[Repair]§r Leak sealed. The scrubbers will clear the air.");
  player.playSound("random.anvil_use", { pitch: 1.4, volume: 0.6 });
  return true;
}

// ----------------------------------------------------------------- tick
function pick(p) {
  /** @type {[string, number][]} */
  const options = Object.entries(EVENTS)
    .map(([id, e]) => /** @type {[string, number]} */ ([id, Number(e.weight(p))]))
    .filter(([, w]) => w > 0);
  const total = options.reduce((s, [, w]) => s + w, 0);
  if (!total) return undefined;
  let r = Math.random() * total;
  for (const [id, w] of options) if ((r -= w) < 0) return id;
  return options[0][0];
}

/** Run one event now (used by tests and the debug command). */
export function fireEvent(player, id) {
  const e = EVENTS[id ?? pick(player) ?? ""];
  if (!e) return undefined;
  e.fire(player);
  return id;
}

export const EVENT_IDS = Object.keys(EVENTS);

let tickCount = 0;

/** Called every second from main.js. */
export function eventsTick() {
  tickCount++;
  const t = now();
  // Leaks: smoke, hiss, expiry.
  for (let i = leaks.length - 1; i >= 0; i--) {
    const l = leaks[i];
    if (t > l.until) {
      leaks.splice(i, 1);
      const owner = world.getAllPlayers().find((pl) => pl.id === l.owner);
      owner?.sendMessage("§7[Event] The leak has vented out on its own.");
      continue;
    }
    try {
      const dim = world.getDimension(l.dim);
      dim.spawnParticle("minecraft:villager_happy", { x: l.x, y: l.y, z: l.z });
      dim.spawnParticle("minecraft:basic_smoke_particle", { x: l.x, y: l.y + 0.3, z: l.z });
      if (tickCount % 3 === 0) dim.playSound("random.fizz", { x: l.x, y: l.y, z: l.z }, { volume: 0.4, pitch: 0.7 });
    } catch {
      // unloaded / particle missing
    }
  }
  if (tickCount % 10 !== 0) return;
  // Schedule per player, using world time so it survives reloads.
  const abs = world.getAbsoluteTime();
  for (const p of world.getAllPlayers()) {
    if (!eventsEnabled(p) || !p.getDynamicProperty("bz:bunker")) continue;
    const next = p.getDynamicProperty("bz:nextEvent");
    if (typeof next !== "number" || next > abs + MAX_GAP * 2) {
      p.setDynamicProperty("bz:nextEvent", abs + rnd(MIN_GAP, MAX_GAP));
      continue;
    }
    if (abs < next) continue;
    p.setDynamicProperty("bz:nextEvent", abs + rnd(MIN_GAP, MAX_GAP));
    try {
      fireEvent(p);
    } catch (err) {
      console.warn(`[BELOW ZERO] event failed: ${err}`);
    }
  }
}
