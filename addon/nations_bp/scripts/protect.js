// Who may touch what. The before-events here run for every click, so they
// only do arithmetic and map lookups.
import { world, system } from "@minecraft/server";
import { COMBAT_SEC, SCORE_KILL, DANGER_RANGE, LOBBY_HALF } from "./config.js";
import { zoneAt, inWorld, nationAt, inCourt, inEvent, OVERWORLD } from "./geo.js";
import { players, claims, plots, savePlayer, ready } from "./store.js";
import { tell, forgetNotice } from "./notice.js";
import { friends, fighting, title, score } from "./politics.js";
import { lockedFor, ownerName } from "./plots.js";
import { trialHurt, trialChest, isTrialMob, forgetTrial } from "./trial.js";
import { duelHurt, duelUse, duelBreak, duelPlaced, inFight } from "./duel.js";
import { strike, struck, isSweep } from "./strike.js";
import { shipHurt, shipClick, shipItem, siege, shotBy } from "./ships.js";
import { packPut, packClick, packHurt } from "./packs.js";
import { softSave, arenaAt, hardKill, forgetArena, noWingsUse } from "./arena.js";
import { shellAt, buildsInArena, arenaPlaced, arenaWet } from "./arenacare.js";

export const BYPASS = "nations_bypass";
export const MENU_ITEM = "nations:passport";

/** Things anyone may use in public places. */
const PUBLIC = /door|button|pressure_plate|gate|lever|crafting_table|ender_chest|cartography|loom|smithing|stonecutter|lectern|bell$|(^|:)bed$/;

/** Clicking these opens them instead of placing something. */
const HOLDS = /chest|barrel|furnace|smoker|shulker_box|hopper|dropper|dispenser|anvil|enchanting_table|brewing_stand|crafter|beacon|grindstone/;

export const ownerAt = (zone) => (zone.kind === "sector" ? claims[zone.sector] : zone.nation?.id);

/** "" = allowed, otherwise why not. */
export function denyBuild(player, x, z) {
  // the arenas, walls and all: closed to admins too, until they switch it on for themselves
  if (shellAt(x, z, player.dimension.id)) return buildsInArena(player.id) ? "" : player.hasTag(BYPASS) ? "§cالحلبة مقفولة حتى للأدمن. فعلها إلك من /opr ← الحلبتين." : "§cالحلبة محمية، ما تكدر تبني أو تكسر بيها.";
  if (player.hasTag(BYPASS)) return "";
  const zone = zoneAt(x, z, player.dimension.id), nat = players.get(player.id)?.nat;
  if (zone.kind === "void") return "§cهنا نهاية العالم.";
  if (zone.kind === "hub" || zone.kind === "arena") return `§c${zone.key === "event" ? "ساحة الفعاليات محمية" : "اللوبي محمي"}، ما تكدر تبني أو تكسر بيه.`;
  if (zone.kind === "capital") return "§cسبون الدولة محمي (15×15)، ابن حوله.";
  if (zone.kind === "fence") return "§cسياج الحدود محمي.";
  const owner = ownerAt(zone);
  if (!owner) return "";
  if (owner === nat) {
    const lock = zone.kind === "nation" && lockedFor(player.id, nat, x, z);
    return lock ? `§cهاي المنطقة محمية باسم §f${ownerName(lock)}§c.` : "";
  }
  return `§cهاي أرض ${title(owner)}§c، ما تكدر تعدل بيها.`;
}

function denyUse(player, block, holding) {
  if (player.hasTag(BYPASS) && !shellAt(block.x, block.z, player.dimension.id)) return "";
  const zone = zoneAt(block.x, block.z, player.dimension.id);
  const nat = players.get(player.id)?.nat, owner = ownerAt(zone);
  if (PUBLIC.test(block.typeId) && !(player.isSneaking && holding)) {
    if (zone.kind === "hub" || zone.kind === "arena" || zone.kind === "capital" || !owner || friends(nat, owner)) return "";
  }
  return denyBuild(player, block.x, block.z);
}

