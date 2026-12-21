// BELOW ZERO — all balance numbers live here so tuning never touches logic.

export const NS = "belowzero";

/** Seconds between survival updates (the loop runs every TICK_INTERVAL ticks). */
export const TICK_INTERVAL = 20;

export const STATS = {
  o2: { max: 100, start: 100 },
  rad: { max: 1000, start: 0 }, // accumulated dose; 1000 = death
  thirst: { max: 100, start: 80 },
  temp: { normal: 37.0, start: 37.0 }, // body temperature, °C
};

export const OXYGEN = {
  regenSafe: 6, // per second in breathable air
  drainPolluted: 2.5, // no mask, polluted air (scaled by sky exposure)
  drainToxic: 6, // no protection, toxic air
  maskToxicFactor: 0.5, // mask alone halves drain in toxic air
  damageWhenEmpty: 1, // hp per second at 0 O2
  pollutedFrom: 0.35, // sky exposure where surface air starts to hurt
};

export const RADIATION = {
  surfaceBase: 1.6, // rad/s under open sky in a normal zone
  altitudeStart: 40, // above this Y radiation grows even with cover
  altitudePerBlock: 0.012,
  stormMultiplier: 2.2,
  undergroundDecay: 0.04, // natural dose decay per second in safe air (slow!)
  decayFloor: 150, // natural decay never brings the dose below this
  pillsAmount: 180,
  deepDark: 1.2, // rad/s anywhere in the deep dark
  uraniumOre: 0.35, // rad/s per uranium ore block within 2 blocks
  uraniumCarried: 0.04, // rad/s per uranium chunk in the inventory (max 1.5)
  dirtyWaterDose: 35,
  stages: [200, 400, 600, 800], // dose thresholds of stages 1..4
};

export const THIRST = {
  baseDrain: 100 / 1800, // full -> empty in 30 min at rest
  sprintFactor: 1.8,
  heatFactor: 2.5, // multiplier when hyperthermic
  purifiedGain: 35,
  dirtyGain: 20,
  damageEvery: 4, // seconds between damage ticks at 0
};

export const TEMPERATURE = {
  comfort: 18, // ambient °C where body temp stays normal
  undergroundBase: 14,
  depthWarmPerBlock: 0.18, // below Y=0 the rock warms up
  surfaceDay: 58,
  surfaceNight: -32,
  heatSourceBonus: 22, // lava / fire nearby
  bodyRate: 0.06, // how fast body temp follows its target
  stressScale: 0.11, // °C of body target per °C of ambient stress
  hazmatInsulation: 0.45, // fraction of stress removed by full suit
  hyper: 39.5,
  hyperDanger: 41.0,
  hypo: 35.0,
  hypoDanger: 33.0,
};

export const NUTRITION = {
  start: 70,
  decayPerSecond: 100 / 3600, // a full group lasts one hour
  low: 20, // below this the deficiency kicks in
  wellFed: 60, // all groups above this = small regeneration bonus
};

/** Hazmat protection fractions per slot (summed, capped at 0.95). */
export const PROTECTION = {
  head: 0.1, // gas mask
  chest: 0.4,
  legs: 0.25,
  feet: 0.15,
};

export const BUNKER = {
  floorY: -34,
  minDistance: 700,
  maxDistance: 3500,
  innerRadius: 3, // 7x7 interior
  innerHeight: 7,
  shell: 2, // wall thickness
};

export const ITEMS = {
  gasMask: `${NS}:gas_mask`,
  filter: `${NS}:mask_filter`,
  hazmatChest: `${NS}:hazmat_chest`,
  hazmatLegs: `${NS}:hazmat_legs`,
  hazmatBoots: `${NS}:hazmat_boots`,
  oxygenTank: `${NS}:oxygen_tank`,
  geiger: `${NS}:geiger_counter`,
  pda: `${NS}:survival_pda`,
  emptyFlask: `${NS}:empty_flask`,
  dirtyWater: `${NS}:dirty_water_flask`,
  purifiedWater: `${NS}:purified_water_flask`,
  radPills: `${NS}:rad_pills`,
  emergencyLight: `${NS}:emergency_light`,
  fungalRation: `${NS}:fungal_ration`,
  nutrientPaste: `${NS}:nutrient_paste`,
  uraniumChunk: `${NS}:uranium_chunk`,
  dataDisk: `${NS}:data_disk`,
  builderTablet: `${NS}:builder_tablet`,
  tradeChip: `${NS}:trade_chip`,
  researchData: `${NS}:research_data`,
  repairKit: `${NS}:repair_kit`,
  militaryMask: `${NS}:military_mask`,
  firstAid: `${NS}:first_aid_kit`,
  fuelCanister: `${NS}:fuel_canister`,
  cannedFood: `${NS}:canned_food`,
};
