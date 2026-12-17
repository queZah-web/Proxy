// Meteors: the warning, the fall through the sky, the impact and the crater.
import { system, world, ItemStack, EntityDamageCause } from "@minecraft/server";
import {
    SIZES,
    METEOR_ENTITY,
    ROCK_BLOCK,
    MOLTEN_BLOCK,
    PROTECTED_BLOCKS,
    TAG,
    shardByKey,
    sizeByKey,
} from "./config.js";
import { settings, addCore } from "./state.js";
import {
    rand,
    pick,
    clamp,
    dist,
    distXZ,
    floorV,
    fmt,
    particle,
    molang,
    sound,
    shake,
    flash,
    broadcast,
    title,
    valid,
    playersNear,
    players,
    loaded,
    blockAt,
    setBlock,
    heightRange,
    groundY,
    batched,
    dimCmd,
    compassName,
} from "./util.js";

/** @typedef {import("@minecraft/server").Vector3} Vector3 */
/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("./config.js").SizeDef} SizeDef */

const LIGHT = "minecraft:light_block_15";
const MAX_ACTIVE = 24;
let active = 0;
let nextId = 1;

/** Meteors currently in the air, for the admin panel. */
export function activeMeteors() {
    return active;
}

/**
 * @typedef {Object} LaunchOptions
 * @property {Dimension} dim
 * @property {Vector3} target   Top block of the ground where it will hit.
 * @property {string} [size]    Key from SIZES.
 * @property {string} [shard]   Shard key, "random" or undefined for no core.
 * @property {boolean} [quiet]  No per-meteor chat message (showers).
 */

/** @param {LaunchOptions} opts @returns {string | undefined} error */
export function launchMeteor(opts) {
    if (active >= MAX_ACTIVE) return "Too many meteors are already falling. Wait for some to land.";
    const size = sizeByKey(opts.size);
    const shardKey = opts.shard === "random" ? pick(["ember", "storm", "verdant", "void", "gale"]) : opts.shard;
    const range = heightRange(opts.dim);
    const target = floorV(opts.target);
    if (target.y < range.min + 2 || target.y > range.max - 4) return `Y must be between ${range.min + 2} and ${range.max - 4}.`;
    const id = nextId++;
    active++;

    if (loaded(opts.dim, target)) {
        system.run(() => startFall(id, opts.dim, target, size, shardKey, !!opts.quiet, undefined));
        return undefined;
    }
    // The target is outside loaded chunks: load it with a temporary ticking area first.
    const area = `sf_meteor_${id}`;
    const radius = clamp(Math.ceil(size.crater / 16) + 1, 1, 4);
    if (!dimCmd(opts.dim, `tickingarea add circle ${target.x} ${target.y} ${target.z} ${radius} ${area} true`)) {
        active--;
        return "That area is not loaded and no ticking area could be created (limit of 10 reached?).";
    }
    let waited = 0;
    const poll = system.runInterval(() => {
        waited += 10;
        if (loaded(opts.dim, target)) {
            system.clearRun(poll);
            const ground = groundY(opts.dim, target.x, target.z, target.y + 40, target.y - 80);
            if (ground !== undefined) target.y = ground;
            startFall(id, opts.dim, target, size, shardKey, !!opts.quiet, area);
        } else if (waited > 400) {
            system.clearRun(poll);
            active--;
            dimCmd(opts.dim, `tickingarea remove ${area}`);
            broadcast(`${TAG} §cA meteor could not reach ${fmt(target)}: the area never loaded.`);
        }
    }, 10);
    return undefined;
}

/**
 * @param {number} id @param {Dimension} dim @param {Vector3} target @param {SizeDef} size
 * @param {string | undefined} shardKey @param {boolean} quiet @param {string | undefined} area
 */
