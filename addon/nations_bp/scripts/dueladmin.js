// /opr -> events: the kit, the kind of fight, joining, start and stop.
import { NATIONS } from "./config.js";
import { saveMeta } from "./store.js";
import { isOff, flip } from "./settings.js";
import { Chest, back, close } from "./chest.js";
import { say, no } from "./notice.js";
import { byId } from "./geo.js";
import { MODES, KITS, setup, modeOf, picked, saveKit, duel, open, joinAll, start, stop, quit } from "./duel.js";
import { openOpr, numbers } from "./opr.js";

const LIME = "textures/smp/pane_lime", RED = "textures/smp/pane_red";
const PHASE = { idle: "§7ماكو فعالية", open: "§aالتسجيل مفتوح", load: "§eالحلبة تتجهز", wait: "§eالتجهيز قبل القتال", fight: "§cقتال شغال", over: "§6انتهت" };
export const duelLine = () => `${PHASE[duel().phase]}${duel().list.size ? ` §8(${duel().list.size})` : ""}`;

export function openDuels(player) {
  const s = setup(), m = modeOf(), D = duel(), idle = D.phase === "idle", again = () => openDuels(player), c = new Chest("§0§lالفعاليات");
  const act = (fn, done) => () => {
    const why = fn();
    if (why) no(player, why);
    else say(player, done);
    if (!why && fn === start) return;
    return again();
  };
  c.set(4, { icon: "textures/items/book_normal", name: "§6§lالخطوات", lore: ["§f1. §7عبي شالكر باللوت وحطه بالأرض", "§f2. §7باوع عليه واضغط «عدة»", "§f3. §7اختار نوع القتال", "§f4. §7افتح التسجيل، وبعدها ابدأ", "", duelLine()] });
  for (let i = 0; i < KITS; i++) {
    const k = s.kits?.[i], on = !!k && (s.kit ?? 0) === i;
    c.set(10 + i, { icon: k ? `textures/smp/blocks/${k.t.replace("minecraft:", "")}` : "textures/blocks/shulker_top_undyed", green: on, name: `${on ? "§a" : "§d"}§lعدة ${i + 1}`, lore: k ? [`${k.n} خانة محفوظة`, on ? "§aهاي المختارة" : "§eاضغط للاختيار أو التبديل"] : ["§8فارغة", "§eباوع على شالكر واضغط للحفظ"], run: () => {
      const save = () => act(() => saveKit(player, i), `§aانحفظ الشالكر بعدة ${i + 1}`)();
      if (!k) return save();
      return new Chest(`§0§lعدة ${i + 1}`)
        .set(20, { icon: LIME, name: "§a§lاختار هاي العدة", run: () => (s.kit = i, saveMeta(), again()) })
        .set(24, { icon: RED, name: "§e§lاحفظ شالكر جديد مكانها", lore: ["باوع على الشالكر الجديد", "وبعدها اضغط"], run: save })
        .set(45, back(again)).glass().show(player);
    } });
  }
  Object.entries(MODES).forEach(([key, v], i) => c.set(14 + i, { icon: ["textures/items/iron_sword", "textures/items/diamond_sword", "textures/items/netherite_sword"][i], green: v === m, name: `${v === m ? "§a" : "§e"}§l${v.name}`, lore: [v.about, v === m ? "§aالمختار" : idle ? "§eاضغط للاختيار" : "§8أكو فعالية هسه"], run: () => (idle && ((s.mode = key), saveMeta()), again()) }));
  if (m.nations) NATIONS.forEach((n, i) => {
    const at = picked().indexOf(n.id);
    c.set(i < 4 ? 18 + i : 19 + i, { icon: `textures/nations/flags/${n.id}`, green: at >= 0, name: `${n.glyph} ${n.c}§l${n.name}`, lore: [at >= 0 ? "§aمشاركة" : "§8مو مشاركة", ...(idle ? ["§eاضغط للتبديل"] : [])], run: () => {
      if (idle) {
        s.nats = at >= 0 ? picked().filter((v) => v !== n.id) : [...picked(), n.id].slice(-m.nations); // the oldest choice makes room
        saveMeta();
      }
      return again();
    } });
  });
  if (idle) c.set(38, { icon: LIME, green: true, name: "§a§lافتح التسجيل", lore: ["يوصل إشعار للكل", "والدخول من /events"], run: act(open, "§aانفتح التسجيل") });
  else if (D.phase === "open") {
    c.set(37, { icon: "textures/nations/passport", name: "§b§lدخل كل المتصلين", lore: [m.nations ? "بس لاعبين الدول المشاركة" : "كل اللي يصلح يدخل"], run: () => (say(player, `§aدخلوا ${joinAll()} لاعب`), again()) });
    c.set(38, { icon: LIME, green: true, name: "§a§lابدأ الفعالية", lore: [`المسجلين: §f${D.list.size}`, ...D.nats.map((n) => `${byId[n].glyph} ${byId[n].name}: §f${[...D.list.values()].filter((f) => f.side === n).length}`)], run: act(start, "§aتبدي هسه") });
  }
  if (D.list.size) c.set(39, { icon: "textures/items/name_tag", name: "§b§lالمسجلين", lore: ["اضغط لإخراج لاعب"], run: () => people(player) });
  if (!idle) c.set(40, { icon: RED, name: "§c§lإلغاء الفعالية", lore: ["الكل يرجع وأغراضهم ترجعلهم،", "وماكو فايز"], run: () => (stop(), again()) });
  const off = isOff("totem");
  c.set(42, { icon: off ? RED : "textures/items/totem", green: !off, name: `${off ? "§c" : "§a"}§lتوتم المنتصف: ${off ? "مطفي" : "شغال"}`, lore: ["كل دقيقة ينزل توتم واحد", "§eاضغط للتبديل"], run: () => (flip("totem"), again()) });
  c.set(43, { icon: "textures/items/clock_item", name: "§e§lالأوقات والجائزة", lore: ["التجهيز، وقت التوتم،", "وجائزة كل فائز"], run: () => numbers(player, 4, again) });
  return c.set(45, back(() => openOpr(player))).set(53, close).glass().show(player);
}
function people(player) {
  const c = new Chest("§0§lالمسجلين");
  [...duel().list.values()].filter((f) => f.alive).slice(0, 45).forEach((f, i) => c.set(i, { icon: "textures/nations/passport", name: `§f${f.name}`, lore: [byId[f.side]?.name ?? "", "§cاضغط لإخراجه"], run: () => (f.p.isValid && quit(f.p), openDuels(player)) }));
  return c.set(45, back(() => openDuels(player))).set(53, close).show(player);
}
