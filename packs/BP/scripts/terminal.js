// SURVIVAL SYSTEM — the terminal screen opened with the PDA item.
// All text is Arabic; lang/patch.js shapes it for the game.
import { ActionFormData } from "@minecraft/server-ui";
import { ITEMS, STATS, TEMPERATURE } from "./config.js";
import { bunkerOf, shelterNumber } from "./bunker.js";
import { sampleEnvironment } from "./environment.js";
import { hasItem, readGear } from "./equipment.js";
import { getLog, logEntryText, SAMPLES } from "./analysis.js";
import { archivesBody } from "./archives.js";
import { colonyOf, colonySummary } from "./colony/colony.js";
import { PROFESSIONS } from "./colony/survivors.js";
import { signalsNear } from "./structures/sites.js";
import { citiesWithin } from "./world/cities.js";
import { HUD_MODES, hudMode, radLabel, radStage, setHudMode } from "./hud.js";
import { nutritionScore } from "./nutrition.js";
import { gridsNear } from "./power/grid.js";
import { MACHINES } from "./power/machines.js";
import { getState, setFlag } from "./state.js";
import { openResearch } from "./research.js";
import { eventsEnabled } from "./events.js";
import { openCodex } from "./codex.js";

const pct = (v, max) => `${Math.round((Math.max(0, v) / max) * 100)}%`;

function tempLabel(t) {
  if (t >= TEMPERATURE.hyperDanger) return "§4ضربة حر";
  if (t >= TEMPERATURE.hyper) return "§6ارتفاع حرارة";
  if (t <= TEMPERATURE.hypoDanger) return "§4تجمّد";
  if (t <= TEMPERATURE.hypo) return "§3انخفاض حرارة";
  return "§aطبيعية";
}

const AIR_LABEL = { safe: "§aصالح للتنفس", polluted: "§eملوث", toxic: "§cسام" };
const SYMPTOMS = ["لا شيء", "غثيان", "ضعف", "شديدة", "خطيرة"];

function vitalsBody(player) {
  const s = getState(player);
  const geiger = hasItem(player, ITEMS.geiger);
  const hp = player.getComponent("minecraft:health");
  const radLine = geiger
    ? `§e${Math.floor(s.rad)} / ${STATS.rad.max} §7(${radLabel(s.rad)})`
    : `§8لا يوجد مقياس. §7الأعراض: ${SYMPTOMS[radStage(s.rad)]}`;
  return [
    `§7الصحة: §f${Math.ceil(hp?.currentValue ?? 0)} / ${hp?.effectiveMax ?? 20}`,
    `§7الأكسجين: §b${pct(s.o2, STATS.o2.max)}`,
    `§7الإشعاع: ${radLine}`,
    `§7الارتواء: §9${pct(s.thirst, STATS.thirst.max)}`,
    `§7حرارة الجسم: §f${s.temp.toFixed(1)}C ${tempLabel(s.temp)}`,
    "",
    `§7التغذية: §2${Math.round(nutritionScore(s))}%`,
    `§8  بروتين §f${Math.round(s.protein)}%`,
    `§8  نشويات §f${Math.round(s.carbs)}%`,
    `§8  فيتامينات §f${Math.round(s.vitamins)}%`,
  ].join("\n");
}

function environmentBody(player) {
  const env = sampleEnvironment(player);
  const geiger = hasItem(player, ITEMS.geiger);
  const b = bunkerOf(player);
  const lines = [
    `§7الارتفاع: §fY ${env.y} ${env.exposure > 0.2 ? "§c(مكشوف للسماء)" : "§a(محمي)"}`,
    `§7الهواء: ${AIR_LABEL[env.air]}${env.scrubbed ? " §8(منقّى)" : ""}`,
    `§7حرارة المكان: §f${env.ambient.toFixed(0)}C`,
    `§7مجال الإشعاع: ${geiger ? `§e${env.radRate.toFixed(2)} rad/s` : "§8مجهول (لا يوجد عداد جايجر)"}`,
    `§7القطاع: ${env.zone.color}${env.zone.name}`,
    `§7طقس السطح: ${env.storm ? "§5عاصفة سامة" : "§7هادئ"}`,
  ];
  if (env.restricted) lines.push(`§4منطقة محظورة: ${env.restricted}`);
  if (env.uranium) lines.push(`§a${env.uranium} رواسب يورانيوم قريبة منك`);
  if (b) {
    const p = player.location;
    const dist = Math.round(Math.hypot(p.x - b.x, p.z - b.z));
    lines.push("", `§7الملجأ رقم ${shelterNumber(b)} §8عند §f${b.x}, ${b.y}, ${b.z} §8(يبعد ${dist} م)`);
  }
  return lines.join("\n");
}

