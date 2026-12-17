// The five shards: passive powers, active abilities, HUD, auras, and core beacons.
import { world, system, ItemStack, EntityComponentTypes, ItemComponentTypes, EntityDamageCause } from "@minecraft/server";
import { SHARDS, TAG, BLADE_ITEM, COMPASS_ITEM, shardByItem, shardByCore, shardByKey } from "./config.js";
import { settings, cores, removeCoreAt, saveCores } from "./state.js";
import { launchMeteor } from "./meteor.js";
import {
    rand,
    clamp,
    dist,
    particle,
    molang,
    sound,
    playerSound,
    shake,
    flash,
    msg,
    broadcast,
    actionbar,
    title,
    players,
    playersNear,
    inventory,
    mainhand,
    offhand,
    dimension,
    blockAt,
    valid,
    arrowTo,
    fmt,
} from "./util.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */
/** @typedef {import("./config.js").ShardDef} ShardDef */

/** Shards each player currently carries (anywhere in the inventory or offhand). */
/** @type {Map<string, Set<string>>} */
const carried = new Map();
/** @type {Map<string, number>} tick of the last Starfall ultimate */
const ultimateUsed = new Map();
const ULTIMATE_TICKS = 20 * 120;

/** @param {Player} p @returns {Set<string>} */
export function shardsOf(p) {
    return carried.get(p.id) ?? new Set();
}

/** @param {Player} p */
function scanInventory(p) {
    const found = new Set();
    const inv = inventory(p);
    if (inv) {
        for (let i = 0; i < inv.size; i++) {
            let item;
            try {
                item = inv.getItem(i);
            } catch {
                continue;
            }
            const s = shardByItem(item?.typeId);
            if (s) found.add(s.key);
        }
    }
    const off = shardByItem(offhand(p)?.typeId);
    if (off) found.add(off.key);
    return found;
}

/** @param {Player} p @param {string} id @param {number} amp */
function effect(p, id, amp, ticks = 260) {
    try {
        p.addEffect(id, ticks, { amplifier: amp, showParticles: false });
    } catch {
        /* ignore */
    }
}

/** Every second: refresh passive powers. */
export function passiveTick() {
    for (const p of players()) {
        if (!valid(p)) continue;
        const now = scanInventory(p);
        const before = carried.get(p.id) ?? new Set();
        carried.set(p.id, now);
        for (const shard of SHARDS) {
            const has = now.has(shard.key);
            if (has) {
                for (const e of shard.effects) effect(p, e.id, e.amplifier, shard.key === "void" && e.id === "night_vision" ? 420 : 260);
                if (shard.key === "verdant") feed(p);
                if (!before.has(shard.key)) awaken(p, shard);
            } else if (before.has(shard.key)) {
                for (const e of shard.effects) {
                    try {
                        p.removeEffect(e.id);
                    } catch {
                        /* ignore */
                    }
                }
            }
        }
        if (now.size === SHARDS.length && before.size < SHARDS.length) {
            title(p, "§6✦ §lCELESTIAL HARMONY §r§6✦", "§7All five shards resonate. §fSneak + use §7a shard to call §6Starfall", 70);
            playerSound(p, "random.totem", 0.6, 1.2);
        }
    }
}

/** @param {Player} p */
function feed(p) {
    for (const id of ["minecraft:player.hunger", "minecraft:player.saturation"]) {
        try {
            const attr = /** @type {any} */ (p.getComponent(id));
            if (attr && attr.currentValue < attr.effectiveMax) attr.setCurrentValue(attr.effectiveMax);
        } catch {
            /* ignore */
        }
    }
    for (const bad of ["poison", "wither", "hunger", "nausea"]) {
        try {
            if (p.getEffect(bad)) p.removeEffect(bad);
        } catch {
            /* ignore */
        }
    }
}

/** First time a shard joins the inventory. @param {Player} p @param {ShardDef} shard */
function awaken(p, shard) {
    const loc = p.location;
    particle(p.dimension, "sf:nova", { x: loc.x, y: loc.y + 0.3, z: loc.z }, molang({ color: shard.color, count: 36, speed: 6 }));
    playerSound(p, "random.orb", 0.8, 0.7);
    playerSound(p, "beacon.power", 0.6, 1.4);
    actionbar(p, `${shard.name} §7awakens: §f${shard.passive}`);
}

