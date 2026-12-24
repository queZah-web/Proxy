// Floating texts: over the buttons, and the two boards with the wealth of the
// nations and the waves their people reached. One text is looked at every half
// second, in turn, and only where somebody is near; it is sent when it changed.
import { world, system } from "@minecraft/server";
import { NATIONS, TOWERS, WAVES, ICON, EVENT, DUEL_TOTEM_SEC } from "./config.js";
import { OVERWORLD } from "./geo.js";
import { Plan } from "./blocks.js";
import { meta, players } from "./store.js";
import { exact } from "./look.js";
import { order, wealth } from "./board.js";
import { siteReady } from "./sites.js";
import { BOARDS } from "./lobby.js";
import { BOARD } from "./nations.js";
import { STAND } from "./tower.js";
import { ranking, waveOf } from "./trial.js";
import { isOff } from "./settings.js";
import { EVENT_TEXT, RINGS } from "./event.js";
import { duelText } from "./duel.js";
import { HALL } from "./endhall.js";

const HOLO = "nations:hologram";
const RANK = ["§6", "§f", "§n"];
const place = (i) => `${RANK[i] ?? "§7"}#${i + 1}`;
const cut = (s) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);

const richText = () => `${ICON.coin} §6§lثروة الدول§r ${ICON.coin}\n${order.map((id, i) => { const n = NATIONS.find((v) => v.id === id); return `${place(i)} ${n?.glyph} ${n?.c}${n?.name} §a$${exact(wealth.get(id) ?? 0, 1e12)}`; }).join("\n")}`;
/** Both towers in one table: the nation's best waves, light and dark. */
function waveText() {
  const [a, b] = TOWERS.map((T) => new Map(ranking(T).map((r) => [r.n.id, r])));
  const list = NATIONS.map((n) => ({ n, a: a.get(n.id)?.best ?? 0, b: b.get(n.id)?.best ?? 0 })).sort((x, y) => y.a + y.b - x.a - x.b);
  return `${ICON.sword} §6§lموجات الأبراج§r ${ICON.sword}\n§bالنور §8| §cالظلام\n${list.map(({ n, a: x, b: y }, i) => `${place(i)} ${n.glyph} ${n.c}${n.name} §b${x} §8| §c${y}`).join("\n")}`;
}
function nationText(n) {
  const people = [...players.values()].filter((p) => p.nat === n.id).sort((x, y) => waveOf(y, "light") + waveOf(y, "dark") - waveOf(x, "light") - waveOf(x, "dark")).slice(0, 10);
  return `${n.glyph} ${n.c}§l${n.name}§r ${n.glyph}\n§7الثروة §a$${exact(wealth.get(n.id) ?? 0, 1e12)} §8| §7المركز §e#${order.indexOf(n.id) + 1}\n§7موجات الأعضاء: §bالنور §8| §cالظلام\n${people.map((p) => `§f${cut(p.name)} §b${waveOf(p, "light")} §8| §c${waveOf(p, "dark")}`).join("\n") || "§8ماكو أعضاء بعد"}`;
}
const towerText = (T) => {
  const top = ranking(T)[0];
  return `${ICON.star} ${T.c}§l${T.name}§r ${ICON.star}\n§f${WAVES} موجة §8| ${T.soft ? "§aأغراضك تبقى وياك" : "§cتموت = تطيح أغراضك"}\n${top.best ? `§7الأعلى: ${top.n.glyph} ${top.n.c}${top.n.name} §e${top.best} §8${cut(top.name)}` : "§7ماكو أحد صعد بعد"}\n${isOff(T.id) ? "§cمغلق هسه" : "§eاضغط الزر للدخول"}`;
};
const endText = () => `${ICON.star} §d§lبوابة الإيند§r ${ICON.star}\n${isOff("end") ? "§cمغلقة هسه\n§7تنفتح من الإدارة بس" : "§aمفتوحة\n§eادخل البوابة"}`;
const wildText = () => `${ICON.globe} §b§lالانتقال العشوائي§r ${ICON.globe}\n§fاضغط الزر وتنتقل لمكان عشوائي بالعالم\n§eاجمع موارد قبل ما تختار دولتك\n§7الرجوع: الجواز أو §f/hub`;

