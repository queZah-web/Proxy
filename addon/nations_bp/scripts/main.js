import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, ItemStack, ItemLockMode } from "@minecraft/server";
import { ICON, NATIONS, PAY_EVERY_MIN } from "./config.js";
import { byId } from "./geo.js";
import { load, flushAll, rec, savePlayer, players, ready } from "./store.js";
import { dropStaleAreas } from "./blocks.js";
import { buildSites, SITES, siteReady } from "./sites.js";
import { scanEdge, edgeTick, startEdge, linesNear, buildNearLines, backInside } from "./edge.js";
import { installProtection, forget, inCombat, MENU_ITEM } from "./protect.js";
import { holdFighters } from "./arena.js";
import { hud, borderGlow, ranking, forgetHud } from "./hud.js";
import { openMenu, openAdmin, pickNation } from "./ui.js";
import { arrive, travel } from "./travel.js";
import * as P from "./politics.js";

/* ---------- commands ---------- */

system.beforeEvents.startup.subscribe(({ customCommandRegistry: reg }) => {
  const add = (name, description, level, fn, mandatoryParameters = []) =>
    reg.registerCommand({ name: `nations:${name}`, description, permissionLevel: level, cheatsRequired: false, mandatoryParameters }, (origin, ...args) => {
      const player = origin.sourceEntity;
      if (player?.typeId !== "minecraft:player" || !ready) return { status: CustomCommandStatus.Failure, message: "§cللاعبين فقط." };
      system.run(() => fn(player, ...args));
      return { status: CustomCommandStatus.Success };
    });
  const Any = CommandPermissionLevel.Any;
  add("menu", "قائمة الدول", Any, openMenu);
  add("hub", "المدينة المحايدة", Any, (p) => travel(p, "hub"));
  add("capital", "عاصمة دولتك", Any, (p) => travel(p, rec(p).nat || "hub"));
  add("nc", "محادثة الدولة", Any, (p, text) => {
    const r = rec(p);
    if (!r.nat) return p.sendMessage("§cما عندك دولة.");
    P.tellNation(r.nat, `${byId[r.nat].glyph} §8[${P.RANKS[r.role]}] §f${p.name}: ${byId[r.nat].c}${String(text).slice(0, 256)}`);
  }, [{ name: "message", type: CustomCommandParamType.String }]);
  add("nadmin", "إدارة مود الدول", CommandPermissionLevel.Admin, openAdmin);
});

installProtection(openMenu);

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack?.typeId === MENU_ITEM && ready) openMenu(source);
});

/* ---------- players ---------- */

function passport(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  for (let i = 0; i < inv.size; i++) if (inv.getItem(i)?.typeId === MENU_ITEM) return;
  const item = new ItemStack(MENU_ITEM, 1);
  item.keepOnDeath = true;
  item.lockMode = ItemLockMode.inventory;
  inv.addItem(item);
}

/** Players who arrived before the neutral city existed. */
const waiting = new Set();

function welcome(player) {
  const r = rec(player);
  r.name = player.name;
  r.seen = Date.now();
  savePlayer(player.id);
  P.tag(player);
  passport(player);
  if (r.nat) return;
  if (!arrive(player, "hub")) {
    waiting.add(player.id);
    player.sendMessage(`${ICON.globe} §eالعالم ينبني لأول مرة، انتظر شوية وراح تنتقل للمدينة المحايدة.`);
    return;
  }
  P.setHome(player);
  player.sendMessage(`${ICON.globe} §6أهلاً بيك بعالم الدول!§r §7استخدم §fالجواز§7 أو اكتب §f/menu`);
  system.runTimeout(() => {
    if (player.isValid && !rec(player).nat) pickNation(player).catch((e) => console.warn(`[nations] pick: ${e}`));
  }, 60);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!ready) return; // main loop below welcomes them once data is loaded
  if (initialSpawn) greeted.add(player.id);
  if (initialSpawn) welcome(player);
  else passport(player);
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  forget(playerId);
  forgetHud(playerId);
  waiting.delete(playerId);
  greeted.delete(playerId);
  const r = players.get(playerId);
  if (r) {
    r.seen = Date.now();
    savePlayer(playerId);
  }
});
const greeted = new Set();

/* ---------- main loop ---------- */

const STEPS = /** @type {[string, (p: any) => void][]} */ ([["hud", hud], ["edge scan", scanEdge], ["lines", linesNear], ["arena", (p) => holdFighters(p, inCombat(p.id) > 0)], ["glow", borderGlow]]);
/** Each player is handled once a second, but never all in the same tick. */
function perSecond(player) {
  if (!greeted.has(player.id)) {
    greeted.add(player.id);
    welcome(player);
  }
  const back = backInside(player);
  if (back) {
    // the ground there may not be loaded yet: come back in the air and float down
    const at = { x: Math.floor(back.x), y: 0, z: Math.floor(back.z) }, dim = player.dimension;
    if (dim.id === "minecraft:overworld") {
      const top = dim.isChunkLoaded(at) ? dim.getTopmostBlock(at) : undefined;
      back.y = Math.max(back.y, top ? top.y + 1 : 140);
      player.addEffect("slow_falling", top ? 60 : 300, { showParticles: false });
    }
    player.teleport(back);
    player.onScreenDisplay.setTitle("§cنهاية العالم", { fadeInDuration: 0, stayDuration: 30, fadeOutDuration: 10, subtitle: "§7ماكو شي بعد هاي النقطة" });
    return;
  }
  for (const [name, fn] of STEPS) safely(name, () => fn(player));
}

function safely(name, fn) {
  try {
    fn();
  } catch (e) {
    console.warn(`[nations] ${name}: ${e}\n${e?.stack ?? ""}`);
  }
}

world.afterEvents.worldLoad.subscribe(() => {
  load();
  dropStaleAreas();
  let list = [], i = 0, tick = 0;
  system.runInterval(() => {
    const phase = tick++ % 20;
    if (phase === 0) {
      list = world.getAllPlayers();
      i = 0;
    }
    for (const end = Math.ceil((list.length * (phase + 1)) / 20); i < end; i++) {
      const p = list[i];
      if (p.isValid) safely("player", () => perSecond(p));
    }
    safely("edge", edgeTick);
  }, 1);
  system.runInterval(() => safely("war", P.warTick), 20);
  system.runInterval(() => safely("ranking", ranking), 600);
  system.runInterval(() => safely("pay", P.payDay), PAY_EVERY_MIN * 1200);
  startEdge(() => world.sendMessage(`§8[${ICON.globe}§8] §7اكتملت حافة العالم.`));
  buildSites((id, n) => {
    const name = id === "hub" ? "المدينة المحايدة" : P.title(id);
    world.sendMessage(`§8[${ICON.globe}§8] §7اكتمل بناء §f${name} §8(${n}/${SITES.length})`);
    console.info(`[nations] built ${id} (${n}/${SITES.length})`);
    for (const p of world.getAllPlayers()) {
      if (id === "hub" && waiting.delete(p.id)) welcome(p);
      else if (rec(p).nat === id) P.setHome(p);
    }
  }).then(buildNearLines).then(() => console.info("[nations] world ready")).then(() => NATIONS.every((n) => siteReady(n.id)) || console.warn("[nations] some sites are unfinished; use /nadmin to rebuild"));
});

system.beforeEvents.shutdown.subscribe(() => safely("save", flushAll));
