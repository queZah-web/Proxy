// =============================================================
//  /build  — builds the 200x200 medieval village lobby centred on
//  [0, 0] in one go (everything rises together, layer by layer),
//  then clears the sky above the old 300x300 spawn area.
//  Requires operator permission.
// =============================================================
import {
  system, world, BlockTypes, CommandPermissionLevel, CustomCommandStatus,
} from "@minecraft/server";
import { Grid, M, HALF, Y0, YTOP, MAT_NAMES } from "./generator.js";
import { generate } from "./spawn.js";
import { SPAWN_POINT } from "./village.js";
import { boxes } from "./boxes.js";

const BUDGET_MS = 38; // work per tick (a tick is 50 ms)
const TA = ["spawn_q1", "spawn_q2", "spawn_q3", "spawn_q4"];
// 4 quadrants of exactly 10x10 chunks each (ticking-area limit is 100 chunks)
const QUADS = [[-HALF, -HALF, -1, -1], [0, -HALF, HALF - 1, -1], [-HALF, 0, -1, HALF - 1], [0, 0, HALF - 1, HALF - 1]];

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
  amethyst_cluster: ['minecraft:amethyst_cluster ["minecraft:block_face"="up"]', "minecraft:amethyst_cluster"],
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
  // floating lobby
  end_stone: ["minecraft:end_stone"], end_bricks: ["minecraft:end_bricks"],
  end_stairs_n: ['minecraft:end_brick_stairs ["weirdo_direction"=3]'],
  end_stairs_s: ['minecraft:end_brick_stairs ["weirdo_direction"=2]'],
  end_stairs_e: ['minecraft:end_brick_stairs ["weirdo_direction"=0]'],
  end_stairs_w: ['minecraft:end_brick_stairs ["weirdo_direction"=1]'],
  purpur_pillar: ['minecraft:purpur_pillar ["pillar_axis"="y"]', "minecraft:purpur_block"],
  blackstone: ["minecraft:blackstone"], polished_blackstone: ["minecraft:polished_blackstone"],
  blackstone_bricks: ["minecraft:polished_blackstone_bricks"],
  chiseled_blackstone: ["minecraft:chiseled_polished_blackstone", "minecraft:polished_blackstone"],
  gilded_blackstone: ["minecraft:gilded_blackstone", "minecraft:gold_block"],
  obsidian: ["minecraft:obsidian"], glowstone: ["minecraft:glowstone"], shroomlight: ["minecraft:shroomlight", "minecraft:glowstone"],
  ochre_froglight: ["minecraft:ochre_froglight", "minecraft:glowstone"],
  pearl_froglight: ["minecraft:pearlescent_froglight", "minecraft:sea_lantern"],
  magenta_glass: ["minecraft:magenta_stained_glass", 'minecraft:stained_glass ["color"="magenta"]'],
  iron_chain: ['minecraft:iron_chain ["pillar_axis"="y"]', "minecraft:chain", "minecraft:iron_bars"],
  dark_oak_fence: ["minecraft:dark_oak_fence", 'minecraft:fence ["wood_type"="dark_oak"]'],
  smooth_sandstone: ["minecraft:smooth_sandstone"], cut_sandstone: ["minecraft:cut_sandstone"],
  moss_carpet: ["minecraft:moss_carpet"], purple_terracotta: ["minecraft:purple_terracotta"],
  cluster_down: ['minecraft:amethyst_cluster ["minecraft:block_face"="down"]'],
  cherry_log: ['minecraft:cherry_log ["pillar_axis"="y"]', "minecraft:dark_oak_log"],
  tinted_glass: ["minecraft:tinted_glass"], budding_amethyst: ["minecraft:budding_amethyst", "minecraft:amethyst_block"],
  // medieval village
  spruce_leaves: ['minecraft:spruce_leaves ["persistent_bit"=true]', 'minecraft:leaves ["old_leaf_type"="spruce","persistent_bit"=true]'],
  birch_log: ["minecraft:birch_log"], birch_leaves: ['minecraft:birch_leaves ["persistent_bit"=true]'],
  glass_pane: ["minecraft:glass_pane"], mangrove_planks: ["minecraft:mangrove_planks", "minecraft:red_terracotta"],
  roof_n: ['minecraft:mangrove_stairs ["weirdo_direction"=3]'], roof_s: ['minecraft:mangrove_stairs ["weirdo_direction"=2]'],
  roof_e: ['minecraft:mangrove_stairs ["weirdo_direction"=0]'], roof_w: ['minecraft:mangrove_stairs ["weirdo_direction"=1]'],
  sb_stairs_n: ['minecraft:stone_brick_stairs ["weirdo_direction"=3]'], sb_stairs_s: ['minecraft:stone_brick_stairs ["weirdo_direction"=2]'],
  sb_stairs_e: ['minecraft:stone_brick_stairs ["weirdo_direction"=0]'], sb_stairs_w: ['minecraft:stone_brick_stairs ["weirdo_direction"=1]'],
  ws_n: ['minecraft:spruce_stairs ["weirdo_direction"=3]'], ws_s: ['minecraft:spruce_stairs ["weirdo_direction"=2]'],
  ws_e: ['minecraft:spruce_stairs ["weirdo_direction"=0]'], ws_w: ['minecraft:spruce_stairs ["weirdo_direction"=1]'],
  ladder_n: ['minecraft:ladder ["facing_direction"=2]'], ladder_s: ['minecraft:ladder ["facing_direction"=3]'],
  ladder_w: ['minecraft:ladder ["facing_direction"=4]'], ladder_e: ['minecraft:ladder ["facing_direction"=5]'],
  furnace_n: ['minecraft:furnace ["minecraft:cardinal_direction"="north"]', "minecraft:furnace"],
  furnace_s: ['minecraft:furnace ["minecraft:cardinal_direction"="south"]', "minecraft:furnace"],
  furnace_e: ['minecraft:furnace ["minecraft:cardinal_direction"="east"]', "minecraft:furnace"],
  furnace_w: ['minecraft:furnace ["minecraft:cardinal_direction"="west"]', "minecraft:furnace"],
  campfire: ["minecraft:campfire"], wheat: ['minecraft:wheat ["growth"=7]'],
  farmland: ['minecraft:farmland ["moisturized_amount"=7]'], snow: ["minecraft:snow"], oak_planks: ["minecraft:oak_planks"],
  red_wool: ["minecraft:red_wool"], yellow_wool: ["minecraft:yellow_wool"], lime_wool: ["minecraft:lime_wool"], orange_wool: ["minecraft:orange_wool"],
  blue_glass: ["minecraft:blue_stained_glass"], lime_glass: ["minecraft:lime_stained_glass"],
  red_glass: ["minecraft:red_stained_glass"], orange_glass: ["minecraft:orange_stained_glass"],
  chiseled_stone_bricks: ["minecraft:chiseled_stone_bricks", "minecraft:stone_bricks"],
  fall_water: ["minecraft:air"], lantern_hang: ['minecraft:lantern ["hanging"=true]', "minecraft:lantern"],
  pumpkin: ["minecraft:pumpkin"], melon: ["minecraft:melon_block"], grass_path: ["minecraft:grass_path", "minecraft:coarse_dirt"],
  bookshelf: ["minecraft:bookshelf"], crafting_table: ["minecraft:crafting_table"], chest: ["minecraft:chest"],
  cauldron: ["minecraft:cauldron"], enchanting_table: ["minecraft:enchanting_table"], brewing_stand: ["minecraft:brewing_stand"],
  composter: ["minecraft:composter"], cartography_table: ["minecraft:cartography_table"],
  red_carpet: ["minecraft:red_carpet"], brown_carpet: ["minecraft:brown_carpet"],
  pressure_plate: ["minecraft:spruce_pressure_plate"],
  leaf_litter: ['minecraft:leaf_litter ["growth"=3]', "minecraft:short_grass"],
  wildflowers: ['minecraft:wildflowers ["growth"=3]', "minecraft:dandelion"],
  pink_petals: ['minecraft:pink_petals ["growth"=3]', "minecraft:allium"],
  firefly_bush: ["minecraft:firefly_bush", "minecraft:fern"], leafy_bush: ["minecraft:bush", "minecraft:azalea"],
  mushroom_brown: ["minecraft:brown_mushroom"], mushroom_red: ["minecraft:red_mushroom"],
  log_x: ['minecraft:oak_log ["pillar_axis"="x"]'], log_z: ['minecraft:oak_log ["pillar_axis"="z"]'],
  reeds: ["minecraft:reeds", "minecraft:sugar_cane"], carved_pumpkin: ["minecraft:carved_pumpkin", "minecraft:pumpkin"],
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
const run = (dim, cmd) => { try { return dim.runCommand(cmd).successCount > 0; } catch { return false; } };

