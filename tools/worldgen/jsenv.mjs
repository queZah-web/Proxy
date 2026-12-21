// Prepare a copy of the add-on's scripts that runs in node against the mock
// in ./mock, and load modules from it.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..");
export const OUT = join(HERE, "out");
const JS = join(OUT, "js");

export function customBlocks() {
  return readdirSync(join(ROOT, "packs/BP/blocks")).map(
    (f) => JSON.parse(readFileSync(join(ROOT, "packs/BP/blocks", f), "utf8"))["minecraft:block"].description.identifier,
  );
}

/** world: the object the mock records into (see mock/server.js). */
export async function loadScripts(world, modules) {
  rmSync(JS, { recursive: true, force: true });
  mkdirSync(JS, { recursive: true });
  cpSync(join(ROOT, "packs/BP/scripts"), join(JS, "scripts"), { recursive: true });
  for (const [name, file] of [["server", "server.js"], ["server-ui", "server-ui.js"]]) {
    const dir = join(JS, "node_modules/@minecraft", name);
    mkdirSync(dir, { recursive: true });
    cpSync(join(HERE, "mock", file), join(dir, "index.js"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `@minecraft/${name}`, type: "module", main: "index.js" }));
  }
  writeFileSync(join(JS, "package.json"), JSON.stringify({ type: "module" }));
  globalThis.bzWorld = { statesFile: join(HERE, "block_states.json"), customBlocks: customBlocks(), ...world };
  const server = await import(pathToFileURL(join(JS, "node_modules/@minecraft/server/index.js")).href);
  server.world.setDynamicProperty("bz:map", true);
  const mm = await import(pathToFileURL(join(JS, "scripts/world/mapmode.js")).href);
  server.world.setDynamicProperty("bz:seed", mm.MAP_SEED);
  const out = { server, mapmode: mm };
  for (const [k, m] of Object.entries(modules)) out[k] = await import(pathToFileURL(join(JS, "scripts", m)).href);
  return out;
}
