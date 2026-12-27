// كل إعدادات المود هنا. غير الأرقام براحتك ثم أعد بناء الملف.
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
/** The two arenas: the middle of the lawn and how far it reaches to each side. soft = nobody loses items. */
export const ARENAS = [
  { id: "soft", soft: true, name: "أرينا المبتدئين", x: -69, z: 69, half: 29 },
  { id: "hard", soft: false, name: "أرينا الأقوياء", x: 69, z: 69, half: 29 },
];

/**
 * The two towers of a hundred waves behind the castle, north of the lobby's wall.
 * soft = nobody loses items. half: the protected square round the middle.
 */
export const TOWERS = [
  { id: "light", soft: true, name: "برج النور", c: "§b", x: -33, z: -158 },
  { id: "dark", soft: false, name: "برج الظلام", c: "§c", x: 33, z: -158 },
];
export const TOWER_HALF = 28;
/** Flat, protected ground of the towers, joined to the north side of the lobby: inclusive bounds. */
export const COURT = { x0: -63, x1: 63, z0: -189, z1: -116 };
/** The level ground for events, north of the nations: its middle, height and half side. */
export const EVENT = { x: 0, y: 67, z: -1500, half: 200 };
export const WAVES = 100;
/** Everybody plays the towers in Survival, admins too; only these names keep their game mode. */
export const ANY_MODE = ["ZahraaBelle"];
export let TOWER_HARD_PCT = 100;
export let TOWER_LOOT_PCT = 100;
export let TOWER_TEAM = 5;
export let TOWER_WAVE_MIN = 12;
/** Fights on the ground for events: seconds to get ready, between two totems, and the money of each winner. */
export let DUEL_WAIT_SEC = 60;
export let DUEL_TOTEM_SEC = 60;
export let DUEL_PRIZE = 5000;
/** Flying ships: strength of a shot, fuel use in percent, repair of a wreck, highest they fly. */
export let SHIP_BOOM = 4;
/** A ship flown into the ground at full speed; the number of its guns is added. */
export let SHIP_CRASH = 6;
/** Milliseconds until a blow has its full strength again, when the weapons' own times are switched off (strike.js). */
export let SWING_MS = 1000;
export let SHIP_BURN_PCT = 100;
export let SHIP_REPAIR = 100000;
export const SHIP_TOP = 300;
/** Percent of the listed prices: shop, what the shop pays, enchantments. */
export let BUY_PCT = 100;
export let SELL_PCT = 100;
export let UPGRADE_PCT = 100;

/** Citizens of one nation: nine and their president. */
export let MAX_MEMBERS = 10;
/** Private plots of one citizen, and the longest side of a plot. */
export let MAX_PLOTS = 3;
export let PLOT_SIDE = 64;
/** Wait between two random trips. */
export let WILD_COOLDOWN_SEC = 60;
/** Nobody pours lava or lights fires this close to land where they may not build. */
export const DANGER_RANGE = 8;

/** Auction house: listings of one player at a time, and how long one stays. */
export let MAX_LISTINGS = 10;
export let LISTING_HOURS = 48;
export let MAX_HOMES = 3;
/** Seconds to answer /tpa. */
export let ASK_SEC = 60;
export let BOUNTY_MIN = 1000;
/** The five stars of a tool: Efficiency VI to X, each on top of the one before. */
export const STAR_COST = [500, 700, 900, 1200, 1700];
/** Spawners: how many fit in one block, hours it works without its owner, blocks each player may place. */
export const GEN_STACK = 16;
export let GEN_HOURS = 12;
export let GEN_EACH = 6;

export let START_MONEY = 500;
export let PAY_EVERY_MIN = 10; // online salary period
export let PAY_CITIZEN = 150;
export let PAY_SECTOR = 400; // to the treasury, per sector, per period (needs a member online)
export let MAX_TAX = 30;

export let SECTOR_COST = 5000;
export let SECTOR_BASE = 3; // max sectors = SECTOR_BASE + active members

