// Forms answer from a queue the test fills: player.forms.push(fn | value)
const text = (t) => { if (typeof t !== "string" || /undefined|NaN|\[object/.test(t)) throw new Error(`bad form text: ${t}`); return t; };
export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };
class Form {
  buttons = []; fields = []; t = ""; b = "";
  title(t) { this.raw = text(t); this.chest = t.startsWith("§c§h§e§s§t"); this.t = t.replace(/^(§c§h§e§s§t|n[lp]~)/, ""); return this; } body(t) { this.b = text(t); return this; }
  button(t, icon) { text(t); if (icon !== undefined) text(icon); this.buttons.push({ t, icon }); return this; }
  button1(t) { return this.button(t); } button2(t) { return this.button(t); }
  textField(l, p, o) { text(l); this.fields.push(o?.defaultValue ?? ""); return this; }
  slider(l, a, b, o) { if (o.defaultValue < a || o.defaultValue > b) throw new Error("slider"); this.fields.push(o.defaultValue); return this; }
  dropdown(l, items, o = { defaultValueIndex: 0 }) { if (!(o.defaultValueIndex in items)) throw new Error("dropdown"); this.fields.push(o.defaultValueIndex); return this; }
  toggle(l, o) { this.fields.push(o.defaultValue); return this; } submitButton() { return this; }
  async show(player) {
    seen.push(this); player.lastForm = this;
    if (this.chest) { if (this.buttons.length !== 99) throw new Error("chest size"); for (const b of this.buttons) if (!/^[cgdhx][ \d]{3}(#$|~\D)/.test(b.t) || b.t.slice(5).includes("~")) throw new Error(`chest button ${b.t}`); }
    if (this.raw?.startsWith("np~") && (this.buttons.length !== 12 || !/^np~[a-h][012](\$[\d,.MBT ]{13}){2}\d\/8  [\d/ ]{10}\d+\/10 *\S/.test(this.raw))) throw new Error(`passport ${this.raw}`);
    if (!player.forms.length) return { canceled: true, cancelationReason: "UserClosed" };
    const a = player.forms.shift(), v = typeof a === "function" ? a(this) : a;
    if (typeof v === "string") {
      const i = this.buttons.findIndex((b) => b.t.includes(v));
      if (i < 0) throw new Error(`no button "${v}" in "${this.t}": ${this.buttons.map((b) => b.t.replace(/\n/g, " / ")).join(" | ")}`);
      return { canceled: false, selection: i };
    }
    return Array.isArray(v) ? { canceled: false, formValues: v } : { canceled: false, selection: v };
  }
}
export const seen = [];
export class ActionFormData extends Form {} export class ModalFormData extends Form {} export class MessageFormData extends Form {}

export const uiManager = { closeAllForms() {} };
