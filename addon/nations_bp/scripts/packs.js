// Zyther's backpacks: one holds as much as a chest, the other as two. Worn on the back
// (the chestplate's place), opened by sneaking, or put on the ground like a chest.
//
// An item cannot carry that much by itself, so each backpack has a number, and what is
// in it lies with the world as a structure of that name (two barrels, as in bag.js).
// Whoever has the item has the contents: thrown, stored, or dropped at death. Only the
// one on the ground carries its things itself, and gives them back when it is taken up.
//
// Nobody can open a container by script, so sneaking brings the backpack in front of the
// eyes for as long as it lasts (a "view"): a tap on it opens it. Its things come out with
// that tap and are saved when it closes, when its owner dies, leaves, or stands up.
// Only somebody who sneaks with a backpack on has a timer.
import { world, system, ItemStack, BlockTypes, StructureSaveMode, InputButton } from "@minecraft/server";
import { ready } from "./store.js";
import { isOff, closed } from "./settings.js";
import { no, say } from "./notice.js";
import { invOf, giveStack } from "./items.js";
import { denyBuild, inCombat } from "./protect.js";
import { inFight } from "./duel.js";
import { isAboard } from "./ships.js";

const SLOTS = { "nations:pack_small": 27, "nations:pack_large": 54 };
export const isPack = (id) => id in SLOTS;
const ID = "nations:id", VIEW = "nations:view", FULL = "nations:full", OPEN = "nations:open";
const nameOf = (id) => `nations:pack_${id}`;
const HOW = ["§7البسها: اضغط بيها وهي بإيدك", "§7افتحها: شفت وانت لابسها واضغط عليها", "§7حطها بالأرض: شفت واضغط على الأرض"];

const wornBy = (player) => player.getComponent("minecraft:equippable");
const chest = (player) => wornBy(player)?.getEquipment("Chest");
const boxOf = (e) => e.getComponent("minecraft:inventory").container;
/** The same backpack with a number of its own; a new one gets it now. */
function known(item) {
  if (item.getDynamicProperty(ID)) return item;
  item.setDynamicProperty(ID, `${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`);
  item.setLore(HOW);
  return item;
}

/* ---------- what is in it ---------- */

/** Two empty blocks one above the other somewhere in this column, used within one tick. */
function shelf(dim, l) {
  const x = Math.floor(l.x), z = Math.floor(l.z), { min, max } = dim.heightRange;
  if (!dim.isChunkLoaded({ x, y: 0, z })) return undefined;
  for (let y = max - 3; y > min; y -= 2) {
    const two = [0, 1].map((d) => dim.getBlock({ x, y: y + d, z }));
    if (two.every((b) => b?.typeId === "minecraft:air")) return two;
  }
  return undefined;
}
const inside = (b) => b.getComponent("minecraft:inventory").container;
function away(two) {
  for (const b of two) {
    try {
      inside(b)?.clearAll();
    } catch {} // no barrel there yet
    b.setType("minecraft:air");
  }
}
/** From the entity to the world's memory. False: not possible here just now, the entity still has everything. */
function store(e, id) {
  const from = boxOf(e);
  if (from.emptySlotsCount === from.size) {
    if (world.structureManager.get(nameOf(id))) world.structureManager.delete(nameOf(id));
    return true;
  }
  const two = shelf(e.dimension, e.location);
  if (!two) return false;
  try {
    for (const b of two) b.setType("minecraft:barrel");
    const to = two.map(inside);
    for (let i = 0; i < from.size; i++) {
      const it = from.getItem(i);
      if (it) to[i < 27 ? 0 : 1].setItem(i % 27, it);
    }
    world.structureManager.delete(nameOf(id));
    world.structureManager.createFromWorld(nameOf(id), e.dimension, two[0].location, two[1].location, { includeBlocks: true, includeEntities: false, saveMode: StructureSaveMode.World });
    return true;
  } catch (err) {
    console.warn(`[nations] backpack ${id} not saved: ${err}`);
    return false;
  } finally {
    away(two);
  }
}
/** And back. False: it could not be read here, nothing has changed. */
function fetch(e, id) {
  if (!world.structureManager.get(nameOf(id))) return true;
  const two = shelf(e.dimension, e.location);
  if (!two) return false;
  try {
    world.structureManager.place(nameOf(id), e.dimension, two[0].location, { includeEntities: false });
    const from = two.map(inside), to = boxOf(e);
    for (let i = 0; i < to.size; i++) {
      const it = from[i < 27 ? 0 : 1].getItem(i % 27);
      if (it) to.setItem(i, it);
    }
    return true;
  } catch (err) {
    console.warn(`[nations] backpack ${id} not opened: ${err}`);
    return false;
  } finally {
    away(two);
  }
}
/** A backpack does not go into a backpack: it would never end. */
function sift(e, player) {
  const box = boxOf(e);
  let out = 0;
  for (let i = 0; i < box.size; i++) {
    const it = box.getItem(i);
    if (!it || !isPack(it.typeId)) continue;
    box.setItem(i, undefined);
    if (player?.isValid) giveStack(player, it);
    else e.dimension.spawnItem(it, e.location);
    out++;
  }
  if (out && player?.isValid) no(player, "ما تكدر تحط حقيبة جوا حقيبة.");
}

