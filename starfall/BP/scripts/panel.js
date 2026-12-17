// The Starfall control panel (operators only).
import { system } from "@minecraft/server";
import { ActionFormData, ModalFormData, FormCancelationReason } from "@minecraft/server-ui";
import { SHARDS, SIZES, TAG, FRAGMENT_ITEM, COMPASS_ITEM, BLADE_ITEM, shardByKey } from "./config.js";
import { settings, saveSettings, cores, clearCores, removeCoreAt } from "./state.js";
import { launchMeteor, meteorShower, randomMeteorNearPlayer, resetRandomTimer, secondsToRandom, activeMeteors } from "./meteor.js";
import { giveShard } from "./shards.js";
import { msg, players, dimension, groundY, isOp, inventory, fmt, dist, playerSound, blockAt } from "./util.js";
import { ItemStack } from "@minecraft/server";

/** @typedef {import("@minecraft/server").Player} Player */

const DIMS = [
    { id: "minecraft:overworld", label: "Overworld" },
    { id: "minecraft:nether", label: "Nether" },
    { id: "minecraft:the_end", label: "The End" },
];
const CORE_CHOICES = [...SHARDS.map((s) => s.name), "§dRandom shard", "§7No core"];
/** @param {number} i */
function coreFromChoice(i) {
    if (i < SHARDS.length) return SHARDS[i].key;
    return i === SHARDS.length ? "random" : undefined;
}

/**
 * Shows a form, waiting while the player still has chat or another screen open.
 * @param {ActionFormData | ModalFormData} form @param {Player} p
 * @returns {Promise<any>}
 */
async function show(form, p) {
    for (let i = 0; i < 40; i++) {
        const res = await form.show(/** @type {any} */ (p));
        if (res.canceled && res.cancelationReason === FormCancelationReason.UserBusy) {
            await new Promise((r) => system.runTimeout(() => r(undefined), 5));
            continue;
        }
        return res;
    }
    return undefined;
}

/** @param {Player} p */
export function openPanel(p) {
    if (!isOp(p)) {
        msg(p, `${TAG} §cOnly operators can use the Starfall panel.`);
        return;
    }
    playerSound(p, "random.pop", 0.6, 0.7);
    main(p).catch(() => {});
}

/** @param {Player} p */
async function main(p) {
    const next = secondsToRandom();
    const form = new ActionFormData()
        .title("§l§6☄ STARFALL")
        .body(
            "§7Command the sky.\n\n" +
                `§8» §7Meteors in the air: §f${activeMeteors()}\n` +
                `§8» §7Cores waiting in craters: §f${cores.length}\n` +
                `§8» §7Random meteors: ${settings.randomEnabled ? `§aON §8(next in ~${Math.max(0, Math.ceil(next / 60))} min)` : "§cOFF"}\n`
        )
        .button("§l§c☄ Summon Meteor\n§r§8Pick a spot, size and core", "textures/items/fireball")
        .button("§l§d☄ Meteor Shower\n§r§8Rain fire over an area", "textures/items/blaze_powder")
        .button(`§l§6Random Meteors\n§r§8${settings.randomEnabled ? "§2Enabled" : "§4Disabled"}`, "textures/items/clock_item")
        .button("§l§5Shard Vault\n§r§8Shards and Starfall gear", "textures/items/shard_void")
        .button(`§l§bCrater Cores\n§r§8${cores.length} unclaimed`, "textures/items/star_compass")
        .button("§l§7Settings\n§r§8Terrain, chat, PvP, HUD", "textures/ui/settings_glyph_color_2x");
    const res = await show(form, p);
    if (!res || res.canceled || res.selection === undefined) return;
    switch (res.selection) {
        case 0:
            return summon(p);
        case 1:
            return shower(p);
        case 2:
            return random(p);
        case 3:
            return vault(p);
        case 4:
            return coreList(p);
        case 5:
            return settingsForm(p);
    }
}

/** @param {unknown} raw @param {number} fallback */
function num(raw, fallback) {
    const n = Number(String(raw ?? "").trim());
    return Number.isFinite(n) && String(raw ?? "").trim() !== "" ? Math.floor(n) : Math.floor(fallback);
}

