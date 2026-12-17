// Saved world state: settings and the list of cores still waiting in craters.
import { world } from "@minecraft/server";

const SETTINGS_KEY = "sf:settings";
const CORES_KEY = "sf:cores";

export const settings = {
    griefing: true, // craters reshape terrain
    announce: true, // chat messages with coordinates
    pvp: false, // abilities may hurt other players
    hud: true, // action bar while holding a shard
    randomEnabled: false,
    randomMinutes: 15,
    randomRadius: 80,
    randomCoreChance: 35, // percent
    randomMaxSize: 2, // index in SIZES
};

/** @typedef {{dim:string, x:number, y:number, z:number, key:string, t:number}} CoreRecord */
/** @type {CoreRecord[]} */
export let cores = [];

export function loadState() {
    try {
        const raw = world.getDynamicProperty(SETTINGS_KEY);
        if (typeof raw === "string") Object.assign(settings, JSON.parse(raw));
    } catch {
        /* keep defaults */
    }
    try {
        const raw = world.getDynamicProperty(CORES_KEY);
        if (typeof raw === "string") cores = JSON.parse(raw).filter((c) => c && typeof c.x === "number");
    } catch {
        cores = [];
    }
}

export function saveSettings() {
    try {
        world.setDynamicProperty(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
        /* ignore */
    }
}

export function saveCores() {
    try {
        // Keep the newest 60 so the property never grows without bound.
        if (cores.length > 60) cores = cores.slice(-60);
        world.setDynamicProperty(CORES_KEY, JSON.stringify(cores));
    } catch {
        /* ignore */
    }
}

/** @param {CoreRecord} core */
export function addCore(core) {
    cores.push(core);
    saveCores();
}

/** @param {string} dim @param {{x:number,y:number,z:number}} loc */
export function removeCoreAt(dim, loc) {
    const before = cores.length;
    cores = cores.filter((c) => !(c.dim === dim && c.x === loc.x && c.y === loc.y && c.z === loc.z));
    if (cores.length !== before) saveCores();
    return before !== cores.length;
}

export function clearCores() {
    cores = [];
    saveCores();
}
