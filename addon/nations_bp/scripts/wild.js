// The button in the middle of the lobby: a trip to a random place in the free
// lands, to gather things before choosing a nation. With its floating text.
import { world, system } from "@minecraft/server";
import { ICON, NATION_EDGE, WILD_COOLDOWN_SEC } from "./config.js";
import { OVERWORLD, bounds, zoneAt } from "./geo.js";
import { openArea } from "./blocks.js";
import { groundAt } from "./terrain.js";
import { claims, meta } from "./store.js";
import { inCombat } from "./protect.js";
import { siteReady } from "./sites.js";

const HOLO = "nations:hologram";
const TEXT = `${ICON.globe} §b§lالانتقال العشوائي§r ${ICON.globe}\n§fاضغط الزر وتنتقل لمكان عشوائي بالعالم\n§eاجمع موارد قبل ما تختار دولتك\n§7الرجوع: الجواز أو §f/hub`;

const FIRM = /^minecraft:(grass_block|dirt|coarse_dirt|podzol|mycelium|sand|red_sand|gravel|stone|snow|mud|moss_block|.*terracotta|sandstone|red_sandstone|andesite|diorite|granite|calcite|tuff|deepslate)$/;
const FREE = /:(air|short_grass|tall_grass|fern|large_fern|snow_layer|dandelion|poppy|cornflower|azure_bluet|oxeye_daisy|allium|.*tulip|sunflower|lilac|peony|rose_bush|short_dry_grass|tall_dry_grass|leaf_litter|wildflowers|bush|firefly_bush)$/;

/** Somewhere to stand in this chunk, or undefined. */
function foothold(dim, x0, z0) {
  for (const [dx, dz] of [[8, 8], [3, 3], [12, 4], [4, 12], [12, 12], [8, 2], [2, 8], [14, 8]]) {
    const b = groundAt(dim, x0 + dx, z0 + dz);
    if (!b || b.y < 62 || !FIRM.test(b.typeId)) continue;
    const up = b.above(), top = up?.above();
    if (up && top && FREE.test(up.typeId) && FREE.test(top.typeId)) return { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 };
  }
}
/** Corner of a random chunk in the free lands that no nation owns. */
export function randomChunk() {
  const { lo, hi } = bounds();
  for (;;) {
    const pick = () => lo + 160 + Math.floor(Math.random() * (hi - lo - 320));
    const x = pick() & ~15, z = pick() & ~15;
    if (Math.max(Math.abs(x), Math.abs(z)) < NATION_EDGE + 48) continue;
    const zone = zoneAt(x + 8, z + 8);
    if (zone.kind === "sector" && !claims[zone.sector]) return [x, z];
  }
}

const busy = new Set(), last = new Map();
export const forgetTrip = (id) => { busy.delete(id); };
// places are found a few at a time, so a crowd at the button does not make the
// server generate dozens of chunks in the same moment
let searching = 0;
const MAX_SEARCH = 3;

export async function randomTrip(player) {
  const id = player.id;
  if (busy.has(id)) return;
  const fight = inCombat(id), rest = Math.ceil(((last.get(id) ?? 0) + WILD_COOLDOWN_SEC * 1000 - Date.now()) / 1000);
  if (fight) return player.sendMessage(`§cانت بقتال! انتظر ${fight} ثانية.`);
  if (rest > 0) return player.sendMessage(`§eانتظر ${rest} ثانية وتكدر تنتقل مرة ثانية.`);
  busy.add(id);
  const here = () => player.isValid && busy.has(id) && zoneAt(Math.floor(player.location.x), Math.floor(player.location.z), player.dimension.id).kind === "hub";
  player.onScreenDisplay.setTitle("§bالانتقال العشوائي", { fadeInDuration: 5, stayDuration: 60, fadeOutDuration: 10, subtitle: "§7ندورلك مكان زين..." });
  player.playSound("block.beacon.activate", { volume: 0.6 });
  try {
    while (searching >= MAX_SEARCH && here()) await system.waitTicks(10);
    if (!here()) return;
    searching++;
    try {
      const dim = world.getDimension(OVERWORLD);
      for (let tries = 0; tries < 8 && here(); tries++) {
        const [x, z] = randomChunk(), close = await openArea(dim, x, z, x + 15, z + 15);
        try {
          const to = foothold(dim, x, z);
          if (!to) continue; // sea or something odd: look elsewhere
          if (!here()) return;
          player.teleport(to, { dimension: dim });
          player.addEffect("resistance", 200, { amplifier: 4, showParticles: false });
          last.set(id, Date.now());
          player.playSound("mob.endermen.portal");
          player.onScreenDisplay.setTitle("§aأرض حرة", { fadeInDuration: 5, stayDuration: 60, fadeOutDuration: 10, subtitle: `§f${Math.floor(to.x)}, ${Math.floor(to.z)} §7- اجمع مواردك` });
          player.sendMessage(`${ICON.globe} §7انت بالأراضي الحرة، وهنا ماكو حماية. ترجع للوبي بـ §f/hub§7 أو من الجواز، وبعدها اختار دولتك.`);
          await system.waitTicks(40); // the player's own chunks take over
          return;
        } finally {
          close();
        }
      }
    } finally {
      searching--;
    }
    if (player.isValid) player.sendMessage("§cما لگينا مكان مناسب، اضغط الزر مرة ثانية.");
  } finally {
    busy.delete(id);
  }
}

/** Keeps exactly one floating text over the button, whatever happens to it. */
function hologram() {
  const y = meta.sites.hub?.y;
  if (!meta.extras || !siteReady("hub") || y === undefined) return;
  const dim = world.getDimension(OVERWORLD), at = { x: 0.5, y: y + 4.6, z: 0.5 };
  if (!dim.isChunkLoaded(at)) return;
  const [one = dim.spawnEntity(HOLO, at), ...more] = dim.getEntities({ type: HOLO });
  for (const e of more) e.remove();
  if (one.nameTag !== TEXT) one.nameTag = TEXT;
  const l = one.location;
  if (Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z) > 0.1) one.teleport(at);
}

export function installWild() {
  world.afterEvents.buttonPush.subscribe(({ block, source, dimension }) => {
    const y = meta.sites.hub?.y;
    if (source?.typeId !== "minecraft:player" || dimension.id !== OVERWORLD || !meta.extras) return;
    if (Math.abs(block.x) + Math.abs(block.z) !== 1 || block.y !== y + 2) return;
    randomTrip(/** @type {any} */ (source)).catch((e) => console.warn(`[nations] trip: ${e}\n${e?.stack ?? ""}`));
  });
  system.runInterval(() => {
    try {
      hologram();
    } catch (e) {
      console.warn(`[nations] hologram: ${e}`);
    }
  }, 100);
}