/** Things that spread, flow or push into the land next door. */
const DANGER = /lava|water_bucket|cod_bucket|salmon_bucket|pufferfish_bucket|tropical_fish_bucket|axolotl_bucket|tadpole_bucket|powder_snow_bucket|flint_and_steel|fire_charge|piston|dispenser/;
const WET_ITEM = /_bucket$|flint_and_steel|fire_charge/;
/** Too close to protected land for one of those? */
export function tooClose(player, x, z) {
  if (player.dimension.id !== OVERWORLD || player.hasTag(BYPASS) || (buildsInArena(player.id) && shellAt(x, z))) return false;
  const R = DANGER_RANGE, nat = players.get(player.id)?.nat, far = Math.max(Math.abs(x), Math.abs(z));
  if (far <= LOBBY_HALF + R || inCourt(x, z, R) || inEvent(x, z, R)) return true;
  for (const dx of [-R, 0, R]) for (const dz of [-R, 0, R]) {
    const n = nationAt(x + dx, z + dz);
    if (n && n.id !== nat) return true;
  }
  return !!nat && plots[nat].some((p) => p.on && p.o !== player.id && !p.ok.includes(player.id) && x >= p.a - R && x <= p.c + R && z >= p.b - R && z <= p.d + R);
}

const lastWarn = new Map();
function warn(player, msg) {
  if (isSweep()) return; // the blade only brushed something
  const now = Date.now();
  if (now - (lastWarn.get(player.id) ?? 0) < 900) return;
  lastWarn.set(player.id, now);
  system.run(() => player.isValid && tell(player, msg));
}

const combat = new Map();
export const inCombat = (id) => Math.max(0, Math.ceil(((combat.get(id) ?? 0) - Date.now()) / 1000));
/** Counts as fighting for a few seconds more: no way out by command. */
export const engage = (id, sec = 3) => combat.set(id, Math.max(combat.get(id) ?? 0, Date.now() + sec * 1000));
/** Both are in a fight now. */
const fight = (a, b) => {
  const until = Date.now() + COMBAT_SEC * 1000;
  combat.set(a.id, until);
  combat.set(b.id, until);
};
export function forget(id) {
  lastWarn.delete(id);
  combat.delete(id);
  forgetNotice(id);
  forgetArena(id);
  forgetTrial(id);
}

/** May a hurt b here? A ship counts as its owner's nation (nb). */
export function pvpAllowed(a, b, nb = players.get(b.id)?.nat) {
  const ring = arenaAt(a);
  if (ring || arenaAt(b)) return ring === arenaAt(b); // everybody against everybody
  const na = players.get(a.id)?.nat;
  const la = a.location, lb = b.location;
  const za = zoneAt(Math.floor(la.x), Math.floor(la.z), a.dimension.id), zb = zoneAt(Math.floor(lb.x), Math.floor(lb.z), b.dimension.id);
  if (["hub", "arena"].includes(za.kind) || ["hub", "arena"].includes(zb.kind)) return false;
  if (na && friends(na, nb)) return false;
  if (fighting(na, nb)) return true;
  // outside a war you can fight anywhere but in the lobby and on a nation's land
  return !ownerAt(za) && !ownerAt(zb);
}

const STEP = { Up: [0, 0], Down: [0, 0], North: [0, -1], South: [0, 1], West: [-1, 0], East: [1, 0] };