/** Scouts in your settlement boost the antenna. */
function scanRange(player) {
  const c = colonyOf(player.id);
  const scouts = c?.members.filter((m) => PROFESSIONS[m.prof].id === "scout") ?? [];
  return Math.min(1500, 600 + scouts.reduce((sum, m) => sum + 150 * m.skill, 0));
}

const DIRS = {
  north: "شمالاً",
  "north-east": "شمال شرق",
  east: "شرقاً",
  "south-east": "جنوب شرق",
  south: "جنوباً",
  "south-west": "جنوب غرب",
  west: "غرباً",
  "north-west": "شمال غرب",
};

function bearing(dx, dz) {
  const dirs = Object.keys(DIRS);
  const angle = (Math.atan2(dx, -dz) * 180) / Math.PI;
  return DIRS[dirs[Math.round(((angle + 360) % 360) / 45) % 8]];
}

function signalsBody(player) {
  const range = scanRange(player);
  const sig = signalsNear(player, range, range > 600 ? 8 : 5);
  const { x, z } = player.location;
  const cities = citiesWithin(x, z, Math.max(range, 900));
  const strength = (d) => (d < range * 0.25 ? "§a||||" : d < range * 0.5 ? "§e|||§8|" : d < range * 0.75 ? "§6||§8||" : "§c|§8|||");
  const lines = [];
  if (cities.length) {
    lines.push("§l§aمدن ميتة§r");
    for (const { city, dist } of cities) {
      const where = dist < city.R * 32 ? "§aأنت داخلها" : `~${Math.round(dist / 10) * 10} م ${bearing(city.cx - x, city.cz - z)}`;
      lines.push(`§f${city.name} §7${where}`);
    }
    lines.push("");
  }
  if (!sig.length) lines.push(`§7لا توجد إشارات غير مستكشفة ضمن ${range} م.`, "§8تحرك لمنطقة أخرى وامسح مجدداً.");
  else {
    lines.push("§l§aمواقع غير مستكشفة§r");
    for (const { site, dist } of sig) {
      const depth = site.y !== undefined ? `§8تحت الأرض، حوالي Y ${site.y}` : "§8على السطح";
      lines.push(`${strength(dist)} §f${site.def.name}`, `§7  ~${Math.round(dist / 10) * 10} م ${bearing(site.x - x, site.z - z)} ${depth}`);
    }
  }
  lines.push("", range > 600 ? `§6الكشافة يوسعون المدى إلى ${range} م.` : "§8الكشافة في مستعمرتك يوسعون المدى.", "§8يُعلّم الموقع مستكشفاً حين تقترب منه 16 م.");
  return lines.join("\n");
}

/** One-line overview shown on the main screen. */
function summary(player) {
  const s = getState(player);
  const env = sampleEnvironment(player);
  const warn = [];
  if (s.o2 < 30) warn.push("§cأكسجين منخفض");
  if (radStage(s.rad) >= 2) warn.push("§6مرض إشعاعي");
  if (s.thirst < 20) warn.push("§cجفاف");
  if (nutritionScore(s) < 25) warn.push("§cسوء تغذية");
  if (s.temp >= TEMPERATURE.hyper) warn.push("§6ارتفاع حرارة");
  if (s.temp <= TEMPERATURE.hypo) warn.push("§3انخفاض حرارة");
  if (env.air !== "safe") warn.push(env.air === "toxic" ? "§cهواء سام" : "§eهواء ملوث");
  return warn.length ? `§lتحذيرات:§r ${warn.join("§8، ")}` : "§aكل الأنظمة سليمة.";
}

