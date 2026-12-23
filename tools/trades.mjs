// SAMPLES=<Mojang/bedrock-samples> node tools/trades.mjs
// Writes the villagers' trades so that they fit the shop: an emerald never costs
// less than it sells for, nothing a villager sells is worth more in the shop
// than what he asks for, and a cured villager gives no discount.
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { cheapest, id, itemOf, readJson, shopWares } from "../tests/loops.mjs";
const IN = `${process.env.SAMPLES}/behavior_pack/trading/economy_trades/`, OUT = new URL("../addon/nations_bp/trading/economy_trades/", import.meta.url);
const EMERALD = "minecraft:emerald", wares = shopWares(), { price } = cheapest(wares), sells = (i) => wares.get(id(itemOf(i)))?.sell ?? 0;
const E = sells(EMERALD), low = (q) => (typeof q === "object" ? q.min : q) ?? 1, high = (q) => (typeof q === "object" ? q.max : q) ?? 1;
const DIAMONDS = { chestplate: 8, leggings: 7, helmet: 5, boots: 4, pickaxe: 3, axe: 3, sword: 2, hoe: 2, shovel: 1 };
const atLeast = (w, n) => { if (low(w.quantity) < n) w.quantity = typeof w.quantity === "object" ? { min: n, max: Math.max(n, w.quantity.max) } : n; };
const list = (g) => g.choice ?? [g];
let changed = 0;
function fix(t, file) {
  const before = JSON.stringify(t), gives = t.gives.flatMap(list);
  for (const w of t.wants.flatMap(list)) if (w.price_multiplier) w.price_multiplier = 0;
  if (gives.some((g) => id(itemOf(g)) === EMERALD)) {
    const n = Math.max(...gives.map((g) => high(g.quantity)));
    for (const w of t.wants.flatMap(list)) { const p = price(w, false); if (p * low(w.quantity) < E * 1.25 * n) atLeast(w, Math.min(64, Math.ceil((E * 1.25 * n) / p))); }
  } else {
    const worth = Math.max(...gives.map((g) => sells(g) * high(g.quantity))), money = t.wants.flatMap(list).find((w) => id(itemOf(w)) === EMERALD);
    if (money) {
      const rest = t.wants.filter((w) => !list(w).includes(money)).reduce((s, w) => s + Math.min(...list(w).map((c) => sells(c) * low(c.quantity))), 0), need = Math.ceil((worth - rest) / E);
      const gem = id(itemOf(gives[0])).match(/diamond_(\w+)$/)?.[1];
      if (need > 0 && gem in DIAMONDS && t.wants.length === 1) { t.wants.push({ item: "minecraft:diamond", quantity: DIAMONDS[gem] }); atLeast(money, Math.max(1, Math.ceil((worth - DIAMONDS[gem] * sells("diamond")) / E))); }
      else if (need > 64) throw new Error(`${file}: ${itemOf(gives[0])} needs ${need} emeralds`);
      else if (need > 0) atLeast(money, need);
    }
  }
  if (JSON.stringify(t) !== before) changed++;
}
const walk = (o, file) => { if (!o || typeof o !== "object") return; if (o.wants && o.gives) return fix(o, file); Object.values(o).forEach((v) => walk(v, file)); };
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(IN)) { const j = readJson(IN + f); walk(j, f); writeFileSync(new URL(f, OUT), JSON.stringify(j, null, 1) + "\n"); }
console.log(`${changed} trades changed`);