// Runs a generator as fast as possible: ~BUDGET_MS of work every tick.
function pump(gen) {
  return new Promise((resolve, reject) => {
    const id = system.runInterval(() => {
      const t = Date.now();
      try {
        while (Date.now() - t < BUDGET_MS) {
          if (gen.next().done) { system.clearRun(id); resolve(); return; }
        }
      } catch (e) { system.clearRun(id); reject(e); }
    }, 1);
  });
}

function allLoaded(dim) {
  for (let cx = -HALF; cx < HALF; cx += 16)
    for (let cz = -HALF; cz < HALF; cz += 16)
      if (!dim.getBlock({ x: cx, y: 64, z: cz })) return false;
  return !!dim.getBlock({ x: HALF - 1, y: 64, z: HALF - 1 });
}

// Pass order avoids glitches: solids bottom-up, then clear air top-down
// (so old sand/gravel never falls in), then water & plants bottom-up.
const LATE = new Set(["water", "lily", "sand", "gravel", "flower_red", "flower_yellow", "flower_allium",
  "flower_blue", "flower_white", "flower_bluet", "flower_lily", "short_grass", "fern", "bush", "bush_flower",
  "lantern", "end_rod", "amethyst_cluster", "cluster_down", "moss_carpet", "lantern_hang", "red_carpet", "brown_carpet",
  "pressure_plate", "ladder_n", "ladder_s", "ladder_e", "ladder_w", "wheat", "campfire", "reeds", "leaf_litter", "wildflowers", "pink_petals", "firefly_bush",
  "leafy_bush", "mushroom_brown", "mushroom_red"].map((n) => M[n]));