/* ---------- opened from the back ---------- */

/** player id -> the backpack in front of them @type {Map<string, {e: any, id: string, open: boolean, full: boolean, till: number}>} */
const views = new Map();
export const viewing = () => views.size;
/** Things one uses while sneaking: with them in hand nothing gets in the way. */
const WORK = /_(pickaxe|axe|shovel|hoe|bucket|spear)$|bow$|trident|fishing_rod|shears|flint_and_steel|snowball|(^|:)egg$|ender_pearl|potion|mace|wind_charge|brush|spyglass|shield|cannonball/;
const works = (item) => !!item && item.typeId !== "nations:passport" && (isPack(item.typeId) || WORK.test(item.typeId) || !!BlockTypes.get(item.typeId) || !!item.getComponent("minecraft:food"));
/** Told once in a session. @type {Set<string>} */
const told = new Set();
function once(player, key, msg) {
  if (told.has(player.id + key)) return;
  told.add(player.id + key);
  say(player, msg);
}

/** Where it floats: on the crosshair, but not inside a wall. */
function spot(player) {
  const eye = player.getHeadLocation(), v = player.getViewDirection(), b = player.dimension.getBlockFromRay(eye, v, { maxDistance: 2.4, includePassableBlocks: false });
  const wall = b ? Math.hypot(b.block.x + b.faceLocation.x - eye.x, b.block.y + b.faceLocation.y - eye.y, b.block.z + b.faceLocation.z - eye.z) : 9;
  const d = Math.max(0.9, Math.min(1.9, wall - 0.5));
  return { x: eye.x + v.x * d, y: eye.y + v.y * d - 0.5, z: eye.z + v.z * d };
}
/** Brings the worn backpack in front of its owner; asked: by command, a few seconds without sneaking. */
export function peek(player, asked = false) {
  if (views.has(player.id) || !ready || isOff("packs") || player.getGameMode() === "Spectator" || inFight(player.id) || isAboard(player.id)) return;
  let item = chest(player);
  if (!item || !isPack(item.typeId)) return;
  if (!asked && works(invOf(player).getItem(player.selectedSlotIndex))) return once(player, "hand", "§7حتى تفتح الحقيبة: خلي إيدك فارغة وسوي شفت");
  if (inCombat(player.id) > 0) return asked ? no(player, "ما تنفتح الحقيبة بنص القتال.") : once(player, "war", "§7الحقيبة ما تنفتح بنص القتال");
  if (!item.getDynamicProperty(ID)) wornBy(player).setEquipment("Chest", (item = known(item)));
  const id = String(item.getDynamicProperty(ID));
  if ([...views.values()].some((v) => v.id === id)) return;
  world.setDynamicProperty(`pk:${id}`, undefined); // whatever a stop left behind is older than this
  const e = player.dimension.spawnEntity(/** @type {any} */ (item.typeId), spot(player));
  e.triggerEvent("nations:hold");
  e.setDynamicProperty(VIEW, id);
  e.setRotation({ x: 0, y: player.getRotation().y });
  const s = { e, id, open: false, full: false, till: asked ? system.currentTick + 120 : 0 };
  views.set(player.id, s);
  once(player, "tap", "§eاضغط على الحقيبة حتى تنفتح");
  let seen = "";
  const turn = () => {
    if (views.get(player.id) !== s) return;
    if (!player.isValid || !e.isValid) return end(player.id, s);
    if (s.open) {
      // whoever is carried off while looking into it does not leave it standing there
      if (!near(player, e)) {
        sift(e, player);
        return end(player.id, s);
      }
    } else {
      if ((!player.isSneaking && system.currentTick > s.till) || player.dimension.id !== e.dimension.id || inCombat(player.id) > 0) return end(player.id, s);
      const at = spot(player), now = `${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}`;
      if (now !== seen) e.teleport(at, { rotation: { x: 0, y: player.getRotation().y } });
      seen = now;
    }
    system.runTimeout(turn, 2);
  };
  system.runTimeout(turn, 1);
}
/** Its things come out, once, with the first tap. */
function unpack(s) {
  if (s.full || !s.e.isValid) return;
  if (!fetch(s.e, s.id)) return;
  s.full = true;
  s.e.setDynamicProperty(FULL, 1);
  world.setDynamicProperty(`pk:${s.id}`, 1);
}
/** Saved and gone. Where it cannot be saved it stays, and is asked again. */
function end(owner, s) {
  if (s.e.isValid) {
    if (s.full && !store(s.e, s.id)) return void system.runTimeout(() => end(owner, s), 20);
    if (s.full) world.setDynamicProperty(`pk:${s.id}`, undefined);
    s.e.remove();
  }
  if (views.get(owner) === s) views.delete(owner);
}
const near = (player, e) => player.dimension.id === e.dimension.id && Math.hypot(player.location.x - e.location.x, player.location.y - e.location.y, player.location.z - e.location.z) < 8;
const viewOf = (e) => [...views].find(([, s]) => s.e.id === e.id);
/** Once a second (main.js), for devices that do not tell of their sneak button. */
export const packLook = (player) => void (player.isSneaking && peek(player));