// ---------------------------------------------------------------------------
// Auras (every 3 ticks)
// ---------------------------------------------------------------------------
let auraTick = 0;
export function auraTickFn() {
    auraTick++;
    for (const p of players()) {
        if (!valid(p)) continue;
        const held = shardByItem(mainhand(p)?.typeId);
        const loc = p.location;
        if (held) {
            // A spiral of light winding up around the player.
            const vars = molang({ color: held.color, size: 1 });
            for (let i = 0; i < 2; i++) {
                const a = auraTick * 0.55 + i * Math.PI;
                const h = ((auraTick * 0.12 + i * 0.9) % 2) + 0.1;
                particle(p.dimension, "sf:aura", { x: loc.x + Math.cos(a) * 0.75, y: loc.y + h, z: loc.z + Math.sin(a) * 0.75 }, vars);
            }
            continue;
        }
        const set = carried.get(p.id);
        if (!set || set.size === 0 || auraTick % 3 !== 0) continue;
        const list = SHARDS.filter((s) => set.has(s.key));
        const s = list[Math.floor(auraTick / 3) % list.length];
        particle(p.dimension, "sf:aura", { x: loc.x + rand(-0.5, 0.5), y: loc.y + rand(0.2, 1.7), z: loc.z + rand(-0.5, 0.5) }, molang({ color: s.color, size: 0.6 }));
    }
}

// ---------------------------------------------------------------------------
// HUD (every 4 ticks)
// ---------------------------------------------------------------------------
export function hudTick() {
    for (const p of players()) {
        if (!valid(p)) continue;
        const item = mainhand(p);
        if (item?.typeId === COMPASS_ITEM) {
            actionbar(p, compassLine(p));
            continue;
        }
        if (!settings.hud) continue;
        const held = shardByItem(item?.typeId);
        if (!held) continue;
        let cd = 0;
        try {
            cd = p.getItemCooldown(held.cooldownCategory) / 20;
        } catch {
            /* ignore */
        }
        const slots = 10;
        const fill = cd > 0 ? Math.round((1 - cd / held.cooldown) * slots) : slots;
        const bar = `${held.code}${"■".repeat(clamp(fill, 0, slots))}§8${"■".repeat(clamp(slots - fill, 0, slots))}`;
        const state = cd > 0 ? `§7${cd.toFixed(1)}s` : "§aREADY";
        const set = shardsOf(p);
        const row = SHARDS.map((s) => (set.has(s.key) ? `${s.code}◆` : "§8◇")).join(" ");
        actionbar(p, `${held.name} §8| §f${held.ability} ${bar} ${state}\n${row}`);
    }
}

/** @param {Player} p */
function compassLine(p) {
    let best;
    let bestD = Infinity;
    for (const c of cores) {
        if (c.dim !== p.dimension.id) continue;
        const d = dist(p.location, c);
        if (d < bestD) {
            bestD = d;
            best = c;
        }
    }
    if (!best) return "§d✦ Star Compass §8| §7No cores sense in this dimension...";
    const s = shardByKey(best.key);
    const arrow = arrowTo(p, { x: best.x + 0.5, y: best.y, z: best.z + 0.5 });
    return `§d✦ ${s ? s.name : "Core"} §8| §f${arrow} §l${Math.round(bestD)}m§r §8(${fmt(best)})`;
}

// ---------------------------------------------------------------------------
// Abilities
// ---------------------------------------------------------------------------
/** @param {Player} p @param {ItemStack} item */
export function useShard(p, item) {
    const shard = shardByItem(item.typeId);
    if (!shard) return;

    if (p.isSneaking && shardsOf(p).size === SHARDS.length) {
        starfall(p);
        return;
    }
    let cd = 0;
    try {
        cd = p.getItemCooldown(shard.cooldownCategory);
    } catch {
        /* ignore */
    }
    if (cd > 0) return;
    let ok = false;
    try {
        ok = ABILITIES[shard.key](p, shard);
    } catch {
        ok = false;
    }
    if (!ok) return;
    try {
        item.getComponent(ItemComponentTypes.Cooldown)?.startCooldown(p);
    } catch {
        /* ignore */
    }
}

