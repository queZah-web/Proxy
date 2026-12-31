import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, ItemStack, ItemLockMode } from "@minecraft/server";
import { ICON, NATIONS, PAY_EVERY_MIN } from "./config.js";
import { byId, backInside } from "./geo.js";
import { load, flushAll, rec, savePlayer, players, ready } from "./store.js";
import { notice, say, no } from "./notice.js";
import { coins } from "./items.js";
import { dropStaleAreas } from "./blocks.js";
import { buildSites, SITES, siteReady, siteName } from "./sites.js";
import { installProtection, forget, inCombat, MENU_ITEM } from "./protect.js";
import { holdFighters, noWings } from "./arena.js";
import { loadTemp } from "./arenacare.js";
import { installWild, forgetTrip } from "./wild.js";
import { hud, borderGlow, plotGlow, dropOldRanking, forgetHud } from "./hud.js";
import { board, count, forgetBoard } from "./board.js";
import { openOpr } from "./opr.js";
import { applySettings } from "./settings.js";
import { installTrial, strayGuest, towerMode } from "./trial.js";
import { installHolograms } from "./holo.js";
import { installDuel, inDuel, duelWelcome, openEvents } from "./duel.js";
import { installEnder, syncSeal, guardEnd, forgetEnder } from "./ender.js";
import { openMenu, pickNation, transfer, pay, richest, openSettings } from "./ui.js";
import { openShop, openSell, sellAll, sellHand, openAuto, syncAuto, forgetAuto } from "./shop.js";
import { openAuction, listHand, forgetAuction } from "./auction.js";
import { openHomes, setHomeHere, askVisit, answer, openVisits, openBack, byName, forgetAsks, installVisits } from "./visits.js";
import { openDaily, openKits, openCrates, openBounty, dailyReady, installRewards } from "./rewards.js";
import { openTools, installTools } from "./tools.js";
import { openGear, openHand } from "./gear.js";
import { registerDeck } from "./deck.js";
import { installStrike } from "./strike.js";
import { installVital } from "./vital.js";
import { installPacks, forgetPack, packLook, openPack } from "./packs.js";
import { installShips, openShip, isAboard, shipItem, forgetShip, onPassport } from "./ships.js";
import { installWind } from "./wind.js";
import { installSpawners } from "./spawners.js";
import { forgetForms } from "./chest.js";
import { readMail } from "./mail.js";
import { arrive, travel } from "./travel.js";
import * as P from "./politics.js";

/* ---------- commands ---------- */

/** What still works for somebody in a fight of an event. */
const DURING = new Set(["nc", "events", "opr", "nadmin", "money"]);
const openPassport = (player) => (inDuel(player.id) ? openEvents(player) : isAboard(player.id) ? openShip(player) : openMenu(player));

