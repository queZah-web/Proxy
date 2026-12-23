// Daily reward, free kits, crates and bounties. All of it is worked out from
// saved times when somebody asks: there is no clock running for anybody.
import { world } from "@minecraft/server";
import { List } from "./look.js";
import { BOUNTY_MIN } from "./config.js";
import { rec, players, savePlayer } from "./store.js";
import * as P from "./politics.js";
import { arenaAt } from "./arena.js";
import { Chest, back, close, showLatest } from "./chest.js";
import { iconOf } from "./prices.js";
import { invOf, giveStack, make, coins, num, pretty, roman } from "./items.js";
import { purse, shut, charge, ask } from "./shop.js";
import { say, no, cash } from "./notice.js";
import { mail } from "./mail.js";
import { closed } from "./settings.js";

const HOUR = 3600000, DAY = 24 * HOUR;
/** Days change at midnight in Baghdad. */
const today = () => Math.floor((Date.now() + 3 * HOUR) / DAY);
const wait = (ms) => (ms > DAY ? `${Math.ceil(ms / DAY)} يوم` : ms > HOUR ? `${Math.ceil(ms / HOUR)} ساعة` : `${Math.max(1, Math.ceil(ms / 60000))} دقيقة`);

/* ---------- daily ---------- */

const DAYS = [1000, 1500, 2000, 3000, 4000, 5000, 10000], PICS = ["gold_nugget", "gold_ingot", "iron_ingot", "emerald", "diamond", "netherite_ingot", "nether_star"];
function streak(p) {
  const d = p.daily ?? { last: 0, run: 0 }, done = d.last === today(), run = done || d.last === today() - 1 ? d.run : 0;
  return { done, run, turn: (done ? run - 1 : run) % 7, bonus: Math.min(50, Math.floor((done ? run - 1 : run) / 7) * 10) };
}
export const dailyReady = (player) => !streak(rec(player)).done;
export function openDaily(player) {
  if (closed(player, "daily")) return;
  const s = streak(rec(player)), c = new Chest("§0§lالجائزة اليومية"), pay = (i) => Math.floor(DAYS[i] * (1 + s.bonus / 100));
  DAYS.forEach((_, i) => {
    const got = i < s.turn || (i === s.turn && s.done), now = i === s.turn && !s.done;
    c.set(19 + i, { icon: got ? "textures/smp/pane_lime" : `textures/items/${PICS[i]}`, amount: i + 1, green: now, name: `§eاليوم ${i + 1}`, lore: [coins(pay(i)), got ? "§aاستلمتها" : now ? "§a§lاضغط للاستلام" : "§8بعدها"], run: now ? () => {
      const p = rec(player), t = streak(p);
      if (t.done) return openDaily(player);
      const sum = Math.floor(DAYS[t.turn] * (1 + t.bonus / 100));
      p.daily = { last: today(), run: t.run + 1 };
      P.money(player.id, sum);
      cash(player, sum, "جائزة اليوم");
      return openDaily(player);
    } : undefined });
  });
  c.set(4, { icon: "textures/items/blaze_powder", name: `§6أيام متتالية: ${s.run}`, lore: ["إذا فاتك يوم ترجع لليوم 1.", s.bonus ? `§aزيادة ${s.bonus}%` : "كل أسبوع كامل يزيد الجائزة 10%"] });
  return c.set(48, { icon: "textures/items/iron_sword", name: "§b§lالأطقم المجانية", run: () => openKits(player) }).set(49, purse(player)).set(53, close).show(player);
}

/* ---------- kits ---------- */