function startFall(id, dim, target, size, shardKey, quiet, area) {
    const range = heightRange(dim);
    const impact = { x: target.x + 0.5, y: target.y + 1, z: target.z + 0.5 };
    const angle = Math.random() * Math.PI * 2;
    const height = Math.min(110 + size.crater * 4, range.max - 2 - impact.y);
    const across = height * rand(0.45, 0.8);

    // Start high and to the side so the meteor streaks across the sky at an angle.
    /** @type {Vector3} */
    let start = { x: impact.x + Math.cos(angle) * across, y: impact.y + height, z: impact.z + Math.sin(angle) * across };
    /** @type {Entity | undefined} */
    let rock;
    for (const f of [1, 0.6, 0.3, 0]) {
        const s = { x: impact.x + (start.x - impact.x) * f, y: start.y, z: impact.z + (start.z - impact.z) * f };
        try {
            rock = dim.spawnEntity(METEOR_ENTITY, s);
            start = s;
            break;
        } catch {
            /* chunk not loaded there, try closer */
        }
    }
    if (rock) {
        try {
            rock.triggerEvent(`sf:size_${size.key}`);
        } catch {
            /* ignore */
        }
    }

    const shard = shardByKey(shardKey);
    const heading = compassName(impact.x - start.x, impact.z - start.z);
    // Warn everyone close enough to see it.
    for (const p of playersNear(dim, impact, 260)) {
        const d = Math.round(distXZ(p.location, impact));
        const dir = compassName(impact.x - p.location.x, impact.z - p.location.z);
        title(p, "§c☄ §lMETEOR INBOUND", `§7Impact §f${d}m §7to the §f${d < 4 ? "right here" : dir}`, 40);
        try {
            p.playSound("ambient.weather.thunder", { volume: 0.8, pitch: 0.5 });
            p.playSound("mob.enderdragon.growl", { volume: 0.35, pitch: 0.6 });
        } catch {
            /* ignore */
        }
    }
    if (settings.announce && !quiet) {
        broadcast(
            `${TAG} §c${size.label} meteor§7 incoming ${shard ? `carrying ${shard.name}§7 ` : ""}- impact at §f${fmt(target)}§7, falling ${heading}.`
        );
    }

    const total = size.flight;
    let step = 0;
    /** @type {Vector3} */
    let prev = start;
    /** @type {Vector3 | undefined} */
    let light;
    const fireVars = molang({ size: size.visual });
    const smokeVars = molang({ size: size.visual * 1.3 });
    const sparkVars = molang({ count: 4, power: 0.6 });

    const run = system.runInterval(() => {
        step++;
        const t = Math.min(step / total, 1);
        const p = t * t * (0.6 + 0.4 * t); // accelerates towards the ground
        /** @type {Vector3} */
        const pos = {
            x: start.x + (impact.x - start.x) * p,
            y: start.y + (impact.y - start.y) * p,
            z: start.z + (impact.z - start.z) * p,
        };
        if (rock && valid(rock)) {
            try {
                rock.teleport(pos);
            } catch {
                /* ignore */
            }
        }
        // Continuous trail: fill the gap between the previous and the current position.
        const gap = dist(prev, pos);
        const pieces = clamp(Math.ceil(gap / 0.9), 1, 8);
        for (let i = 0; i < pieces; i++) {
            const f = i / pieces;
            const at = { x: prev.x + (pos.x - prev.x) * f, y: prev.y + (pos.y - prev.y) * f, z: prev.z + (pos.z - prev.z) * f };
            particle(dim, "sf:meteor_fire", at, fireVars);
            if (i % 2 === 0) particle(dim, "sf:meteor_smoke", at, smokeVars);
        }
        if (step % 3 === 0) particle(dim, "sf:spark", pos, sparkVars);
        prev = pos;

        // Dynamic light: the meteor lights up the land beneath it at night.
        const cell = floorV(pos);
        if (!light || cell.x !== light.x || cell.y !== light.y || cell.z !== light.z) {
            clearLight(dim, light);
            light = undefined;
            const b = blockAt(dim, cell);
            if (b && b.isAir && setBlock(dim, cell, LIGHT)) light = cell;
        }

        if (step % 8 === 0) sound(dim, "mob.ghast.fireball", pos, 3 + size.visual, 0.5);
        if (step % 12 === 0) sound(dim, "fire.fire", pos, 3, 0.6);
        const left = total - step;
        if (left <= 30 && step % 5 === 0) {
            for (const pl of playersNear(dim, impact, size.reach * 5)) {
                const near = 1 - dist(pl.location, pos) / (size.reach * 6 + 40);
                if (near > 0) shake(pl, size.shake * near * 0.5, 0.3);
            }
        }
        if (left === 18) sound(dim, "mob.wither.shoot", impact, 4, 0.4);

        if (step >= total) {
            system.clearRun(run);
            clearLight(dim, light);
            if (rock && valid(rock)) {
                try {
                    rock.remove();
                } catch {
                    /* ignore */
                }
            }
            try {
                impactAt(dim, target, impact, size, shardKey, quiet, area);
            } finally {
                active--;
            }
        }
    }, 1);
    void id;
}

