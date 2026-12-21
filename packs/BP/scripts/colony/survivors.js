// Survivors: people found in the ruins who can join your settlement.
// Their identity (name, profession, skill) lives on the entity itself as
// dynamic properties; profession and look (male/female) pick the skin.
import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

export const SURVIVOR = "belowzero:survivor";

// The index is stored on entities and colonies: only ever append.
// item: what they carry in hand (shown on the model).
export const PROFESSIONS = [
  { id: "farmer", name: "مزارع", color: "§2", item: "minecraft:wheat", desc: "يزرع الطعام للمستوطنة (مخزون طعام، خبز، بذور)." },
  { id: "technician", name: "فني", color: "§9", item: "minecraft:shears", desc: "يشغّل أنظمة الماء (مخزون ماء، يتضاعف مع الكهرباء)." },
  { id: "engineer", name: "مهندس", color: "§e", item: "minecraft:lantern", desc: "يصنع القطع: لوحات إلكترونية وملفات نحاسية وهياكل آلات." },
  { id: "medic", name: "طبيب", color: "§c", item: "", desc: "يصنع حبوب الإشعاع والفلاتر ويعالج الإشعاع قرب النواة." },
  { id: "scout", name: "كشّاف", color: "§6", item: "minecraft:spyglass", desc: "يجمع الغنائم من السطح يومياً ويوسّع مدى ماسح الإشارات." },
  { id: "guard", name: "حارس", color: "§7", item: "minecraft:crossbow", desc: "يقاتل المتحولين القريبين من المستوطنة." },
  { id: "trader", name: "تاجر", color: "§d", item: "minecraft:emerald", desc: "يفتح السوق في نواة المستعمرة ويكسب رقاقات التجارة." },
  { id: "scientist", name: "عالم", color: "§b", item: "minecraft:potion", desc: "ينتج بيانات البحث (يحتاج كهرباء)." },
  { id: "miner", name: "منجّم", color: "§8", item: "minecraft:iron_pickaxe", desc: "يحفر الخامات يومياً: حديد ونحاس وفحم، وأحياناً ذهب أو ألماس." },
  { id: "cook", name: "طاهٍ", color: "§f", item: "minecraft:mushroom_stew", desc: "يجعل الوجبات تكفي أكثر ويرفع معنويات الجميع." },
  { id: "hunter", name: "صياد", color: "§4", item: "minecraft:bow", desc: "يجلب اللحم والجلد ويصطاد المتحولين قرب المستوطنة." },
];

const MALE = ["أمير", "عمر", "يوسف", "كريم", "طارق", "يونس", "إدريس", "سمير", "ليث", "رامي", "فيصل", "هادي", "باسل",
  "فارس", "مالك", "نزار", "حمزة", "وائل", "زياد", "مازن", "خالد", "أنس"];
const FEMALE = ["لينا", "سارة", "ميرا", "نور", "هناء", "إيلاف", "رنا", "مايا", "زهراء", "دينا", "آية", "سلمى", "ليلى",
  "نادية", "إيناس", "ريم", "يارا", "أنوار", "رهف", "صوفيا", "أمل", "فرح"];
const LAST = ["الحداد", "النجار", "الرحمن", "السالم", "الكعبي", "المراد", "العزيز", "الوائلي", "الناصر", "القاسم", "إبراهيم", "اللامي",
  "البيطار", "صالح", "العبيدي", "البدري", "فاروق", "التميمي", "منصور", "الربيعي"];