/** [id, name, icon, hours between two (0 = once), items] @type {[string, string, string, number, [string, number, Record<string, number>?][]][]} */
const KITS = [
  ["starter", "§aطقم البداية", "leather_chestplate", 0, [["stone_shovel", 1], ["leather_helmet", 1], ["leather_chestplate", 1], ["leather_leggings", 1], ["leather_boots", 1], ["cooked_beef", 16], ["torch", 16], ["oak_log", 16]]],
  ["daily", "§eالطقم اليومي", "bread", 24, [["bread", 16], ["torch", 16], ["iron_ingot", 4], ["coal", 8]]],
  ["miner", "§bطقم المعدّن", "iron_pickaxe", 72, [["iron_pickaxe", 1, { efficiency: 2, unbreaking: 1 }], ["iron_shovel", 1, { efficiency: 1 }], ["torch", 32], ["cooked_beef", 16], ["ladder", 16]]],
  ["farmer", "§2طقم الفلاح", "iron_hoe", 72, [["iron_hoe", 1, { efficiency: 1 }], ["wheat_seeds", 32], ["carrot", 16], ["potato", 16], ["bone_meal", 32], ["water_bucket", 1]]],
  ["warrior", "§cطقم المحارب", "iron_sword", 168, [["iron_sword", 1, { sharpness: 1 }], ["shield", 1], ["iron_helmet", 1], ["iron_chestplate", 1], ["iron_leggings", 1], ["iron_boots", 1], ["bow", 1], ["arrow", 32], ["golden_apple", 2]]],
];
/** @param {any} p @param {any[]} k */
const kitWait = (p, [id, , , hours]) => {
  const at = p.kits?.[id];
  return !at ? 0 : hours ? Math.max(0, at + hours * HOUR - Date.now()) : Infinity;
};
export function openKits(player) {
  if (closed(player, "kits")) return;
  const c = new Chest("§0§lالأطقم المجانية"), p = rec(player);
  KITS.forEach((k, i) => {
    const w = kitWait(p, k), [id, name, icon, , items] = k;
    c.set(20 + i, { icon: iconOf(`minecraft:${icon}`), name, green: !w, lore: [...items.map(([n, a]) => `§f${pretty(n)} x${a}`), !w ? "§a§lاضغط للاستلام" : w === Infinity ? "§8استلمته" : `§cبعد ${wait(w)}`], run: () => {
      if (!kitWait(p, k)) {
        if (invOf(player).emptySlotsCount < items.length) no(player, `تحتاج ${items.length} أماكن فارغة.`);
        else {
          const made = items.map(([n, a, e]) => make(`minecraft:${n}`, a, e));
          p.kits = { ...p.kits, [id]: Date.now() };
          savePlayer(player.id);
          for (const it of made) giveStack(player, it);
          say(player, "§aاستلمت الطقم!");
        }
      }
      return openKits(player);
    } });
  });
  return c.set(48, { icon: "textures/items/gold_ingot", name: "§6§lالجائزة اليومية", run: () => openDaily(player) }).set(53, close).show(player);
}

/* ---------- crates: keys are only a number, nothing to steal or copy ---------- */

