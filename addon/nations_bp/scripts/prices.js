// The price list, ready to look things up by item.
import { ItemStack } from "@minecraft/server";
import { CATALOG, FIGHT } from "./catalog.js";
import { GENERATORS } from "./spawnerdata.js";
import { pretty } from "./items.js";

/** @typedef {{id: string, name: string, ar: string, buy: number, sell: number, icon: string, cat: string, max: number, off?: boolean}} Ware */
/** @type {Map<string, Ware>} */
export const wares = new Map();
/** @type {{id: string, name: string, icon: string, list: Ware[]}[]} */
export const shelves = [];

const UNKNOWN = "textures/blocks/barrier";
for (const [id, name, icon, items] of CATALOG) {
  const list = items.map(([n, buy, sell, pic, ar]) => {
    const w = { id: `minecraft:${n}`, name: pretty(n), ar, buy, sell, icon: pic === "*" ? `textures/smp/blocks/${n}` : pic || UNKNOWN, cat: id, max: 0 };
    wares.set(w.id, w);
    return w;
  });
  shelves.push({ id, name, icon, list });
}
for (const s of shelves) s.icon = wares.get(s.icon)?.icon ?? UNKNOWN;
export const fight = { id: "pvp", name: "§c§lعدة القتال", icon: wares.get("minecraft:totem_of_undying").icon, list: FIGHT.map((n) => wares.get(`minecraft:${n}`)) };
export const generators = {
  id: "gen", name: "§5السبونرات والمزارع", icon: "textures/smp/spawners/zombie",
  list: GENERATORS.map(([id, ar, buy, , , icon]) => {
    const w = { id, name: ar, ar: "", buy, sell: 0, icon, cat: "gen", max: 64 };
    wares.set(id, w);
    return w;
  }),
};

const OWN = { "nations:passport": "textures/nations/passport", "minecraft:enchanted_book": "textures/items/book_enchanted" };
export const iconOf = (id) => wares.get(id)?.icon ?? OWN[id] ?? (id.startsWith("nations:flag_") ? `textures/nations/flags/${id.slice(13)}` : UNKNOWN);
export const maxOf = (w) => (w.max ||= new ItemStack(w.id, 1).maxAmount);