/** /backpack */
export function openPack(player) {
  if (closed(player, "packs")) return;
  if (views.has(player.id)) return;
  if (isPack(chest(player)?.typeId)) return peek(player, true);
  no(player, "ما لابس حقيبة. تلگاها بالمتجر §f/shop§7، والبسها بضغطة وهي بإيدك.");
}

/* ---------- on the back, on the ground ---------- */

const lastPut = new Map();
function wear(player) {
  if (player.isSneaking) {
    // sneaking means the ground; a click on a block comes with this one, before or after
    system.runTimeout(() => player.isValid && system.currentTick - (lastPut.get(player.id) ?? -99) > 10 && no(player, "حتى تلبسها گوم من الشفت، وحتى تحطها اضغط على الأرض."), 4);
    return;
  }
  if (system.currentTick - (lastPut.get(player.id) ?? -9) < 5 || closed(player, "packs") || inFight(player.id)) return;
  lastPut.set(player.id, system.currentTick);
  const inv = invOf(player), i = player.selectedSlotIndex, item = inv.getItem(i), body = wornBy(player), old = body.getEquipment("Chest");
  if (!item || !isPack(item.typeId)) return;
  if (views.has(player.id)) return no(player, "سد حقيبتك أول.");
  if (old?.getComponent("minecraft:enchantable")?.getEnchantments().some((q) => /binding/.test(q.type.id))) return no(player, "اللي لابسه ما ينشال.");
  body.setEquipment("Chest", known(item));
  inv.setItem(i, old);
  player.playSound("armor.equip_leather");
  say(player, "§aلبست الحقيبة. §7شفت واضغط عليها حتى تنفتح");
}
/** Stands it on that side of the block. */
function put(player, block, side) {
  if (closed(player, "packs") || inFight(player.id)) return;
  lastPut.set(player.id, system.currentTick);
  const inv = invOf(player), i = player.selectedSlotIndex, item = inv.getItem(i), at = { x: block.x + side[0], y: block.y + side[1], z: block.z + side[2] }, dim = player.dimension;
  if (!item || !isPack(item.typeId)) return;
  const why = denyBuild(player, at.x, at.z);
  if (why) return no(player, why.replace(/^§c/, ""));
  const here = dim.getBlock(at), spotAt = { x: at.x + 0.5, y: at.y, z: at.z + 0.5 };
  if (!here || !(here.isAir || here.isLiquid) || dim.getEntities({ location: { ...spotAt, y: at.y + 0.4 }, maxDistance: 0.8, families: ["nations_pack"] }).length) return no(player, "ماكو مكان للحقيبة هنا.");
  const id = String(known(item).getDynamicProperty(ID)), e = dim.spawnEntity(/** @type {any} */ (item.typeId), spotAt);
  e.triggerEvent("nations:put");
  e.setDynamicProperty(ID, id);
  // its front to whoever put it down
  e.setRotation({ x: 0, y: Math.round(player.getRotation().y / 45) * 45 });
  if (!fetch(e, id)) {
    e.remove();
    return no(player, "ما تنحط هنا، جرب مكان ثاني.");
  }
  if (world.structureManager.get(nameOf(id))) world.structureManager.delete(nameOf(id)); // the one on the ground has them now
  inv.setItem(i, undefined);
  dim.playSound("armor.equip_leather", spotAt);
  once(player, "put", "§7اضغط عليها تنفتح. تشيلها: اضربها، أو شفت واضغط عليها");
}
/** Who looks into the ones on the ground. @type {Map<string, Map<string, any>>} */
const lookers = new Map();
/** Whoever left without closing it does not count. */
function busy(e) {
  const m = lookers.get(e.id);
  for (const [id, p] of m ?? []) if (!p.isValid || !near(p, e)) m.delete(id);
  if (!m?.size) lookers.delete(e.id);
  return !!m?.size;
}
/** Taken up again, with everything in it. */
function take(player, e) {
  if (!player.isValid || !e.isValid || e.getDynamicProperty(VIEW)) return;
  if (busy(e)) return no(player, "الحقيبة مفتوحة هسه.");
  sift(e, player);
  const item = new ItemStack(e.typeId), id = String(e.getDynamicProperty(ID) ?? "");
  if (id) item.setDynamicProperty(ID, id);
  known(item);
  item.setLore(HOW);
  if (!store(e, String(item.getDynamicProperty(ID)))) return no(player, "ما تنشال هسه، جرب مرة ثانية.");
  e.remove();
  giveStack(player, item);
  player.playSound("random.pop");
}