function equipmentBody(player) {
  const g = readGear(player);
  const tank = g.tank > 0 ? `§b${Math.max(0, g.tank - 1)} / 599` : "§8لا يوجد (ضعه في اليد الثانية)";
  return [
    "§l§aمعدات الحماية§r",
    `§7القناع: ${g.mask ? `§f${g.military ? "عسكري" : "قناع غاز"} §7- الفلتر ${pct(g.maskFilter - 1, g.maskMax)}` : "§8لا يوجد"}`,
    `§7خزان الأكسجين: ${tank}`,
    `§7قطع بدلة الحماية: §f${g.suitPieces} / 3`,
    `§7الحماية من الإشعاع: §e${Math.round(g.protection * 100)}%`,
    `§7العزل الحراري: §e${Math.round((g.suitPieces / 3) * TEMPERATURE.hazmatInsulation * 100)}%`,
    "",
    "§8القناع: يفلتر الهواء الملوث (الفلتر يستهلك).",
    "§8خزان الأكسجين: في اليد الثانية، يمدك بالهواء في المناطق السامة.",
    "§8  التعبئة: استخدمه في هواء نظيف (مضخة يدوية) أو عند مولد الأكسجين.",
    "§8بدلة الحماية: تحجب الإشعاع وتتآكل في الخارج.",
  ].join("\n");
}

const GUIDE = [
  "§l§aماذا حدث؟§r",
  "§7قبل سنوات سقطت القنابل. صارت السماء سماً، النهار يحرق والليل يجمّد. من نجا نزل تحت الأرض، وأنت واحد منهم.",
  "",
  "§l§aالسطح§r",
  "§7- §fالسماء المكشوفة§7 = إشعاع. كلما انكشفت أكثر زاد الخطر.",
  "§7- §fالارتفاع§7 فوق Y 40 مشع حتى تحت سقف.",
  "§7- §fالقطاعات§7: سهول الرماد ثم منطقة الغبار الذري ثم المنطقة الساخنة ثم نقطة الصفر.",
  "§7- §fالعواصف السامة§7 (المطر) تضاعف الإشعاع وتسمم الهواء.",
  "§7- §fالنهار§7 حارق و§fالليل§7 متجمد.",
  "",
  "§l§aالبقاء حياً§r",
  "§7- كل ماء الأرض ملوث: اغلِه في الفرن أو نقّه بمنقي الماء.",
  "§7- الإشعاع فوق 150 لا يزول وحده: خذ §fحبوب ضد الإشعاع§7 أو قف تحت §fدش إزالة التلوث§7.",
  "§7- بدون §fعداد جايجر§7 لا تعرف رقم الإشعاع.",
  "§7- التغذية ثلاث مجموعات: بروتين ونشويات وفيتامينات. أبقها فوق 60% لتتعافى.",
  "",
  "§l§aالبداية: من لا شيء§r",
  "§7- ازرع الشجرة، واصنع §fمنخلاً خشبياً§7 من الألواح والخيط.",
  "§7- ضع في المنخل تراباً أو حصى أو رملاً واضغطه مراراً: يخرج بذوراً وشتلات ومعادن وفحماً وحتى يورانيوم.",
  "§7- كل منخل بجانب الذي تضغطه يعمل معه، فاصنع حقلاً من المناخل.",
  "§7- §fالمطرقة§7 تسحق الصخر: حجر ← حصى ← رمل ← غبار. هكذا تصنع مواد النخل من الحجر.",
  "",
  "§l§aطاولات العمل§r",
  "§7- §fطاولة الصناعة العادية§7 تصنع كل شيء في المود، وكل الوصفات تظهر في كتاب الوصفات من البداية.",
  "§7- الطاولات الخاصة ترتب الوصفات حسب نوعها، فتجد ما تريد أسرع:",
  "§7  §fطاولة الهندسة§7: القطع والآلات والمولدات والأجهزة.",
  "§7  §fمحطة الكيمياء§7: الأدوية والوقود والأقمشة وبيانات البحث.",
  "§7  §fطاولة الأسلحة§7: البدلات والأقنعة العسكرية والأسلحة.",
  "§7كل وصفة مكتوبة في §fالموسوعة§7 مع مصدر كل غرض.",
  "",
  "§l§aالآلات§r",
  "§7تترابط الآلات بلا أسلاك إذا كانت ضمن 8 بلوكات (الأبراج 24). المولدات تغذي الشبكة والبطاريات تخزن.",
  "§7المنقي وطاولة التحليل والمولدات والمنخل الآلي لها §fمخزن§7: اضغطها لتفتح شاشتها وحرّك الأغراض باللمس، والشاشة تتحدث وهي مفتوحة.",
  "§7انحنِ واضغط لفتح إعدادات الآلة. اضربها عدة مرات لفكّها (أسرع بالفأس).",
  "",
  "§l§aالمدن الميتة§r",
  "§7على السطح مدن مدمرة ضخمة: أبراج محترقة، ومستشفيات، ومراكز شرطة، وأسواق، ومحطات وقود، ونقاط عسكرية، وحفر قنابل مشعة.",
  "§7في الشوارع §fجثث§7: اضغطها لتفتيش جيوبها، واضربها لدفنها. احذر الغيلان، والبس الحماية دائماً.",
  "",
  "§l§aالاستكشاف وإعادة الإعمار§r",
  "§7- §fماسح الإشارات§7 يدلك على الملاجئ والمختبرات والأنفاق والمدن.",
  "§7- §fنواة المستعمرة§7 تؤسس مستوطنتك؛ ادعُ الناجين وأطعمهم واحمهم.",
  "§7- §fبيانات البحث§7 تفتح التقنيات، و§fهندسة المركبات§7 تفتح مركبة الاستكشاف.",
  "§7- الأحداث العشوائية تقع: انقطاع، أعطال، تسرب غاز، هزات، غارات. يمكنك إيقافها من الإعدادات.",
].join("\n");

