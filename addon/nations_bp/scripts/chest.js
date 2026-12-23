// A form that the resource pack draws as a double chest with the player's own
// inventory below (ui/server_form.json, from the owner's SMP add-on).
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";
import { iconOf } from "./prices.js";
import { invOf, pretty, enchantsOf, wearOf, roman } from "./items.js";

const FLAG = "§c§h§e§s§t"; // in the title: draw a chest
const SIZE = 54, BAG = 63; // 0-53 chest, 54-62 a hidden row, 63-98 the inventory
const ORDER = Array.from({ length: 36 }, (_, i) => (i + 9) % 36); // rows first, hotbar last

const turn = new Map();
export const forgetForms = (id) => turn.delete(id);
/**
 * Shows a form as soon as the player's screen is free. Only the newest request
 * of a player keeps trying, so typing /shop ten times costs nothing.
 */
export async function showLatest(player, form) {
  const mine = (turn.get(player.id) ?? 0) + 1;
  turn.set(player.id, mine);
  for (let i = 0; i < 40 && player.isValid && turn.get(player.id) === mine; i++) {
    let r;
    try {
      r = await form.show(player);
    } catch (e) {
      if (!player.isValid) return undefined; // left while reading
      throw e;
    }
    if (r.cancelationReason !== FormCancelationReason.UserBusy) return player.isValid ? r : undefined;
    await system.waitTicks(10);
  }
  return undefined;
}

/**
 * What the pack reads from a button: one letter for the kind of slot, three
 * characters for the number, then ~ and the hover text (# for none). The text
 * may not begin with a digit.
 */
function encode(s, low) {
  if (!s) return `${low ? "d" : "c"}   #`;
  const head = (s.green ? (low ? "h" : "g") : low ? "d" : "c") + (s.amount > 1 ? String(Math.min(s.amount, 999)) : "").padStart(3, " ");
  return s.name ? `${head}~${[s.name, ...(s.lore ?? []).map((l) => `§r§7${l}`)].join("\n").replace(/~/g, "-")}` : `${head}#`;
}

/** @typedef {{icon: string, name?: string, lore?: string[], amount?: number, green?: boolean, run?: () => any}} Slot */
export class Chest {
  /** @param {string} title */
  constructor(title) {
    this.title = title;
    /** @type {(Slot | undefined)[]} */
    this.slots = Array(SIZE).fill(undefined);
    this.bagInfo = undefined;
    this.bagClick = undefined;
  }
  /** @param {number} i @param {Slot | false | undefined} slot */
  set(i, slot) {
    if (slot) this.slots[i] = slot;
    return this;
  }
  /** The player's own items: info(item) gives extra lines, click(slot, item) runs only if that item is still there. */
  bag(info, click) {
    this.bagInfo = info;
    this.bagClick = click;
    return this;
  }
  /** Grey glass in every empty place. */
  glass() {
    for (let i = 0; i < SIZE; i++) this.slots[i] ??= { icon: "textures/smp/pane_gray" };
    return this;
  }
  async show(player) {
    if (!player.isValid) return;
    const form = new ActionFormData().title(FLAG + this.title);
    for (const s of this.slots) form.button(encode(s, false), s?.icon || undefined);
    for (let i = 0; i < 9; i++) form.button("x   #");
    const inv = invOf(player), items = ORDER.map((i) => inv.getItem(i));
    for (const it of items) {
      if (!it) form.button(encode(undefined, true));
      else {
        const wear = wearOf(it), lore = enchantsOf(it).map((e) => `§d${pretty(e.type.id)} ${roman(e.level)}`);
        if (wear) lore.push(`المتانة: §f${it.getComponent("minecraft:durability").maxDurability - wear}`);
        form.button(encode({ icon: "", name: it.nameTag ? `§o${it.nameTag}` : pretty(it.typeId), amount: it.amount, lore: [...lore, ...(this.bagInfo?.(it) ?? [])] }, true), iconOf(it.typeId));
      }
    }
    for (;;) {
      const r = await showLatest(player, form);
      if (!r || r.canceled || r.selection === undefined) return;
      const n = r.selection;
      try {
        if (n < SIZE) {
          const run = this.slots[n]?.run;
          if (run) return void (await run());
        } else if (n >= BAG && this.bagClick) {
          const slot = ORDER[n - BAG], was = items[n - BAG], now = invOf(player).getItem(slot);
          // the inventory may have moved while the menu was open
          if (was) return void (await this.bagClick(slot, now && now.typeId === was.typeId && now.amount === was.amount ? now : undefined));
        }
      } catch (e) {
        console.warn(`[nations] chest menu: ${e}\n${e?.stack ?? ""}`);
        return player.isValid && player.sendMessage("§cصار خطأ، حاول مرة ثانية.");
      }
      // glass or an empty place: the chest stays open
    }
  }
}
export const back = (run) => ({ icon: "textures/items/arrow", name: "§eرجوع", run });
export const close = { icon: "textures/blocks/barrier", name: "§cإغلاق", run: () => {} };
export const next = (run, page, pages) => page < pages - 1 && { icon: "textures/items/arrow", name: "§eالصفحة التالية", lore: [`${page + 2} / ${pages}`], run };
export const prev = (run, page, pages) => page > 0 && { icon: "textures/items/arrow", name: "§eالصفحة السابقة", lore: [`${page} / ${pages}`], run };