const eventText = () => `${ICON.star} §d§lساحة الفعاليات§r ${ICON.star}\n${duelText()}\n§7الرجوع: الجواز أو §f/hub`;

const middleText = () => `${ICON.star} §6§lتوتم المنتصف§r ${ICON.star}\n${isOff("totem") ? "§cطافي هسه" : `§fكل ${DUEL_TOTEM_SEC === 60 ? "دقيقة" : `${DUEL_TOTEM_SEC} ثانية`} ينزل توتم واحد هنا\n§eأول واحد يوصل ياخذه`}`;

/** @type {{tag: string, site: string, at: () => {x: number, y: number, z: number}, text: () => string}[]} */
const TEXTS = [
  { tag: "h_wild", site: "hub", at: () => spot("hub", 0, 4.6, 0), text: wildText },
  { tag: "h_rich", site: "hub", at: () => spot("hub", BOARDS[0][0], 5.4, BOARDS[0][1]), text: richText },
  { tag: "h_wave", site: "hub", at: () => spot("hub", BOARDS[1][0], 5.4, BOARDS[1][1]), text: waveText },
  { tag: "h_end", site: "hub", at: () => spot("hub", 0, 2.4, 22), text: endText },
  { tag: "h_end2", site: "hub", at: () => spot("hub", HALL.x, HALL.portal + 2.6, HALL.z), text: endText },
  { tag: "h_event", site: "event", at: () => spot("event", EVENT.x + EVENT_TEXT.x, 5, EVENT.z + EVENT_TEXT.z), text: eventText },
  ...Object.entries(RINGS).map(([k, r]) => ({ tag: `h_mid_${k}`, site: "event", at: () => spot("event", EVENT.x + r.x, 5.2, EVENT.z + r.z), text: middleText })),
  ...TOWERS.map((T) => ({ tag: `h_${T.id}`, site: "towers", at: () => spot("hub", T.x + STAND.x, 6.6, T.z + STAND.z), text: () => towerText(T) })),
  ...NATIONS.map((n) => ({ tag: `h_${n.id}`, site: n.id, at: () => { const [x, z] = new Plan(n.x, 0, n.z, n.turn).xz(BOARD.x, BOARD.z); return spot(n.id, x, 4.4, z); }, text: () => nationText(n) })),
];
const spot = (site, x, y, z) => ({ x: x + 0.5, y: meta.sites[site].y + y, z: z + 0.5 });

/** Exactly one floating text at its place, whatever happened to it. */
function keep(h) {
  if (!siteReady(h.site) || (h.text === middleText && !meta.rings) || (meta.extras ?? 0) < 3) return;
  const dim = world.getDimension(OVERWORLD), at = h.at();
  if (!dim.isChunkLoaded(at)) return;
  const near = dim.getEntities({ type: HOLO, location: at, maxDistance: 3 }), mine = near.filter((e) => e.hasTag(h.tag));
  for (const e of [...mine.slice(1), ...near.filter((v) => !v.getTags().length)]) e.remove(); // doubles, and the ones from before the boards
  let one = mine[0];
  if (!one) {
    one = dim.spawnEntity(HOLO, at);
    one.addTag(h.tag);
  }
  const text = h.text(), l = one.location;
  if (one.nameTag !== text) one.nameTag = text;
  if (Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z) > 0.1) one.teleport(at);
}
export function installHolograms() {
  let i = 0;
  system.runInterval(() => {
    const h = TEXTS[i++ % TEXTS.length];
    try {
      keep(h);
    } catch (e) {
      console.warn(`[nations] hologram ${h.tag}: ${e}`);
    }
  }, 10);
}
