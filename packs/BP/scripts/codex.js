// The encyclopedia: every item of the mod with how to craft it (station and
// grid), where to find it, and what it is used for. Data comes from
// lang/names.js, generated from tools/names_ar.py and the recipe files;
// sources are also read live from the loot, sieve, hammer and corpse tables.
import { ActionFormData } from "@minecraft/server-ui";
import { EquipmentSlot } from "@minecraft/server";
import { CATEGORIES, ITEMS, RECIPES, nameOf } from "./lang/names.js";
import { LOOT } from "./structures/loot.js";
import { CRUSH, SIFT_DROPS, SIFTABLE } from "./tools/sift.js";
import { POCKETS } from "./world/corpses.js";

const STATION = {
  crafting_table: "طاولة الصناعة",
  belowzero_engineering: "طاولة الهندسة",
  belowzero_chemistry: "محطة الكيمياء",
  belowzero_armory: "طاولة الأسلحة",
  furnace: "الفرن (أو المدخنة / نار المخيم)",
};

const PLACE = {
  shelter: "الملاجئ القديمة",
  lab: "المختبرات",
  vault: "الخزائن المحصنة",
  metro: "أنفاق المترو",
  ruins: "أطلال السطح",
  radio: "أبراج الراديو",
  apartment: "شقق المدن",
  office: "مكاتب الأبراج",
  hospital: "المستشفيات",
  police: "مراكز الشرطة",
  market: "الأسواق",
  gas: "محطات الوقود",
  military: "النقاط العسكرية",
};
const CORPSE = { civilian: "جثث المدنيين", soldier: "جثث الجنود", hazmat: "جثث فرق الإنقاذ", scientist: "جثث العلماء" };

/** Places, sieve contents, hammer chains and corpses that give an item. */
export function sourcesOf(id) {
  const out = [];
  const places = Object.entries(LOOT)
    .filter(([, t]) => t.entries.some((e) => e[0] === id))
    .map(([k]) => PLACE[k] ?? k);
  if (places.length) out.push(`§7صناديق: §f${places.join("، ")}`);
  const corpses = Object.entries(POCKETS)
    .filter(([, list]) => list.some((e) => e[0] === id))
    .map(([k]) => CORPSE[k]);
  if (corpses.length) out.push(`§7تفتيش: §f${corpses.join("، ")}`);
  const sieves = [];
  for (const [content, drops] of Object.entries(SIFT_DROPS)) {
    const d = drops.find((e) => e[0] === id);
    if (!d) continue;
    const block = Object.keys(SIFTABLE).find((b) => SIFTABLE[b] === Number(content));
    sieves.push(`${nameOf(block)} (${Math.round(Number(d[1]) * 100)}%)`);
  }
  if (sieves.length) out.push(`§7المنخل: §f${sieves.join("، ")}`);
  const crushed = Object.entries(CRUSH)
    .filter(([, to]) => to === id)
    .map(([from]) => nameOf(from));
  if (crushed.length) out.push(`§7المطرقة: §fاسحق ${[...new Set(crushed)].slice(0, 4).join("، ")}`);
  return out;
}

/** A recipe as text: the station, the grid with numbered keys, and a legend. */
export function recipeText(r) {
  const lines = [`§e${r.tags.map((t) => STATION[t] ?? t).join(" §7أو§e ")}`];
  if (r.kind === "furnace") {
    lines.push(`§7اطبخ: §f${nameOf(r.input)} §7← §a${nameOf(r.result)}`);
    return lines.join("\n");
  }
  if (r.kind === "shaped") {
    const keys = Object.keys(r.key);
    const num = (ch) => (ch === " " ? "-" : String(keys.indexOf(ch) + 1));
    for (const row of r.pattern) lines.push(`§f  [ ${row.split("").map(num).join(" ")} ]`);
    keys.forEach((k, i) => lines.push(`§b${i + 1}§7 = §f${nameOf(r.key[k])}`));
  } else {
    const counts = {};
    for (const i of r.ingredients) counts[i] = (counts[i] ?? 0) + 1;
    lines.push("§7بدون ترتيب:", ...Object.entries(counts).map(([i, n]) => `§f${n} × ${nameOf(i)}`));
  }
  lines.push(`§7الناتج: §a${r.count} × ${nameOf(r.result)}`);
  return lines.join("\n");
}