const QUOTES = {
  stranded: [
    "لم أرَ وجهاً حياً منذ شهور...",
    "أرجوك، فلاتري على وشك النفاد.",
    "هل ما زال هناك مكان يعيش فيه الناس معاً؟",
    "سمعت الراديو. الملاذ. هل هو حقيقي؟",
    "أستطيع العمل. فقط أعطني ماءً نظيفاً.",
  ],
  member: [
    "سننجو. أشعر بذلك.",
    "طعم الماء اليوم يكاد يكون طبيعياً.",
    "أحلم بالسماء أحياناً. الزرقاء.",
    "شكراً لأنك آويتني.",
    "ناس أكثر يعني أيدٍ أكثر. وأفواه أكثر.",
  ],
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function profOf(entity) {
  const i = entity.getDynamicProperty("bz:prof");
  return PROFESSIONS[typeof i === "number" ? i : 0];
}

export function describe(entity) {
  const p = profOf(entity);
  return {
    name: String(entity.getDynamicProperty("bz:name") ?? "Survivor"),
    prof: p,
    skill: Number(entity.getDynamicProperty("bz:skill") ?? 1),
    owner: entity.getDynamicProperty("bz:owner"),
  };
}

/** Give a freshly spawned survivor an identity. */
export function initSurvivor(entity, data = {}) {
  const profIndex = data.prof ?? Math.floor(Math.random() * PROFESSIONS.length);
  const look = data.look ?? Number(entity.getDynamicProperty("bz:look") ?? (Math.random() < 0.5 ? 0 : 1));
  const name = data.name ?? `${pick(look ? FEMALE : MALE)} ${pick(LAST)}`;
  entity.setDynamicProperty("bz:look", look);
  const skill = data.skill ?? 1 + Math.floor(Math.random() * 3);
  entity.setDynamicProperty("bz:prof", profIndex);
  entity.setDynamicProperty("bz:name", name);
  entity.setDynamicProperty("bz:skill", skill);
  if (data.owner) entity.setDynamicProperty("bz:owner", data.owner);
  const p = PROFESSIONS[profIndex];
  try {
    entity.setProperty("belowzero:prof", profIndex);
    entity.setProperty("belowzero:look", look);
  } catch {
    // property missing (old pack): default skin
  }
  try {
    entity.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 ${p.item || "air"}`);
  } catch {
    // item missing on this version
  }
  entity.nameTag = `${p.color}${name}\n§7${p.name}${data.owner ? "" : " §8(تائه)"}`;
}

/** Spawn a stranded survivor (used by structures). */
export function spawnStranded(dim, pos) {
  if (globalThis["bzOffline"]) return globalThis["bzOffline"].spawn("stranded", pos);
  try {
    const e = dim.spawnEntity(SURVIVOR, { x: pos.x + 0.5, y: pos.y, z: pos.z + 0.5 });
    initSurvivor(e);
    return e;
  } catch {
    return undefined;
  }
}

// ------------------------------------------------------------ dialogue
let colonyApi; // set by colony.js to avoid a circular import

export function connectColony(api) {
  colonyApi = api;
}

function stars(n) {
  return "§e" + "*".repeat(n) + "§8" + "*".repeat(3 - n);
}

function strandedDialog(player, entity) {
  const d = describe(entity);
  const colony = colonyApi.colonyOf(player.id);
  const form = new ActionFormData()
    .title(`§l${d.prof.color}${d.name}`)
    .header(`${d.prof.name}  ${stars(d.skill)}`)
    .label(`§7"${pick(QUOTES.stranded)}"\n\n§8${d.prof.desc}`)
    .divider();
  const actions = [];
  if (colony?.core) {
    form.button("§lادعه إلى مستوطنتي");
    actions.push("invite");
  } else {
    form.label("§eليس لديك مستوطنة بعد.\n§8ضع نواة المستعمرة لتستقبل الناجين.");
  }
  form.button("§lغادر");
  actions.push("leave");
  form
    .show(player)
    .then((r) => {
      if (r.canceled || actions[r.selection] !== "invite" || !entity.isValid) return;
      colonyApi.recruit(player, entity);
    })
    .catch(() => {});
}

function memberDialog(player, entity) {
  const d = describe(entity);
  const colony = colonyApi.colonyOf(d.owner);
  const member = colony?.members.find((m) => m.id === entity.id);
  const morale = member ? Math.round(member.morale) : 50;
  const mood = morale >= 70 ? "§aسعيد" : morale >= 40 ? "§eبخير" : morale >= 20 ? "§6غير راضٍ" : "§cعلى وشك الرحيل";
  const mine = d.owner === player.id;
  const form = new ActionFormData()
    .title(`§l${d.prof.color}${d.name}`)
    .header(`${d.prof.name}  ${stars(d.skill)}`)
    .label(`§7"${pick(QUOTES.member)}"\n\n§7المعنويات: ${mood} §8(${morale})\n§8${d.prof.desc}`)
    .divider();
  const actions = [];
  if (mine && d.prof.id === "trader") {
    form.button("§lافتح السوق");
    actions.push("market");
  }
  if (mine) {
    form.button("§lاطرده من المستوطنة");
    actions.push("dismiss");
  }
  form.button("§lإغلاق");
  actions.push("close");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      const a = actions[r.selection];
      if (a === "market") colonyApi.openMarket(player);
      if (a === "dismiss") colonyApi.dismiss(player, entity);
    })
    .catch(() => {});
}

export function initSurvivorDialogs() {
  world.beforeEvents.playerInteractWithEntity.subscribe((e) => {
    if (e.target.typeId !== SURVIVOR) return;
    e.cancel = true;
    const player = e.player;
    const entity = e.target;
    system.run(() => {
      if (!entity.isValid) return;
      if (entity.getDynamicProperty("bz:name") === undefined) initSurvivor(entity); // spawn egg / command
      if (entity.getDynamicProperty("bz:owner")) memberDialog(player, entity);
      else strandedDialog(player, entity);
    });
  });
}