/** @param {Dimension} dim @param {Vector3 | undefined} cell */
function clearLight(dim, cell) {
    if (!cell) return;
    const b = blockAt(dim, cell);
    try {
        if (b && b.typeId === LIGHT) b.setType("minecraft:air");
    } catch {
        /* ignore */
    }
}

/**
 * @param {Dimension} dim @param {Vector3} ground @param {Vector3} impact @param {SizeDef} size
 * @param {string | undefined} shardKey @param {boolean} quiet @param {string | undefined} area
 */
function impactAt(dim, ground, impact, size, shardKey, quiet, area) {
    const shard = shardByKey(shardKey);
    const tint = shard ? shard.color : { red: 1, green: 0.6, blue: 0.3 };

    // Light and sound.
    particle(dim, "sf:flash", { x: impact.x, y: impact.y + 1, z: impact.z }, molang({ radius: size.crater * 2.4 }));
    particle(dim, "sf:shockwave", { x: impact.x, y: impact.y + 0.2, z: impact.z }, molang({ radius: size.reach * 2.2, time: 0.8, color: { red: 1, green: 0.75, blue: 0.5 } }));
    system.runTimeout(
        () => particle(dim, "sf:shockwave", { x: impact.x, y: impact.y + 0.6, z: impact.z }, molang({ radius: size.reach * 3.2, time: 1.1, color: tint })),
        4
    );
    for (let i = 0; i < 4 + size.crater; i++) {
        particle(dim, "minecraft:huge_explosion_emitter", {
            x: impact.x + rand(-1, 1) * size.crater * 0.7,
            y: impact.y + rand(0, 2),
            z: impact.z + rand(-1, 1) * size.crater * 0.7,
        });
    }
    const sparks = molang({ count: 30, power: 1 + size.visual * 0.4 });
    for (let i = 0; i < 3; i++) particle(dim, "sf:spark", { x: impact.x, y: impact.y + 0.5 + i, z: impact.z }, sparks);
    sound(dim, "random.explode", impact, 6 + size.blast, 0.55);
    sound(dim, "ambient.weather.thunder", impact, 8, 0.4);
    sound(dim, "mob.warden.sonic_boom", impact, 4, 0.6);

    // Distant players hear the rumble even beyond normal sound range.
    for (const p of players()) {
        try {
            if (p.dimension.id !== dim.id) continue;
            const d = dist(p.location, impact);
            if (d > 48 && d < 600) p.playSound("ambient.weather.thunder", { volume: 0.6, pitch: 0.35 });
        } catch {
            /* ignore */
        }
    }

    // The blast itself.
    try {
        dim.createExplosion(impact, size.blast, { breaksBlocks: settings.griefing, causesFire: settings.griefing });
    } catch {
        /* ignore */
    }
    hurtAround(dim, impact, size);

    for (const p of playersNear(dim, impact, size.reach * 6)) {
        const d = dist(p.location, impact);
        const strength = 1 - d / (size.reach * 6);
        shake(p, size.shake * 1.6 * strength + 0.05, 0.8 + size.visual * 0.4);
        if (d < size.reach * 2.5) flash(p, 1, 0.85, 0.65, 0.05 + 0.1 * strength);
    }

    if (settings.griefing) {
        carveCrater(dim, ground, size, shardKey, () => finish());
    } else {
        if (shard) {
            system.runTimeout(() => {
                try {
                    const item = new ItemStack(shard.itemId, 1);
                    item.setLore([`§7Passive: §f${shard.passive}`, `§7Ability: §f${shard.ability} §8(use)`]);
                    dim.spawnItem(item, { x: impact.x, y: impact.y + 0.5, z: impact.z });
                } catch {
                    /* ignore */
                }
            }, 10);
        }
        finish();
    }
    lingerSmoke(dim, impact, size);

    if (settings.announce && !quiet) {
        broadcast(
            shard
                ? `${TAG} §7A meteor struck §f${fmt(ground)}§7. Something ${shard.code}glows§7 in the crater...`
                : `${TAG} §7A meteor struck §f${fmt(ground)}§7.`
        );
    }

    function finish() {
        if (area) system.runTimeout(() => dimCmd(dim, `tickingarea remove ${area}`), 100);
    }
}

