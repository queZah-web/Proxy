// Builder Tablet blueprints: build a whole room in front of you at once.
//
// Every blueprint is written in local coordinates: dx to the right,
// dy up (0 = the floor under your feet), dz forward (1 = the block in
// front of you). The tablet turns it to face the way you look.
import { BlockPermutation, BlockVolume, GameMode, system } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import { addMachine } from "../power/registry.js";
import { canAfford, count, pay, prettyName } from "./inv.js";
import { hasTech } from "../research.js";
import { spawnRover } from "../rover.js";

const B = "belowzero:";
const WALL = "minecraft:stone_bricks";
const FLOOR = "minecraft:polished_andesite";
const LIGHT = B + "emergency_light";
const CS = "minecraft:cobblestone";

/** Blocks a blueprint must never overwrite. */
const PROTECTED = new Set([
  "minecraft:bedrock",
  "minecraft:chest",
  "minecraft:trapped_chest",
  "minecraft:barrel",
  "minecraft:ender_chest",
  "minecraft:end_portal_frame",
  B + "colony_core",
]);
const isProtected = (id) => PROTECTED.has(id) || id.includes("shulker_box") || (id.startsWith(B) && id !== LIGHT && id !== B + "uranium_ore");

/** A hollow room with floor, walls, ceiling lights and a doorway at the front. */
function shell(b, w, h, d) {
  const hw = Math.floor(w / 2);
  b.box([-hw, 0, 1], [hw, h - 1, d], WALL);
  b.box([-hw + 1, 1, 2], [hw - 1, h - 2, d - 1], "minecraft:air");
  b.box([-hw + 1, 0, 2], [hw - 1, 0, d - 1], FLOOR);
  b.box([0, 1, 1], [0, 2, 1], "minecraft:air"); // doorway
  b.set([-hw + 1, h - 2, 2], LIGHT);
  b.set([hw - 1, h - 2, 2], LIGHT);
  b.set([-hw + 1, h - 2, d - 1], LIGHT);
  b.set([hw - 1, h - 2, d - 1], LIGHT);
  return hw;
}

export const BLUEPRINTS = [
  {
    id: "room",
    name: "Survival Room",
    desc: "A 5x5 reinforced room with emergency lights. The basic module of every shelter.",
    size: [7, 5, 7],
    cost: [[CS, 40], [LIGHT, 2]],
    build(b) {
      shell(b, 7, 5, 7);
    },
  },
  {
    id: "corridor",
    name: "Corridor",
    desc: "A 3-wide, 7-long reinforced tunnel to connect your rooms. Open at both ends.",
    size: [5, 5, 9],
    cost: [[CS, 24], [LIGHT, 1]],
    build(b) {
      b.box([-2, 0, 1], [2, 4, 9], WALL);
      b.box([-1, 1, 1], [1, 3, 9], "minecraft:air");
      b.box([-1, 0, 1], [1, 0, 9], FLOOR);
      b.set([0, 4, 5], LIGHT);
    },
  },
  {
    id: "bunks",
    name: "Bunk Room",
    desc: "Sleeps 4. Beds near the Colony Core keep your settlers happy.",
    size: [7, 5, 7],
    cost: [[CS, 40], ["minecraft:white_wool", 12], ["minecraft:oak_planks", 12], [LIGHT, 2]],
    build(b) {
      shell(b, 7, 5, 7);
      // beds along the side walls, heads against the wall
      for (const dz of [3, 5]) {
        b.bed([-2, 1, dz], "left");
        b.bed([2, 1, dz], "right");
      }
      b.set([0, 1, 6], "minecraft:barrel", { facing_direction: 1 });
    },
  },
  {
    id: "farm",
    name: "Farm Module",
    desc: "Irrigated farmland under two Grow Lamps. Connect the lamps to power and the wheat grows without sun.",
    size: [9, 5, 9],
    cost: [[CS, 50], ["minecraft:dirt", 20], ["minecraft:wheat_seeds", 8], [B + "grow_lamp", 2]],
    build(b) {
      shell(b, 9, 5, 9);
      b.box([-3, 0, 3], [3, 0, 8], "minecraft:farmland", { moisturized_amount: 7 });
      b.box([0, 0, 3], [0, 0, 8], "minecraft:water");
      b.box([-3, 1, 3], [-1, 1, 8], "minecraft:wheat", { growth: 0 });
      b.box([1, 1, 3], [3, 1, 8], "minecraft:wheat", { growth: 0 });
      b.machine([-2, 4, 5], B + "grow_lamp");
      b.machine([2, 4, 6], B + "grow_lamp");
    },
  },
  {
    id: "storage",
    name: "Storage Room",
    desc: "Eight barrels on shelves. Room for everything you drag back from the ruins.",
    size: [7, 5, 7],
    cost: [[CS, 40], ["minecraft:oak_planks", 40]],
    build(b) {
      shell(b, 7, 5, 7);
      for (const dz of [3, 4, 5, 6]) {
        b.set([-2, 1, dz], "minecraft:barrel", { facing_direction: 1 });
        b.set([2, 1, dz], "minecraft:barrel", { facing_direction: 1 });
      }
    },
  },
  {
    id: "outpost",
    name: "Surface Outpost",
    desc: "A sealed hut with an Air Scrubber, a Solar Panel on the roof and a Battery Bank. A safe pocket on the surface.",
    size: [7, 6, 7],
    cost: [[CS, 50], ["minecraft:glass", 8], [B + "air_scrubber", 1], [B + "solar_panel", 1], [B + "battery_bank", 1]],
    build(b) {
      shell(b, 7, 5, 7);
      for (const dz of [3, 5]) {
        b.set([-3, 2, dz], "minecraft:glass");
        b.set([3, 2, dz], "minecraft:glass");
      }
      b.machine([-2, 1, 6], B + "air_scrubber");
      b.machine([2, 1, 6], B + "battery_bank");
      b.machine([0, 5, 4], B + "solar_panel");
    },
  },
  {
    id: "rover",
    name: "Exploration Rover",
    desc: "A sealed vehicle for the surface: filtered air, 85% radiation shielding, climate control. Comes with a little fuel. Needs the Rover Engineering research.",
    size: [2, 2, 2],
    requires: "rover",
    vehicle: true,
    cost: [["minecraft:iron_block", 4], [B + "machine_frame", 2], [B + "circuit_board", 4], [B + "copper_coil", 4],
      ["minecraft:glass", 6], [B + "battery_bank", 1]],
    build() {},
  },
];

