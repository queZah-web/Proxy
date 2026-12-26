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

/** Flying ships (ships.js). Nothing of it is bought back. */
export const ships = {
  id: "ships", name: "§3السفن الطائرة", icon: "textures/nations/items/ship_large",
  list: /** @type {[string, string, string, number, number][]} */ ([["ship_small", "سفينة الصقر", "3 مقاعد، مدفع، الأسرع", 250000, 1], ["ship_medium", "سفينة العاصفة", "5 مقاعد، مدفعين", 500000, 1], ["ship_large", "سفينة التنين", "10 مقاعد، 4 مدافع", 1000000, 1],
    ["cannonball", "قذيفة مدفع", "للسفن", 500, 64], ["ship_fuel", "وقود السفن", "أحسن وقود", 1200, 64]]).map(([n, name, ar, buy, max]) => {
    const w = { id: `nations:${n}`, name, ar, buy, sell: 0, icon: `textures/nations/items/${n}`, cat: "ships", max };
    wares.set(w.id, w);
    return w;
  }),
};

/** Backpacks (packs.js). Not bought back: they may be full. */
export const packs = {
  id: "packs", name: "§6حقائب الظهر", icon: "textures/nations/items/pack_large",
  list: /** @type {[string, string, string, number][]} */ ([["pack_small", "حقيبة زايثر الصغيرة", "27 خانة، تنلبس بالظهر", 50000], ["pack_large", "حقيبة زايثر الكبيرة", "54 خانة، تنلبس بالظهر", 120000]]).map(([n, name, ar, buy]) => {
    const w = { id: `nations:${n}`, name, ar, buy, sell: 0, icon: `textures/nations/items/${n}`, cat: "packs", max: 1 };
    wares.set(w.id, w);
    return w;
  }),
};

const OWN = { "nations:passport": "textures/nations/passport", "minecraft:enchanted_book": "textures/items/book_enchanted" };
export const iconOf = (id) => wares.get(id)?.icon ?? OWN[id] ?? (/^nations:(ship_|pack_|cannonball)/.test(id) ? `textures/nations/items/${id.slice(8)}` : id.startsWith("nations:flag_") ? `textures/nations/flags/${id.slice(13)}` : UNKNOWN);
export const maxOf = (w) => (w.max ||= new ItemStack(w.id, 1).maxAmount);
