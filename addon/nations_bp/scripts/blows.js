// What a blow does, as Java Edition counts it. Bedrock's own numbers were measured on a
// real server (strength of the arm, enchantments, effects, armour and critical hits), so
// what it worked out can be taken apart and put together again by Java's rules:
//   weapon (own table) + 3 per Strength - 4 per Weakness, times the charge (shareOf), times 1.5 for
//   a critical hit; plus Sharpness 0.5 x level + 0.5, Smite and Bane 2.5 x level, times
//   the charge. Armour, Protection and Resistance follow the same rule in both games.
import { enchantsOf } from "./items.js";

const TIER = ["wooden", "golden", "stone", "copper", "iron", "diamond", "netherite"];
/** What Bedrock counts, what Java counts, and blows a second (the sword a little slower than Java's 1.6: 0.8 seconds). @type {Record<string, [number[], number[], number[]]>} */
const KIND = {
  sword: [[5, 5, 6, 6, 7, 8, 9], [4, 4, 5, 5, 6, 7, 8], Array(7).fill(1.25)],
  axe: [[4, 4, 5, 5, 6, 7, 8], [7, 7, 9, 9, 9, 9, 10], [0.8, 1, 0.8, 0.8, 0.9, 1, 1]],
  pickaxe: [[3, 3, 4, 4, 5, 6, 7], [2, 2, 3, 3, 4, 5, 6], Array(7).fill(1.2)],
  shovel: [[2, 2, 3, 3, 4, 5, 6], [2.5, 2.5, 3.5, 3.5, 4.5, 5.5, 6.5], Array(7).fill(1)],
  hoe: [[3, 3, 4, 4, 5, 6, 7], Array(7).fill(1), [1, 1, 2, 2, 3, 4, 4]],
};
/** item id -> {b: Bedrock's damage, j: Java's, r: blows a second, s: a sword} @type {Map<string, {b: number, j: number, r: number, s?: boolean}>} */
const WEAPONS = new Map([["minecraft:trident", { b: 9, j: 9, r: 1.1 }], ["minecraft:mace", { b: 0, j: 0, r: 0.6 }]]);
for (const [kind, [b, j, r]] of Object.entries(KIND)) TIER.forEach((t, i) => WEAPONS.set(`minecraft:${t}_${kind}`, { b: b[i], j: j[i], r: r[i], s: kind === "sword" }));
const FIST = { b: 1, j: 1, r: 4 };
export const weaponOf = (id) => WEAPONS.get(id ?? "") ?? FIST;
/** Spears bring a rhythm of their own, the same in both games. */
export const isSpear = (id) => !!id?.endsWith("_spear");

const POINTS = { leather: [1, 3, 2, 1, 0], chainmail: [2, 5, 4, 1, 0], copper: [2, 4, 3, 1, 0], golden: [2, 5, 3, 1, 0], iron: [2, 6, 5, 2, 0], diamond: [3, 8, 6, 3, 2], netherite: [3, 8, 6, 3, 3], turtle: [2, 0, 0, 0, 0] };
const SLOTS = ["Head", "Chest", "Legs", "Feet"];
const levelOf = (list, name) => list.find((e) => e.type.id.replace("minecraft:", "") === name)?.level ?? 0;
const effect = (e, name) => (e.getEffect(name)?.amplifier ?? -1) + 1;

/** Armour points, toughness, and what Protection and Resistance leave of a blow. */
function coverOf(b) {
  let a = 0, t = 0, p = 0;
  const worn = b.typeId === "minecraft:player" && b.getComponent("minecraft:equippable");
  if (worn) SLOTS.forEach((slot, i) => {
    const it = worn.getEquipment(slot), q = it && (it.typeId.startsWith("nations:pack_") ? [0, it.typeId.endsWith("large") ? 5 : 3, 0, 0, 0] : POINTS[it.typeId.slice(10, it.typeId.lastIndexOf("_"))]);
    if (!q) return;
    a += q[i];
    t += q[4];
    p += levelOf(enchantsOf(it), "protection");
  });
  return { a, t, k: (1 - Math.min(20, p) * 0.04) * Math.max(0, 1 - 0.2 * effect(b, "resistance")) };
}
/** What armour lets through. */
const soak = (d, { a, t }) => d * (1 - Math.min(20, Math.max(a / 5, a - d / (2 + t / 4))) / 25);

/** What the enchantments add against this one: [Bedrock, Java]. */
function edge(item, b) {
  const list = item ? enchantsOf(item) : [];
  if (!list.length) return [0, 0];
  const sharp = levelOf(list, "sharpness"), smite = levelOf(list, "smite"), bane = levelOf(list, "bane_of_arthropods");
  const two = (smite && b.matches({ families: ["undead"] }) ? smite : 0) + (bane && b.matches({ families: ["arthropod"] }) ? bane : 0);
  return [Math.floor(sharp * 1.25) + Math.floor(two * 2.5), (sharp ? sharp * 0.5 + 0.5 : 0) + two * 2.5];
}

/** What is left of a blow that comes too soon: 20% for the quickest clicking up to 50% for the
 * slowest, by its speed; only the last moments before the arm is ready lead up to the whole. */
const SPAM = [0.2, 0.5], ALMOST = 0.85;
export const shareOf = (t) => (t < ALMOST ? SPAM[0] + (SPAM[1] - SPAM[0]) * (t / ALMOST) ** 2 : SPAM[1] + (1 - SPAM[1]) * ((t - ALMOST) / (1 - ALMOST)));

/** Takes Bedrock's damage of a blow and gives Java's.
 * @param {number} was @param {any} a who strikes @param {any} b who is struck @param {any} item @param {number} t the charge, 0..1
 * @returns {{d: number, crit: boolean, full: number, sweep: boolean}} full: this blow with a full charge */
export function javaBlow(was, a, b, item, t) {
  const w = weaponOf(item?.typeId), part = shareOf(t);
  if (item?.typeId === "minecraft:mace") return { d: was * part, crit: false, full: was, sweep: false }; // its fall counts the same in both
  const s = effect(a, "strength"), q = effect(a, "weakness"), [eb, ej] = edge(item, b), c = coverOf(b);
  let raw = w.b + eb;
  if (s) raw = raw * 1.3 ** s + (1.3 ** s - 1) / 0.3;
  if (q) raw = raw * 0.8 ** q + (0.8 ** q - 1) / 0.4;
  raw = Math.max(raw, 0.05);
  const plain = soak(raw, c) * c.k, high = soak(raw * 1.5, c) * c.k, leapt = was > Math.sqrt(plain * high) && !a.isOnGround;
  const crit = leapt && t > 0.848 && !a.isSprinting;
  const base = Math.max(0, w.j + 3 * s - 4 * q), java = (k, g, x) => (was * soak(base * k * x + ej * g, c)) / soak(leapt ? raw * 1.5 : raw, c);
  return { d: java(part, Math.min(t, part), crit ? 1.5 : 1), crit, full: java(1, 1, leapt ? 1.5 : 1), sweep: !!w.s && t > 0.9 && !crit && !!a.isOnGround && !a.isSprinting };
}
/** The sweep: one, and what the enchantments add. */
export const sweepOf = (item, b, t) => (1 + edge(item, b)[1]) * t;
/** Haste and Mining Fatigue change the arm's speed by a tenth a level. */
export const haste = (a) => Math.max(0.1, 1 + 0.1 * effect(a, "haste") - 0.1 * effect(a, "mining_fatigue"));
