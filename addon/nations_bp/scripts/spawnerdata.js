// Spawners and one-block farms, brought over from the owner's own SMP add-on.
// Prices are set so that one pays for itself after at least 360 hours.
// [block, Arabic name, price, kills an hour, XP a kill, icon, loot: [item, least, most, chance][]]
/** @type {[string, string, number, number, number, string, [string, number, number, number][]][]} */
export const GENERATORS = [
  ["nations:sp_chicken", "سبونر دجاج", 103500, 75, 2, "textures/smp/spawners/chicken", [["minecraft:feather",0,2,1],["minecraft:chicken",1,1,1],["minecraft:egg",1,1,0.3]]],
  ["nations:sp_pig", "سبونر خنزير", 108000, 75, 2, "textures/smp/spawners/pig", [["minecraft:porkchop",1,3,1]]],
  ["nations:sp_squid", "سبونر حبار", 108000, 75, 2, "textures/smp/spawners/squid", [["minecraft:ink_sac",1,3,1]]],
  ["nations:sp_sheep", "سبونر خروف", 135000, 75, 2, "textures/smp/spawners/sheep", [["minecraft:white_wool",1,1,1],["minecraft:mutton",1,2,1]]],
  ["nations:sp_zombie", "سبونر زومبي", 172500, 150, 5, "textures/smp/spawners/zombie", [["minecraft:rotten_flesh",0,2,1],["minecraft:iron_ingot",1,1,0.025],["minecraft:carrot",1,1,0.025],["minecraft:potato",1,1,0.025]]],
  ["nations:sp_skeleton", "سبونر سكلتون", 172500, 150, 5, "textures/smp/spawners/skeleton", [["minecraft:bone",0,2,1],["minecraft:arrow",0,2,1]]],
  ["nations:sp_spider", "سبونر عنكبوت", 172500, 150, 5, "textures/smp/spawners/spider", [["minecraft:string",0,2,1],["minecraft:spider_eye",1,1,0.33]]],
  ["nations:sp_husk", "سبونر هسك", 172500, 150, 5, "textures/smp/spawners/husk", [["minecraft:rotten_flesh",0,2,1],["minecraft:iron_ingot",1,1,0.025]]],
  ["nations:sp_cow", "سبونر بقر", 172500, 75, 2, "textures/smp/spawners/cow", [["minecraft:leather",0,2,1],["minecraft:beef",1,3,1]]],
  ["nations:sp_cave_spider", "سبونر عنكبوت الكهف", 207000, 150, 5, "textures/smp/spawners/cave_spider", [["minecraft:string",0,2,1],["minecraft:spider_eye",1,1,0.33]]],
  ["nations:sp_drowned", "سبونر غريق", 207000, 150, 5, "textures/smp/spawners/drowned", [["minecraft:rotten_flesh",0,2,1],["minecraft:copper_ingot",1,1,0.11]]],
  ["nations:sp_stray", "سبونر ستراي", 207000, 150, 5, "textures/smp/spawners/stray", [["minecraft:bone",0,2,1],["minecraft:arrow",0,2,1]]],
  ["nations:sp_slime", "سبونر سلايم", 241500, 150, 2, "textures/smp/spawners/slime", [["minecraft:slime_ball",0,2,1]]],
  ["nations:sp_zombie_pigman", "سبونر بيغمان", 241500, 150, 5, "textures/smp/spawners/zombie_pigman", [["minecraft:rotten_flesh",0,1,1],["minecraft:gold_nugget",0,1,1],["minecraft:gold_ingot",1,1,0.025]]],
  ["nations:sp_creeper", "سبونر كريبر", 276000, 150, 5, "textures/smp/spawners/creeper", [["minecraft:gunpowder",0,2,1]]],
  ["nations:sp_glow_squid", "سبونر حبار مضيء", 324000, 75, 2, "textures/smp/spawners/glow_squid", [["minecraft:glow_ink_sac",1,3,1]]],
  ["nations:sp_magma_cube", "سبونر ماغما كيوب", 345000, 150, 2, "textures/smp/spawners/magma_cube", [["minecraft:magma_cream",1,1,0.25]]],
  ["nations:sp_witch", "سبونر ساحرة", 369000, 150, 5, "textures/smp/spawners/witch", [["minecraft:glowstone_dust",0,2,0.4],["minecraft:redstone",0,2,0.4],["minecraft:sugar",0,2,0.4],["minecraft:gunpowder",0,2,0.4],["minecraft:spider_eye",0,2,0.4],["minecraft:glass_bottle",0,2,0.4],["minecraft:stick",0,2,0.4]]],
  ["nations:sp_enderman", "سبونر إندرمان", 517500, 150, 5, "textures/smp/spawners/enderman", [["minecraft:ender_pearl",1,1,0.5]]],
  ["nations:sp_guardian", "سبونر غارديان", 552000, 150, 10, "textures/smp/spawners/guardian", [["minecraft:prismarine_shard",0,2,1],["minecraft:prismarine_crystals",1,1,0.4],["minecraft:cod",1,1,0.4]]],
  ["nations:sp_blaze", "سبونر بليز", 621000, 150, 10, "textures/smp/spawners/blaze", [["minecraft:blaze_rod",1,1,0.5]]],
  ["nations:sp_ghast", "سبونر غاست", 972000, 150, 5, "textures/smp/spawners/ghast", [["minecraft:ghast_tear",1,1,0.5],["minecraft:gunpowder",0,2,1]]],
  ["nations:sp_wither_skeleton", "سبونر ويذر سكلتون", 1035000, 150, 5, "textures/smp/spawners/wither_skeleton", [["minecraft:coal",1,1,0.33],["minecraft:bone",0,2,1],["minecraft:wither_skeleton_skull",1,1,0.005]]],
  ["nations:sp_iron_golem", "سبونر غولم حديد", 3942000, 150, 0, "textures/smp/spawners/iron_golem", [["minecraft:iron_ingot",3,5,1],["minecraft:poppy",0,2,1]]],
  ["nations:fm_sugarcane", "مزرعة قصب", 174000, 120, 0, "textures/smp/farms/sugarcane", [["minecraft:sugar_cane",2,4,1]]],
  ["nations:fm_cobblestone", "مولّد حجر", 225000, 120, 0, "textures/smp/farms/cobblestone", [["minecraft:cobblestone",4,6,1],["minecraft:stone",1,2,0.1]]],
  ["nations:fm_gold", "مزرعة ذهب", 420000, 120, 5, "textures/smp/farms/gold", [["minecraft:gold_nugget",1,3,1],["minecraft:rotten_flesh",0,1,1],["minecraft:gold_ingot",1,1,0.1],["minecraft:golden_sword",1,1,0.03]]],
];