// ------------------------------------------------------------- facing
const DIRS = {
  south: { f: [0, 1], r: [-1, 0], name: "south", back: "north", bed: 0 },
  west: { f: [-1, 0], r: [0, -1], name: "west", back: "east", bed: 1 },
  north: { f: [0, -1], r: [1, 0], name: "north", back: "south", bed: 2 },
  east: { f: [1, 0], r: [0, 1], name: "east", back: "west", bed: 3 },
};
const BED_DIR = ["south", "west", "north", "east"];

export function facingOf(player) {
  const v = player.getViewDirection();
  if (Math.abs(v.x) > Math.abs(v.z)) return v.x > 0 ? DIRS.east : DIRS.west;
  return v.z > 0 ? DIRS.south : DIRS.north;
}

/** Make a builder that maps local coordinates to the world. */
export function makeBuilder(dim, origin, dir, dryRun = false) {
  const touched = [];
  const machines = [];
  const at = ([dx, dy, dz]) => ({
    x: origin.x + dir.r[0] * dx + dir.f[0] * dz,
    y: origin.y + dy,
    z: origin.z + dir.r[1] * dx + dir.f[1] * dz,
  });
  const perm = (block, states) => {
    try {
      return states ? BlockPermutation.resolve(block, states) : BlockPermutation.resolve(block);
    } catch {
      return undefined;
    }
  };
  const b = {
    touched,
    machines,
    at,
    box(a, c, block, states) {
      const p = at(a);
      const q = at(c);
      const min = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), z: Math.min(p.z, q.z) };
      const max = { x: Math.max(p.x, q.x), y: Math.max(p.y, q.y), z: Math.max(p.z, q.z) };
      touched.push([min, max]);
      if (dryRun) return;
      const pm = perm(block, states);
      if (pm) dim.fillBlocks(new BlockVolume(min, max), pm);
    },
    set(p, block, states) {
      const w = at(p);
      touched.push([w, w]);
      if (dryRun) return;
      const pm = perm(block, states);
      if (pm) {
        try {
          dim.setBlockPermutation(w, pm);
        } catch {
          // outside the world
        }
      }
    },
    /** A bed lying along the wall on the given side, head at the wall. */
    bed(p, side) {
      // the head points to the right or left of the builder's facing
      const headDir = side === "right" ? dir.r : [-dir.r[0], -dir.r[1]];
      const name = Object.values(DIRS).find((d) => d.f[0] === headDir[0] && d.f[1] === headDir[1]);
      const n = name ? BED_DIR.indexOf(name.name) : 0;
      const foot = side === "right" ? [p[0] - 1, p[1], p[2]] : [p[0] + 1, p[1], p[2]];
      b.set(foot, "minecraft:bed", { direction: n, head_piece_bit: false });
      b.set(p, "minecraft:bed", { direction: n, head_piece_bit: true });
    },
    machine(p, type) {
      b.set(p, type, { "minecraft:cardinal_direction": dir.back });
      machines.push([at(p), type]);
    },
  };
  return b;
}

