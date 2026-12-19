// The story of the dead world, told through Data Disks found in ruins,
// labs, shelters and radio towers. Each disk holds one archive entry;
// reading it unlocks the entry in the terminal for that player.
import { ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { getFlag, setFlag } from "./state.js";

export const DISK = "belowzero:data_disk";

export const ARCHIVES = [
  {
    title: "Emergency Broadcast",
    text: "This is the Emergency Broadcast System. Multiple detonations confirmed on every continent. Proceed to your assigned shelter immediately. Do not look at the sky. Do not stop for belongings. Seal the door.",
  },
  {
    title: "The Yellow Night",
    text: "The sky went yellow, then brown, then black. The sirens ran for six hours and stopped. The air outside burns the throat. Radio says the fallout will 'settle within weeks'. Radio stopped talking on day three.",
  },
  {
    title: "Shelter Program Memo",
    text: "Program MERIDIAN: 40,000 single-family shelters, randomly distributed to prevent targeting. Each unit: one sealed chamber, one tree for oxygen and morale, soil and fertiliser. Occupants are expected to be self-sufficient. There is no rescue plan.",
  },
  {
    title: "Lab Notes - Air",
    text: "The atmosphere is not only radioactive, it is chemically wrong. Ozone gone, sulphur compounds everywhere. Carbon filters buy minutes. Electrostatic scrubbers can hold a small volume breathable indefinitely, if there is power.",
  },
  {
    title: "Lab Notes - The Bloom",
    text: "We call it the Bloom. Irradiated tissue that does not die. Subjects keep walking after their hearts stop. They are drawn to warmth and light. Do not let them touch exposed skin: the contamination spreads through contact.",
  },
  {
    title: "Lab Notes - Deposits",
    text: "The blasts cracked the deep rock. Uranium veins are exposed below level -16, glowing faintly green. A decay generator could run for weeks on a handful, but whoever stands next to it pays the price.",
  },
  {
    title: "Personal Log - Day 112",
    text: "Water from the rock tastes like metal. I boil everything now. My hair is falling out. I found seeds in the old soil when I sifted it under the lamp. Wheat. Real wheat. I cried for an hour.",
  },
  {
    title: "Metro Line 4",
    text: "The deep metro was supposed to be the second refuge. Too many people, not enough air. When the ventilation failed they sealed the platforms. Some of them are still down there. Do not answer if they knock.",
  },
  {
    title: "Radio - Haven",
    text: "...anyone receiving this... this is Haven... we have power, water, a working scrubber... we are a community of survivors... follow the towers... signal strength is better above ground... Haven out.",
  },
  {
    title: "Ground Zero",
    text: "Satellite images before the network died: four impact sites in this region. The craters still glow at night. Instruments melted at 200 metres. Nobody goes there. Nobody comes back from there.",
  },
  {
    title: "Project REBIRTH",
    text: "If an atmospheric purifier could run at scale, one sector at a time could be cleaned. Plants first, then animals, then us. It needs more power than any of us has. It needs all of us working together.",
  },
  {
    title: "Last Transmission",
    text: "To whoever finds this: the surface is not dead. It is waiting. We failed, but you do not have to. Build. Find the others. Take the sky back.",
  },
];

/** Create a disk holding a random entry. */
export function makeDataDisk(index = Math.floor(Math.random() * ARCHIVES.length)) {
  try {
    const disk = new ItemStack(DISK, 1);
    disk.setDynamicProperty("bz:entry", index);
    disk.setLore([`§7Archive #${String(index + 1).padStart(2, "0")}`, "§8Use to read"]);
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
    .title(`§l§2ARCHIVE #${String(index + 1).padStart(2, "0")}`)
    .header(e.title)
    .divider()
    .label(`§7${e.text}`)
    .divider()
    .label(isNew ? "§aNew entry added to Terminal > Archives." : "§8Already in your archives.")
    .button("§lClose")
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
    return "§7No archives recovered.\n\n§8Data Disks are found in old shelters, labs,\n§8metro tunnels, surface ruins and radio towers.";
  }
  return [
    `§7Recovered: §f${list.length} / ${ARCHIVES.length}`,
    "",
    ...list.map((i) => `§l§a#${String(i + 1).padStart(2, "0")} ${ARCHIVES[i].title}§r\n§7${ARCHIVES[i].text}\n`),
  ].join("\n");
}
