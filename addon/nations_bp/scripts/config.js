// كل إعدادات المود هنا. غيّر الأرقام براحتك ثم أعد بناء الملف.
// All tunables live here.

export const NS = "nations";

/** World is WORLD_SIZE x WORLD_SIZE blocks, centred on 0,0. Past it: void. */
export const WORLD_SIZE = 10000;
/** How many chunks past the edge are emptied (must exceed players' view distance). */
export const VOID_CHUNKS = 14;

/** Half side of the protected neutral city at 0,0. */
export const HUB_RADIUS = 150;
/** Half side of the protected square round every capital, and how far it is from 0,0. */
export const CAPITAL_RADIUS = 64;
export const CAPITAL_DIST = 420;
/** Nations reach this far from the centre; the ring beyond is free land. */
export const NATION_EDGE = 4000;
/** Side of one claimable sector in the free lands. */
export const SECTOR = 250;
/** The two arenas: centre and radius of the fighting floor. soft = nobody loses items. */
export const ARENAS = [
  { id: "soft", soft: true, name: "أرينا المبتدئين", x: -62, z: -62, r: 18 },
  { id: "hard", soft: false, name: "أرينا الأقوياء", x: 62, z: -62, r: 18 },
];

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

export const SHOW_BORDERS = true; // soft glow at the world's edge and round claimed sectors
export const BORDER_LINES = true; // the coloured line in the ground between nations

/**
 * The 12 nations are 12 equal slices round the neutral city, three per side
 * (slot -1, 0, 1 from west to east or north to south), so every one of them
 * touches the city and has its own gate and road.
 *
 * color: [main, accent], used in borders and on the city gates.
 */
export const NATIONS = [
  { id: "france",   name: "فرنسا", side: "w", slot: -1, rgb: [0.25, 0.4, 1],     c: "§9", glyph: "\uE300", color: ["blue_concrete", "white_concrete"] },
  { id: "germany",  name: "ألمانيا", side: "n", slot: -1, rgb: [1, 0.8, 0.1],      c: "§e", glyph: "\uE301", color: ["yellow_concrete", "black_concrete"] },
  { id: "russia",   name: "روسيا", side: "n", slot: 0, rgb: [1, 1, 1],          c: "§f", glyph: "\uE302", color: ["white_concrete", "blue_concrete"] },
  { id: "mongolia", name: "منغوليا", side: "n", slot: 1, rgb: [0.2, 0.75, 1],     c: "§b", glyph: "\uE303", color: ["light_blue_concrete", "red_concrete"] },
  { id: "italy",    name: "إيطاليا", side: "w", slot: 0, rgb: [0.2, 0.9, 0.35],   c: "§a", glyph: "\uE304", color: ["lime_concrete", "red_concrete"] },
  { id: "china",    name: "الصين", side: "e", slot: -1, rgb: [1, 0.15, 0.1],     c: "§c", glyph: "\uE305", color: ["red_concrete", "yellow_concrete"] },
  { id: "turkey",   name: "تركيا", side: "w", slot: 1, rgb: [1, 0.35, 0.35],    c: "§4", glyph: "\uE306", color: ["red_terracotta", "white_concrete"] },
  { id: "japan",    name: "اليابان", side: "e", slot: 0, rgb: [1, 0.55, 0.8],     c: "§d", glyph: "\uE307", color: ["pink_concrete", "white_concrete"] },
  { id: "algeria",  name: "الجزائر", side: "s", slot: -1, rgb: [0.1, 0.7, 0.3],    c: "§2", glyph: "\uE308", color: ["green_concrete", "white_concrete"] },
  { id: "egypt",    name: "مصر", side: "s", slot: 0, rgb: [1, 0.65, 0.15],    c: "§6", glyph: "\uE309", color: ["orange_concrete", "black_concrete"] },
  { id: "iraq",     name: "العراق", side: "s", slot: 1, rgb: [0.1, 0.85, 0.75],  c: "§3", glyph: "\uE30A", color: ["cyan_concrete", "red_concrete"] },
  { id: "uae",      name: "الإمارات", side: "e", slot: 1, rgb: [0.75, 0.4, 1],     c: "§5", glyph: "\uE30B", color: ["purple_concrete", "white_concrete"] },
];

export const ICON = { coin: "\uE310", crown: "\uE311", star: "\uE312", sword: "\uE313", shield: "\uE314", globe: "\uE315" };
