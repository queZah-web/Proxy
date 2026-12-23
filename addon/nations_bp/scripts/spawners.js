// Spawners and one-block farms. They never spawn a mob and never tick: what
// they made is worked out from the time that passed when the owner opens them,
// so a thousand of them cost the server nothing.
import { world, system, ItemStack } from "@minecraft/server";
import { GEN_STACK, GEN_HOURS, GEN_EACH } from "./config.js";
import { zoneAt } from "./geo.js";
import { gens, saveGen, rec, players } from "./store.js";
import { BYPASS, denyBuild } from "./protect.js";
import { GENERATORS } from "./spawnerdata.js";
import { Chest, close } from "./chest.js";
import { wares, iconOf } from "./prices.js";
import { invOf, count, take, room, give, coins, num, pretty } from "./items.js";
import { shut, earn } from "./shop.js";
import { say, no, cash } from "./notice.js";
import { isOff } from "./settings.js";

const kinds = new Map(GENERATORS.map(([id, name, , rate, xp, icon, loot]) => [id, { id, name, rate, xp, icon, loot }]));
export const isGen = (id) => !!id && id.startsWith("nations:") && kinds.has(id);
const keyOf = (dim, l) => `${dim.replace("minecraft:", "")},${l.x},${l.y},${l.z}`;

/** `kills` rolls of least..most with a chance, in one step when there are many. */
function sample(kills, lo, hi, chance) {
  let sum = 0;
  if (kills <= 40) {
    for (let i = 0; i < kills; i++) if (Math.random() < chance) sum += lo + Math.floor(Math.random() * (hi - lo + 1));
    return sum;
  }
  const mid = (lo + hi) / 2, mean = chance * mid, spread = chance * (((hi - lo + 1) ** 2 - 1) / 12 + mid * mid) - mean * mean;
  const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  return Math.max(0, Math.round(kills * mean + Math.sqrt(kills * spread) * g));
}
/** Brings one up to date. It stops when its store is full. */
export function settle(g, now = Date.now()) {
  const k = kinds.get(g.k), cap = k.rate * GEN_HOURS * g.n, made = (Math.max(0, now - g.t) / 3600000) * k.rate * g.n + (g.f ?? 0);
  const kills = Math.min(Math.floor(made), Math.max(0, cap - g.u));
  g.f = g.u + kills >= cap ? 0 : made - Math.floor(made);
  g.t = now;
  if (kills <= 0) return;
  g.u += kills;
  g.x += k.xp * kills;
  for (const [id, lo, hi, chance] of k.loot) {
    const n = sample(kills, lo, hi, chance);
    if (n) g.s[id] = (g.s[id] ?? 0) + n;
  }
}
const worth = (g) => Object.entries(g.s).reduce((s, [id, n]) => s + n * (wares.get(id)?.sell ?? 0), 0);

/** The owner; or anybody of the nation once the owner has left it. */
const mayUse = (player, g) => g.o === player.id || player.hasTag(BYPASS) || (players.get(g.o)?.nat !== rec(player).nat && !!rec(player).nat);