/** @param {Dimension} dim @param {Vector3} center @param {SizeDef} size */
function hurtAround(dim, center, size) {
    let list = [];
    try {
        list = dim.getEntities({ location: center, maxDistance: size.reach, excludeTypes: [METEOR_ENTITY, "minecraft:item", "minecraft:xp_orb"] });
    } catch {
        return;
    }
    for (const e of list) {
        try {
            if (!e.getComponent("minecraft:health")) continue;
            const d = dist(e.location, center);
            const f = clamp(1 - d / size.reach, 0, 1);
            e.applyDamage(Math.max(1, size.damage * f), { cause: EntityDamageCause.entityExplosion });
            const len = Math.max(0.1, Math.hypot(e.location.x - center.x, e.location.z - center.z));
            const push = (1.2 + size.visual) * f + 0.3;
            e.applyKnockback({ x: ((e.location.x - center.x) / len) * push, z: ((e.location.z - center.z) / len) * push }, 0.45 + f * 0.6);
            if (f > 0.4) e.setOnFire(Math.ceil(6 * f), true);
        } catch {
            /* ignore single entity */
        }
    }
}

/** Smoke column and rising embers for half a minute. @param {Dimension} dim @param {Vector3} at @param {SizeDef} size */
function lingerSmoke(dim, at, size) {
    let n = 0;
    const embers = molang({ radius: Math.max(1.5, size.crater * 0.6) });
    const id = system.runInterval(() => {
        n++;
        particle(dim, "minecraft:campfire_tall_smoke_particle", { x: at.x + rand(-1, 1), y: at.y, z: at.z + rand(-1, 1) });
        particle(dim, "sf:ember_rise", { x: at.x, y: at.y - 0.5, z: at.z }, embers);
        if (n % 4 === 0) particle(dim, "minecraft:lava_particle", { x: at.x + rand(-2, 2), y: at.y, z: at.z + rand(-2, 2) });
        if (n > 60) system.clearRun(id);
    }, 10);
}

const RIM = ["minecraft:blackstone", "minecraft:cobbled_deepslate", "minecraft:coarse_dirt", "minecraft:gravel", ROCK_BLOCK];
const SCORCH = ["minecraft:coarse_dirt", "minecraft:blackstone", "minecraft:basalt", "minecraft:tuff"];

/**
 * Digs a bowl-shaped crater lined with meteorite, with a ring of ejecta around it,
 * and sets the glowing core at the bottom.
 * @param {Dimension} dim @param {Vector3} ground @param {SizeDef} size @param {string | undefined} shardKey @param {() => void} done
 */
