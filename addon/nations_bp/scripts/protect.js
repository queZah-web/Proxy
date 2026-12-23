// Who may touch what. The before-events here run for every click, so they
// only do arithmetic and map lookups.
import { world, system } from "@minecraft/server";
import { COMBAT_SEC, SCORE_KILL } from "./config.js";
import { zoneAt, inWorld } from "./geo.js";
import { players, claims, savePlayer, ready, notice, forgetNotice } from "./store.js";
import { friends, fighting, title, score } from "./politics.js";
import { softSave, arenaAt, hardKill, forgetArena } from "./arena.js";

export const BYPASS = "nations_bypass";
export const MENU_ITEM = "nations:passport";

/** Things anyone may use in public places. */
const PUBLIC = /door|button|pressure_plate|gate|lever|crafting_table|ender_chest|cartography|loom|smithing|stonecutter|lectern|bell$|(^|:)bed$/;

export const ownerAt = (zone) => (zone.kind === "sector" ? claims[zone.sector] : zone.nation?.id);

/** "" = allowed, otherwise why not. */
export function denyBuild(player, x, z) {
  if (player.hasTag(BYPASS)) return "";
  const zone = zoneAt(x, z, player.dimension.id), nat = players.get(player.id)?.nat;
  if (zone.kind === "void") return "§cهنا نهاية العالم.";
  if (zone.kind === "hub" || zone.kind === "arena") return "§cاللوبي والمنطقة المحايدة محمية.";
  if (zone.kind === "capital") return "§cسبون الدولة محمي (15×15)، ابنِ حوله.";
  if (zone.kind === "fence") return "§cسياج الحدود محمي.";
  const owner = ownerAt(zone);
  if (!owner || owner === nat) return "";
  return `§cهاي أرض ${title(owner)}§c، ما تكدر تعدّل بيها.`;
}

function denyUse(player, block, holding) {
  if (player.hasTag(BYPASS)) return "";
  const zone = zoneAt(block.x, block.z, player.dimension.id);
  const nat = players.get(player.id)?.nat, owner = ownerAt(zone);
  if (PUBLIC.test(block.typeId) && !(player.isSneaking && holding)) {
    if (zone.kind === "hub" || zone.kind === "arena" || zone.kind === "capital" || !owner || friends(nat, owner)) return "";
  }
  return denyBuild(player, block.x, block.z);
}

const lastWarn = new Map();
function warn(player, msg) {
  const now = Date.now();
  if (now - (lastWarn.get(player.id) ?? 0) < 900) return;
  lastWarn.set(player.id, now);
  system.run(() => player.isValid && notice(player, msg));
}

const combat = new Map();
export const inCombat = (id) => Math.max(0, Math.ceil(((combat.get(id) ?? 0) - Date.now()) / 1000));
export function forget(id) {
  lastWarn.delete(id);
  combat.delete(id);
  forgetNotice(id);
  forgetArena(id);
}

/** May a hurt b here? */
export function pvpAllowed(a, b) {
  const ring = arenaAt(a);
  if (ring || arenaAt(b)) return ring === arenaAt(b); // everybody against everybody
  const na = players.get(a.id)?.nat, nb = players.get(b.id)?.nat;
  const la = a.location, lb = b.location;
  const za = zoneAt(Math.floor(la.x), Math.floor(la.z), a.dimension.id), zb = zoneAt(Math.floor(lb.x), Math.floor(lb.z), b.dimension.id);
  if (["hub", "arena"].includes(za.kind) || ["hub", "arena"].includes(zb.kind)) return false;
  if (na && friends(na, nb)) return false;
  if (fighting(na, nb)) return true;
  // outside a war you can only fight in unclaimed land
  return !ownerAt(za) && !ownerAt(zb);
}

const STEP = { Up: [0, 0], Down: [0, 0], North: [0, -1], South: [0, 1], West: [-1, 0], East: [1, 0] };

export function installProtection(openMenu) {
  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    const why = ready ? denyBuild(ev.player, ev.block.x, ev.block.z) : "§7لحظة، العالم يتحمّل...";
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
    let why = denyUse(player, block, !!itemStack);
    if (!why && itemStack) {
      // the block would be placed on the clicked side: check that column too
      const [dx, dz] = STEP[ev.blockFace] ?? [0, 0];
      if (dx || dz) {
        const to = zoneAt(block.x + dx, block.z + dz, player.dimension.id), from = zoneAt(block.x, block.z, player.dimension.id);
        if ((to.key !== from.key || to.kind !== from.kind) && !PUBLIC.test(block.typeId)) why = denyBuild(player, block.x + dx, block.z + dz);
      }
    }
    if (!why) return;
    ev.cancel = true;
    if (ev.isFirstEvent) warn(player, why);
  });

  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const { x, z } = ev.target.location;
    const why = ready ? denyBuild(ev.player, Math.floor(x), Math.floor(z)) : "";
    if (!why || ev.target.typeId === "minecraft:player") return;
    ev.cancel = true;
    warn(ev.player, why);
  });

  // safety net for placements that skip the interact event
  world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
    const why = denyBuild(player, block.x, block.z);
    if (!why) return;
    block.setType("minecraft:air");
    warn(player, why);
  });

  world.beforeEvents.explosion.subscribe((ev) => {
    const dim = ev.dimension.id;
    const all = ev.getImpactedBlocks();
    const open = all.filter((b) => {
      if (!inWorld(b.x, b.z, dim)) return false;
      const zone = zoneAt(b.x, b.z, dim);
      return zone.kind === "wild" || (zone.kind === "sector" && !claims[zone.sector]);
    });
    if (open.length !== all.length) ev.setImpactedBlocks(open);
  });

  world.beforeEvents.entityHurt.subscribe((ev) => {
    const a = ev.damageSource.damagingEntity, b = ev.hurtEntity;
    if (!ready) return;
    if (a?.typeId !== "minecraft:player" || a.id === b.id) {
      if (softSave(ev)) ev.cancel = true; // falls and fire count too
      return;
    }
    if (b.typeId === "minecraft:player") {
      if (!pvpAllowed(a, b)) {
        ev.cancel = true;
        warn(/** @type {any} */ (a), "§cالقتال ممنوع هنا بدون حرب.");
        return;
      }
      const until = Date.now() + COMBAT_SEC * 1000;
      combat.set(a.id, until);
      combat.set(b.id, until);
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
  });

  // no monsters in the cities
  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (!entity.isValid || entity.typeId === "minecraft:player" || entity.typeId === "minecraft:item") return;
    const { x, z } = entity.location, kind = zoneAt(Math.floor(x), Math.floor(z), entity.dimension.id).kind;
    if ((kind === "hub" || kind === "arena" || kind === "capital") && entity.matches({ families: ["monster"] })) entity.remove();
  });

  world.afterEvents.entityDie.subscribe(
    ({ deadEntity, damageSource }) => {
      const dead = players.get(deadEntity.id);
      if (!dead) return;
      dead.deaths++;
      combat.delete(deadEntity.id);
      savePlayer(deadEntity.id);
      const by = damageSource.damagingEntity, killer = by && by.id !== deadEntity.id ? players.get(by.id) : undefined;
      if (!killer) return;
      killer.kills++;
      savePlayer(by.id);
      if (arenaAt(deadEntity)) return hardKill(dead.name, killer.name);
      if (fighting(killer.nat, dead.nat)) score(killer.nat, SCORE_KILL, `${killer.name} قتل ${dead.name}`);
    },
    { entityTypes: ["minecraft:player"] },
  );
}
