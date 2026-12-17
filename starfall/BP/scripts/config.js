// Static data of the add-on: the five shards, meteor sizes and shared ids.

export const NS = "sf";

/**
 * @typedef {Object} ShardDef
 * @property {string} key
 * @property {string} itemId
 * @property {string} coreId
 * @property {string} name      Colored display name.
 * @property {string} code      Color code (for HUD text).
 * @property {{red:number, green:number, blue:number}} color
 * @property {string} ability
 * @property {string} abilityInfo
 * @property {string} passive
 * @property {string} cooldownCategory
 * @property {number} cooldown  Seconds (must match the item's minecraft:cooldown).
 * @property {{id:string, amplifier:number}[]} effects
 */

/** @type {ShardDef[]} */
export const SHARDS = [
    {
        key: "ember",
        itemId: "sf:shard_ember",
        coreId: "sf:core_ember",
        name: "§cEmber Shard",
        code: "§c",
        color: { red: 1, green: 0.32, blue: 0.12 },
        ability: "Solar Flare",
        abilityInfo: "A ring of fire bursts out, burning and throwing back everything nearby.",
        passive: "Regeneration II, Fire Resistance",
        cooldownCategory: "sf_ember",
        cooldown: 10,
        effects: [
            { id: "regeneration", amplifier: 1 },
            { id: "fire_resistance", amplifier: 0 },
        ],
    },
    {
        key: "storm",
        itemId: "sf:shard_storm",
        coreId: "sf:core_storm",
        name: "§eStorm Shard",
        code: "§e",
        color: { red: 1, green: 0.86, blue: 0.2 },
        ability: "Thunderstrike",
        abilityInfo: "Calls three bolts of lightning onto whatever you are looking at.",
        passive: "Strength II, Haste",
        cooldownCategory: "sf_storm",
        cooldown: 8,
        effects: [
            { id: "strength", amplifier: 1 },
            { id: "haste", amplifier: 0 },
        ],
    },
    {
        key: "verdant",
        itemId: "sf:shard_verdant",
        coreId: "sf:core_verdant",
        name: "§aVerdant Shard",
        code: "§a",
        color: { red: 0.3, green: 1, blue: 0.4 },
        ability: "Rejuvenate",
        abilityInfo: "Fully heals you and nearby players, cleanses poisons and ripens crops around you.",
        passive: "Never hungry, immune to poison and wither",
        cooldownCategory: "sf_verdant",
        cooldown: 25,
        effects: [],
    },
    {
        key: "void",
        itemId: "sf:shard_void",
        coreId: "sf:core_void",
        name: "§5Void Shard",
        code: "§5",
        color: { red: 0.62, green: 0.3, blue: 1 },
        ability: "Rift Step",
        abilityInfo: "Tears through space to the spot you are looking at (up to 32 blocks).",
        passive: "Resistance II, Night Vision",
        cooldownCategory: "sf_void",
        cooldown: 5,
        effects: [
            { id: "resistance", amplifier: 1 },
            { id: "night_vision", amplifier: 0 },
        ],
    },
    {
        key: "gale",
        itemId: "sf:shard_gale",
        coreId: "sf:core_gale",
        name: "§bGale Shard",
        code: "§b",
        color: { red: 0.3, green: 0.75, blue: 1 },
        ability: "Tempest Dash",
        abilityInfo: "Launches you forward, slamming aside anything in your path.",
        passive: "Speed II, Jump Boost, no fall damage",
        cooldownCategory: "sf_gale",
        cooldown: 4,
        effects: [
            { id: "speed", amplifier: 1 },
            { id: "jump_boost", amplifier: 0 },
        ],
    },
];

/** @param {string | undefined} typeId */
export function shardByItem(typeId) {
    return typeId ? SHARDS.find((s) => s.itemId === typeId) : undefined;
}
/** @param {string | undefined} typeId */
export function shardByCore(typeId) {
    return typeId ? SHARDS.find((s) => s.coreId === typeId) : undefined;
}
/** @param {string | undefined} key */
export function shardByKey(key) {
    return key ? SHARDS.find((s) => s.key === key) : undefined;
}

/**
 * @typedef {Object} SizeDef
 * @property {string} key
 * @property {string} label
 * @property {number} crater     Crater radius in blocks.
 * @property {number} blast      Explosion power.
 * @property {number} damage     Damage at the center.
 * @property {number} reach      Damage / knockback radius.
 * @property {number} shake      Camera shake intensity.
 * @property {number} flight     Fall time in ticks.
 * @property {number} visual     Particle scale.
 */

/** @type {SizeDef[]} */
export const SIZES = [
    { key: "small", label: "§fSmall", crater: 3, blast: 3, damage: 12, reach: 8, shake: 0.25, flight: 60, visual: 0.8 },
    { key: "medium", label: "§eMedium", crater: 5, blast: 5, damage: 22, reach: 13, shake: 0.45, flight: 75, visual: 1.2 },
    { key: "large", label: "§6Large", crater: 8, blast: 7, damage: 34, reach: 20, shake: 0.7, flight: 95, visual: 2 },
    { key: "cataclysm", label: "§4Cataclysm", crater: 13, blast: 10, damage: 60, reach: 34, shake: 1, flight: 120, visual: 3.2 },
];

/** @param {string | undefined} key */
export function sizeByKey(key) {
    return SIZES.find((s) => s.key === key) ?? SIZES[1];
}

export const METEOR_ENTITY = "sf:meteor";
export const ROCK_BLOCK = "sf:meteorite_rock";
export const MOLTEN_BLOCK = "sf:molten_meteorite";
export const FRAGMENT_ITEM = "sf:meteorite_fragment";
export const COMPASS_ITEM = "sf:star_compass";
export const BLADE_ITEM = "sf:meteorite_blade";

export const TAG = "§8[§6☄ Starfall§8]§r";

/** Blocks a crater must never touch. */
export const PROTECTED_BLOCKS = new Set([
    "minecraft:bedrock",
    "minecraft:barrier",
    "minecraft:end_portal",
    "minecraft:end_portal_frame",
    "minecraft:end_gateway",
    "minecraft:portal",
    "minecraft:command_block",
    "minecraft:chain_command_block",
    "minecraft:repeating_command_block",
    "minecraft:structure_block",
    "minecraft:structure_void",
    "minecraft:jigsaw",
    "minecraft:reinforced_deepslate",
    "minecraft:allow",
    "minecraft:deny",
    "minecraft:border_block",
]);