function powerBody(player) {
  const grids = gridsNear(player.dimension.id, player.location);
  if (!grids.length) return "§7لا توجد شبكة طاقة ضمن 64 بلوك.\n\n§8ابنِ مولداً وآلات قريبة من بعضها:\n§8تترابط تلقائياً ضمن 8 بلوكات،\n§8وأبراج الطاقة تربط حتى 24 بلوك.";
  const lines = [];
  grids.forEach((g, i) => {
    const p = g.capacity > 0 ? Math.round((g.energy / g.capacity) * 100) : 0;
    const counts = {};
    for (const m of g.nodes) counts[MACHINES[m.type].name] = (counts[MACHINES[m.type].name] ?? 0) + 1;
    lines.push(
      `§l§aالشبكة ${i + 1}§r §7(${g.nodes.length} عقدة)`,
      `§7المخزون: §e${g.energy} / ${g.capacity} E §7(${p}%)`,
      `§7الإنتاج: §a+${g.production} E/s §7| الاستهلاك: §c-${g.demand} E/s`,
      ...(g.unpowered ? [`§c${g.unpowered} آلة بلا طاقة!`] : []),
      ...Object.entries(counts).map(([n, c]) => `§8- ${c} × ${n}`),
      "",
    );
  });
  return lines.join("\n");
}

function analysisBody(player) {
  const log = getLog(player).filter((t) => SAMPLES[t]);
  if (!log.length) {
    return "§7لم تحلل أي عينة بعد.\n\n§8ابنِ طاولة تحليل، وأوصلها بالطاقة،\n§8وضع فيها حجراً أو حصى أو تراباً أو خاماً...";
  }
  const total = Object.keys(SAMPLES).length;
  return [`§7المكتشف: §f${log.length} / ${total}`, "", ...log.map((t) => logEntryText(t) + "\n")].join("\n");
}

function colonyBody(player) {
  const c = colonyOf(player.id);
  if (!c?.core) {
    return "§7ليس لديك مستوطنة.\n\n§8اصنع نواة المستعمرة وضعها، ثم ابحث عن\n§8ناجين في الملاجئ والمختبرات والأنفاق\n§8وأبراج الراديو والمدن.";
  }
  const lines = [`§7النواة عند §f${c.core.x}, ${c.core.y}, ${c.core.z}`, "", colonySummary(c), ""];
  for (const m of c.members) {
    const p = PROFESSIONS[m.prof];
    lines.push(`${p.color}${m.name}§r §8${p.name} ${"*".repeat(m.skill)} §7المعنويات ${Math.round(m.morale)}`);
  }
  if (c.log.length) lines.push("", "§l§aآخر الأخبار§r", ...c.log.slice(0, 4));
  return lines.join("\n");
}

const ICON = (n) => `textures/ui/bz/btn_${n}`;