system.beforeEvents.startup.subscribe(({ customCommandRegistry: reg, blockComponentRegistry }) => {
  registerDeck(blockComponentRegistry);
  const add = (name, description, level, fn, mandatoryParameters = [], optionalParameters = []) =>
    reg.registerCommand({ name: `nations:${name}`, description, permissionLevel: level, cheatsRequired: false, mandatoryParameters, optionalParameters }, (origin, ...args) => {
      const player = origin.sourceEntity;
      if (player?.typeId !== "minecraft:player" || !ready) return { status: CustomCommandStatus.Failure, message: "§cللاعبين فقط." };
      system.run(() => (inDuel(player.id) && !DURING.has(name) ? no(player, "ممنوع وقت الفعالية. تريد تطلع؟ §f/events") : fn(player, ...args)));
      return { status: CustomCommandStatus.Success };
    });
  const Any = CommandPermissionLevel.Any;
  add("menu", "قائمة الدول", Any, openMenu);
  add("settings", "إعداداتك: لون ضربة السيف، أرقام الدمج، لوحات الشاشة", Any, openSettings);
  add("hub", "اللوبي", Any, (p) => travel(p, "hub"));
  add("capital", "سبون دولتك", Any, (p) => travel(p, rec(p).nat || "hub"));
  add("nc", "محادثة الدولة", Any, (p, text) => {
    const r = rec(p);
    if (!r.nat) return no(p, "ما عندك دولة.");
    P.tellNation(r.nat, `${byId[r.nat].glyph} §8[${P.RANKS[r.role]}] §f${p.name}: ${byId[r.nat].c}${String(text).slice(0, 256)}`);
  }, [{ name: "message", type: CustomCommandParamType.String }]);
  reg.registerEnum("nations:sellmode", ["all", "hand"]);
  reg.registerEnum("nations:ahmode", ["sell"]);
  const { String: Str, Integer: Int, Enum } = CustomCommandParamType, who = { name: "player", type: Str };
  add("shop", "المتجر", Any, openShop);
  add("sell", "بيع أغراضك: all الحقيبة، hand اللي بإيدك", Any, (p, mode) => (mode === "all" ? sellAll(p) : mode === "hand" ? sellHand(p) : openSell(p)), [], [{ name: "nations:sellmode", type: Enum }]);
  add("autosell", "البيع التلقائي", Any, openAuto);
  add("ah", "المزاد، أو /ah sell السعر", Any, (p, mode, price) => (mode ? listHand(p, price ?? 0) : openAuction(p)), [], [{ name: "nations:ahmode", type: Enum }, { name: "price", type: Int }]);
  add("money", "فلوسك", Any, (p) => say(p, `§7فلوسك: ${coins(rec(p).money)}`));
  add("pay", "تحويل فلوس للاعب", Any, (p, name, sum) => (name && sum ? pay(p, byName(name), sum) : transfer(p)), [], [who, { name: "amount", type: Int }]);
  add("baltop", "أغنى اللاعبين", Any, richest);
  add("backpack", "حقيبة الظهر: تنفتح وانت لابسها", Any, openPack);
  add("home", "بيوتك", Any, openHomes, [], [{ name: "name", type: Str }]);
  add("sethome", "حفظ بيت بمكانك", Any, setHomeHere, [], [{ name: "name", type: Str }]);
  add("tpa", "طلب زيارة لاعب", Any, (p, name) => (name ? askVisit(p, byName(name)) : openVisits(p)), [], [who]);
  add("tpahere", "طلب لاعب يجي يمك", Any, (p, name) => (name ? askVisit(p, byName(name), true) : openVisits(p)), [], [who]);
  add("tpaccept", "قبول طلب الزيارة", Any, (p) => answer(p, true));
  add("tpdeny", "رفض طلب الزيارة", Any, (p) => answer(p, false));
  add("back", "الرجوع لمكان موتك", Any, openBack);
  add("daily", "الجائزة اليومية", Any, openDaily);
  add("kit", "الأطقم المجانية", Any, openKits);
  add("crates", "صناديق الحظ", Any, openCrates);
  add("bounty", "المطلوبين", Any, openBounty);
  add("tools", "عدد التعدين: شجرة، عرق، مطرقة، صهر، بيع الصندوق", Any, openTools);
  add("ship", "سفينتك: وقود، تصليح، رجوعها لحقيبتك", Any, (p) => openShip(p));
  add("gear", "العدد والدروع المطورة", Any, (p) => openGear(p));
  add("upgrade", "تطوير اللي بإيدك", Any, (p) => openHand(p));
  add("tower", "الذهاب للبرج: مكانك وترتيب الدول", Any, (p) => travel(p, "towers"));
  add("events", "الفعاليات: دخول أو طلوع أو الذهاب للساحة", Any, openEvents);
  add("opr", "لوحة تحكم المود: تشغيل وإطفاء وتعديل كل شي", CommandPermissionLevel.Admin, openOpr);
  add("nadmin", "إدارة مود الدول", CommandPermissionLevel.Admin, openOpr);
});