export let WAR_COST = 10000;
export let WAR_PREP_MIN = 5;
export let WAR_MIN = 30;
export let WAR_COOLDOWN_MIN = 60; // between the same two nations
export const WAR_LOOT = 0.2; // share of the loser's treasury
export let WAR_LOOT_MAX = 50000;
export const SCORE_KILL = 1;
export const SCORE_SECTOR = 5;
export const SCORE_CORE = 25;
export const SECTOR_CAPTURE_SEC = 60;
export const CORE_CAPTURE_SEC = 60;
export const CORE_COOLDOWN_MIN = 5;

export let SWITCH_HOURS = 24; // wait after leaving a nation
export let INACTIVE_DAYS = 7; // an absent president can be replaced
export let TELEPORT_SEC = 5;
export let COMBAT_SEC = 15;
export let BIG_FLAG_COST = 2500;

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

/**
 * Admins may change these while the server runs (settings.js, /opr). Whoever
 * imports one of them sees the new value at once.
 */
const TUNE = {
  BUY_PCT: (v) => (BUY_PCT = v),
  SELL_PCT: (v) => (SELL_PCT = v),
  UPGRADE_PCT: (v) => (UPGRADE_PCT = v),
  START_MONEY: (v) => (START_MONEY = v),
  PAY_CITIZEN: (v) => (PAY_CITIZEN = v),
  PAY_EVERY_MIN: (v) => (PAY_EVERY_MIN = v),
  PAY_SECTOR: (v) => (PAY_SECTOR = v),
  BOUNTY_MIN: (v) => (BOUNTY_MIN = v),
  MAX_TAX: (v) => (MAX_TAX = v),
  MAX_MEMBERS: (v) => (MAX_MEMBERS = v),
  SWITCH_HOURS: (v) => (SWITCH_HOURS = v),
  INACTIVE_DAYS: (v) => (INACTIVE_DAYS = v),
  SECTOR_COST: (v) => (SECTOR_COST = v),
  SECTOR_BASE: (v) => (SECTOR_BASE = v),
  WAR_COST: (v) => (WAR_COST = v),
  WAR_PREP_MIN: (v) => (WAR_PREP_MIN = v),
  WAR_MIN: (v) => (WAR_MIN = v),
  WAR_COOLDOWN_MIN: (v) => (WAR_COOLDOWN_MIN = v),
  WAR_LOOT_MAX: (v) => (WAR_LOOT_MAX = v),
  BIG_FLAG_COST: (v) => (BIG_FLAG_COST = v),
  TELEPORT_SEC: (v) => (TELEPORT_SEC = v),
  COMBAT_SEC: (v) => (COMBAT_SEC = v),
  WILD_COOLDOWN_SEC: (v) => (WILD_COOLDOWN_SEC = v),
  MAX_HOMES: (v) => (MAX_HOMES = v),
  MAX_PLOTS: (v) => (MAX_PLOTS = v),
  PLOT_SIDE: (v) => (PLOT_SIDE = v),
  MAX_LISTINGS: (v) => (MAX_LISTINGS = v),
  LISTING_HOURS: (v) => (LISTING_HOURS = v),
  ASK_SEC: (v) => (ASK_SEC = v),
  GEN_EACH: (v) => (GEN_EACH = v),
  GEN_HOURS: (v) => (GEN_HOURS = v),
  TOWER_HARD_PCT: (v) => (TOWER_HARD_PCT = v),
  TOWER_LOOT_PCT: (v) => (TOWER_LOOT_PCT = v),
  TOWER_TEAM: (v) => (TOWER_TEAM = v),
  TOWER_WAVE_MIN: (v) => (TOWER_WAVE_MIN = v),
  DUEL_WAIT_SEC: (v) => (DUEL_WAIT_SEC = v),
  DUEL_TOTEM_SEC: (v) => (DUEL_TOTEM_SEC = v),
  DUEL_PRIZE: (v) => (DUEL_PRIZE = v),
  SHIP_BOOM: (v) => (SHIP_BOOM = v),
  SWING_MS: (v) => (SWING_MS = v),
  SHIP_CRASH: (v) => (SHIP_CRASH = v),
  SHIP_BURN_PCT: (v) => (SHIP_BURN_PCT = v),
  SHIP_REPAIR: (v) => (SHIP_REPAIR = v),
};
export const tune = (key, value) => TUNE[key]?.(value);
