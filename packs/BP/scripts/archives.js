// The story of the dead world, told through Data Disks found in ruins,
// labs, shelters and radio towers. Each disk holds one archive entry;
// reading it unlocks the entry in the terminal for that player.
import { ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { getFlag, setFlag } from "./state.js";

export const DISK = "belowzero:data_disk";

export const ARCHIVES = [
  {
    title: "البث الطارئ",
    text: "هنا نظام البث الطارئ. تأكدت تفجيرات متعددة في كل القارات. توجّهوا إلى ملاجئكم المخصصة فوراً. لا تنظروا إلى السماء. لا تتوقفوا لجمع الأغراض. أغلقوا الباب.",
  },
  {
    title: "الليلة الصفراء",
    text: "صارت السماء صفراء، ثم بنية، ثم سوداء. استمرت الصفارات ست ساعات ثم سكتت. الهواء في الخارج يحرق الحلق. قال الراديو إن الغبار الذري سيهدأ خلال أسابيع. ثم سكت الراديو في اليوم الثالث.",
  },
  {
    title: "مذكرة برنامج الملاجئ",
    text: "برنامج ميريديان: 40,000 ملجأ عائلي موزعة عشوائياً حتى لا تُستهدف. كل وحدة: غرفة مغلقة، وشجرة للأكسجين والمعنويات، وتراب وسماد. على السكان الاكتفاء بأنفسهم. لا توجد خطة إنقاذ.",
  },
  {
    title: "ملاحظات المختبر - الهواء",
    text: "الجو ليس مشعاً فقط، بل فاسد كيميائياً. الأوزون اختفى ومركبات الكبريت في كل مكان. فلاتر الكربون تشتري دقائق. منقيات الهواء الكهربائية تبقي مساحة صغيرة صالحة للتنفس إلى الأبد، إن وُجدت الطاقة.",
  },
  {
    title: "ملاحظات المختبر - التفتّح",
    text: "نسميه التفتّح. نسيج مشع لا يموت. الأجساد تستمر بالمشي بعد توقف القلب. تنجذب للدفء والضوء. لا تدعها تلمس جلدك المكشوف: التلوث ينتقل باللمس.",
  },
  {
    title: "ملاحظات المختبر - الرواسب",
    text: "شقت الانفجارات الصخر العميق. عروق اليورانيوم مكشوفة تحت مستوى -16 وتتوهج بالأخضر. مولد حراري يعمل أسابيع بحفنة منها، لكن من يقف بجانبه يدفع الثمن.",
  },
  {
    title: "سجل شخصي - اليوم 112",
    text: "ماء الصخر طعمه معدني. أغلي كل شيء الآن. شعري يتساقط. وجدت بذوراً في التراب القديم حين نخلته. قمح. قمح حقيقي. بكيت ساعة كاملة.",
  },
  {
    title: "خط المترو 4",
    text: "كان المترو العميق الملجأ الثاني. ناس كثيرون وهواء قليل. حين تعطلت التهوية أغلقوا الأرصفة. بعضهم ما زال هناك في الأسفل. لا تجب إن طرقوا.",
  },
  {
    title: "راديو - الملاذ",
    text: "...هل يسمعنا أحد... هنا الملاذ... لدينا طاقة وماء ومنقي هواء يعمل... نحن مجتمع ناجين... اتبعوا الأبراج... الإشارة أقوى فوق الأرض... الملاذ ينهي البث.",
  },
  {
    title: "نقطة الصفر",
    text: "صور الأقمار الصناعية قبل انقطاع الشبكة: أربعة مواقع سقوط في هذه المنطقة. الحفر ما زالت تتوهج ليلاً. ذابت الأجهزة على بعد 200 متر. لا أحد يذهب هناك. ولا أحد يعود من هناك.",
  },
  {
    title: "مشروع الولادة",
    text: "لو عمل منقي للغلاف الجوي على نطاق واسع لأمكن تنظيف قطاع بعد قطاع. النباتات أولاً، ثم الحيوانات، ثم نحن. يحتاج طاقة أكثر مما يملكه أي منا. يحتاجنا جميعاً نعمل معاً.",
  },
  {
    title: "البث الأخير",
    text: "إلى من يجد هذا: السطح ليس ميتاً، إنه ينتظر. نحن فشلنا، لكن لا يجب أن تفشل أنت. ابنِ. جد الآخرين. استعد السماء.",
  },
];

/** Create a disk holding a random entry. */
export function makeDataDisk(index = Math.floor(Math.random() * ARCHIVES.length)) {
  try {
    const disk = new ItemStack(DISK, 1);
    disk.setDynamicProperty("bz:entry", index);
    disk.setLore([`§7أرشيف رقم ${String(index + 1).padStart(2, "0")}`, "§8استخدمه للقراءة"]);
    return disk;
  } catch {
    return undefined;
  }
}

export function getArchives(player) {
  try {
    return JSON.parse(getFlag(player, "archives", "[]"));
  } catch {
    return [];
  }
}

function unlock(player, index) {
  const list = getArchives(player);
  if (list.includes(index)) return false;
  list.push(index);
  list.sort((a, b) => a - b);
  setFlag(player, "archives", JSON.stringify(list));
  return true;
}

function show(player, index, isNew) {
  const e = ARCHIVES[index];
  new ActionFormData()
    .title(`§l§2أرشيف رقم ${String(index + 1).padStart(2, "0")}`)
    .header(e.title)
    .divider()
    .label(`§7${e.text}`)
    .divider()
    .label(isNew ? "§aأُضيف سجل جديد إلى الجهاز > الأرشيف." : "§8موجود في أرشيفك مسبقاً.")
    .button("§lإغلاق")
    .show(player)
    .catch(() => {});
}

/** Called when a player uses a data disk. */
export function readDisk(player, item) {
  let index = item.getDynamicProperty("bz:entry");
  if (typeof index !== "number" || !ARCHIVES[index]) {
    // Disks from mob drops carry no entry yet: prefer one the player lacks.
    const owned = getArchives(player);
    const missing = ARCHIVES.map((_, i) => i).filter((i) => !owned.includes(i));
    const pool = missing.length ? missing : ARCHIVES.map((_, i) => i);
    index = pool[Math.floor(Math.random() * pool.length)];
    const inv = player.getComponent("minecraft:inventory")?.container;
    const fresh = makeDataDisk(index);
    if (inv && fresh) inv.setItem(player.selectedSlotIndex, fresh);
  }
  const isNew = unlock(player, index);
  player.playSound(isNew ? "random.levelup" : "random.click", { pitch: 1.4, volume: 0.6 });
  show(player, index, isNew);
}

export function archivesBody(player) {
  const list = getArchives(player);
  if (!list.length) {
    return "§7لم تستعد أي أرشيف.\n\n§8أقراص البيانات توجد في الملاجئ والمختبرات\n§8والأنفاق والأطلال وأبراج الراديو والمدن والجثث.";
  }
  return [
    `§7المستعاد: §f${list.length} / ${ARCHIVES.length}`,
    "",
    ...list.map((i) => `§l§a#${String(i + 1).padStart(2, "0")} ${ARCHIVES[i].title}§r\n§7${ARCHIVES[i].text}\n`),
  ].join("\n");
}
