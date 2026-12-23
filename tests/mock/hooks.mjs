import { registerHooks } from "node:module";
const map = { "@minecraft/server": "./server.mjs", "@minecraft/server-ui": "./server-ui.mjs" };
registerHooks({
  resolve: (s, c, next) => (map[s] ? { url: new URL(map[s], import.meta.url).href, shortCircuit: true } : next(s, c)),
  load: (u, c, next) => next(u, u.includes("/scripts/") ? { ...c, format: "module" } : c),
});