export function openGen(player, key, block) {
  const g = gens.get(key);
  if (!g || !block.isValid || block.typeId !== g.k) return;
  if (!mayUse(player, g)) return no(player, `هذا ملك §f${players.get(g.o)?.name ?? "؟"}`);
  settle(g);
  saveGen(key);
  const k = kinds.get(g.k), again = () => openGen(player, key, block), here = () => gens.get(key) === g, cap = k.rate * GEN_HOURS * g.n, empty = () => {
    if (!Object.keys(g.s).length && !g.x) g.u = 0;
  };
  const c = new Chest(`§0§l${k.name}`);
  c.set(4, { icon: k.icon, amount: g.n, name: `§f§l${k.name} x${g.n}`, lore: [`بالساعة: §f${num(k.rate * g.n)}`, `المخزن: §f${Math.floor((g.u / cap) * 100)}%`, `يشتغل ${GEN_HOURS} ساعة وبعدها يوگف`, "لحد ما تفرّغه، حتى لو انت مو متصل."] });
  Object.entries(g.s).slice(0, 27).forEach(([id, n], i) => c.set(9 + i, { icon: iconOf(id), amount: n, name: `§f${pretty(id)}`, lore: [`العدد: §f${num(n)}`, coins(n * (wares.get(id)?.sell ?? 0)), "§eاضغط لأخذه"], run: () => {
    const got = here() ? Math.min(g.s[id] ?? 0, room(player, id)) : 0;
    if (!got) no(player, "حقيبتك ممتلئة.");
    else {
      // empties the same share of the store
      const all = Object.values(g.s).reduce((s, v) => s + v, 0);
      g.u = Math.floor(g.u * (1 - got / all));
      if (!(g.s[id] -= got)) delete g.s[id];
      empty();
      saveGen(key);
      give(player, id, got);
    }
    return again();
  } }));
  c.set(47, { icon: "textures/items/emerald", name: "§a§lبيع الكل", lore: [coins(worth(g))], green: worth(g) > 0, run: () => {
    if (here() && !shut(player) && worth(g)) sellStore(player, g, key);
    return again();
  } });
  if (k.xp) c.set(49, { icon: "textures/smp/xp_orb", name: `§aخبرة: ${num(g.x)}`, lore: ["§eاضغط لأخذها"], run: () => {
    if (here() && g.x) {
      player.addExperience(g.x);
      g.x = 0;
      empty();
      saveGen(key);
    }
    return again();
  } });
  c.set(51, { icon: k.icon, name: "§b§lإضافة اللي بحقيبتي", lore: [`داخله ${g.n}/${GEN_STACK}`, "§eاضغط للإضافة"], run: () => {
    const n = here() ? take(player, g.k, Math.min(GEN_STACK - g.n, count(player, g.k))) : 0;
    if (!n) no(player, g.n >= GEN_STACK ? "وصل الحد." : "ما عندك منه بحقيبتك.");
    else {
      settle(g);
      g.n += n;
      saveGen(key);
      say(player, `§aصار داخله ${g.n}`);
    }
    return again();
  } });
  return c.set(53, close).show(player);
}
function sellStore(player, g, key) {
  const got = earn(player, worth(g));
  g.s = {};
  g.u = 0;
  saveGen(key);
  cash(player, got, "بيع المخزن");
}

function pickUp(player, key, block) {
  const g = gens.get(key);
  if (!g || !block.isValid || block.typeId !== g.k) return;
  if (!mayUse(player, g)) return no(player, `هذا ملك §f${players.get(g.o)?.name ?? "؟"}`);
  if (room(player, g.k) < g.n) return no(player, "حقيبتك ممتلئة.");
  settle(g);
  if (worth(g)) sellStore(player, g, key);
  if (g.x) player.addExperience(g.x);
  gens.delete(key);
  saveGen(key);
  block.setType("minecraft:air");
  give(player, g.k, g.n);
}

const STEP = { Up: [0, 0], Down: [0, 0], North: [0, -1], South: [0, 1], West: [-1, 0], East: [1, 0] };
const mineOf = (id) => [...gens.values()].filter((g) => g.o === id).length;
/** "" or why one can not stand here. */
export function denyGen(player, x, z) {
  if (isOff("gens")) return "السبونرات طافية من الإدارة.";
  const zone = zoneAt(x, z, player.dimension.id);
  if (zone.kind !== "nation" || zone.nation.id !== rec(player).nat) return "السبونرات توضع بأرض دولتك بس.";
  return mineOf(player.id) >= GEN_EACH ? `الحد ${GEN_EACH} بكل العالم. ضيفه لواحد موجود.` : "";
}

export function installSpawners() {
  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    const { player, block, itemStack } = ev;
    if (ev.cancel) return;
    if (isGen(block.typeId)) {
      ev.cancel = true;
      if (!ev.isFirstEvent || denyBuild(player, block.x, block.z)) return;
      const key = keyOf(block.dimension.id, block);
      system.run(() => openGen(player, key, block));
    } else if (isGen(itemStack?.typeId)) {
      const [dx, dz] = STEP[ev.blockFace] ?? [0, 0], why = denyGen(player, block.x + dx, block.z + dz);
      if (!why) return;
      ev.cancel = true;
      if (ev.isFirstEvent) system.run(() => no(player, why));
    }
  });
  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    const { player, block } = ev;
    if (!isGen(block.typeId) || ev.cancel) return;
    const key = keyOf(block.dimension.id, block);
    if (!gens.has(key)) return; // not a working one: breaks like any block
    ev.cancel = true;
    system.run(() => pickUp(player, key, block));
  });
  world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
    if (!isGen(block.typeId)) return;
    const id = block.typeId, why = denyGen(player, block.x, block.z);
    if (why) {
      // placed in a way the check above did not see: hand it back
      block.setType("minecraft:air");
      give(player, id, 1);
      return no(player, why);
    }
    const key = keyOf(block.dimension.id, block);
    gens.set(key, { k: id, o: player.id, n: 1, t: Date.now(), f: 0, u: 0, x: 0, s: {} });
    saveGen(key);
    say(player, "§aاشتغل! اضغط عليه حتى تشوف مخزنه");
  });
}
