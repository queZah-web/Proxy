// The chiefs of the towers: who waits at the end of each storey, and what they can do
// besides hitting. Their looks and movement are made by tools/bosses.py. Nothing here
// runs by itself: trial.js asks once a second, and only while a chief is on its feet.
import { system, MolangVariableMap } from "@minecraft/server";

/** One letter each, a..j light and k..t dark: the entity, the bar and the movement carry it. */
const CHIEFS = {
  light: [["a", "حارس الفجر", ["slam", "leap"]], ["b", "نسر الشمس", ["leap", "bolts"]], ["c", "عملاق الرخام", ["slam", "call"]], ["d", "أسد النور", ["leap", "slam"]], ["e", "العين المضيئة", ["bolts", "call"]],
    ["f", "تنين الفجر", ["bolts", "slam"]], ["g", "قاضي السماء", ["bolts", "slam", "call"]], ["h", "الغزال الذهبي", ["leap", "slam", "bolts"]], ["i", "السيراف", ["bolts", "leap", "slam"]], ["j", "ملك النور", ["bolts", "slam", "leap", "call"]]],
  dark: [["k", "فارس الظل", ["slam", "leap"]], ["l", "غراب الموت", ["leap", "bolts"]], ["m", "عملاق السبج", ["slam", "call"]], ["n", "كلب الجحيم", ["leap", "slam"]], ["o", "العين السوداء", ["bolts", "call"]],
    ["p", "أفعى الهاوية", ["bolts", "slam"]], ["q", "سيد الأرواح", ["call", "bolts"]], ["r", "عنكبوت الظلام", ["leap", "slam", "call"]], ["s", "الملاك الساقط", ["bolts", "leap", "slam"]], ["t", "ملك الظلام", ["bolts", "slam", "leap", "call"]]],
};
export const chiefOf = (T, level) => {
  const [letter, name, moves] = CHIEFS[T.id][level];
  return { letter, name, moves, id: `nations:boss_${letter}` };
};
const RGB = { light: [1, 0.86, 0.4], dark: [0.75, 0.2, 1] };
/** Ticks from the start of the movement to the blow: what a player has to get out of the way. */
const BLOW = 20;
const REACH = { slam: 5.5, bolts: 1.9, leap: 3.5 };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * One special blow. It is always announced: the chief rises, the ground shows where it lands,
 * a second later it lands there and nowhere else.
 * @param {any} boss @param {any} T @param {string} move @param {any[]} team those inside
 * @param {{alive: () => boolean, call: () => void}} hooks
 */
export function cast(boss, T, move, team, hooks) {
  const dim = boss.dimension, [red, green, blue] = RGB[T.id], tint = new MolangVariableMap();
  tint.setColorRGB("variable.color", { red, green, blue });
  const show = (id, l) => {
    try {
      dim.spawnParticle(id, l, tint);
    } catch {} // nobody has the place loaded
  };
  const here = { ...boss.location }, near = [...team].sort((a, b) => flat(a.location, here) - flat(b.location, here)), feet = (l) => ({ x: l.x, y: here.y + 0.1, z: l.z });
  const marks = move === "bolts" ? near.map((p) => feet(p.location)) : move === "leap" ? [feet((near[near.length - 1] ?? boss).location)] : [feet(here)], reach = REACH[move] ?? 0;
  boss.playAnimation(`animation.nations.${boss.typeId.slice(8)}.cast`, { blendOutTime: 0.2 });
  for (const m of marks) show(move === "bolts" ? "nations:mark_small" : "nations:mark_big", m);
  for (const p of team) p.playSound(T.soft ? "beacon.power" : "mob.evocation_illager.prepare_attack", { volume: 0.7 });
  system.runTimeout(() => {
    if (!boss.isValid || !hooks.alive()) return;
    if (move === "call") return hooks.call();
    if (move === "leap") boss.teleport({ ...marks[0], y: here.y + 0.1 });
    for (const m of marks) show(move === "bolts" ? "nations:pillar" : "nations:burst", m);
    for (const p of team) {
      if (!p.isValid) continue;
      p.playSound(move === "bolts" ? "ambient.weather.lightning.impact" : "random.explode", { volume: 0.6 });
      const m = marks.find((v) => flat(v, p.location) <= reach && Math.abs(p.location.y - v.y) < (move === "bolts" ? 6 : 1.6)); // a jump at the right moment clears a slam
      if (m && p.applyDamage(5, { cause: "entityAttack", damagingEntity: boss }) && move !== "bolts") {
        const d = Math.max(0.5, flat(m, p.location));
        p.applyKnockback({ x: ((p.location.x - m.x) / d) * 1.6, z: ((p.location.z - m.z) / d) * 1.6 }, 0.45);
      }
    }
  }, BLOW);
}