const PASSES = [
  { include: (m) => m !== M.air && !LATE.has(m), topDown: false },
  { include: (m) => m === M.air, topDown: true },
  { include: (m) => LATE.has(m), topDown: false },
];

async function build(player) {
  busy = true;
  const dim = world.getDimension("overworld");
  const t0 = Date.now();
  const viewY = YTOP + 3;
  try {
    // 1) viewing platform high above the spawn, so nobody gets stuck inside blocks
    run(dim, `fill -2 ${viewY} -2 2 ${viewY} 2 glass`);
    for (const p of world.getAllPlayers()) {
      const l = p.location;
      if (p.dimension.id === dim.id && Math.abs(l.x) < HALF + 8 && Math.abs(l.z) < HALF + 8)
        p.teleport({ x: 0.5, y: viewY + 1, z: 0.5 });
    }

    // 2) load the whole 300x300 area at once
    say("Loading the area...");
    TA.forEach((n) => run(dim, `tickingarea remove ${n}`));
    QUADS.forEach(([x1, z1, x2, z2], i) => run(dim, `tickingarea add ${x1} 0 ${z1} ${x2} 0 ${z2} ${TA[i]}`));

    // 3) design the spawn in memory (while chunks load)
    say("Designing the spawn...");
    const G = new Grid();
    await pump(generate(G));
    const pal = resolvePalette();
    for (let i = 0; i < 600 && !allLoaded(dim); i += 10) await system.waitTicks(10);

    // 4) place everything in one go
    say("Building...");
    const failed = [];
    const layers = YTOP - Y0 + 2;
    let done = 0;
    await pump((function* () {
      for (const pass of PASSES) {
        for (const b of boxes(G, -HALF, -HALF, HALF - 1, HALF - 1, pass.include, pass.topDown)) {
          if (!b) {
            done++;
            if (done % 3 === 0) bar(`§aBuilding spawn: ${Math.min(100, Math.round((done / (layers * 3)) * 100))}%`);
            yield;
            continue;
          }
          const cmd = `fill ${b.x1} ${b.y1} ${b.z1} ${b.x2} ${b.y2} ${b.z2} ${pal[b.m]}`;
          if (!run(dim, cmd)) failed.push(cmd);
          yield;
        }
      }
    })());

    // 5) retry anything that failed (e.g. a chunk that loaded late)
    if (failed.length) {
      await system.waitTicks(40);
      const again = failed.splice(0);
      await pump((function* () { for (const c of again) { if (!run(dim, c)) failed.push(c); yield; } })());
    }

    run(dim, `fill -2 ${viewY} -2 2 ${viewY} 2 air`);
    // players respawn on the spawn square
    run(dim, `setworldspawn ${Math.floor(SPAWN_POINT.x)} ${SPAWN_POINT.y} ${Math.floor(SPAWN_POINT.z)}`);
    run(dim, "gamerule spawnradius 0");
    for (const p of world.getAllPlayers()) {
      const l = p.location;
      if (p.dimension.id === dim.id && Math.abs(l.x) < HALF + 8 && Math.abs(l.z) < HALF + 8)
        p.teleport(SPAWN_POINT);
    }
    // clear the sky over the old 300x300 spawn (removes the old floating lobby)
    for (let tx = -150; tx < 150; tx += 100)
      for (let tz = -150; tz < 150; tz += 100) {
        bar(`§aClearing the old spawn...`);
        run(dim, `tickingarea add ${tx} 0 ${tz} ${tx + 99} 0 ${tz + 99} spawn_wipe`);
        for (let i = 0; i < 200 && !dim.getBlock({ x: tx + 99, y: 200, z: tz + 99 }); i += 10) await system.waitTicks(10);
        await pump((function* () {
          for (let y = YTOP + 1; y <= 240; y += 3) { run(dim, `fill ${tx} ${y} ${tz} ${tx + 99} ${Math.min(240, y + 2)} ${tz + 99} air`); yield; }
        })());
        run(dim, "tickingarea remove spawn_wipe");
      }
    const secs = Math.round((Date.now() - t0) / 1000);
    say(`§aDone!§r Spawn built in ${secs}s${failed.length ? ` (${failed.length} parts failed, run /build again)` : ""}.`);
  } catch (e) {
    say(`§cBuild failed:§r ${e}`);
  } finally {
    TA.forEach((n) => run(dim, `tickingarea remove ${n}`));
    run(dim, "tickingarea remove spawn_wipe");
    busy = false;
  }
}

system.beforeEvents.startup.subscribe((ev) => {
  ev.customCommandRegistry.registerCommand(
    {
      name: "spawn:build",
      description: "Build the medieval village lobby at 0,0",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: false,
    },
    (origin) => {
      if (busy) return { status: CustomCommandStatus.Failure, message: "Already building, please wait." };
      system.run(() => build(origin.sourceEntity));
      return { status: CustomCommandStatus.Success, message: "Building the spawn..." };
    },
  );
});