const GOD = { protection: 4, unbreaking: 3, mending: 1 }, BLADE = { sharpness: 5, unbreaking: 3, fire_aspect: 2, looting: 3, mending: 1 }, PICK = { efficiency: 5, unbreaking: 3, fortune: 3, mending: 1 };
/** Prize: [weight, money] or [weight, item, amount, enchantments, name]; "key:x" gives a key. @type {{id: string, name: string, c: string, box: string, price: number, prizes: any[][]}[]} */
export const CRATES = [
  { id: "common", name: "عادي", c: "§f", box: "white", price: 5000, prizes: [[25, 1000], [20, 3000], [10, 7500], [3, 15000], [12, "iron_ingot", 16], [10, "golden_apple", 3], [10, "experience_bottle", 16], [6, "diamond", 3],
    [6, "iron_sword", 1, { sharpness: 3, unbreaking: 2 }], [6, "iron_pickaxe", 1, { efficiency: 3, unbreaking: 2 }], [2, "key:rare", 1]] },
  { id: "rare", name: "نادر", c: "§b", box: "light_blue", price: 25000, prizes: [[25, 5000], [15, 15000], [5, 40000], [2, 100000], [12, "diamond", 8], [8, "golden_apple", 8], [8, "ender_pearl", 16], [8, "diamond_sword", 1, { sharpness: 4, unbreaking: 3 }],
    [8, "diamond_pickaxe", 1, { efficiency: 4, unbreaking: 3, fortune: 2 }], [6, "diamond_chestplate", 1, { protection: 3, unbreaking: 3 }], [2, "key:epic", 1]] },
  { id: "epic", name: "ملحمي", c: "§d", box: "purple", price: 100000, prizes: [[25, 20000], [15, 60000], [6, 150000], [1, 400000], [10, "diamond_block", 4], [6, "enchanted_golden_apple", 2], [6, "totem_of_undying", 1], [8, "diamond_sword", 1, BLADE, "§dسيف ملحمي"],
    [8, "diamond_pickaxe", 1, PICK, "§dمعول ملحمي"], [6, "diamond_chestplate", 1, GOD], [6, "diamond_leggings", 1, GOD], [2, "netherite_ingot", 1], [2, "key:legendary", 1]] },
  { id: "legendary", name: "أسطوري", c: "§6", box: "orange", price: 400000, prizes: [[25, 80000], [15, 250000], [6, 600000], [1, 1500000], [8, "netherite_ingot", 2], [8, "enchanted_golden_apple", 4], [8, "totem_of_undying", 1], [3, "beacon", 1],
    [8, "netherite_sword", 1, BLADE, "§6سيف أسطوري"], [6, "netherite_pickaxe", 1, PICK, "§6معول أسطوري"], [4, "netherite_helmet", 1, GOD], [4, "netherite_chestplate", 1, GOD], [4, "netherite_leggings", 1, GOD], [4, "netherite_boots", 1, GOD]] },
];
const crate = (id) => CRATES.find((c) => c.id === id);
const prizeName = (z) => (typeof z[1] === "number" ? coins(z[1]) : z[1].startsWith("key:") ? `مفتاح ${crate(z[1].slice(4)).name}` : `${z[4] ?? pretty(z[1])}${z[2] > 1 ? ` x${z[2]}` : ""}`);
const prizeIcon = (z) => (typeof z[1] === "number" ? "textures/items/gold_ingot" : z[1].startsWith("key:") ? iconOf("minecraft:tripwire_hook") : iconOf(`minecraft:${z[1]}`));
const keys = (p, id) => p.keys?.[id] ?? 0;
export function addKey(pid, id, n) {
  const p = players.get(pid);
  p.keys = { ...p.keys, [id]: keys(p, id) + n };
  savePlayer(pid);
}

export function openCrates(player) {
  if (closed(player, "crates")) return;
  const p = rec(player), c = new Chest("§0§lصناديق الحظ");
  CRATES.forEach((k, i) => c.set([19, 21, 23, 25][i], { icon: iconOf(`minecraft:${k.box}_shulker_box`), name: `${k.c}§lصندوق ${k.name}`, amount: keys(p, k.id), lore: [`مفاتيحك: §f${keys(p, k.id)}`, `سعر المفتاح: ${coins(k.price)}`, "§eاضغط للفتح والجوائز"], run: () => openCrate(player, k) }));
  return c.set(49, purse(player)).set(53, close).show(player);
}
function openCrate(player, k) {
  const c = new Chest(`§0§lصندوق ${k.name}`), again = () => openCrate(player, k), have = keys(rec(player), k.id), sum = k.prizes.reduce((s, z) => s + z[0], 0);
  k.prizes.forEach((z, i) => c.set(i, { icon: prizeIcon(z), amount: typeof z[1] === "string" ? z[2] : 1, name: `§f${prizeName(z)}`, lore: [...Object.entries(z[3] ?? {}).map(([e, l]) => `§d${pretty(e)} ${roman(l)}`), `الاحتمال: §e${((z[0] * 100) / sum).toFixed(1)}%`] }));
  c.set(38, { icon: iconOf("minecraft:tripwire_hook"), name: "§eشراء مفتاح", lore: [coins(k.price)], run: () => {
    if (!shut(player) && charge(player, k.price)) {
      addKey(player.id, k.id, 1);
      say(player, `§aصار عندك مفتاح ${k.name}`);
    }
    return again();
  } });
  c.set(42, { icon: iconOf(`minecraft:${k.box}_shulker_box`), green: have > 0, name: "§a§lافتح الصندوق", lore: [have ? `مفاتيحك: §f${have}` : "§cما عندك مفتاح"], run: () => (unlock(player, k), again()) });
  return c.set(45, back(() => openCrates(player))).set(49, purse(player)).set(53, close).show(player);
}
/** @param {any} k @param {number} [luck] 0-1, for tests */
export function unlock(player, k, luck = Math.random()) {
  if (closed(player, "crates")) return;
  if (shut(player)) return;
  if (!keys(rec(player), k.id)) return no(player, "ما عندك مفتاح لهذا الصندوق.");
  if (!invOf(player).emptySlotsCount) return no(player, "حقيبتك ممتلئة.");
  let left = luck * k.prizes.reduce((s, z) => s + z[0], 0);
  const z = k.prizes.find((v) => (left -= v[0]) < 0) ?? k.prizes[0];
  const item = typeof z[1] === "string" && !z[1].startsWith("key:") ? make(`minecraft:${z[1]}`, z[2], z[3], z[4]) : undefined;
  addKey(player.id, k.id, -1);
  if (item) giveStack(player, item);
  else if (typeof z[1] === "number") P.money(player.id, z[1]);
  else addKey(player.id, z[1].slice(4), z[2]);
  say(player, `§aربحت §f${prizeName(z)}`);
  player.playSound("random.levelup");
  if (z[0] <= 2) world.sendMessage(`§6${player.name} §7ربح §f${prizeName(z)} §7من ${k.c}صندوق ${k.name}!`);
}

