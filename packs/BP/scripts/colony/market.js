// The settlement market: buy and sell for Trade Chips.
// Prices drift every in-game day (+-20%), the same for every player.
import { world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { count, give, prettyName, take } from "./inv.js";

export const CHIP = "belowzero:trade_chip";
const B = "belowzero:";

// [item, amount per lot, base price in chips]
/** @type {[string, number, number][]} */
export const BUY = [
  [B + "purified_water_flask", 2, 2],
  ["minecraft:bread", 3, 2],
  [B + "fungal_ration", 2, 3],
  [B + "mask_filter", 1, 3],
  [B + "rad_pills", 1, 4],
  [B + "activated_carbon", 4, 3],
  [B + "hazmat_fabric", 2, 5],
  [B + "copper_coil", 2, 4],
  [B + "circuit_board", 1, 4],
  [B + "machine_frame", 1, 7],
  [B + "oxygen_tank", 1, 14],
  ["minecraft:iron_ingot", 4, 6],
  ["minecraft:wheat_seeds", 8, 2],
  ["minecraft:potato", 4, 3],
  ["minecraft:carrot", 4, 3],
  ["minecraft:oak_sapling", 2, 2],
  ["minecraft:glow_berries", 4, 3],
  ["minecraft:bed", 1, 6],
  [B + "uranium_chunk", 1, 18],
];

// [item, items per lot, base chips paid]
/** @type {[string, number, number][]} */
export const SELL = [
  ["minecraft:iron_ingot", 2, 1],
  ["minecraft:copper_ingot", 4, 1],
  ["minecraft:gold_ingot", 1, 2],
  ["minecraft:diamond", 1, 8],
  ["minecraft:emerald", 1, 4],
  ["minecraft:coal", 8, 1],
  ["minecraft:redstone", 8, 1],
  ["minecraft:lapis_lazuli", 8, 1],
  ["minecraft:string", 8, 1],
  ["minecraft:bone", 8, 1],
  ["minecraft:rotten_flesh", 16, 1],
  ["minecraft:leather", 4, 1],
  [B + "uranium_chunk", 1, 7],
  [B + "research_data", 1, 4],
  [B + "data_disk", 1, 3],
];

/** Deterministic 0..1 noise for (day, index). */
function noise(day, i) {
  let h = (day * 374761393 + i * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function priceFactor(day, i) {
  return 0.8 + noise(day, i) * 0.4;
}

export function buyPrice(i, day = world.getDay()) {
  return Math.max(1, Math.round(BUY[i][2] * priceFactor(day, i)));
}

export function sellPrice(i, day = world.getDay()) {
  return Math.max(1, Math.round(SELL[i][2] * priceFactor(day, 100 + i)));
}

const trend = (f) => (f > 1.1 ? "§c^" : f < 0.9 ? "§av" : "§7-");

export function openMarket(player) {
  new ActionFormData()
    .title("§l§dSETTLEMENT MARKET")
    .header(`Your chips: §e${count(player, CHIP)}`)
    .label("§8Prices change every day. Sell scrap, buy what keeps you alive.")
    .button("§lBuy", "textures/ui/bz/btn_market")
    .button("§lSell", "textures/ui/bz/btn_equipment")
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection === 0) buyMenu(player);
      else sellMenu(player);
    })
    .catch(() => {});
}

function buyMenu(player) {
  const day = world.getDay();
  const chips = count(player, CHIP);
  const form = new ActionFormData().title("§lBUY").header(`Chips: §e${chips}`);
  BUY.forEach(([id, n], i) => {
    const price = buyPrice(i, day);
    form.button(`${price <= chips ? "§f" : "§8"}${n}x ${prettyName(id)}\n§e${price} chips ${trend(priceFactor(day, i))}`);
  });
  form.button("Back");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection === undefined || r.selection >= BUY.length) return openMarket(player);
      askLots(player, `Buy ${prettyName(BUY[r.selection][0])}`, Math.floor(chips / buyPrice(r.selection, day)), (lots) => {
        const i = r.selection ?? 0;
        const cost = buyPrice(i, day) * lots;
        if (!take(player, CHIP, cost)) return player.sendMessage("§cNot enough Trade Chips.");
        give(player, BUY[i][0], BUY[i][1] * lots);
        player.sendMessage(`§aBought ${BUY[i][1] * lots} ${prettyName(BUY[i][0])} for ${cost} chips.`);
        player.playSound("random.orb", { pitch: 1.2 });
        buyMenu(player);
      });
    })
    .catch(() => {});
}

function sellMenu(player) {
  const day = world.getDay();
  const form = new ActionFormData().title("§lSELL").header(`Chips: §e${count(player, CHIP)}`);
  SELL.forEach(([id, n], i) => {
    const have = count(player, id);
    form.button(`${have >= n ? "§f" : "§8"}${n}x ${prettyName(id)} §8(have ${have})\n§e+${sellPrice(i, day)} chips ${trend(priceFactor(day, 100 + i))}`);
  });
  form.button("Back");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection === undefined || r.selection >= SELL.length) return openMarket(player);
      const i = r.selection;
      const [id, n] = SELL[i];
      const max = Math.floor(count(player, id) / n);
      if (!max) return player.sendMessage(`§7You need at least ${n} ${prettyName(id)}.`);
      askLots(player, `Sell ${prettyName(id)}`, max, (lots) => {
        if (!take(player, id, n * lots)) return;
        const paid = sellPrice(i, day) * lots;
        give(player, CHIP, paid);
        player.sendMessage(`§aSold ${n * lots} ${prettyName(id)} for ${paid} chips.`);
        player.playSound("random.orb", { pitch: 0.9 });
        sellMenu(player);
      });
    })
    .catch(() => {});
}

function askLots(player, title, max, done) {
  if (max < 1) return player.sendMessage("§cYou can't afford that.");
  if (max === 1) return done(1);
  new ModalFormData()
    .title(title)
    .slider("Amount", 1, Math.min(max, 32), { valueStep: 1, defaultValue: 1 })
    .show(player)
    .then((r) => {
      if (r.canceled || !r.formValues) return;
      const v = r.formValues.find((x) => typeof x === "number");
      done(Math.max(1, Number(v ?? 1)));
    })
    .catch(() => {});
}