function carveCrater(dim, ground, size, shardKey, done) {
    const R = size.crater;
    const depth = Math.max(2, Math.round(R * 0.6));
    const range = heightRange(dim);
    const gy = ground.y;
    const clearTop = Math.min(range.max, gy + Math.ceil(R * 0.6) + 2);
    const outer = Math.ceil(R * 1.4);
    /** @type {{x:number,y:number,z:number,type:string,mode:number}[]} */
    const ops = []; // mode 0 = replace anything, 1 = only solid, 2 = rim column
    const bump = () => 1 + (Math.random() - 0.5) * 0.14;

    for (let dx = -outer; dx <= outer; dx++) {
        for (let dz = -outer; dz <= outer; dz++) {
            const r = Math.hypot(dx, dz) * bump();
            const x = ground.x + dx;
            const z = ground.z + dz;
            if (r <= R) {
                const k = r / R;
                const here = Math.round(depth * Math.sqrt(Math.max(0, 1 - k * k)));
                const bottom = Math.max(range.min + 1, gy - here);
                for (let y = clearTop; y > bottom; y--) ops.push({ x, y, z, type: "minecraft:air", mode: 0 });
                // Lining of the bowl.
                const lining = k < 0.35 ? (Math.random() < 0.65 ? MOLTEN_BLOCK : ROCK_BLOCK) : k < 0.75 ? pick([ROCK_BLOCK, ROCK_BLOCK, "minecraft:blackstone", "minecraft:magma"]) : pick(SCORCH);
                ops.push({ x, y: bottom, z, type: lining, mode: 0 });
                if (Math.random() < 0.6) ops.push({ x, y: bottom - 1, z, type: k < 0.5 ? ROCK_BLOCK : pick(SCORCH), mode: 1 });
            } else if (r <= R * 1.4) {
                ops.push({ x, y: gy, z, type: pick(RIM), mode: 2 });
            }
        }
    }

    const fireAt = [];
    batched(
        ops,
        320,
        (op) => {
            if (op.mode === 2) {
                // Ejecta: scorch the surface and pile debris that thins out with distance.
                const top = groundY(dim, op.x, op.z, gy + R, gy - R);
                if (top === undefined) return;
                const surface = blockAt(dim, { x: op.x, y: top, z: op.z });
                if (!surface || PROTECTED_BLOCKS.has(surface.typeId)) return;
                const r = Math.hypot(op.x - ground.x, op.z - ground.z);
                const f = clamp(1 - (r - R) / (R * 0.4), 0, 1);
                if (Math.random() < 0.55) setBlock(dim, { x: op.x, y: top, z: op.z }, pick(SCORCH));
                if (Math.random() < 0.75 * f) setBlock(dim, { x: op.x, y: top + 1, z: op.z }, op.type);
                else if (Math.random() < 0.12) fireAt.push({ x: op.x, y: top + 1, z: op.z });
                return;
            }
            const b = blockAt(dim, op);
            if (!b || PROTECTED_BLOCKS.has(b.typeId)) return;
            if (op.mode === 1 && (b.isAir || b.isLiquid)) return;
            try {
                if (b.getComponent("minecraft:inventory")) return; // never wipe chests
            } catch {
                /* ignore */
            }
            if (op.type === "minecraft:air" && b.isAir) return;
            b.setType(op.type);
        },
        () => {
            for (const f of fireAt) {
                const b = blockAt(dim, f);
                if (b && b.isAir) setBlock(dim, f, "minecraft:fire");
            }
            placeCore(dim, ground, depth, shardKey);
            done();
        }
    );
}

/** @param {Dimension} dim @param {Vector3} ground @param {number} depth @param {string | undefined} shardKey */
function placeCore(dim, ground, depth, shardKey) {
    const shard = shardByKey(shardKey);
    if (!shard) return;
    const range = heightRange(dim);
    const y = Math.max(range.min + 2, ground.y - depth + 1);
    const at = { x: ground.x, y, z: ground.z };
    setBlock(dim, { x: at.x, y: y - 1, z: at.z }, MOLTEN_BLOCK);
    if (!setBlock(dim, at, shard.coreId)) return;
    addCore({ dim: dim.id, x: at.x, y: at.y, z: at.z, key: shard.key, t: Date.now() });
    particle(dim, "sf:nova", { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 }, molang({ color: shard.color, count: 60, speed: 10 }));
    sound(dim, "beacon.activate", at, 3, 0.8);
}

