// Research: spend Research Data to unlock technologies.
// The knowledge is shared by everyone in the world (one settlement of
// humanity), stored in world property "bz:research".
import { world } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";

export const DATA = "belowzero:research_data";

export const TECHS = [
  // tier 1
  { id: "filters", tier: 1, cost: 3, needs: [], name: "الفلاتر المنشطة",
    desc: "فلاتر الأقنعة وخزانات الأكسجين تدوم ضعف المدة." },
  { id: "hydroponics", tier: 1, cost: 3, needs: [], name: "الزراعة المائية",
    desc: "مصابيح الزراعة تنمّي المحاصيل بسرعة مضاعفة." },
  { id: "geology", tier: 1, cost: 4, needs: [], name: "الجيولوجيا العميقة",
    desc: "مسح طاولة التحليل يصل 22 بلوك بدل 14." },
  { id: "repair", tier: 1, cost: 3, needs: [], name: "الإصلاح الميداني",
    desc: "كل عدة إصلاح تصلح عطلين. الآلات تتعطل نصف المرات." },
  // tier 2
  { id: "scrubbers", tier: 2, cost: 6, needs: ["filters"], name: "منقيات فعالة",
    desc: "منقي الهواء ومولد الأكسجين يستهلكان طاقة أقل بـ40%." },
  { id: "batteries", tier: 2, cost: 6, needs: ["repair"], name: "كيمياء البطاريات",
    desc: "بنوك البطاريات تخزن 50% أكثر." },
  { id: "medicine", tier: 2, cost: 7, needs: ["hydroponics"], name: "طب الإشعاع",
    desc: "حبوب الإشعاع أقوى بـ50%. الأطباء يعالجون بسرعة مضاعفة." },
  { id: "suit", tier: 2, cost: 7, needs: ["filters"], name: "بدلة معززة",
    desc: "البدلات تحجب 10% إشعاعاً إضافياً وتتآكل بنصف السرعة." },
  // tier 3
  { id: "rover", tier: 3, cost: 10, needs: ["batteries", "suit"], name: "هندسة المركبات",
    desc: "يضيف مخطط مركبة الاستكشاف إلى لوح البناء: مركبة مدرعة للسطح." },
  { id: "seismic", tier: 3, cost: 8, needs: ["geology"], name: "الرصد الزلزالي",
    desc: "ينذرك قبل الهزات والانهيارات، ولا تسقط عليك الأنقاض." },
  { id: "atmosphere", tier: 3, cost: 14, needs: ["scrubbers", "medicine"], name: "علوم الغلاف الجوي",
    desc: "الخطوة الأولى لمشروع الولادة: تنظيف السماء نفسها. (آلات الاستعادة في الإصدار 1.0)" },
];

let cache;

function load() {
  if (cache) return cache;
  try {
    cache = new Set(JSON.parse(String(world.getDynamicProperty("bz:research") ?? "[]")));
  } catch {
    cache = new Set();
  }
  return cache;
}

export function hasTech(id) {
  return load().has(id);
}

export function unlocked() {
  return [...load()];
}

function unlock(id) {
  load().add(id);
  world.setDynamicProperty("bz:research", JSON.stringify([...load()]));
}

export function available(t) {
  return !hasTech(t.id) && t.needs.every(hasTech);
}

function dataCount(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  let n = 0;
  if (!inv) return 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId === DATA) n += it.amount;
  }
  return n;
}

function spend(player, amount) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv || dataCount(player) < amount) return false;
  let left = amount;
  for (let i = 0; i < inv.size && left > 0; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== DATA) continue;
    const n = Math.min(left, it.amount);
    left -= n;
    if (n === it.amount) inv.setItem(i, undefined);
    else {
      it.amount -= n;
      inv.setItem(i, it);
    }
  }
  return true;
}

const ROMAN = ["", "I", "II", "III"];

export function researchSummary() {
  return `${load().size} / ${TECHS.length} تقنية`;
}

/** Research page of the terminal. */
export function openResearch(player, back) {
  const have = dataCount(player);
  const form = new ActionFormData()
    .title("§l§2البحث العلمي")
    .header(`بيانات البحث: §b${have}`)
    .label("§8العلماء والمختبرات وطاولة التحليل ومحطة الكيمياء تنتج بيانات البحث.\n§8المعرفة مشتركة بين كل ناجٍ في هذا العالم.");
  const list = TECHS;
  for (const t of list) {
    const done = hasTech(t.id);
    const open = available(t);
    const mark = done ? "§a[مكتمل]" : open ? (have >= t.cost ? "§b" : "§7") + `${t.cost} بيانات` : "§8مقفل";
    form.button(`${done ? "§2" : open ? "§f" : "§8"}§l${ROMAN[t.tier]} ${t.name}\n§r${mark}`);
  }
  form.button("§l< رجوع");
  form
    .show(player)
    .then((r) => {
      if (r.canceled || r.selection === undefined) return;
      const t = list[r.selection];
      if (!t) return back?.(player);
      techDetail(player, t, back);
    })
    .catch(() => {});
}

function techDetail(player, t, back) {
  const done = hasTech(t.id);
  const missing = t.needs.filter((n) => !hasTech(n)).map((n) => TECHS.find((x) => x.id === n)?.name);
  const status = done
    ? "§aتم البحث."
    : missing.length
      ? `§cيتطلب: ${missing.join("، ")}`
      : `§7التكلفة: §b${t.cost} بيانات بحث §8(لديك ${dataCount(player)})`;
  new MessageFormData()
    .title(`§l${t.name}`)
    .body(`§8المستوى ${ROMAN[t.tier]}\n\n§f${t.desc}\n\n${status}`)
    .button1(done || missing.length ? "§l< رجوع" : "§lابحث")
    .button2("إغلاق")
    .show(player)
    .then((r) => {
      if (r.selection !== 0) return;
      if (done || missing.length) return openResearch(player, back);
      if (!spend(player, t.cost)) {
        player.sendMessage("§cبيانات البحث لا تكفي.");
        return openResearch(player, back);
      }
      unlock(t.id);
      world.sendMessage(`§b[البحث]§r أكمل ${player.name} §l${t.name}§r: ${t.desc}`);
      player.playSound("random.levelup", { pitch: 1.2 });
      openResearch(player, back);
    })
    .catch(() => {});
}
