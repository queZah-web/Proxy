// Private plots: a citizen locks a rectangle of the nation's land, and the
// other citizens can no longer change anything inside it. Bedrock to sky.
import { players, plots, savePlots } from "./store.js";
import { MAX_PLOTS, PLOT_SIDE } from "./config.js";
import { zoneAt, OVERWORLD } from "./geo.js";

/** plot: {o owner id, a x0, b z0, c x1, d z1, on locked?, ok [trusted ids]} */
export const plotAt = (nat, x, z) => plots[nat]?.find((p) => x >= p.a && x <= p.c && z >= p.b && z <= p.d);
export const plotsOf = (nat, pid) => (plots[nat] ?? []).filter((p) => p.o === pid);
export const ownerName = (p) => players.get(p.o)?.name ?? "؟";

/** The locked plot that keeps this player out, if any. */
export function lockedFor(pid, nat, x, z) {
  const p = plotAt(nat, x, z);
  return p?.on && p.o !== pid && !p.ok.includes(pid) ? p : undefined;
}

/** "" when it worked, or the reason it did not. */
export function addPlot(player, x0, z0, x1, z1) {
  const nat = players.get(player.id)?.nat;
  if (!nat) return "ما عندك دولة.";
  if (player.dimension.id !== OVERWORLD) return "الحماية بأرض دولتك فقط.";
  const a = Math.min(x0, x1), b = Math.min(z0, z1), c = Math.max(x0, x1), d = Math.max(z0, z1);
  if (plotsOf(nat, player.id).length >= MAX_PLOTS) return `عندك ${MAX_PLOTS} مناطق، وهذا الحد. احذف وحدة أول.`;
  if (c - a + 1 > PLOT_SIDE || d - b + 1 > PLOT_SIDE) return `المنطقة كبيرة (${c - a + 1}×${d - b + 1}). الحد ${PLOT_SIDE}×${PLOT_SIDE}.`;
  if (c - a < 2 || d - b < 2) return "المنطقة صغيرة، أقل شي 3×3.";
  // a nation is a square, so its corners are enough
  for (const [x, z] of [[a, b], [a, d], [c, b], [c, d]]) {
    const zone = zoneAt(x, z);
    if (zone.nation?.id !== nat || zone.kind === "fence") return "لازم المنطقة كلها تكون داخل أرض دولتك وبعيدة عن السياج.";
  }
  const n = zoneAt(a, b).nation, S = 7;
  if (a <= n.x + S && c >= n.x - S && b <= n.z + S && d >= n.z - S) return "ما ينفع تاخذ سبون الدولة.";
  const hit = (plots[nat] ?? []).find((p) => a <= p.c && c >= p.a && b <= p.d && d >= p.b);
  if (hit) return `المنطقة تتداخل ويه منطقة ${ownerName(hit)}.`;
  (plots[nat] ??= []).push({ o: player.id, a, b, c, d, on: true, ok: [] });
  savePlots(nat);
  return "";
}
export function dropPlot(nat, plot) {
  plots[nat] = (plots[nat] ?? []).filter((p) => p !== plot);
  savePlots(nat);
}
/** Somebody left the nation: the land is everybody's again. */
export function dropPlotsOf(nat, pid) {
  if (!plots[nat]?.length) return;
  plots[nat] = plots[nat].filter((p) => p.o !== pid);
  for (const p of plots[nat]) p.ok = p.ok.filter((v) => v !== pid);
  savePlots(nat);
}

/** First corner of a plot being marked out: player id -> {x, z}. */
export const marking = new Map();
/** Until when a player sees the outlines: player id -> time. */
export const showing = new Map();