function page(player, title, header, body) {
  new ActionFormData()
    .title(title)
    .header(header)
    .divider()
    .label(body)
    .divider()
    .button("§l< رجوع")
    .show(player)
    .then((r) => {
      if (!r.canceled) openTerminal(player);
    })
    .catch(() => {});
}

const HUD_NAMES = { advanced: "متقدمة", classic: "كلاسيكية", off: "مخفية" };

function settings(player) {
  const mode = hudMode(player);
  const desc = {
    advanced: "لوحة رسومية أعلى الشاشة. تحتاج حزمة موارد BELOW ZERO.",
    classic: "نص فوق شريط الأدوات. تعمل مع أي حزمة موارد.",
    off: "بدون واجهة. استخدم الجهاز لمعرفة حالتك.",
  };
  const form = new ActionFormData()
    .title("§l§2الإعدادات")
    .header("شكل الواجهة")
    .label(`§7الحالية: §f${HUD_NAMES[mode]}\n§8${desc[mode]}`)
    .divider();
  for (const m of HUD_MODES) form.button(`${m === mode ? "§2> " : ""}§l${HUD_NAMES[m]}`);
  form.divider().label("§7الأحداث العشوائية: انقطاع الطاقة، الأعطال، التسرب، الهزات، الغارات...");
  form.button(`§lالأحداث العشوائية: ${eventsEnabled(player) ? "§2تعمل" : "§cمتوقفة"}`);
  form.button("§l< رجوع");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection < HUD_MODES.length) {
        setHudMode(player, HUD_MODES[r.selection]);
        player.playSound("random.click");
        settings(player);
      } else if (r.selection === HUD_MODES.length) {
        setFlag(player, "events", !eventsEnabled(player));
        player.playSound("random.click");
        settings(player);
      } else {
        openTerminal(player);
      }
    })
    .catch(() => {});
}

const PAGES = [
  { label: "الحالة الصحية", icon: "vitals", open: (p) => page(p, "§l§2الحالة الصحية", "حالة الجسم", vitalsBody(p)) },
  { label: "البيئة", icon: "environment", open: (p) => page(p, "§l§2البيئة", "قراءات المستشعرات", environmentBody(p)) },
  { label: "المعدات", icon: "equipment", open: (p) => page(p, "§l§2المعدات", "معدات الحماية", equipmentBody(p)) },
  { label: "الموسوعة", icon: "manual", open: (p) => openCodex(p, () => openTerminal(p)) },
  { label: "شبكة الطاقة", icon: "power", open: (p) => page(p, "§l§2شبكة الطاقة", "الشبكات ضمن 64 م", powerBody(p)) },
  { label: "ماسح الإشارات", icon: "signals", open: (p) => page(p, "§l§2ماسح الإشارات", "المدن والمواقع", signalsBody(p)) },
  { label: "البحث العلمي", icon: "research", open: (p) => openResearch(p, openTerminal) },
  { label: "المستوطنة", icon: "colony", open: (p) => page(p, "§l§2المستوطنة", "حالة المستعمرة", colonyBody(p)) },
  { label: "الأرشيف", icon: "archives", open: (p) => page(p, "§l§2الأرشيف", "البيانات المستعادة", archivesBody(p)) },
  { label: "سجل التحليل", icon: "analysis", open: (p) => page(p, "§l§2سجل التحليل", "العينات", analysisBody(p)) },
  { label: "دليل الناجي", icon: "guide", open: (p) => page(p, "§l§2دليل الناجي", "كيف تبقى حياً", GUIDE) },
  { label: "الإعدادات", icon: "settings", open: settings },
];

export function openTerminal(player) {
  const s = getState(player);
  const form = new ActionFormData()
    .title("§l§2نظام البقاء")
    .header("الحالة")
    .label(
      `§bO2 ${pct(s.o2, STATS.o2.max)}  §9H2O ${pct(s.thirst, STATS.thirst.max)}  §2FOOD ${Math.round(nutritionScore(s))}%  §6${s.temp.toFixed(1)}C\n${summary(player)}`,
    )
    .divider();
  for (const pg of PAGES) form.button(`§l${pg.label}`, ICON(pg.icon));
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined) return;
      PAGES[r.selection]?.open(player);
    })
    .catch(() => {});
}
