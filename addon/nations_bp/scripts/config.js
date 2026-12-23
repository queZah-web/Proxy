// كل إعدادات المود هنا. غيّر الأرقام براحتك ثم أعد بناء الملف.
// All tunables live here.

export const NS = "nations";

/** World is WORLD_SIZE x WORLD_SIZE blocks, centred on 0,0. Past it: void. */
export const WORLD_SIZE = 10000;
/** How many chunks past the edge are emptied (must exceed players' view distance). */
export const VOID_CHUNKS = 14;

/** Radius of the protected neutral city at 0,0 (must be a multiple of SECTOR). */
export const HUB_RADIUS = 250;
/** Protected radius round every capital. */
export const CAPITAL_RADIUS = 56;
/** Side of one claimable sector in the central lands. */
export const SECTOR = 250;

export const START_MONEY = 500;
export const PAY_EVERY_MIN = 10; // online salary period
export const PAY_CITIZEN = 50;
export const PAY_SECTOR = 100; // to the treasury, per sector, per period (needs a member online)
export const MAX_TAX = 30;

export const SECTOR_COST = 1500;
export const SECTOR_BASE = 3; // max sectors = SECTOR_BASE + active members

export const WAR_COST = 2000;
export const WAR_PREP_MIN = 5;
export const WAR_MIN = 30;
export const WAR_COOLDOWN_MIN = 60; // between the same two nations
export const WAR_LOOT = 0.2; // share of the loser's treasury
export const WAR_LOOT_MAX = 50000;
export const SCORE_KILL = 1;
export const SCORE_SECTOR = 5;
export const SCORE_CORE = 25;
export const SECTOR_CAPTURE_SEC = 60;
export const CORE_CAPTURE_SEC = 60;
export const CORE_COOLDOWN_MIN = 5;

export const SWITCH_HOURS = 24; // wait after leaving a nation
export const INACTIVE_DAYS = 7; // an absent president can be replaced
export const TELEPORT_SEC = 5;
export const COMBAT_SEC = 15;
export const BIG_FLAG_COST = 800;

export const SHOW_BORDERS = true; // glowing border walls when you get close
export const BORDER_PILLARS = true; // coloured posts along nation borders
export const PILLAR_STEP = 32;

/**
 * The 12 nations sit round the edge of a 4x4 grid (col 0 = west, row 0 = north),
 * roughly where they are on the real map. The 4 middle cells are the free lands.
 *
 * color: [main, accent] concrete/terracotta used in borders and the capital.
 */
export const NATIONS = [
  { id: "france",   name: "فرنسا",    col: 0, row: 0, rgb: [0.25, 0.4, 1],     c: "§9", glyph: "\uE300", color: ["blue_concrete", "white_concrete"],
    pal: { floor: "smooth_stone", path: "polished_diorite", wall: "quartz_bricks", trim: "smooth_quartz", roof: "deepslate_tiles", lamp: "sea_lantern" } },
  { id: "germany",  name: "ألمانيا",  col: 1, row: 0, rgb: [1, 0.8, 0.1],      c: "§e", glyph: "\uE301", color: ["yellow_concrete", "black_concrete"],
    pal: { floor: "stone_bricks", path: "polished_andesite", wall: "white_terracotta", trim: "dark_oak_planks", roof: "deepslate_bricks", lamp: "glowstone" } },
  { id: "russia",   name: "روسيا",    col: 2, row: 0, rgb: [1, 1, 1],          c: "§f", glyph: "\uE302", color: ["white_concrete", "blue_concrete"],
    pal: { floor: "stone_bricks", path: "polished_granite", wall: "red_nether_brick", trim: "calcite", roof: "dark_prismarine", lamp: "glowstone" } },
  { id: "mongolia", name: "منغوليا",  col: 3, row: 0, rgb: [0.2, 0.75, 1],     c: "§b", glyph: "\uE303", color: ["light_blue_concrete", "red_concrete"],
    pal: { floor: "packed_mud", path: "smooth_sandstone", wall: "white_wool", trim: "orange_terracotta", roof: "light_blue_terracotta", lamp: "glowstone" } },
  { id: "italy",    name: "إيطاليا",  col: 0, row: 1, rgb: [0.2, 0.9, 0.35],   c: "§a", glyph: "\uE304", color: ["lime_concrete", "red_concrete"],
    pal: { floor: "polished_diorite", path: "smooth_sandstone", wall: "smooth_sandstone", trim: "quartz_block", roof: "hardened_clay", lamp: "sea_lantern" } },
  { id: "china",    name: "الصين",    col: 3, row: 1, rgb: [1, 0.15, 0.1],     c: "§c", glyph: "\uE305", color: ["red_concrete", "yellow_concrete"],
    pal: { floor: "polished_andesite", path: "smooth_stone", wall: "red_terracotta", trim: "stripped_mangrove_log", roof: "dark_prismarine", lamp: "shroomlight" } },
  { id: "turkey",   name: "تركيا",    col: 0, row: 2, rgb: [1, 0.35, 0.35],    c: "§4", glyph: "\uE306", color: ["red_terracotta", "white_concrete"],
    pal: { floor: "polished_diorite", path: "calcite", wall: "calcite", trim: "quartz_block", roof: "prismarine_bricks", lamp: "sea_lantern" } },
  { id: "japan",    name: "اليابان",  col: 3, row: 2, rgb: [1, 0.55, 0.8],     c: "§d", glyph: "\uE307", color: ["pink_concrete", "white_concrete"],
    pal: { floor: "polished_andesite", path: "gravel", wall: "white_terracotta", trim: "dark_oak_planks", roof: "deepslate_tiles", lamp: "ochre_froglight" } },
  { id: "algeria",  name: "الجزائر",  col: 0, row: 3, rgb: [0.1, 0.7, 0.3],    c: "§2", glyph: "\uE308", color: ["green_concrete", "white_concrete"],
    pal: { floor: "smooth_sandstone", path: "polished_diorite", wall: "white_concrete", trim: "smooth_sandstone", roof: "green_terracotta", lamp: "sea_lantern" } },
  { id: "egypt",    name: "مصر",      col: 1, row: 3, rgb: [1, 0.65, 0.15],    c: "§6", glyph: "\uE309", color: ["orange_concrete", "black_concrete"],
    pal: { floor: "smooth_sandstone", path: "smooth_red_sandstone", wall: "cut_sandstone", trim: "chiseled_sandstone", roof: "smooth_sandstone", lamp: "ochre_froglight" } },
  { id: "iraq",     name: "العراق",   col: 2, row: 3, rgb: [0.1, 0.85, 0.75],  c: "§3", glyph: "\uE30A", color: ["cyan_concrete", "red_concrete"],
    pal: { floor: "smooth_sandstone", path: "mud_bricks", wall: "mud_bricks", trim: "smooth_sandstone", roof: "lapis_block", lamp: "ochre_froglight" } },
  { id: "uae",      name: "الإمارات", col: 3, row: 3, rgb: [0.75, 0.4, 1],     c: "§5", glyph: "\uE30B", color: ["purple_concrete", "white_concrete"],
    pal: { floor: "smooth_quartz", path: "light_gray_concrete", wall: "white_concrete", trim: "light_blue_stained_glass", roof: "smooth_quartz", lamp: "sea_lantern" } },
];

export const ICON = { coin: "\uE310", crown: "\uE311", star: "\uE312", sword: "\uE313", shield: "\uE314", globe: "\uE315" };
