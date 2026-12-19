// Survivors: people found in the ruins who can join your settlement.
// Their identity (name, profession, skill) lives on the entity itself as
// dynamic properties; the profession also picks the skin (entity property).
import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

export const SURVIVOR = "belowzero:survivor";

export const PROFESSIONS = [
  { id: "farmer", name: "Farmer", color: "§2", desc: "Grows food for the settlement (+food stock, bread)." },
  { id: "technician", name: "Technician", color: "§9", desc: "Runs the water systems (+water stock)." },
  { id: "engineer", name: "Engineer", color: "§e", desc: "Builds parts (circuit boards, copper coils)." },
  { id: "medic", name: "Medic", color: "§c", desc: "Makes Anti-Rad Pills and treats radiation near the core." },
  { id: "scavenger", name: "Scavenger", color: "§6", desc: "Goes out and brings back salvage every day." },
  { id: "guard", name: "Guard", color: "§7", desc: "Fights mutants that come near the settlement." },
  { id: "trader", name: "Trader", color: "§d", desc: "Opens the Market at the Colony Core, earns Trade Chips." },
  { id: "scientist", name: "Scientist", color: "§b", desc: "Produces research data for future technology." },
];

const FIRST = ["Amir", "Lena", "Omar", "Sara", "Yusuf", "Mira", "Karim", "Noor", "Hana", "Tariq", "Elif", "Jonas", "Rana", "Idris",
  "Maya", "Samir", "Zara", "Leo", "Dina", "Rami", "Aya", "Felix", "Salma", "Hugo", "Layla", "Nadia", "Basil", "Iris"];
const LAST = ["Haddad", "Novak", "Rahman", "Silva", "Kaya", "Moreau", "Aziz", "Weber", "Nasser", "Costa", "Ibrahim", "Lund"];

const QUOTES = {
  stranded: [
    "I haven't seen another living face in months...",
    "Please, I'm almost out of filters.",
    "Is there still a place where people live together?",
    "I heard the radio. Haven. Is it real?",
    "I can work. Just give me clean water.",
  ],
  member: [
    "We are going to make it. I can feel it.",
    "The water tastes almost normal today.",
    "I dream about the sky sometimes. The blue one.",
    "Thank you for taking me in.",
    "More people means more hands. And more mouths.",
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
  const name = data.name ?? `${pick(FIRST)} ${pick(LAST)}`;
  const skill = data.skill ?? 1 + Math.floor(Math.random() * 3);
  entity.setDynamicProperty("bz:prof", profIndex);
  entity.setDynamicProperty("bz:name", name);
  entity.setDynamicProperty("bz:skill", skill);
  if (data.owner) entity.setDynamicProperty("bz:owner", data.owner);
  try {
    entity.setProperty("belowzero:prof", profIndex);
  } catch {
    // property missing (old pack): default skin
  }
  const p = PROFESSIONS[profIndex];
  entity.nameTag = `${p.color}${name}\n§7${p.name}${data.owner ? "" : " §8(stranded)"}`;
}

/** Spawn a stranded survivor (used by structures). */
export function spawnStranded(dim, pos) {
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
    .title(`§l${d.prof.color}${d.name.toUpperCase()}`)
    .header(`${d.prof.name}  ${stars(d.skill)}`)
    .label(`§7"${pick(QUOTES.stranded)}"\n\n§8${d.prof.desc}`)
    .divider();
  const actions = [];
  if (colony?.core) {
    form.button("§lInvite to my settlement");
    actions.push("invite");
  } else {
    form.label("§eYou have no settlement yet.\n§8Place and set up a Colony Core to take survivors in.");
  }
  form.button("§lLeave");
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
  const mood = morale >= 70 ? "§aHappy" : morale >= 40 ? "§eOkay" : morale >= 20 ? "§6Unhappy" : "§cAbout to leave";
  const mine = d.owner === player.id;
  const form = new ActionFormData()
    .title(`§l${d.prof.color}${d.name.toUpperCase()}`)
    .header(`${d.prof.name}  ${stars(d.skill)}`)
    .label(`§7"${pick(QUOTES.member)}"\n\n§7Morale: ${mood} §8(${morale})\n§8${d.prof.desc}`)
    .divider();
  const actions = [];
  if (mine && d.prof.id === "trader") {
    form.button("§lOpen Market");
    actions.push("market");
  }
  if (mine) {
    form.button("§lDismiss from settlement");
    actions.push("dismiss");
  }
  form.button("§lClose");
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