installProtection(openPassport);
installDuel();
installWild();
installTrial();
installHolograms();
installEnder();
installVisits();
installWind();
installRewards();
installTools();
installSpawners();
installShips();
installStrike();
installVital();
installPacks();
onPassport(openMenu);

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (!ready) return;
  if (itemStack?.typeId === MENU_ITEM) openPassport(source);
  else shipItem(source, itemStack?.typeId);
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
  syncAuto(player);
  readMail(player);
  strayGuest(player);
  duelWelcome(player);
  if (r.met && dailyReady(player)) player.sendMessage("§6جائزة اليوم تنتظرك! §f/daily");
  // whoever is out gathering before choosing a nation stays where they were
  if (r.nat || r.met) return;
  if (!arrive(player, "hub")) {
    waiting.add(player.id);
    player.sendMessage(`${ICON.globe} §eالعالم ينبني لأول مرة، انتظر شوية وراح تنتقل للوبي.`);
    return;
  }
  r.met = 1;
  P.setHome(player);
  player.sendMessage(`${ICON.globe} §6أهلا بيك بعالم الدول!§r §7استخدم §fالجواز§7 أو اكتب §f/menu§7. المتجر §f/shop§7 والمزاد §f/ah§7. تريد تجمع موارد أول؟ زر الانتقال العشوائي بنص اللوبي.`);
  system.runTimeout(() => {
    if (player.isValid && !rec(player).nat) pickNation(player).catch((e) => console.warn(`[nations] pick: ${e}`));
  }, 60);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!ready) return; // main loop below welcomes them once data is loaded
  forgetBoard(player.id); // a new life or world has a fresh screen
  if (initialSpawn) greeted.add(player.id);
  if (initialSpawn) welcome(player);
  else passport(player);
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  forget(playerId);
  forgetTrip(playerId);
  forgetShip(playerId);
  forgetPack(playerId);
  forgetHud(playerId);
  forgetBoard(playerId);
  forgetAuto(playerId);
  forgetAuction(playerId);
  forgetAsks(playerId);
  forgetForms(playerId);
  forgetEnder(playerId);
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

const STEPS = /** @type {[string, (p: any) => void][]} */ ([["end", guardEnd], ["mode", towerMode], ["hud", hud], ["board", board], ["tag", P.tag], ["wings", noWings], ["arena", (p) => holdFighters(p, inCombat(p.id) > 0)], ["pack", packLook], ["glow", borderGlow], ["plots", plotGlow]]);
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
    notice(player, "§cنهاية العالم §8| §7ماكو شي بعد هاي النقطة", 2.5);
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
  applySettings();
  safely("arena", loadTemp);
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
  }, 1);
  system.runInterval(() => safely("war", P.warTick), 20);
  safely("ranking", dropOldRanking);
  safely("count", count);
  system.runInterval(() => safely("count", count), 60);
  let minutes = 0;
  system.runInterval(() => {
    if (++minutes < PAY_EVERY_MIN) return;
    minutes = 0;
    safely("pay", P.payDay);
  }, 1200);
  buildSites((id, n) => {
    const name = siteName(id);
    world.sendMessage(`§8[${ICON.globe}§8] §7اكتمل بناء §f${name} §8(${n}/${SITES.length})`);
    console.info(`[nations] built ${id} (${n}/${SITES.length})`);
    for (const p of world.getAllPlayers()) {
      if (id === "hub" && waiting.delete(p.id)) welcome(p);
      else if (rec(p).nat === id) P.setHome(p);
    }
  }).then(() => console.info("[nations] world ready")).then(syncSeal).then(() => NATIONS.every((n) => siteReady(n.id)) || console.warn("[nations] some sites are unfinished; use /nadmin to rebuild"));
});

system.beforeEvents.shutdown.subscribe(() => safely("save", flushAll));
