// Homes, visits to other players and the way back to where you died.
import { inDuel } from "./duel.js";
import { world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { MAX_HOMES, ASK_SEC } from "./config.js";
import { zoneAt } from "./geo.js";
import { rec, savePlayer } from "./store.js";
import { ownerAt } from "./protect.js";
import { say, no } from "./notice.js";
import { warOf } from "./politics.js";
import { countdown, moveTo } from "./travel.js";
import { showLatest } from "./chest.js";
import { List } from "./look.js";
import { closed } from "./settings.js";
import { hallAt } from "./trial.js";

const spotOf = (player) => ({ x: Math.floor(player.location.x), y: Math.floor(player.location.y), z: Math.floor(player.location.z), d: player.dimension.id });
/** Your own nation and land nobody owns; never the lobby, an arena or somebody else's nation. */
export function mayStay(player, s) {
  const zone = zoneAt(s.x, s.z, s.d), owner = ownerAt(zone);
  if (["void", "hub", "arena", "fence"].includes(zone.kind)) return false;
  return !owner || owner === rec(player).nat;
}
const go = (player, s, what) => countdown(player, () => {
  if (!mayStay(player, s)) return "§cهالمكان صار بأرض مو إلك.";
  moveTo(player, { x: s.x + 0.5, y: s.y, z: s.z + 0.5 }, { dimension: world.getDimension(s.d) });
  return what;
});

/* ---------- homes ---------- */

export function setHomeHere(player, name) {
  if (closed(player, "homes")) return;
  const p = rec(player), n = String(name ?? "").trim().slice(0, 16) || "بيتي", homes = (p.homes ??= {});
  if (!mayStay(player, spotOf(player))) return no(player, "البيت لازم يكون بأرض دولتك أو بأرض مفتوحة.");
  if (!Object.hasOwn(homes, n) && Object.keys(homes).length >= MAX_HOMES) return no(player, `الحد ${MAX_HOMES} بيوت. احذف واحد من /home.`);
  homes[n] = spotOf(player);
  savePlayer(player.id);
  say(player, `§aانحفظ البيت §f${n}§a. ارجعله بـ §f/home`);
}
export async function openHomes(player, name) {
  if (closed(player, "homes")) return;
  const p = rec(player), homes = (p.homes ??= {}), names = Object.keys(homes);
  if (name && Object.hasOwn(homes, name)) return go(player, homes[name], "");
  const f = new List().title("بيوتي").body(`§7عندك ${names.length}/${MAX_HOMES}`);
  for (const n of names) f.button(`§1${n}\n§8${homes[n].x}, ${homes[n].y}, ${homes[n].z}`, "textures/items/bed_red");
  f.button("§2حفظ مكاني الحالي كبيت", "textures/items/map_filled");
  if (names.length) f.button("§4حذف بيت", "textures/ui/cancel");
  const r = await showLatest(player, f);
  if (!r || r.selection === undefined) return;
  if (r.selection < names.length) return homes[names[r.selection]] && go(player, homes[names[r.selection]], "");
  if (r.selection === names.length) {
    const t = await showLatest(player, new ModalFormData().title("بيت جديد").textField("اسم البيت", "بيتي").submitButton("حفظ"));
    if (t && !t.canceled) setHomeHere(player, t.formValues?.[0]);
    return;
  }
  const d = new List().title("حذف بيت").body("");
  for (const n of names) d.button(`§4${n}`);
  const t = await showLatest(player, d);
  if (!t || t.selection === undefined) return;
  delete homes[names[t.selection]];
  savePlayer(player.id);
  say(player, "§aانحذف البيت.");
}

/* ---------- visits ---------- */

/** who was asked -> the newest request @type {Map<string, {from: string, here: boolean, until: number}>} */
const asks = new Map();
export const forgetAsks = (id) => asks.delete(id);
const online = (id) => world.getAllPlayers().find((p) => p.id === id);
export function byName(name) {
  const n = String(name).trim().replace(/^@/, "").toLowerCase(), all = world.getAllPlayers();
  const part = all.filter((p) => p.name.toLowerCase().startsWith(n));
  return all.find((p) => p.name.toLowerCase() === n) ?? (n && part.length === 1 ? part[0] : undefined);
}

export function askVisit(player, target, here = false) {
  if (closed(player, "visits")) return;
  if (!target || target.id === player.id) return no(player, "ما لگيت هذا اللاعب متصل.");
  const old = asks.get(target.id);
  if (old && old.until > Date.now() && old.from !== player.id) return say(player, "§eعنده طلب ثاني هسه، حاول بعد شوية.");
  if (old && old.until > Date.now()) return say(player, "§eطلبك واصل، انتظر رده.");
  asks.set(target.id, { from: player.id, here, until: Date.now() + ASK_SEC * 1000 });
  say(player, `§aانرسل الطلب إلى §f${target.name}`);
  target.sendMessage(`§b${player.name} §7${here ? "يريدك تنتقل يمه" : "يريد ينتقل يمك"}. §fاكتب §a/tpaccept §fأو §c/tpdeny §8(${ASK_SEC} ثانية)`);
  target.playSound("random.orb");
}
export function answer(player, yes) {
  if (closed(player, "visits")) return;
  const a = asks.get(player.id), from = a && online(a.from);
  asks.delete(player.id);
  if (!a || a.until < Date.now() || !from) return no(player, "ماكو طلب ينتظر.");
  if (!yes) return no(from, `${player.name} رفض طلبك.`);
  const mover = a.here ? player : from, goal = a.here ? from : player;
  say(from, `§a${player.name} وافق على طلبك.`);
  countdown(mover, () => {
    if (!goal.isValid) return "§cاللاعب طلع من السيرفر.";
    if (inDuel(mover.id) || inDuel(goal.id)) return "§cواحد منكم بالفعالية هسه.";
    const l = goal.location, kind = zoneAt(Math.floor(l.x), Math.floor(l.z), goal.dimension.id).kind;
    if (kind === "arena" || kind === "void" || hallAt(l)) return "§cاللاعب بمكان ما ينتقلون إله.";
    moveTo(mover, l, { dimension: goal.dimension });
    return "";
  });
}
export async function openVisits(player) {
  if (closed(player, "visits")) return;
  const others = world.getAllPlayers().filter((p) => p.id !== player.id);
  if (!others.length) return no(player, "ماكو لاعبين غيرك متصلين.");
  const f = new ModalFormData().title("زيارة لاعب").dropdown("اللاعب", others.map((p) => p.name)).toggle("هو يجي يمي (بدل ما أروح يمه)", { defaultValue: false }).submitButton("إرسال الطلب");
  const r = await showLatest(player, f);
  if (!r || r.canceled) return;
  const t = others[Number(r.formValues?.[0])];
  askVisit(player, t?.isValid ? t : undefined, !!r.formValues?.[1]);
}

/* ---------- back to where you died ---------- */

export function openBack(player) {
  if (closed(player, "back")) return;
  const p = rec(player), s = p.back;
  if (!s) return no(player, "ماكو مكان موت محفوظ.");
  if (p.nat && warOf(p.nat)?.phase === "on") return no(player, "ما يشتغل وقت الحرب.");
  if (!mayStay(player, s)) return no(player, "متت بمكان ما تكدر ترجعله (لوبي أو أرينا أو أرض دولة ثانية).");
  go(player, s, "§aرجعت لمكان موتك.");
}
export function installVisits() {
  world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
    const p = rec(/** @type {any} */ (deadEntity)), s = spotOf(deadEntity);
    if (["void", "arena", "hub"].includes(zoneAt(s.x, s.z, s.d).kind)) return;
    p.back = s;
    savePlayer(deadEntity.id);
  }, { entityTypes: ["minecraft:player"] });
}