/** @param {Player} p */
async function summon(p) {
    const loc = p.location;
    const dimIndex = Math.max(0, DIMS.findIndex((d) => d.id === p.dimension.id));
    const others = players().filter((o) => o.id !== p.id);
    const targets = ["Where I'm looking", "My position", "Coordinates below", ...others.map((o) => `Player: ${o.name}`)];
    const form = new ModalFormData()
        .title("§l§c☄ Summon Meteor")
        .dropdown("§6Target", targets, { defaultValueIndex: 0 })
        .textField("§7X", "e.g. 120", { defaultValue: `${Math.floor(loc.x)}` })
        .textField("§7Y §8(snapped to the ground)", "e.g. 70", { defaultValue: `${Math.floor(loc.y)}` })
        .textField("§7Z", "e.g. -40", { defaultValue: `${Math.floor(loc.z)}` })
        .dropdown("§7Dimension §8(for coordinates)", DIMS.map((d) => d.label), { defaultValueIndex: dimIndex })
        .dropdown("§6Size", SIZES.map((s) => s.label), { defaultValueIndex: 1 })
        .dropdown("§6Core inside", CORE_CHOICES, { defaultValueIndex: SHARDS.length })
        .submitButton("§l☄ LAUNCH");
    const res = await show(form, p);
    if (!res || res.canceled || !res.formValues) return;
    const v = res.formValues;
    const mode = Number(v[0]);
    let dim = p.dimension;
    let target;
    if (mode === 0) {
        try {
            const hit = p.getBlockFromViewDirection({ maxDistance: 200 });
            if (hit) target = hit.block.location;
        } catch {
            /* ignore */
        }
        if (!target) return msg(p, `${TAG} §cYou are not looking at any ground within 200 blocks.`);
    } else if (mode === 1) {
        const y = groundY(dim, Math.floor(loc.x), Math.floor(loc.z), loc.y + 2, loc.y - 40);
        target = { x: Math.floor(loc.x), y: y ?? Math.floor(loc.y) - 1, z: Math.floor(loc.z) };
    } else if (mode === 2) {
        dim = dimension(DIMS[Number(v[4])]?.id ?? "overworld") ?? dim;
        const x = num(v[1], loc.x);
        const yHint = num(v[2], loc.y);
        const z = num(v[3], loc.z);
        const y = groundY(dim, x, z, yHint + 30, yHint - 60);
        target = { x, y: y ?? yHint, z };
    } else {
        const o = others[mode - 3];
        if (!o) return msg(p, `${TAG} §cThat player left.`);
        dim = o.dimension;
        const ol = o.location;
        const y = groundY(dim, Math.floor(ol.x), Math.floor(ol.z), ol.y + 2, ol.y - 40);
        target = { x: Math.floor(ol.x), y: y ?? Math.floor(ol.y) - 1, z: Math.floor(ol.z) };
    }
    const err = launchMeteor({ dim, target, size: SIZES[Number(v[5])]?.key, shard: coreFromChoice(Number(v[6])) });
    if (err) msg(p, `${TAG} §c${err}`);
    else msg(p, `${TAG} §aMeteor launched at §f${fmt(target)}§a.`);
}

/** @param {Player} p */
async function shower(p) {
    const form = new ModalFormData()
        .title("§l§d☄ Meteor Shower")
        .dropdown("§6Center", ["My position", ...players().filter((o) => o.id !== p.id).map((o) => `Player: ${o.name}`)], { defaultValueIndex: 0 })
        .slider("§7Meteors", 3, 40, { valueStep: 1, defaultValue: 12 })
        .slider("§7Radius (blocks)", 16, 160, { valueStep: 8, defaultValue: 64 })
        .slider("§7Chance of a core (%)", 0, 100, { valueStep: 5, defaultValue: 20 })
        .submitButton("§l☄ BEGIN");
    const res = await show(form, p);
    if (!res || res.canceled || !res.formValues) return;
    const v = res.formValues;
    const others = players().filter((o) => o.id !== p.id);
    const center = Number(v[0]) === 0 ? p : others[Number(v[0]) - 1] ?? p;
    meteorShower(center.dimension, center.location, Number(v[1]), Number(v[2]), Number(v[3]));
}

/** @param {Player} p */
async function random(p) {
    const form = new ModalFormData()
        .title("§l§6Random Meteors")
        .toggle("§6Enabled", { defaultValue: settings.randomEnabled })
        .slider("§7Average minutes between meteors", 1, 120, { valueStep: 1, defaultValue: settings.randomMinutes })
        .slider("§7Max distance from a player", 32, 256, { valueStep: 8, defaultValue: settings.randomRadius })
        .slider("§7Chance of a core (%)", 0, 100, { valueStep: 5, defaultValue: settings.randomCoreChance })
        .dropdown("§7Largest size", SIZES.map((s) => s.label), { defaultValueIndex: settings.randomMaxSize })
        .toggle("§cLaunch one right now", { defaultValue: false })
        .submitButton("§lSave");
    const res = await show(form, p);
    if (!res || res.canceled || !res.formValues) return;
    const v = res.formValues;
    settings.randomEnabled = v[0] === true;
    settings.randomMinutes = Number(v[1]);
    settings.randomRadius = Number(v[2]);
    settings.randomCoreChance = Number(v[3]);
    settings.randomMaxSize = Number(v[4]);
    saveSettings();
    resetRandomTimer();
    msg(p, `${TAG} §7Random meteors ${settings.randomEnabled ? `§aenabled §7(about every §f${settings.randomMinutes}§7 min)` : "§cdisabled"}§7.`);
    if (v[5] === true) {
        const err = randomMeteorNearPlayer();
        if (err) msg(p, `${TAG} §c${err}`);
    }
}

