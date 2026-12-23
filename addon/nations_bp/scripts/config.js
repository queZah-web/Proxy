// كل إعدادات المود هنا. غيّر الأرقام براحتك ثم أعد بناء الملف.
// All tunables live here.

export const NS = "nations";

/** The world is 625 x 625 chunks: exactly 10000 x 10000 blocks. */
export const WORLD_CHUNKS = 625;

/** Half side of the walled lobby at 0,0. */
export const HUB_RADIUS = 110;
/** The protected square round the lobby ends here: five blocks outside its wall. */
export const LOBBY_HALF = HUB_RADIUS + 5;
/** Every nation is a square: this many blocks from its spawn to each side. */
export const NATION_HALF = 400;
/** Distance between the middles of neighbouring squares; the rest is a lane. */
export const NATION_STEP = 816;
/** Half side of the small protected spawn in the middle of a nation (15 x 15). */
export const SPAWN_HALF = 7;
/** Up to here are the nations and the open ground between them; beyond is claimable land. */
export const NATION_EDGE = 1232;
/** Side of one claimable sector in the free lands. */
export const SECTOR = 250;
/** The two arenas: centre and radius of the fighting floor. soft = nobody loses items. */
export const ARENAS = [
  { id: "soft", soft: true, name: "أرينا المبتدئين", x: -68, z: 68, r: 18 },
  { id: "hard", soft: false, name: "أرينا الأقوياء", x: 68, z: 68, r: 18 },
];

/** Citizens of one nation: nine and their president. */
export const MAX_MEMBERS = 10;
/** Private plots of one citizen, and the longest side of a plot. */
export const MAX_PLOTS = 3;
export const PLOT_SIDE = 64;
/** Wait between two random trips. */
export const WILD_COOLDOWN_SEC = 60;
/** Nobody pours lava or lights fires this close to land where they may not build. */
export const DANGER_RANGE = 8;

/** Auction house: listings of one player at a time, and how long one stays. */
export const MAX_LISTINGS = 10;
export const LISTING_HOURS = 48;
export const MAX_HOMES = 3;
/** Seconds to answer /tpa. */
export const ASK_SEC = 60;
export const BOUNTY_MIN = 1000;
/** The five stars of a tool: Efficiency VI to X, each on top of the one before. */
export const STAR_COST = [75000, 150000, 250000, 450000, 750000];
/** Spawners: how many fit in one block, hours it works without its owner, blocks each player may place. */
export const GEN_STACK = 16;
export const GEN_HOURS = 12;
export const GEN_EACH = 6;

export const START_MONEY = 500;
export const PAY_EVERY_MIN = 10; // online salary period
export const PAY_CITIZEN = 150;
export const PAY_SECTOR = 400; // to the treasury, per sector, per period (needs a member online)
export const MAX_TAX = 30;

export const SECTOR_COST = 5000;
export const SECTOR_BASE = 3; // max sectors = SECTOR_BASE + active members

export const WAR_COST = 10000;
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
export const BIG_FLAG_COST = 2500;

export const SHOW_BORDERS = true; // soft glow at the world's edge, the lobby's limit and round claimed sectors

/**
 * The nations are the eight squares round the lobby: gx, gz is the place in the
 * 3 x 3 grid (west/north = -1). color: [main, accent].
 */
export const NATIONS = [
  { id: "germany",  name: "ألمانيا", gx: -1, gz: -1, rgb: [1, 0.8, 0.1],     c: "§e", glyph: "\uE300", color: ["yellow_concrete", "black_concrete"] },
  { id: "russia",   name: "روسيا", gx: 0, gz: -1, rgb: [1, 1, 1],         c: "§f", glyph: "\uE301", color: ["white_concrete", "blue_concrete"] },
  { id: "mongolia", name: "منغوليا", gx: 1, gz: -1, rgb: [0.2, 0.75, 1],    c: "§b", glyph: "\uE302", color: ["light_blue_concrete", "red_concrete"] },
  { id: "turkey",   name: "تركيا", gx: -1, gz: 0, rgb: [1, 0.35, 0.35],   c: "§4", glyph: "\uE303", color: ["red_concrete", "white_concrete"] },
  { id: "china",    name: "الصين", gx: 1, gz: 0, rgb: [1, 0.15, 0.1],    c: "§c", glyph: "\uE304", color: ["red_concrete", "yellow_concrete"] },
  { id: "egypt",    name: "مصر", gx: -1, gz: 1, rgb: [1, 0.65, 0.15],   c: "§6", glyph: "\uE305", color: ["orange_concrete", "black_concrete"] },
  { id: "iraq",     name: "العراق", gx: 0, gz: 1, rgb: [0.1, 0.85, 0.75], c: "§3", glyph: "\uE306", color: ["cyan_concrete", "red_concrete"] },
  { id: "japan",    name: "اليابان", gx: 1, gz: 1, rgb: [1, 0.55, 0.8],    c: "§d", glyph: "\uE307", color: ["pink_concrete", "white_concrete"] },
];

export const ICON = { coin: "\uE310", crown: "\uE311", star: "\uE312", sword: "\uE313", shield: "\uE314", globe: "\uE315" };