export function installProtection(openMenu) {
  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    if (duelBreak(ev)) return;
    const why = ready ? denyBuild(ev.player, ev.block.x, ev.block.z) : "§7لحظة، العالم يتحمل...";
    if (!why) return;
    ev.cancel = true;
    warn(ev.player, why);
  });

  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    const { player, block, itemStack } = ev;
    if (itemStack?.typeId === MENU_ITEM) {
      ev.cancel = true;
      if (ev.isFirstEvent) system.run(() => openMenu(player));
      return;
    }
    if (!ready) {
      ev.cancel = true;
      return;
    }
    if (itemStack && (/^nations:ship_(small|medium|large)$/.test(itemStack.typeId))) {
      ev.cancel = true;
      if (ev.isFirstEvent) system.run(() => player.isValid && shipItem(player, itemStack.typeId));
      return;
    }
    if (trialChest(ev) || duelUse(ev) || packPut(ev)) return;
    let why = denyUse(player, block, !!itemStack);
    if (!why && itemStack) {
      // the block would be placed on the clicked side: check that column too
      const [dx, dz] = STEP[ev.blockFace] ?? [0, 0];
      if (dx || dz) {
        const opens = PUBLIC.test(block.typeId) || (HOLDS.test(block.typeId) && !player.isSneaking);
        if (!opens) why = denyBuild(player, block.x + dx, block.z + dz);
      }
    }
    if (!why && itemStack && DANGER.test(itemStack.typeId) && tooClose(player, block.x, block.z)) why = `§cممنوع هذا الشي على بعد ${DANGER_RANGE} بلوكات من أرض محمية.`;
    if (!why) {
      if (itemStack && WET_ITEM.test(itemStack.typeId) && shellAt(block.x, block.z, player.dimension.id)) {
        const [dx, dz] = STEP[ev.blockFace] ?? [0, 0], y = block.y + (ev.blockFace === "Up" ? 1 : ev.blockFace === "Down" ? -1 : 0), { x, z } = block, dim = player.dimension.id;
        system.run(() => arenaWet(x + dx, y, z + dz, dim));
      }
      return;
    }
    ev.cancel = true;
    if (ev.isFirstEvent) warn(player, why);
  });
  world.beforeEvents.itemUse.subscribe(noWingsUse);

  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    if (inFight(ev.player.id) || (ready && packClick(ev)) || shipClick(ev)) return;
    const { x, z } = ev.target.location;
    const why = ready ? denyBuild(ev.player, Math.floor(x), Math.floor(z)) : "";
    if (!why || ev.target.typeId === "minecraft:player") return;
    ev.cancel = true;
    warn(ev.player, why);
  });

  // safety net for placements that skip the interact event
  world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
    if (duelPlaced(player, block)) return;
    const why = denyBuild(player, block.x, block.z);
    if (!why) return arenaPlaced(block.x, block.y, block.z, block.typeId, block.dimension.id);
    block.setType("minecraft:air");
    warn(player, why);
  });

  world.beforeEvents.explosion.subscribe((ev) => {
    const dim = ev.dimension.id;
    const all = ev.getImpactedBlocks();
    const open = all.filter((b) => {
      if (!inWorld(b.x, b.z, dim)) return false;
      const zone = zoneAt(b.x, b.z, dim);
      return zone.kind === "wild" || zone.kind === "open" || siege(zone) || (zone.kind === "sector" && !claims[zone.sector]);
    });
    if (open.length !== all.length) ev.setImpactedBlocks(open);
  });

  world.beforeEvents.entityHurt.subscribe((ev) => {
    const a = ev.damageSource.damagingEntity, b = ev.hurtEntity;
    if (!ready) return;
    strike(ev);
    judge(ev, a, b);
    struck(ev);
  });
  /** @param {any} ev @param {any} a @param {any} b */
  function judge(ev, a, b) {
    if (packHurt(ev) || shipHurt(ev, fight) || trialHurt(ev) || duelHurt(ev)) return;
    if (a?.typeId !== "minecraft:player" || a.id === b.id) {
      if (softSave(ev)) ev.cancel = true; // falls and fire count too
      return;
    }
    if (b.typeId === "minecraft:player") {
      if (!pvpAllowed(a, b)) {
        ev.cancel = true;
        warn(/** @type {any} */ (a), "§cالقتال ممنوع هنا، هاي منطقة محمية.");
        return;
      }
      fight(a, b);
      if (softSave(ev)) {
        ev.cancel = true;
        combat.delete(a.id);
        combat.delete(b.id);
      }
      return;
    }
    // livestock, villagers and decorations belong to the land owner
    if (b.matches({ families: ["monster"] })) return;
    const why = denyBuild(/** @type {any} */ (a), Math.floor(b.location.x), Math.floor(b.location.z));
    if (why) {
      ev.cancel = true;
      warn(/** @type {any} */ (a), why);
    }
  }

  // no monsters in the cities
  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (!entity.isValid || entity.typeId === "minecraft:player" || entity.typeId === "minecraft:item") return;
    const { x, z } = entity.location, kind = zoneAt(Math.floor(x), Math.floor(z), entity.dimension.id).kind;
    if ((kind === "hub" || kind === "arena" || kind === "capital") && entity.matches({ families: ["monster"] }) && !isTrialMob(entity)) entity.remove();
  });

  world.afterEvents.entityDie.subscribe(
    ({ deadEntity, damageSource }) => {
      const dead = players.get(deadEntity.id);
      if (!dead) return;
      dead.deaths++;
      combat.delete(deadEntity.id);
      savePlayer(deadEntity.id);
      const by = damageSource.damagingEntity ?? shotBy(deadEntity.id), killer = by && by.id !== deadEntity.id ? players.get(by.id) : undefined;
      if (!killer) return;
      killer.kills++;
      savePlayer(by.id);
      if (arenaAt(deadEntity)) return hardKill(dead.name, killer.name);
      if (fighting(killer.nat, dead.nat)) score(killer.nat, SCORE_KILL, `${killer.name} قتل ${dead.name}`);
    },
    { entityTypes: ["minecraft:player"] },
  );
}
