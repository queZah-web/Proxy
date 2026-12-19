// Surface weather. The stable script API has no weather getter, so the
// current weather is tracked from events and stored on the world.
import { world } from "@minecraft/server";

const WEATHER_KEY = "bz:weather";

export function initWeatherTracking() {
  world.afterEvents.weatherChange.subscribe((e) => {
    if (e.dimension === "minecraft:overworld" || e.dimension === "overworld") {
      world.setDynamicProperty(WEATHER_KEY, e.newWeather);
    }
  });
}

/** Rain or thunder on the surface = toxic storm. */
export function isStorm() {
  const w = world.getDynamicProperty(WEATHER_KEY);
  return w === "Rain" || w === "Thunder";
}

/** -1 (midnight) .. 1 (noon). */
export function sunHeight() {
  return Math.sin((world.getTimeOfDay() / 24000) * Math.PI * 2);
}