/* ---------- clicks and blows, asked by protect.js ---------- */

const SIDE = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
/** A block was clicked with a backpack in hand: sneaking puts it down. */
export function packPut(ev) {
  const { player, block, itemStack, blockFace } = ev;
  if (!itemStack || !isPack(itemStack.typeId) || !player.isSneaking) return false;
  ev.cancel = true;
  if (ev.isFirstEvent) system.run(() => player.isValid && put(player, block, SIDE[blockFace] ?? SIDE.Up));
  return true;
}
/** A backpack was clicked. True: settled here. */
export function packClick(ev) {
  const { player, target } = ev;
  if (!isPack(target.typeId)) return false;
  if (target.getDynamicProperty(VIEW)) {
    const s = views.get(player.id);
    if (s?.e.id !== target.id) ev.cancel = true;
    else system.run(() => unpack(s));
    return true;
  }
  const why = isOff("packs") ? "§cالحقائب طافية من الإدارة." : denyBuild(player, Math.floor(target.location.x), Math.floor(target.location.z));
  if (why || player.isSneaking) {
    ev.cancel = true;
    system.run(() => player.isValid && (why ? no(player, why.replace(/^§c/, "")) : take(player, target)));
  }
  return true;
}
/** Nothing hurts a backpack; a blow of somebody who may build there takes it up. */
export function packHurt(ev) {
  const e = ev.hurtEntity, by = ev.damageSource.damagingEntity;
  if (!isPack(e.typeId)) return false;
  ev.cancel = true;
  if (by?.typeId !== "minecraft:player" || ev.damageSource.cause !== "entityAttack" || e.getDynamicProperty(VIEW)) return true;
  const why = denyBuild(by, Math.floor(e.location.x), Math.floor(e.location.z));
  system.run(() => by.isValid && (why ? no(by, why.replace(/^§c/, "")) : take(by, e)));
  return true;
}