/** @param {Player} p @param {Entity} e */
function canHit(p, e) {
    if (e.id === p.id) return false;
    if (e.typeId === "minecraft:player" && !settings.pvp) return false;
    try {
        if (!e.getComponent(EntityComponentTypes.Health)) return false;
        const tame = e.getComponent(EntityComponentTypes.Tameable);
        if (tame?.isTamed) return false;
    } catch {
        return false;
    }
    return !["minecraft:item", "minecraft:xp_orb", "sf:meteor", "minecraft:armor_stand"].includes(e.typeId);
}

/** @param {Player} p @param {number} radius */
function victims(p, radius) {
    try {
        return p.dimension.getEntities({ location: p.location, maxDistance: radius }).filter((e) => canHit(p, e));
    } catch {
        return [];
    }
}

/** @type {Record<string, (p: Player, s: ShardDef) => boolean>} */
const ABILITIES = {
    ember(p, s) {
        const loc = p.location;
        const dim = p.dimension;
        sound(dim, "mob.blaze.shoot", loc, 2, 0.6);
        sound(dim, "random.explode", loc, 1.2, 1.4);
        shake(p, 0.2, 0.4);
        // Expanding ring of fire.
        for (let step = 0; step < 6; step++) {
            system.runTimeout(() => {
                const r = 1 + step * 1.2;
                const n = 10 + step * 6;
                for (let i = 0; i < n; i++) {
                    const a = (i / n) * Math.PI * 2;
                    particle(dim, "minecraft:basic_flame_particle", { x: loc.x + Math.cos(a) * r, y: loc.y + 0.3, z: loc.z + Math.sin(a) * r });
                }
            }, step * 2);
        }
        particle(dim, "sf:nova", { x: loc.x, y: loc.y + 0.5, z: loc.z }, molang({ color: s.color, count: 60, speed: 16 }));
        particle(dim, "sf:shockwave", { x: loc.x, y: loc.y + 0.15, z: loc.z }, molang({ radius: 16, time: 0.5, color: s.color }));
        for (const e of victims(p, 7)) {
            try {
                const dx = e.location.x - loc.x;
                const dz = e.location.z - loc.z;
                const len = Math.max(0.1, Math.hypot(dx, dz));
                e.applyDamage(8, { cause: EntityDamageCause.fire, damagingEntity: p });
                e.setOnFire(6, true);
                e.applyKnockback({ x: (dx / len) * 1.6, z: (dz / len) * 1.6 }, 0.5);
            } catch {
                /* ignore */
            }
        }
        return true;
    },

    storm(p, s) {
        const dim = p.dimension;
        /** @type {Vector3 | undefined} */
        let target;
        /** @type {Entity | undefined} */
        let victim;
        try {
            const hit = p.getEntitiesFromViewDirection({ maxDistance: 48 }).find((h) => canHit(p, h.entity));
            if (hit) {
                victim = hit.entity;
                target = victim.location;
            }
        } catch {
            /* ignore */
        }
        if (!target) {
            try {
                const hit = p.getBlockFromViewDirection({ maxDistance: 48, includeLiquidBlocks: true });
                if (hit) target = { x: hit.block.location.x + 0.5, y: hit.block.location.y + 1, z: hit.block.location.z + 0.5 };
            } catch {
                /* ignore */
            }
        }
        if (!target) {
            actionbar(p, "§eThunderstrike §7needs a target within 48 blocks.");
            return false;
        }
        const t = target;
        for (let i = 0; i < 3; i++) {
            system.runTimeout(() => {
                const at = { x: t.x + rand(-1.2, 1.2), y: t.y, z: t.z + rand(-1.2, 1.2) };
                try {
                    dim.spawnEntity("minecraft:lightning_bolt", i === 0 ? t : at);
                } catch {
                    /* ignore */
                }
                particle(dim, "sf:spark", t, molang({ count: 16, power: 0.8 }));
            }, i * 6);
        }
        particle(dim, "sf:shockwave", { x: t.x, y: t.y + 0.1, z: t.z }, molang({ radius: 8, time: 0.4, color: s.color }));
        if (victim && valid(victim)) {
            try {
                victim.applyDamage(10, { cause: EntityDamageCause.lightning, damagingEntity: p });
            } catch {
                /* ignore */
            }
        }
        return true;
    },

    verdant(p, s) {
        const dim = p.dimension;
        const loc = p.location;
        const heal = [p, ...playersNear(dim, loc, 8).filter((o) => o.id !== p.id)];
        for (const t of heal) {
            try {
                const hp = t.getComponent(EntityComponentTypes.Health);
                hp?.resetToMaxValue();
                for (const bad of ["poison", "wither", "slowness", "weakness", "mining_fatigue", "blindness", "darkness", "nausea", "hunger"]) {
                    if (t.getEffect(bad)) t.removeEffect(bad);
                }
                t.addEffect("absorption", 20 * 30, { amplifier: 1, showParticles: false });
                particle(dim, "minecraft:totem_particle", { x: t.location.x, y: t.location.y + 1, z: t.location.z });
            } catch {
                /* ignore */
            }
        }
        particle(dim, "sf:nova", { x: loc.x, y: loc.y + 0.2, z: loc.z }, molang({ color: s.color, count: 70, speed: 9 }));
        sound(dim, "random.levelup", loc, 1, 1.4);
        sound(dim, "block.amethyst_block.chime", loc, 2, 0.8);
        // Ripen crops in a radius of 6.
        const base = { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
        let grown = 0;
        for (let dx = -6; dx <= 6; dx++) {
            for (let dz = -6; dz <= 6; dz++) {
                for (let dy = -2; dy <= 2; dy++) {
                    const b = blockAt(dim, { x: base.x + dx, y: base.y + dy, z: base.z + dz });
                    if (!b) continue;
                    try {
                        const growth = b.permutation.getState("growth");
                        if (typeof growth === "number" && growth < 7) {
                            b.setPermutation(b.permutation.withState("growth", 7));
                            particle(dim, "minecraft:crop_growth_emitter", b.center());
                            grown++;
                        }
                    } catch {
                        /* not a crop */
                    }
                }
            }
        }
        actionbar(p, `§aRejuvenate! §7Healed §f${heal.length}§7 player(s)${grown ? `, ripened §f${grown}§7 crops` : ""}.`);
        return true;
    },

    void(p, s) {
        const dim = p.dimension;
        const from = p.location;
        /** @type {Vector3 | undefined} */
        let dest;
        try {
            const hit = p.getBlockFromViewDirection({ maxDistance: 32 });
            if (hit) {
                const b = hit.block.location;
                // Land on top of the block that was hit, if there is room.
                for (let up = 1; up <= 3; up++) {
                    const feet = blockAt(dim, { x: b.x, y: b.y + up, z: b.z });
                    const head = blockAt(dim, { x: b.x, y: b.y + up + 1, z: b.z });
                    if (feet && head && feet.isAir && head.isAir) {
                        dest = { x: b.x + 0.5, y: b.y + up, z: b.z + 0.5 };
                        break;
                    }
                }
            }
        } catch {
            /* ignore */
        }
        if (!dest) {
            const v = p.getViewDirection();
            dest = { x: from.x + v.x * 20, y: from.y + v.y * 20, z: from.z + v.z * 20 };
        }
        const vars = molang({ color: s.color, count: 40, speed: 5 });
        particle(dim, "sf:nova", { x: from.x, y: from.y + 1, z: from.z }, vars);
        for (let i = 0; i < 10; i++) particle(dim, "minecraft:portal_reverse_particle", { x: from.x + rand(-0.5, 0.5), y: from.y + rand(0, 2), z: from.z + rand(-0.5, 0.5) });
        sound(dim, "mob.endermen.portal", from, 1.2, 0.6);
        try {
            p.teleport(dest, { keepVelocity: false });
        } catch {
            return false;
        }
        const d = dest;
        system.run(() => {
            particle(dim, "sf:nova", { x: d.x, y: d.y + 1, z: d.z }, vars);
            particle(dim, "sf:shockwave", { x: d.x, y: d.y + 0.1, z: d.z }, molang({ radius: 5, time: 0.35, color: s.color }));
            sound(dim, "mob.endermen.portal", d, 1.2, 1.2);
        });
        flash(p, 0.45, 0.2, 0.7, 0.02);
        return true;
    },

    gale(p, s) {
        const v = p.getViewDirection();
        const len = Math.max(0.01, Math.hypot(v.x, v.z));
        try {
            p.applyKnockback({ x: (v.x / len) * 3.2, z: (v.z / len) * 3.2 }, clamp(0.35 + v.y * 0.8, 0.25, 1));
        } catch {
            return false;
        }
        p.addEffect("slow_falling", 30, { amplifier: 0, showParticles: false });
        const dim = p.dimension;
        sound(dim, "wind_charge.burst", p.location, 1.5, 1);
        sound(dim, "item.trident.riptide_1", p.location, 1, 1.3);
        const hitIds = new Set();
        let n = 0;
        const vars = molang({ color: s.color, size: 1.6 });
        const id = system.runInterval(() => {
            n++;
            if (!valid(p) || n > 10) {
                system.clearRun(id);
                return;
            }
            const loc = p.location;
            for (let i = 0; i < 3; i++) particle(dim, "sf:aura", { x: loc.x + rand(-0.4, 0.4), y: loc.y + rand(0.2, 1.6), z: loc.z + rand(-0.4, 0.4) }, vars);
            particle(dim, "minecraft:wind_explosion_emitter", loc);
            for (const e of victims(p, 2.4)) {
                if (hitIds.has(e.id)) continue;
                hitIds.add(e.id);
                try {
                    e.applyDamage(6, { cause: EntityDamageCause.entityAttack, damagingEntity: p });
                    e.applyKnockback({ x: (v.x / len) * 1.4, z: (v.z / len) * 1.4 }, 0.8);
                } catch {
                    /* ignore */
                }
            }
        }, 1);
        return true;
    },
};

/** The ultimate: call a real meteor onto the spot you look at. @param {Player} p */
function starfall(p) {
    const last = ultimateUsed.get(p.id) ?? -Infinity;
    const left = last + ULTIMATE_TICKS - system.currentTick;
    if (left > 0) {
        actionbar(p, `§6Starfall §7recharging: §f${Math.ceil(left / 20)}s`);
        playerSound(p, "note.bass", 0.8, 0.5);
        return;
    }
    let target;
    try {
        const hit = p.getBlockFromViewDirection({ maxDistance: 96 });
        if (hit) target = hit.block.location;
    } catch {
        /* ignore */
    }
    if (!target) {
        actionbar(p, "§6Starfall §7needs solid ground within 96 blocks.");
        return;
    }
    if (dist(p.location, target) < 12) {
        actionbar(p, "§6Starfall §7- too close! Aim at least 12 blocks away.");
        return;
    }
    const err = launchMeteor({ dim: p.dimension, target, size: "medium", shard: undefined });
    if (err) {
        msg(p, `${TAG} §c${err}`);
        return;
    }
    ultimateUsed.set(p.id, system.currentTick);
    const loc = p.location;
    for (const s of SHARDS) particle(p.dimension, "sf:nova", { x: loc.x, y: loc.y + 1, z: loc.z }, molang({ color: s.color, count: 24, speed: 8 + Math.random() * 6 }));
    playerSound(p, "random.totem", 0.5, 0.8);
    title(p, "§6☄ §lSTARFALL", "§7The sky answers your call", 30);
}

// ---------------------------------------------------------------------------
// Core beacons and claiming
// ---------------------------------------------------------------------------
let beaconTick = 0;
export function coreBeaconTick() {
    beaconTick++;
    if (cores.length === 0) return;
    let changed = false;
    for (const c of [...cores]) {
        const dim = dimension(c.dim);
        if (!dim) continue;
        if (playersNear(dim, c, 192).length === 0) continue;
        const b = blockAt(dim, c);
        if (b) {
            const shard = shardByCore(b.typeId);
            if (!shard) {
                // Gone (mined in creative, replaced, ...).
                removeCoreAt(c.dim, c);
                changed = true;
                continue;
            }
            const center = { x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 };
            particle(dim, "sf:beam", center, molang({ color: shard.color }));
            if (beaconTick % 3 === 0) particle(dim, "sf:aura", { x: c.x + rand(0, 1), y: c.y + rand(0.8, 1.6), z: c.z + rand(0, 1) }, molang({ color: shard.color, size: 1.5 }));
        }
    }
    if (changed) saveCores();
}

/** @param {import("@minecraft/server").PlayerBreakBlockAfterEvent} ev */
export function onBlockBroken(ev) {
    const shard = shardByCore(ev.brokenBlockPermutation.type.id);
    if (!shard) return;
    const p = ev.player;
    const loc = ev.block.location;
    removeCoreAt(ev.dimension.id, loc);
    const c = { x: loc.x + 0.5, y: loc.y + 0.5, z: loc.z + 0.5 };
    particle(ev.dimension, "sf:nova", c, molang({ color: shard.color, count: 80, speed: 12 }));
    particle(ev.dimension, "sf:shockwave", c, molang({ radius: 10, time: 0.6, color: shard.color }));
    particle(ev.dimension, "sf:flash", c, molang({ radius: 3 }));
    sound(ev.dimension, "random.totem", c, 1, 1.3);
    sound(ev.dimension, "beacon.deactivate", c, 2, 0.8);
    title(p, `${shard.code}✦ §l${shard.name.replace(/§./g, "").toUpperCase()}§r ${shard.code}✦`, `§7Passive: §f${shard.passive}\n§7Use it: §f${shard.ability}`, 70);
    if (settings.announce) broadcast(`${TAG} §f${p.name} §7claimed the ${shard.name}§7!`);
}

// ---------------------------------------------------------------------------
// Fall damage immunity (Gale) and the Meteorite Blade
// ---------------------------------------------------------------------------
/** @param {import("@minecraft/server").EntityHurtBeforeEvent} ev */
export function beforeHurt(ev) {
    if (ev.damageSource.cause !== EntityDamageCause.fall) return;
    const e = ev.hurtEntity;
    if (e.typeId !== "minecraft:player") return;
    if (carried.get(e.id)?.has("gale")) ev.cancel = true;
}

/** @param {import("@minecraft/server").EntityHurtAfterEvent} ev */
export function afterHurt(ev) {
    const attacker = ev.damageSource.damagingEntity;
    if (!attacker || attacker.typeId !== "minecraft:player") return;
    if (ev.damageSource.cause !== EntityDamageCause.entityAttack) return;
    const p = /** @type {Player} */ (attacker);
    const item = mainhand(p);
    if (item?.typeId !== BLADE_ITEM) return;
    const target = ev.hurtEntity;
    try {
        target.setOnFire(4, true);
        const l = target.location;
        particle(target.dimension, "sf:spark", { x: l.x, y: l.y + 1, z: l.z }, molang({ count: 8, power: 0.5 }));
    } catch {
        /* ignore */
    }
    damageBlade(p, item);
}

/** @param {Player} p @param {ItemStack} item */
function damageBlade(p, item) {
    try {
        let gm = "";
        try {
            gm = String(p.getGameMode()).toLowerCase();
        } catch {
            /* ignore */
        }
        if (gm === "creative") return;
        const dur = item.getComponent(ItemComponentTypes.Durability);
        if (!dur) return;
        const unbreaking = item.getComponent(ItemComponentTypes.Enchantable)?.getEnchantment("unbreaking")?.level ?? 0;
        if (Math.random() > 1 / (unbreaking + 1)) return;
        const inv = inventory(p);
        if (!inv) return;
        if (dur.damage + 1 >= dur.maxDurability) {
            inv.setItem(p.selectedSlotIndex, undefined);
            playerSound(p, "random.break", 1, 1);
            return;
        }
        dur.damage += 1;
        inv.setItem(p.selectedSlotIndex, item);
    } catch {
        /* ignore */
    }
}

/** Gives a shard with its lore (admin vault). @param {Player} p @param {ShardDef} s */
export function giveShard(p, s) {
    try {
        const item = new ItemStack(s.itemId, 1);
        item.setLore([`§7Passive: §f${s.passive}`, `§7Ability: §f${s.ability} §8(use)`, "§8Sneak + use with all five: §6Starfall"]);
        inventory(p)?.addItem(item);
    } catch {
        /* ignore */
    }
}

/** @param {Player} p */
export function forget(p) {
    carried.delete(p.id);
}
void world;