/* ---------- bounties ---------- */

export async function openBounty(player) {
  if (closed(player, "bounty")) return;
  const list = [...players].filter(([, p]) => p.bounty > 0).sort(([, a], [, b]) => b.bounty - a.bounty).slice(0, 15);
  const f = new List().title("المطلوبين").body(["§7اللي يقتل المطلوب ياخذ المكافأة. ما تنحسب بالأرينا ولا بين أهل الدولة وحلفائها.", "", ...(list.length ? list.map(([, p]) => `§c${p.name} §8- ${coins(p.bounty)}`) : ["§8ماكو مطلوبين حالياً."])].join("\n"));
  const others = world.getAllPlayers().filter((o) => o.id !== player.id);
  for (const o of others) f.button(`§0${o.name}\n§8ضع مكافأة على راسه`);
  if (!others.length) f.button("§8إغلاق");
  const r = await showLatest(player, f), t = others[r?.selection ?? -1];
  if (!t) return;
  const v = await ask(player, "مكافأة", `كم تدفع على ${t.name}؟ (أقل شي ${num(BOUNTY_MIN)}، وما ترجع)`, rec(player).money);
  if (v) placeBounty(player, t.id, v);
}
export function placeBounty(player, pid, sum) {
  if (closed(player, "bounty")) return;
  const p = players.get(pid);
  if (!p || pid === player.id) return;
  if (sum < BOUNTY_MIN) return no(player, `أقل مكافأة ${num(BOUNTY_MIN)}.`);
  if (!charge(player, sum)) return;
  p.bounty = (p.bounty ?? 0) + sum;
  savePlayer(pid);
  world.sendMessage(`§4[مطلوب] §c${p.name} §7على راسه ${coins(p.bounty)}`);
}
export function installRewards() {
  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    const p = players.get(deadEntity.id), by = damageSource.damagingEntity, k = by && players.get(by.id);
    if (!p?.bounty || !k || by.id === deadEntity.id || arenaAt(deadEntity) || P.friends(k.nat, p.nat)) return;
    const sum = p.bounty;
    p.bounty = 0;
    savePlayer(deadEntity.id);
    P.money(by.id, sum);
    mail(by.id, `§a+${coins(sum)} §7مكافأة المطلوب §f${p.name}`);
    world.sendMessage(`§4[مطلوب] §f${k.name} §7اصطاد §c${p.name} §7وأخذ ${coins(sum)}`);
  }, { entityTypes: ["minecraft:player"] });
}