/** Find something in the footprint the blueprint must not destroy. */
function blocker(dim, bp, origin, dir) {
  const dry = makeBuilder(dim, origin, dir, true);
  bp.build(dry);
  for (const [min, max] of dry.touched) {
    for (let x = min.x; x <= max.x; x++)
      for (let y = min.y; y <= max.y; y++)
        for (let z = min.z; z <= max.z; z++) {
          if (y < dim.heightRange.min + 1 || y >= dim.heightRange.max) return "the edge of the world";
          let id;
          try {
            id = dim.getBlock({ x, y, z })?.typeId;
          } catch {
            return "unloaded ground";
          }
          if (id === undefined) return "unloaded ground";
          if (isProtected(id)) return prettyName(id) + ` at ${x}, ${y}, ${z}`;
        }
  }
  return undefined;
}

function buildVehicle(player, bp) {
  if (!hasTech(bp.requires)) return player.sendMessage("§cResearch §fRover Engineering§c first (Terminal > Research).");
  if (player.getGameMode() !== GameMode.Creative && !pay(player, bp.cost)) return player.sendMessage("§cMissing materials.");
  const v = player.getViewDirection();
  const len = Math.hypot(v.x, v.z) || 1;
  spawnRover(player.dimension, { x: player.location.x + (v.x / len) * 3, y: player.location.y + 0.5, z: player.location.z + (v.z / len) * 3 }, 300);
  player.playSound("random.anvil_use", { volume: 0.7, pitch: 0.8 });
  player.sendMessage("§aExploration Rover assembled. Sneak + use it for its menu. Load fuel before going up!");
}

export function build(player, bp) {
  if (bp.vehicle) return buildVehicle(player, bp);
  const dim = player.dimension;
  const dir = facingOf(player);
  const feet = player.location;
  const origin = { x: Math.floor(feet.x), y: Math.floor(feet.y) - 1, z: Math.floor(feet.z) };
  const stop = blocker(dim, bp, origin, dir);
  if (stop) return player.sendMessage(`§cCan't build here: it would destroy ${stop}.`);
  if (player.getGameMode() !== GameMode.Creative && !pay(player, bp.cost)) {
    return player.sendMessage("§cMissing materials.");
  }
  const b = makeBuilder(dim, origin, dir);
  bp.build(b);
  for (const [loc, type] of b.machines) addMachine(type, dim.id, loc);
  dim.playSound("random.anvil_use", feet, { volume: 0.7, pitch: 0.8 });
  dim.spawnParticle("minecraft:large_explosion", b.at([0, 2, Math.ceil(bp.size[2] / 2)]));
  player.sendMessage(`§aBuilt: ${bp.name}.`);
}

// --------------------------------------------------------------- menus
function costText(player, cost) {
  return cost
    .map(([id, n]) => {
      const have = count(player, id);
      return `${have >= n ? "§a" : "§c"}${n} ${prettyName(id)} §8(${have})`;
    })
    .join("\n");
}

export function openTablet(player) {
  const creative = player.getGameMode() === GameMode.Creative;
  const form = new ActionFormData()
    .title("§l§bBUILDER TABLET")
    .header("BLUEPRINTS")
    .label("§8Stand where the doorway should be and look the way the room should go. The room is dug out of the rock in front of you.");
  for (const bp of BLUEPRINTS) {
    const locked = bp.requires && !hasTech(bp.requires);
    const ok = !locked && (creative || canAfford(player, bp.cost));
    form.button(`${ok ? "§f§l" : "§8"}${bp.name}\n§r§8${locked ? "needs research" : bp.vehicle ? "vehicle" : bp.size.join("x")}`);
  }
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined) return;
      const bp = BLUEPRINTS[r.selection];
      new MessageFormData()
        .title(`§l${bp.name}`)
        .body(`${bp.desc}\n\n§lCost:§r\n${costText(player, bp.cost)}\n\n${bp.vehicle ? "§eThe rover appears in front of you." : `§eFacing ${facingOf(player).name}. Everything in the way is removed.`}`)
        .button1("§lBuild")
        .button2("Cancel")
        .show(player)
        .then((x) => {
          if (x.selection === 0) system.run(() => build(player, bp));
        })
        .catch(() => {});
    })
    .catch(() => {});
}
