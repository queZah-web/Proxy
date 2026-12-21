// Forms are never shown while generating the map.
class Form {
  constructor() {
    return new Proxy(this, { get: (t, k, r) => (k === "show" ? () => Promise.resolve({ canceled: true }) : () => r) });
  }
}
export class ActionFormData extends Form {}
export class ModalFormData extends Form {}
export class MessageFormData extends Form {}
export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };
