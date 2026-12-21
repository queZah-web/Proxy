// Route every piece of text the mod shows through the Arabic shaper, so
// the rest of the code simply writes Arabic. Imported first by main.js.
import { Entity, ItemStack, Player, ScreenDisplay, world } from "@minecraft/server";
import { ActionFormData, MessageFormData, ModalFormData } from "@minecraft/server-ui";
import { ar } from "./ar.js";

/** Wrap widths (in characters) per surface. */
export const WIDTH = { body: 44, chat: 52, lore: 30 };

function wrapMethod(proto, name, map) {
  const orig = proto?.[name];
  if (typeof orig !== "function") return;
  try {
    proto[name] = function (...args) {
      return orig.apply(this, map(args));
    };
  } catch {
    // read-only on this version: text shows unshaped
  }
}

const first = (w) => (args) => [ar(args[0], w), ...args.slice(1)];

function wrapAccessor(proto, name, w) {
  const d = proto && Object.getOwnPropertyDescriptor(proto, name);
  if (!d?.set || !d.configurable) return;
  try {
    Object.defineProperty(proto, name, {
      ...d,
      set(v) {
        d.set.call(this, ar(v, w));
      },
    });
  } catch {
    // not patchable
  }
}

export function installArabic() {
  for (const F of [ActionFormData, MessageFormData, ModalFormData]) {
    const p = F.prototype;
    wrapMethod(p, "title", first(0));
    wrapMethod(p, "body", first(WIDTH.body));
    wrapMethod(p, "header", first(WIDTH.body));
    wrapMethod(p, "label", first(WIDTH.body));
  }
  wrapMethod(ActionFormData.prototype, "button", first(0));
  wrapMethod(MessageFormData.prototype, "button1", first(0));
  wrapMethod(MessageFormData.prototype, "button2", first(0));
  const M = ModalFormData.prototype;
  wrapMethod(M, "toggle", first(0));
  wrapMethod(M, "slider", first(0));
  wrapMethod(M, "textField", (a) => [ar(a[0], 0), ar(a[1], 0), ...a.slice(2)]);
  wrapMethod(M, "dropdown", (a) => [ar(a[0], 0), Array.isArray(a[1]) ? a[1].map((o) => ar(o, 0)) : a[1], ...a.slice(2)]);
  wrapMethod(M, "submitButton", first(0));

  wrapMethod(ScreenDisplay.prototype, "setActionBar", first(0));
  wrapMethod(ScreenDisplay.prototype, "updateSubtitle", first(0));
  wrapMethod(ScreenDisplay.prototype, "setTitle", (a) => {
    const opts = a[1] && typeof a[1].subtitle === "string" ? { ...a[1], subtitle: ar(a[1].subtitle, 0) } : a[1];
    // The HUD feeds its data through titles prefixed "bz:"; leave those alone.
    return [typeof a[0] === "string" && a[0].startsWith("bz:") ? a[0] : ar(a[0], 0), opts, ...a.slice(2)];
  });
  wrapMethod(Player.prototype, "sendMessage", first(WIDTH.chat));
  wrapMethod(world, "sendMessage", first(WIDTH.chat));
  wrapMethod(ItemStack.prototype, "setLore", (a) => [Array.isArray(a[0]) ? a[0].flatMap((l) => ar(l, WIDTH.lore).split("\n")) : a[0]]);
  wrapAccessor(ItemStack.prototype, "nameTag", 0);
  wrapAccessor(Entity.prototype, "nameTag", 0);
}