export function forgetPack(id) {
  const s = views.get(id);
  if (s) end(id, s);
  lastPut.delete(id);
  for (const k of ["hand", "war", "tap", "put"]) told.delete(id + k);
}
export function installPacks() {
  const only = { entityFilter: { families: ["nations_pack"] } };
  world.beforeEvents.itemUse.subscribe((ev) => {
    if (!isPack(ev.itemStack?.typeId)) return;
    ev.cancel = true;
    const player = ev.source;
    system.run(() => player.isValid && wear(player));
  });
  world.afterEvents.playerButtonInput.subscribe(({ player }) => void system.runTimeout(() => player.isValid && player.isSneaking && peek(player), 1), { buttons: [InputButton.Sneak] });
  world.afterEvents.entityContainerOpened.subscribe(({ entity: e, openSource }) => {
    if (!e.isValid) return;
    const who = /** @type {any} */ (openSource?.entity);
    e.setProperty(OPEN, 1);
    e.dimension.playSound("random.chestopen", e.location, { volume: 0.4, pitch: 1.3 });
    const v = viewOf(e);
    if (!v) {
      if (who) lookers.set(e.id, (lookers.get(e.id) ?? new Map()).set(who.id, who));
      return;
    }
    v[1].open = true;
    unpack(v[1]);
  }, only);
  world.afterEvents.entityContainerClosed.subscribe(({ entity: e, closeSource }) => {
    if (!e.isValid) return;
    const v = viewOf(e), who = /** @type {any} */ (closeSource?.entity);
    sift(e, who);
    if (who) lookers.get(e.id)?.delete(who.id);
    if (!v && busy(e)) return;
    e.setProperty(OPEN, 0);
    e.dimension.playSound("random.chestclosed", e.location, { volume: 0.4, pitch: 1.3 });
    if (!v) return;
    const [owner, s] = v;
    s.open = false;
    if (s.full) store(e, s.id); // what is in it is safe from now on, whatever comes
    if (!who?.isValid || !who.isSneaking) end(owner, s);
  }, only);
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    const s = views.get(deadEntity.id);
    if (s) end(deadEntity.id, s);
  }, { entityTypes: ["minecraft:player"] });
  // a view that was open when the server stopped
  world.afterEvents.entityLoad.subscribe(({ entity: e }) => {
    if (!isPack(e.typeId) || !e.getDynamicProperty(VIEW) || viewOf(e)) return;
    const id = String(e.getDynamicProperty(VIEW));
    // saved again only if nobody has opened that backpack since
    end("", { e, id, open: false, full: !!e.getDynamicProperty(FULL) && !!world.getDynamicProperty(`pk:${id}`), till: 0 });
  });
}
