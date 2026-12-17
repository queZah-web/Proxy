// Starfall - Celestial Shards. Entry point: wires events, loops and commands.
import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from "@minecraft/server";
import { TAG, SIZES } from "./config.js";
import { loadState } from "./state.js";
import { launchMeteor, randomTick, cleanupOrphans, resetRandomTimer } from "./meteor.js";
import { passiveTick, auraTickFn, hudTick, coreBeaconTick, useShard, onBlockBroken, beforeHurt, afterHurt, forget } from "./shards.js";
import { openPanel } from "./panel.js";
import { msg } from "./util.js";
import { shardByItem } from "./config.js";

/** @typedef {import("@minecraft/server").Player} Player */

/** Runs a subscription, ignoring APIs this game version does not have. @param {() => void} fn */
function hook(fn) {
    try {
        fn();
    } catch {
        /* unavailable on this build */
    }
}

// ---------------------------------------------------------------------------
// Commands: /sf:starfall opens the panel, /sf:meteor [size] calls one where you look
// ---------------------------------------------------------------------------
hook(() =>
    system.beforeEvents.startup.subscribe((ev) => {
        const reg = ev.customCommandRegistry;
        hook(() => reg.registerEnum("sf:size", SIZES.map((s) => s.key)));
        hook(() =>
            reg.registerCommand(
                {
                    name: "sf:starfall",
                    description: "Open the Starfall meteor control panel",
                    permissionLevel: CommandPermissionLevel.GameDirectors,
                    cheatsRequired: false,
                },
                (origin) => {
                    const p = origin.sourceEntity;
                    if (!p || p.typeId !== "minecraft:player") return { status: CustomCommandStatus.Failure, message: "Run this as a player." };
                    system.run(() => openPanel(/** @type {Player} */ (p)));
                    return { status: CustomCommandStatus.Success };
                }
            )
        );
        hook(() =>
            reg.registerCommand(
                {
                    name: "sf:meteor",
                    description: "Call a meteor down on the block you are looking at",
                    permissionLevel: CommandPermissionLevel.GameDirectors,
                    cheatsRequired: true,
                    optionalParameters: [{ type: CustomCommandParamType.Enum, name: "sf:size" }],
                },
                (origin, size) => {
                    const p = origin.sourceEntity;
                    if (!p || p.typeId !== "minecraft:player") return { status: CustomCommandStatus.Failure, message: "Run this as a player." };
                    system.run(() => {
                        const player = /** @type {Player} */ (p);
                        let target;
                        try {
                            target = player.getBlockFromViewDirection({ maxDistance: 200 })?.block.location;
                        } catch {
                            /* ignore */
                        }
                        if (!target) return msg(player, `${TAG} §cLook at the ground first.`);
                        const err = launchMeteor({ dim: player.dimension, target, size: typeof size === "string" ? size : "medium", shard: "random" });
                        if (err) msg(player, `${TAG} §c${err}`);
                    });
                    return { status: CustomCommandStatus.Success };
                }
            )
        );
    })
);

// Fallbacks: /scriptevent sf:starfall, or type !starfall in chat.
hook(() =>
    system.afterEvents.scriptEventReceive.subscribe((ev) => {
        if (ev.id !== "sf:starfall") return;
        const p = ev.sourceEntity;
        if (p && p.typeId === "minecraft:player") openPanel(/** @type {Player} */ (p));
    })
);
hook(() => {
    const chat = /** @type {any} */ (world.beforeEvents).chatSend;
    chat?.subscribe((/** @type {any} */ ev) => {
        const text = String(ev.message ?? "").trim().toLowerCase();
        if (text !== "!starfall" && text !== "!sf") return;
        ev.cancel = true;
        const p = ev.sender;
        system.run(() => openPanel(p));
    });
});

// ---------------------------------------------------------------------------
// Gameplay events
// ---------------------------------------------------------------------------
hook(() =>
    world.afterEvents.itemUse.subscribe((ev) => {
        if (shardByItem(ev.itemStack?.typeId)) useShard(ev.source, ev.itemStack);
    })
);
hook(() => world.afterEvents.playerBreakBlock.subscribe(onBlockBroken));
hook(() => world.beforeEvents.entityHurt.subscribe(beforeHurt));
hook(() => world.afterEvents.entityHurt.subscribe(afterHurt));
hook(() => world.afterEvents.playerLeave.subscribe((ev) => forget(/** @type {any} */ ({ id: ev.playerId }))));

hook(() =>
    world.afterEvents.playerSpawn.subscribe((ev) => {
        if (!ev.initialSpawn) return;
        const p = ev.player;
        system.runTimeout(() => {
            msg(p, `${TAG} §7Meteors fall here. Find a §dcore§7 in a crater to claim a shard of power.`);
            msg(p, `§8» §7Operators: §f/sf:starfall §7or type §f!starfall §7for the control panel.`);
        }, 80);
    })
);

// ---------------------------------------------------------------------------
// Loops
// ---------------------------------------------------------------------------
let started = false;
function start() {
    if (started) return;
    started = true;
    loadState();
    resetRandomTimer();
    cleanupOrphans();
    system.runInterval(() => hook(passiveTick), 20);
    system.runInterval(() => hook(randomTick), 20);
    system.runInterval(() => hook(auraTickFn), 3);
    system.runInterval(() => hook(hudTick), 4);
    system.runInterval(() => hook(coreBeaconTick), 5);
}

// worldLoad also fires after /reload.
hook(() => world.afterEvents.worldLoad.subscribe(() => start()));