/**
 * A meteor shower: many small meteors over an area, spread out in time.
 * @param {Dimension} dim @param {Vector3} center @param {number} count @param {number} radius @param {number} coreChance 0..100
 */
export function meteorShower(dim, center, count, radius, coreChance) {
    if (settings.announce) {
        broadcast(`${TAG} §d☄ A meteor shower begins over §f${fmt(center)}§d! §7(${count} meteors)`);
    }
    for (const p of playersNear(dim, center, radius + 200)) {
        title(p, "§d☄ §lMETEOR SHOWER", "§7Take cover!", 50);
    }
    let launched = 0;
    let delay = 20;
    for (let i = 0; i < count; i++) {
        delay += Math.floor(rand(6, 26));
        system.runTimeout(() => {
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * radius;
            const x = Math.floor(center.x + Math.cos(a) * r);
            const z = Math.floor(center.z + Math.sin(a) * r);
            const y = groundY(dim, x, z, center.y + 40, center.y - 60);
            if (y === undefined) return;
            const size = Math.random() < 0.8 ? "small" : "medium";
            const shard = Math.random() * 100 < coreChance ? "random" : undefined;
            if (!launchMeteor({ dim, target: { x, y, z }, size, shard, quiet: true })) launched++;
        }, delay);
    }
    system.runTimeout(() => {
        if (settings.announce) broadcast(`${TAG} §7The meteor shower is over. §8(${launched} landed)`);
    }, delay + 200);
}

/** @returns {string | undefined} error */
export function randomMeteorNearPlayer() {
    const candidates = players().filter((p) => {
        try {
            return p.dimension.id === "minecraft:overworld";
        } catch {
            return false;
        }
    });
    if (candidates.length === 0) return "No players in the Overworld.";
    const p = pick(candidates);
    const dim = p.dimension;
    for (let attempt = 0; attempt < 6; attempt++) {
        const a = Math.random() * Math.PI * 2;
        const r = rand(Math.min(28, settings.randomRadius * 0.5), settings.randomRadius);
        const x = Math.floor(p.location.x + Math.cos(a) * r);
        const z = Math.floor(p.location.z + Math.sin(a) * r);
        const y = groundY(dim, x, z, p.location.y + 60, p.location.y - 60);
        if (y === undefined) continue;
        const maxSize = clamp(settings.randomMaxSize, 0, SIZES.length - 1);
        const roll = Math.random();
        const sizeIndex = Math.min(maxSize, roll < 0.5 ? 0 : roll < 0.82 ? 1 : roll < 0.97 ? 2 : 3);
        const shard = Math.random() * 100 < settings.randomCoreChance ? "random" : undefined;
        return launchMeteor({ dim, target: { x, y, z }, size: SIZES[sizeIndex].key, shard });
    }
    return "No open ground was found near the chosen player.";
}

let secondsLeft = -1;
function nextDelay() {
    return Math.max(30, Math.round(settings.randomMinutes * 60 * rand(0.6, 1.4)));
}
export function resetRandomTimer() {
    secondsLeft = nextDelay();
}
export function secondsToRandom() {
    return secondsLeft;
}

/** Called once a second. */
export function randomTick() {
    if (!settings.randomEnabled) return;
    if (secondsLeft < 0) secondsLeft = nextDelay();
    if (--secondsLeft > 0) return;
    const err = randomMeteorNearPlayer();
    secondsLeft = err ? 20 : nextDelay();
}

/** Removes meteor entities left over from a previous session. */
export function cleanupOrphans() {
    for (const id of ["overworld", "nether", "the_end"]) {
        try {
            for (const e of world.getDimension(id).getEntities({ type: METEOR_ENTITY })) e.remove();
        } catch {
            /* ignore */
        }
    }
}
