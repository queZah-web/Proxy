// =============================================================
//  /build  — builds the 300x300 spawn centered at [0, 0]
//  /build <phase>  — builds only up to that phase (1..3)
//  Requires operator permission. Works on Bedrock 1.21.100+.
// =============================================================
import {
  system, world, BlockTypes, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus,
} from "@minecraft/server";
import { Grid, HALF, BASE, LAYOUT, MAT_NAMES } from "./generator.js";
import { generate, AVAILABLE_PHASES } from "./spawn.js";
import { sectionBoxes } from "./boxes.js";

const SECTION = 64; // 64x64 blocks -> at most 25 chunks per ticking area
const TA_NAME = "spawn_build";

// material -> candidate Bedrock block ids (first one that exists wins)
const BLOCKS = {
  air: ["minecraft:air"], stone: ["minecraft:stone"], deepslate: ["minecraft:deepslate"],
  dirt: ["minecraft:dirt"], grass: ["minecraft:grass_block", "minecraft:grass"],
  moss: ["minecraft:moss_block"], mossy_cobble: ["minecraft:mossy_cobblestone"],
  cobble: ["minecraft:cobblestone"], andesite: ["minecraft:andesite", "minecraft:stone"],
  tuff: ["minecraft:tuff", "minecraft:stone"], gravel: ["minecraft:gravel"], sand: ["minecraft:sand"],
  clay: ["minecraft:clay"], water: ["minecraft:water"],
  stone_bricks: ["minecraft:stone_bricks", "minecraft:stonebrick"],
  mossy_stone_bricks: ["minecraft:mossy_stone_bricks", "minecraft:stone_bricks", "minecraft:stonebrick"],
  cracked_stone_bricks: ["minecraft:cracked_stone_bricks", "minecraft:stone_bricks", "minecraft:stonebrick"],
  lily: ["minecraft:waterlily", "minecraft:lily_pad"], coarse_dirt: ["minecraft:coarse_dirt", "minecraft:dirt"],
  smooth_stone: ["minecraft:smooth_stone"], podzol: ["minecraft:podzol"], calcite: ["minecraft:calcite"],
  // phase 2+
  quartz: ["minecraft:quartz_block"],
  smooth_quartz: ["minecraft:smooth_quartz", "minecraft:quartz_block"],
  quartz_pillar: ["minecraft:quartz_pillar", 'minecraft:quartz_block ["chisel_type"="lines","pillar_axis"="y"]', "minecraft:quartz_block"],
  quartz_bricks: ["minecraft:quartz_bricks", "minecraft:quartz_block"],
  chiseled_quartz: ["minecraft:chiseled_quartz_block", "minecraft:quartz_block"],
  white_concrete: ["minecraft:white_concrete", 'minecraft:concrete ["color"="white"]'],
  purple_concrete: ["minecraft:purple_concrete", 'minecraft:concrete ["color"="purple"]'],
  cyan_concrete: ["minecraft:cyan_concrete", 'minecraft:concrete ["color"="cyan"]'],
  light_gray_concrete: ["minecraft:light_gray_concrete", 'minecraft:concrete ["color"="silver"]'],
  amethyst: ["minecraft:amethyst_block"],
  amethyst_cluster: ["minecraft:amethyst_cluster"],
  purpur: ["minecraft:purpur_block"],
  stripped_birch: ["minecraft:stripped_birch_log", "minecraft:birch_log"],
  leaves_oak: ['minecraft:oak_leaves ["persistent_bit"=true]', 'minecraft:leaves ["old_leaf_type"="oak","persistent_bit"=true]'],
  leaves_azalea: ['minecraft:azalea_leaves ["persistent_bit"=true]'],
  leaves_dark: ['minecraft:dark_oak_leaves ["persistent_bit"=true]', 'minecraft:leaves2 ["new_leaf_type"="dark_oak","persistent_bit"=true]'],
  leaves_flower: ['minecraft:azalea_leaves_flowered ["persistent_bit"=true]'],
  stairs_n: ['minecraft:quartz_stairs ["weirdo_direction"=3]'],
  stairs_s: ['minecraft:quartz_stairs ["weirdo_direction"=2]'],
  stairs_e: ['minecraft:quartz_stairs ["weirdo_direction"=0]'],
  stairs_w: ['minecraft:quartz_stairs ["weirdo_direction"=1]'],
  purple_glass: ["minecraft:purple_stained_glass", 'minecraft:stained_glass ["color"="purple"]'],
  cyan_glass: ["minecraft:cyan_stained_glass", 'minecraft:stained_glass ["color"="cyan"]'],
  sea_lantern: ["minecraft:sea_lantern", "minecraft:sealantern"],
  crying_obsidian: ["minecraft:crying_obsidian"],
  iron_block: ["minecraft:iron_block"], beacon: ["minecraft:beacon"],
  spruce_planks: ["minecraft:spruce_planks", 'minecraft:planks ["wood_type"="spruce"]'],
  dark_oak_planks: ["minecraft:dark_oak_planks", 'minecraft:planks ["wood_type"="dark_oak"]'],
  spruce_log: ["minecraft:spruce_log"],
  spruce_fence: ["minecraft:spruce_fence", 'minecraft:fence ["wood_type"="spruce"]'],
  white_wool: ["minecraft:white_wool", 'minecraft:wool ["color"="white"]'],
  purple_wool: ["minecraft:purple_wool", 'minecraft:wool ["color"="purple"]'],
  blue_wool: ["minecraft:blue_wool", 'minecraft:wool ["color"="blue"]'],
  deepslate_tiles: ["minecraft:deepslate_tiles"], deepslate_bricks: ["minecraft:deepslate_bricks"],
  polished_deepslate: ["minecraft:polished_deepslate"],
  polished_andesite: ["minecraft:polished_andesite", "minecraft:andesite"],
  red_terracotta: ["minecraft:red_terracotta", 'minecraft:stained_hardened_clay ["color"="red"]'],
  gold_block: ["minecraft:gold_block"], iron_bars: ["minecraft:iron_bars"], barrel: ["minecraft:barrel"],
  // phase 3
  end_rod: ["minecraft:end_rod"], lantern: ["minecraft:lantern"],
  oak_log: ["minecraft:oak_log"], dark_oak_log: ["minecraft:dark_oak_log"],
  cherry_leaves: ['minecraft:cherry_leaves ["persistent_bit"=true]'],
  magenta_wool: ["minecraft:magenta_wool", 'minecraft:wool ["color"="magenta"]'],
  flower_red: ["minecraft:poppy"], flower_yellow: ["minecraft:dandelion", "minecraft:yellow_flower"],
  flower_allium: ["minecraft:allium"], flower_blue: ["minecraft:cornflower"],
  flower_white: ["minecraft:oxeye_daisy"], flower_bluet: ["minecraft:azure_bluet"],
  flower_lily: ["minecraft:lily_of_the_valley"],
  short_grass: ["minecraft:short_grass", "minecraft:tallgrass"], fern: ["minecraft:fern", "minecraft:short_grass"],
  bush: ["minecraft:azalea"], bush_flower: ["minecraft:flowering_azalea"], hay_block: ["minecraft:hay_block"],
};