const iconOf = (id) => {
  if (!id.startsWith("belowzero:") || ["machines", "power", "stations", "world"].includes(ITEMS[id]?.[1])) return undefined;
  if (id === "belowzero:dust" || id === "belowzero:ash" || id === "belowzero:colony_core") return undefined;
  return `textures/items/belowzero_${id.split(":")[1]}`;
};

function itemPage(player, id, back) {
  const info = ITEMS[id] ?? [nameOf(id), null, "", ""];
  const makes = RECIPES.filter((r) => r.result === id);
  const uses = [
    ...new Set(
      RECIPES.filter((r) => r.result !== id && (Object.values(r.key ?? {}).includes(id) || (r.ingredients ?? []).includes(id) || r.input === id)).map(
        (r) => r.result,
      ),
    ),
  ];
  const src = sourcesOf(id);
  const body = [
    info[2] ? `§f${info[2]}` : "",
    "",
    "§l§aطريقة الصنع§r",
    ...(makes.length ? makes.map((r) => recipeText(r) + "\n") : ["§8لا يُصنع."]),
    "§l§aمن أين يأتي§r",
    info[3] ? `§7${info[3]}` : "",
    ...src,
    ...(uses.length ? ["", "§l§aيدخل في صنع§r", `§f${uses.map(nameOf).join("، ")}`] : []),
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");
  // Buttons jump to the mod ingredients of this item's recipes.
  const links = [
    ...new Set(makes.flatMap((r) => [...Object.values(r.key ?? {}), ...(r.ingredients ?? []), ...(r.input ? [r.input] : [])])),
  ].filter((i) => ITEMS[i]?.[1]);
  const form = new ActionFormData().title(`§l§2${info[0]}`).body(body);
  for (const l of links) form.button(`§8المكوّن: §0${nameOf(l)}`, iconOf(l));
  form.button("§l< رجوع");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection < links.length) itemPage(player, links[r.selection], () => itemPage(player, id, back));
      else back();
    })
    .catch(() => {});
}

function categoryPage(player, cat, back) {
  const ids = Object.keys(ITEMS).filter((k) => ITEMS[k][1] === cat);
  const form = new ActionFormData().title(`§l§2${CATEGORIES[cat]}`).body(`§7${ids.length} عنصر. اختر واحداً لترى صنعه ومصدره.`);
  for (const id of ids) form.button(`§l${ITEMS[id][0]}`, iconOf(id));
  form.button("§l< رجوع");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      if (r.selection < ids.length) itemPage(player, ids[r.selection], () => categoryPage(player, cat, back));
      else back();
    })
    .catch(() => {});
}

/** @param {import("@minecraft/server").Player} player @param {() => void} back */
export function openCodex(player, back) {
  const held = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  const cats = Object.keys(CATEGORIES);
  const form = new ActionFormData()
    .title("§l§2الموسوعة")
    .body("§7كل أغراض العالم: طريقة صنعها، والطاولة التي تُصنع عليها، ومن أين تجدها.\n§8نصيحة: امسك غرضاً واضغط «الغرض الذي في يدي».");
  for (const c of cats) form.button(`§l${CATEGORIES[c]}`);
  const heldId = held && ITEMS[held.typeId] ? held.typeId : undefined;
  if (heldId) form.button(`§lالغرض الذي في يدي: §2${ITEMS[heldId][0]}`, iconOf(heldId));
  form.button("§l< رجوع");
  form
    .show(player)
    .then((r) => {
      if (r.canceled) return;
      const again = () => openCodex(player, back);
      if (r.selection < cats.length) categoryPage(player, cats[r.selection], again);
      else if (heldId && r.selection === cats.length) itemPage(player, heldId, again);
      else back();
    })
    .catch(() => {});
}