/** @param {Player} p */
async function vault(p) {
    const form = new ActionFormData().title("§l§5Shard Vault").body("§7Take what you need.");
    for (const s of SHARDS) form.button(`${s.name}\n§r§8${s.ability}`, `textures/items/shard_${s.key}`);
    form.button("§l§6All five shards", "textures/items/nether_star");
    form.button("§l§dStar Compass\n§r§8Points to the nearest core", "textures/items/star_compass");
    form.button("§l§6Meteorite Blade", "textures/items/meteorite_blade");
    form.button("§l§7Meteorite Fragments §8x16", "textures/items/meteorite_fragment");
    const res = await show(form, p);
    if (!res || res.canceled || res.selection === undefined) return;
    const i = res.selection;
    const inv = inventory(p);
    if (i < SHARDS.length) giveShard(p, SHARDS[i]);
    else if (i === SHARDS.length) SHARDS.forEach((s) => giveShard(p, s));
    else {
        const id = [COMPASS_ITEM, BLADE_ITEM, FRAGMENT_ITEM][i - SHARDS.length - 1];
        try {
            inv?.addItem(new ItemStack(id, id === FRAGMENT_ITEM ? 16 : 1));
        } catch {
            /* ignore */
        }
    }
    playerSound(p, "random.orb", 0.7, 1.2);
}

/** @param {Player} p */
async function coreList(p) {
    const form = new ActionFormData().title("§l§bCrater Cores");
    const list = [...cores].sort((a, b) => (a.dim === p.dimension.id ? dist(p.location, a) : 1e9) - (b.dim === p.dimension.id ? dist(p.location, b) : 1e9));
    form.body(list.length ? "§7Pick a core to teleport above it." : "§7No cores are waiting. Summon a meteor with a core inside!");
    for (const c of list.slice(0, 25)) {
        const s = shardByKey(c.key);
        const d = c.dim === p.dimension.id ? `${Math.round(dist(p.location, c))}m` : c.dim.replace("minecraft:", "");
        form.button(`${s ? s.name : c.key}\n§r§8${fmt(c)} §7(${d})`, s ? `textures/items/shard_${s.key}` : undefined);
    }
    if (list.length) form.button("§l§cForget all cores\n§r§8Blocks stay, beacons stop");
    const res = await show(form, p);
    if (!res || res.canceled || res.selection === undefined) return;
    if (res.selection >= Math.min(25, list.length)) {
        clearCores();
        msg(p, `${TAG} §7All cores forgotten.`);
        return;
    }
    const c = list[res.selection];
    const dim = dimension(c.dim);
    if (!dim) return;
    try {
        p.teleport({ x: c.x + 0.5, y: c.y + 3, z: c.z + 2.5 }, { dimension: dim, facingLocation: { x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 } });
    } catch {
        msg(p, `${TAG} §cCould not teleport there.`);
        return;
    }
    // Clean up a stale record if the block is gone.
    system.runTimeout(() => {
        const b = blockAt(dim, c);
        if (b && !b.typeId.startsWith("sf:core_")) removeCoreAt(c.dim, c);
    }, 20);
}

/** @param {Player} p */
async function settingsForm(p) {
    const form = new ModalFormData()
        .title("§l§7Settings")
        .toggle("§6Craters reshape terrain §8(off: explosion only, shard drops as an item)", { defaultValue: settings.griefing })
        .toggle("§6Chat announcements with coordinates", { defaultValue: settings.announce })
        .toggle("§6Shard abilities can hurt players", { defaultValue: settings.pvp })
        .toggle("§6Shard HUD on the action bar", { defaultValue: settings.hud })
        .submitButton("§lSave");
    const res = await show(form, p);
    if (!res || res.canceled || !res.formValues) return;
    const v = res.formValues;
    settings.griefing = v[0] === true;
    settings.announce = v[1] === true;
    settings.pvp = v[2] === true;
    settings.hud = v[3] === true;
    saveSettings();
    msg(p, `${TAG} §aSettings saved.`);
}
