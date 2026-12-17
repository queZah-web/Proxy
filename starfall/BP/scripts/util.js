// Small defensive helpers: every engine call that can throw is wrapped here.
import { world, system, MolangVariableMap, EntityComponentTypes, EquipmentSlot } from "@minecraft/server";

/** @typedef {import("@minecraft/server").Vector3} Vector3 */
/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("@minecraft/server").Container} Container */

export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
/** @template T @param {T[]} list @returns {T} */
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** @param {Vector3} a @param {Vector3} b */
export function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
/** @param {Vector3} a @param {Vector3} b */
export function distXZ(a, b) {
    return Math.hypot(a.x - b.x, a.z - b.z);
}
/** @param {Vector3} v */
export function floorV(v) {
    return { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) };
}
/** @param {Vector3} v */
export function fmt(v) {
    return `${Math.floor(v.x)}, ${Math.floor(v.y)}, ${Math.floor(v.z)}`;
}

/**
 * @param {Dimension} dim
 * @param {string} id
 * @param {Vector3} loc
 * @param {MolangVariableMap} [vars]
 */
export function particle(dim, id, loc, vars) {
    try {
        if (vars) dim.spawnParticle(id, loc, vars);
        else dim.spawnParticle(id, loc);
    } catch {
        /* unloaded chunk or unknown particle */
    }
}

/**
 * Builds a molang map; color goes to variable.color, numbers to variable.<name>.
 * @param {{color?: {red:number, green:number, blue:number}, [k:string]: any}} values
 */
export function molang(values) {
    const map = new MolangVariableMap();
    for (const [k, v] of Object.entries(values)) {
        try {
            if (k === "color") map.setColorRGB("variable.color", v);
            else map.setFloat(`variable.${k}`, v);
        } catch {
            /* ignore */
        }
    }
    return map;
}

/** @param {Dimension} dim @param {string} id @param {Vector3} loc */
export function sound(dim, id, loc, volume = 1, pitch = 1) {
    try {
        dim.playSound(id, loc, { volume, pitch });
    } catch {
        /* ignore */
    }
}
/** @param {Player} p @param {string} id */
export function playerSound(p, id, volume = 1, pitch = 1) {
    try {
        p.playSound(id, { volume, pitch });
    } catch {
        /* ignore */
    }
}

/** @param {Entity} e @param {string} cmd */
export function cmd(e, cmd) {
    try {
        e.runCommand(cmd);
        return true;
    } catch {
        return false;
    }
}
/** @param {Dimension} d @param {string} c */
export function dimCmd(d, c) {
    try {
        d.runCommand(c);
        return true;
    } catch {
        return false;
    }
}

/** @param {Player} p @param {number} intensity @param {number} seconds */
export function shake(p, intensity, seconds) {
    cmd(p, `camerashake add @s ${clamp(intensity, 0.01, 4).toFixed(2)} ${seconds.toFixed(2)} positional`);
}

/** @param {Player} p */
export function flash(p, r = 1, g = 0.9, b = 0.75, hold = 0.15) {
    try {
        p.camera.fade({
            fadeColor: { red: r, green: g, blue: b },
            fadeTime: { fadeInTime: 0.05, holdTime: hold, fadeOutTime: 0.8 },
        });
    } catch {
        /* camera unavailable */
    }
}

/** @param {Player} p @param {string} text */
export function msg(p, text) {
    try {
        p.sendMessage(text);
    } catch {
        /* ignore */
    }
}
/** @param {string} text */
export function broadcast(text) {
    try {
        world.sendMessage(text);
    } catch {
        /* ignore */
    }
}
/** @param {Player} p @param {string} text */
export function actionbar(p, text) {
    try {
        p.onScreenDisplay.setActionBar(text);
    } catch {
        /* ignore */
    }
}
/** @param {Player} p @param {string} title @param {string} subtitle */
export function title(p, title, subtitle = "", stay = 50) {
    try {
        p.onScreenDisplay.setTitle(title, { subtitle, fadeInDuration: 5, stayDuration: stay, fadeOutDuration: 15 });
    } catch {
        /* ignore */
    }
}

/** @param {Entity} e */
export function valid(e) {
    try {
        return !!e && e.isValid;
    } catch {
        return false;
    }
}

/** @returns {Player[]} */
export function players() {
    try {
        return world.getAllPlayers();
    } catch {
        return [];
    }
}