function resolvePalette() {
  return MAT_NAMES.map((name) => {
    const list = BLOCKS[name] || ["minecraft:stone"];
    return list.find((id) => BlockTypes.get(id.split(" ")[0])) || "minecraft:stone";
  });
}

let busy = false;
const say = (msg) => world.sendMessage(`§b[Spawn]§r ${msg}`);
const bar = (msg) => { for (const p of world.getAllPlayers()) p.onScreenDisplay.setActionBar(msg); };

function runJob(gen) {
  return new Promise((resolve, reject) => {
    system.runJob((function* () {
      try { yield* gen; resolve(); } catch (e) { reject(e); }
    })());
  });
}

function sectionLoaded(dim, x1, z1, x2, z2) {
  for (let x = x1; x <= x2 + 15; x += 16)
    for (let z = z1; z <= z2 + 15; z += 16)
      if (!dim.getBlock({ x: Math.min(x, x2), y: BASE, z: Math.min(z, z2) })) return false;
  return true;
}

async function build(phases) {
  busy = true;
  const dim = world.getDimension("overworld");
  const t0 = Date.now();
  try {
    say(`Generating spawn (phase 1-${phases})...`);
    const G = new Grid();
    await runJob(generate(G, phases));
    const pal = resolvePalette();

    try { dim.runCommand(`tickingarea remove ${TA_NAME}`); } catch {}
    const sections = [];
    for (let x = -HALF; x < HALF; x += SECTION)
      for (let z = -HALF; z < HALF; z += SECTION)
        sections.push([x, z, Math.min(HALF - 1, x + SECTION - 1), Math.min(HALF - 1, z + SECTION - 1)]);

    let done = 0, failed = 0;
    for (const [x1, z1, x2, z2] of sections) {
      // load the chunks of this section
      if (!sectionLoaded(dim, x1, z1, x2, z2)) {
        dim.runCommand(`tickingarea add ${x1} 0 ${z1} ${x2} 0 ${z2} ${TA_NAME}`);
        let waited = 0;
        while (!sectionLoaded(dim, x1, z1, x2, z2) && waited < 400) { await system.waitTicks(5); waited += 5; }
      }
      // place blocks
      await runJob((function* () {
        for (const b of sectionBoxes(G, x1, z1, x2, z2)) {
          if (!b) { yield; continue; }
          try {
            dim.runCommand(`fill ${b.x1} ${b.y1} ${b.z1} ${b.x2} ${b.y2} ${b.z2} ${pal[b.m]}`);
          } catch { failed++; }
          yield;
        }
      })());
      try { dim.runCommand(`tickingarea remove ${TA_NAME}`); } catch {}
      done++;
      bar(`§aBuilding spawn: ${Math.round((done / sections.length) * 100)}%`);
    }

    // move everyone in the area to the top of the central platform
    for (const p of world.getAllPlayers()) {
      const l = p.location;
      if (p.dimension.id === dim.id && Math.abs(l.x) < HALF && Math.abs(l.z) < HALF)
        p.teleport({ x: 0.5, y: LAYOUT.platformTop + 1, z: 0.5 });
    }
    const secs = Math.round((Date.now() - t0) / 1000);
    say(`§aDone!§r Spawn built in ${secs}s${failed ? ` (${failed} fills failed)` : ""}.`);
  } catch (e) {
    say(`§cBuild failed:§r ${e}`);
  } finally {
    busy = false;
  }
}

system.beforeEvents.startup.subscribe((ev) => {
  ev.customCommandRegistry.registerCommand(
    {
      name: "spawn:build",
      description: "Build the 300x300 spawn at 0,0",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: false,
      optionalParameters: [{ name: "phase", type: CustomCommandParamType.Integer }],
    },
    (origin, phase) => {
      if (busy) return { status: CustomCommandStatus.Failure, message: "Already building, please wait." };
      const p = Math.max(1, Math.min(AVAILABLE_PHASES, phase ?? AVAILABLE_PHASES));
      system.run(() => build(p));
      return { status: CustomCommandStatus.Success, message: `Building spawn (phase 1-${p}). This takes a few minutes.` };
    },
  );
});
