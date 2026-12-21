// BELOW ZERO — The Last World
// Entry point: wires events and runs the survival loop.
import { system, world } from "@minecraft/server";
import { TICK_INTERVAL } from "./config.js";
import { ensureBunker } from "./bunker.js";
import { initWeatherTracking } from "./environment.js";
import { initItems } from "./items.js";
import { initMobs } from "./mobs.js";
import { structureTick } from "./structures/sites.js";
import { cityTick } from "./world/cities.js";
import { isMap } from "./world/mapmode.js";
import { initMapSpawns } from "./world/mapspawn.js";
import { forgetHud } from "./hud.js";
import { gridTick } from "./power/grid.js";
import { initMachineInteraction, registerMachineComponent } from "./power/interact.js";
import { colonyTick, initColonyEvents, registerColonyComponent } from "./colony/colony.js";
import { initSurvivorDialogs } from "./colony/survivors.js";
import { eventsTick } from "./events.js";
import { initRover, roverTick } from "./rover.js";
import { flush } from "./power/registry.js";
import { registerSieveComponent } from "./tools/sieve.js";
import { initHammers } from "./tools/hammer.js";
import { RECIPES } from "./lang/names.js";
import { forget, resetState, saveState } from "./state.js";
import { clearFog, forgetMemory, survivalStep } from "./survival.js";


system.beforeEvents.startup.subscribe((e) => {
  registerMachineComponent(e);
  registerColonyComponent(e);
  registerSieveComponent(e);
});

initHammers();
initMachineInteraction();

initWeatherTracking();
initItems();
initMobs();
initSurvivorDialogs();
initColonyEvents();
initRover();
initMapSpawns();

/** Show every recipe of the mod in the recipe book right away. */
function unlockRecipes(player) {
  for (const r of RECIPES) {
    try {
      player.runCommand(`recipe give @s belowzero:${r.id}`);
    } catch {
      // older game without /recipe: AlwaysUnlocked in the recipe files still applies
    }
  }
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) {
    isMap(); // decide map mode (and its seed) before anything is placed
    unlockRecipes(player);
    clearFog(player);
    ensureBunker(player);
  } else {
    // Respawn after death: fresh body, but some of the dose lingers.
    resetState(player, 0.25);
    clearFog(player);
  }
});

world.afterEvents.entityDie.subscribe(
  ({ deadEntity }) => {
    if (deadEntity.typeId === "minecraft:player") forgetMemory(deadEntity.id);
  },
  { entityTypes: ["minecraft:player"] },
);

world.beforeEvents.playerLeave.subscribe(({ player }) => {
  const id = player.id;
  try {
    saveState(player);
  } catch {
    // leaving players may already be partly gone
  }
  system.run(() => {
    forget(id);
    forgetMemory(id);
    forgetHud(id);
  });
});

let ticks = 0;
system.runInterval(() => {
  ticks++;
  try {
    gridTick();
  } catch (err) {
    console.warn(`[BELOW ZERO] grid tick failed: ${err}`);
  }
  if (ticks % 5 === 0) flush();
  try {
    eventsTick();
    roverTick();
  } catch (err) {
    console.warn(`[BELOW ZERO] events tick failed: ${err}`);
  }
  try {
    colonyTick();
  } catch (err) {
    console.warn(`[BELOW ZERO] colony tick failed: ${err}`);
  }
  if (ticks % 2 === 0) {
    try {
      structureTick();
    } catch (err) {
      console.warn(`[BELOW ZERO] structure tick failed: ${err}`);
    }
    try {
      cityTick();
    } catch (err) {
      console.warn(`[BELOW ZERO] city tick failed: ${err}`);
    }
  }
  for (const player of world.getAllPlayers()) {
    try {
      survivalStep(player);
    } catch (err) {
      console.warn(`[BELOW ZERO] survival step failed for ${player.name}: ${err}`);
    }
  }
}, TICK_INTERVAL);

console.log("[BELOW ZERO] loaded");