/** @param {Dimension} dim @param {Vector3} loc @param {number} radius @returns {Player[]} */
export function playersNear(dim, loc, radius) {
    try {
        return dim.getPlayers({ location: loc, maxDistance: radius });
    } catch {
        return [];
    }
}

/** @param {Player} p @returns {Container | undefined} */
export function inventory(p) {
    try {
        return p.getComponent(EntityComponentTypes.Inventory)?.container;
    } catch {
        return undefined;
    }
}

/** @param {Player} p */
export function mainhand(p) {
    try {
        return p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Mainhand);
    } catch {
        const inv = inventory(p);
        try {
            return inv?.getItem(p.selectedSlotIndex);
        } catch {
            return undefined;
        }
    }
}
/** @param {Player} p */
export function offhand(p) {
    try {
        return p.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Offhand);
    } catch {
        return undefined;
    }
}

/** @param {string} id */
export function dimension(id) {
    try {
        return world.getDimension(id);
    } catch {
        return undefined;
    }
}

/** True when the block at loc is loaded and readable. @param {Dimension} dim @param {Vector3} loc */
export function loaded(dim, loc) {
    try {
        return !!dim.getBlock(loc);
    } catch {
        return false;
    }
}

/** @param {Dimension} dim @param {Vector3} loc */
export function blockAt(dim, loc) {
    try {
        return dim.getBlock(loc);
    } catch {
        return undefined;
    }
}

/** @param {Dimension} dim @param {Vector3} loc @param {string} type */
export function setBlock(dim, loc, type) {
    try {
        dim.setBlockType(loc, type);
        return true;
    } catch {
        return false;
    }
}

/** @param {Dimension} dim */
export function heightRange(dim) {
    try {
        return { min: dim.heightRange.min, max: dim.heightRange.max - 1 };
    } catch {
        return { min: -64, max: 319 };
    }
}

/**
 * Highest solid, non-liquid block at x/z, scanning down from `fromY`.
 * @param {Dimension} dim @param {number} x @param {number} z @param {number} fromY @param {number} [toY]
 */
export function groundY(dim, x, z, fromY, toY) {
    const range = heightRange(dim);
    const bottom = Math.max(range.min, toY ?? range.min);
    for (let y = Math.min(Math.floor(fromY), range.max); y >= bottom; y--) {
        const b = blockAt(dim, { x, y, z });
        if (!b) return undefined;
        try {
            if (!b.isAir && !b.isLiquid && !b.typeId.includes("leaves") && b.typeId !== "minecraft:light_block_15") return y;
        } catch {
            return undefined;
        }
    }
    return undefined;
}

/** Runs fn every tick over the items in batches. @template T @param {T[]} items @param {number} perTick @param {(t:T)=>void} fn @param {()=>void} [done] */
export function batched(items, perTick, fn, done) {
    let i = 0;
    const id = system.runInterval(() => {
        const end = Math.min(i + perTick, items.length);
        for (; i < end; i++) {
            try {
                fn(items[i]);
            } catch {
                /* ignore single failures */
            }
        }
        if (i >= items.length) {
            system.clearRun(id);
            if (done) done();
        }
    }, 1);
}

/** @param {Player} p */
export function isOp(p) {
    try {
        // CommandPermissionLevel.GameDirectors === 1
        if (typeof p.commandPermissionLevel === "number") return p.commandPermissionLevel >= 1;
    } catch {
        /* fall through */
    }
    try {
        return /** @type {any} */ (p).isOp?.() ?? true;
    } catch {
        return true;
    }
}

/** 8-way compass name for a direction vector. @param {number} dx @param {number} dz */
export function compassName(dx, dz) {
    // Minecraft: -Z is north, +X is east.
    const angle = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const names = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
    return names[(Math.round(angle / 45) + 8) % 8];
}

/** Arrow glyph pointing from the player's view towards target. @param {Player} p @param {Vector3} target */
export function arrowTo(p, target) {
    let yaw = 0;
    try {
        yaw = p.getRotation().y;
    } catch {
        /* ignore */
    }
    const loc = p.location;
    // Minecraft yaw: 0 = +Z (south), 90 = -X (west).
    const targetYaw = (Math.atan2(-(target.x - loc.x), target.z - loc.z) * 180) / Math.PI;
    let rel = (((targetYaw - yaw) % 360) + 540) % 360 - 180; // -180..180, 0 = ahead
    const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
    return arrows[(Math.round(rel / 45) + 8) % 8];
}
