// Finds goods that sell for as much as it costs to buy and craft them.
import { readFileSync, readdirSync } from "node:fs";
const TAG = { "minecraft:planks": /_planks$/, "minecraft:logs": /_(log|wood|stem|hyphae)$/, "minecraft:wool": /_wool$/, "minecraft:coals": /:(coal|charcoal)$/, "minecraft:stone_crafting_materials": /:(cobblestone|cobbled_deepslate|blackstone)$/, "minecraft:stone_tool_materials": /:(cobblestone|cobbled_deepslate|blackstone)$/, "minecraft:wooden_slabs": /(oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|crimson|warped)_slab$/, "minecraft:soul_fire_base_blocks": /:soul_(sand|soil)$/, "minecraft:egg": /egg$/ };
export function loops(wares) {
  const cost = new Map([...wares].map(([id, w]) => [id, w.buy])), all = [], dir = `${process.env.SAMPLES}/behavior_pack/recipes/`;
  for (const f of readdirSync(dir)) {
    let j; try { j = JSON.parse(readFileSync(dir + f, "utf8").replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "$1")); } catch { continue; }
    for (const [k, r] of Object.entries(j)) {
      if (!k.startsWith("minecraft:recipe")) continue;
      const need = r.pattern ? r.pattern.flatMap((row) => [...row]).filter((c) => r.key[c]).map((c) => [r.key[c], 1]) : r.ingredients ? r.ingredients.map((i) => [i, i.count ?? 1]) : k.includes("furnace") && r.input ? [[r.input, 1]] : k.includes("smithing_transform") ? [[r.template, 1], [r.base, 1], [r.addition, 1]] : undefined;
      let o = [r.result ?? r.output].flat()[0]; if (typeof o === "string") o = { item: o };
      if (need && o?.item) all.push({ need, out: o.item.split(":").slice(0, 2).join(":"), n: k.includes("smithing") ? 1 : (o.count ?? 1) });
    }
  }
  const price = (i) => {
    if (Array.isArray(i)) return Math.min(...i.map(price));
    if (i.tag) return TAG[i.tag] ? Math.min(...[...cost].filter(([k]) => TAG[i.tag].test(k)).map((e) => e[1])) : Infinity;
    const id = (typeof i === "string" ? i : (i.item ?? "")).split(":").slice(0, 2).join(":"); return cost.get(id.includes(":") ? id : `minecraft:${id}`) ?? Infinity;
  };
  if (all.length < 500) throw new Error("recipes not found");
  for (let pass = 0; pass < 12; pass++) for (const r of all) { const c = r.need.reduce((s, [i, n]) => s + price(i) * n, 0) / r.n; if (c < (cost.get(r.out) ?? Infinity)) cost.set(r.out, c); }
  return [...wares.values()].filter((w) => w.sell && w.sell >= cost.get(w.id)).map((w) => `${w.id} sells ${w.sell}, costs ${cost.get(w.id).toFixed(1)}`);
}
