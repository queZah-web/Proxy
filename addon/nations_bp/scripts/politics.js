// Nations: citizens, ranks, treasury, alliances, sectors and wars.
import { world } from "@minecraft/server";
import * as C from "./config.js";
import { zoneAt, byId, OVERWORLD } from "./geo.js";
import { players, nations, claims, meta, rec, savePlayer, saveNation, saveClaims, saveMeta } from "./store.js";
import { notice, cash } from "./notice.js";
import { siteSpawn } from "./sites.js";
import { dropPlotsOf } from "./plots.js";
import { commas } from "./look.js";

const MIN = 60000, DAY = 86400000;
export const RANKS = ["مواطن", "وزير", "رئيس"];
const ICON = C.ICON;

export const title = (id) => (byId[id] ? `${byId[id].glyph} ${byId[id].c}${byId[id].name}§r` : "§7بلا دولة§r");
export const members = (id) => [...players].filter(([, p]) => p.nat === id);
export const active = (id) => members(id).filter(([, p]) => Date.now() - p.seen < C.INACTIVE_DAYS * DAY);
export const online = (id) => world.getAllPlayers().filter((p) => players.get(p.id)?.nat === id);
export const sectorsOf = (id) => Object.keys(claims).filter((k) => claims[k] === id);
export const power = (id) => {
  const n = nations[id];
  return active(id).length * 10 + sectorsOf(id).length * 5 + n.wins * 25 + Math.floor(n.treasury / 1000);
};
export const isPresident = (id, pid) => nations[id]?.president === pid;

export function tellNation(id, msg) {
  for (const p of online(id)) p.sendMessage(msg);
}
export const news = (msg) => world.sendMessage(`§8[${ICON.globe}§8]§r ${msg}`);

export function money(pid, delta) {
  const p = players.get(pid);
  if (!p || p.money + delta < 0) return false;
  p.money = Math.floor(p.money + delta);
  savePlayer(pid);
  return true;
}
export function treasury(id, delta) {
  const n = nations[id];
  if (!n || n.treasury + delta < 0) return false;
  n.treasury = Math.floor(n.treasury + delta);
  saveNation(id);
  return true;
}

/* ---------- membership ---------- */

/** Nine citizens and a president, whoever is online. */
export const isFull = (id) => members(id).length >= C.MAX_MEMBERS;

/** Every action returns "" when it worked, or the reason it did not. */
export function join(player, id) {
  const p = rec(player);
  if (p.nat) return "انت أصلاً بدولة، اطلع منها أول.";
  const wait = p.left + C.SWITCH_HOURS * 60 * MIN - Date.now();
  if (wait > 0) return `لازم تنتظر ${Math.ceil(wait / (60 * MIN))} ساعة قبل ما تنضم لدولة ثانية.`;
  if (isFull(id)) return `هاي الدولة ممتلئة (${C.MAX_MEMBERS} لاعبين: رئيس و${C.MAX_MEMBERS - 1} مواطنين). اختار دولة ثانية.`;
  p.nat = id;
  p.role = 0;
  if (!players.has(nations[id].president)) {
    nations[id].president = player.id;
    p.role = 2;
    saveNation(id);
  }
  savePlayer(player.id);
  tag(player);
  setHome(player);
  news(`§f${player.name}§7 انضم إلى ${title(id)}${p.role === 2 ? ` §7وصار ${ICON.crown} §eالرئيس` : ""}`);
  return "";
}

export function setHome(player) {
  const p = rec(player), s = siteSpawn(p.nat || "hub") ?? siteSpawn("hub");
  if (s) player.setSpawnPoint({ dimension: world.getDimension(OVERWORLD), x: Math.floor(s.x), y: s.y, z: Math.floor(s.z) });
}

export function leave(pid, kicked = false) {
  const p = players.get(pid);
  if (!p?.nat) return "ما عندك دولة.";
  const id = p.nat;
  if (!kicked && warOf(id)?.phase === "on") return "ما تكدر تطلع من دولتك وسط الحرب.";
  p.nat = "";
  p.role = 0;
  p.left = kicked ? 0 : Date.now();
  savePlayer(pid);
  dropPlotsOf(id, pid);
  if (nations[id].president === pid) {
    const next = active(id).sort(([, a], [, b]) => b.role - a.role || b.seen - a.seen)[0];
    nations[id].president = next ? next[0] : "";
    if (next) {
      next[1].role = 2;
      savePlayer(next[0]);
    }
    saveNation(id);
  }
  tellNation(id, `§7${p.name} ترك الدولة.`);
  const pl = world.getAllPlayers().find((o) => o.id === pid);
  if (pl) {
    tag(pl);
    setHome(pl);
  }
  return "";
}

export function setRole(id, pid, role) {
  const p = players.get(pid), n = nations[id];
  if (!p || p.nat !== id) return "هذا اللاعب مو من دولتك.";
  if (role === 2) {
    const old = players.get(n.president);
    if (old && n.president !== pid) {
      old.role = 1;
      savePlayer(n.president);
    }
    n.president = pid;
    saveNation(id);
  } else if (n.president === pid) return "ما ينفع تنزّل الرئيس، انقل الرئاسة أول.";
  p.role = role;
  savePlayer(pid);
  for (const o of online(id)) tag(o);
  tellNation(id, `${title(id)} §7» §f${p.name} §7صار §e${RANKS[role]}`);
  return "";
}

/** The president has been away for days: let a citizen step up. */
export const presidentAway = (id) => {
  const p = players.get(nations[id].president);
  return !p || p.nat !== id || Date.now() - p.seen > C.INACTIVE_DAYS * DAY;
};

/** Name over the head: flag, rank and name, the nation, and the money. Sent only when it differs. */
export function tag(player) {
  const p = rec(player), n = byId[p.nat];
  const mark = p.role === 2 ? ICON.crown : p.role === 1 ? ICON.star : "";
  const text = `${n ? `${n.glyph} ${mark}${n.c}${player.name}\n§7${n.name}` : `§7${player.name}`}${meta.noPurse ? "" : `\n§a$${commas(p.money)}`}`;
  if (player.nameTag !== text) player.nameTag = text;
}

/* ---------- diplomacy ---------- */

export const allied = (a, b) => !!a && !!b && a !== b && nations[a].allies.includes(b);
export const friends = (a, b) => !!a && (a === b || allied(a, b));

export function askAlly(a, b) {
  if (a === b || allied(a, b)) return "انتو أصلاً حلفاء.";
  if (atWar(a, b)) return "ما ينفع حلف وسط حرب بينكم.";
  const A = nations[a], B = nations[b];
  if (A.asks.includes(b)) {
    A.asks = A.asks.filter((v) => v !== b);
    B.asks = B.asks.filter((v) => v !== a);
    A.allies.push(b);
    B.allies.push(a);
    news(`${ICON.shield} §aحلف جديد:§r ${title(a)} §7و§r ${title(b)}`);
  } else if (B.asks.includes(a)) return "طلب الحلف مرسل قبل، انتظر الرد.";
  else {
    B.asks.push(a);
    tellNation(b, `${ICON.shield} ${title(a)} §eتطلب حلف وياكم! الرئيس يرد من قائمة الدبلوماسية.`);
  }
  saveNation(a);
  saveNation(b);
  return "";
}
export function breakAlly(a, b) {
  if (!allied(a, b)) return "ماكو حلف بينكم.";
  nations[a].allies = nations[a].allies.filter((v) => v !== b);
  nations[b].allies = nations[b].allies.filter((v) => v !== a);
  saveNation(a);
  saveNation(b);
  news(`§cانتهى الحلف بين§r ${title(a)} §cو§r ${title(b)}`);
  return "";
}

/* ---------- war ---------- */

export const warOf = (id) => meta.wars.find((w) => w.a === id || w.b === id);
const enemyIn = (w, id) => (w.a === id ? w.b : w.a);
export const atWar = (a, b) => {
  const w = a && warOf(a);
  return !!w && a !== b && enemyIn(w, a) === b;
};
/** Fighting has actually started. */
export const fighting = (a, b) => atWar(a, b) && warOf(a).phase === "on";
const pair = (a, b) => [a, b].sort().join("|");

export function declareWar(a, b) {
  if (meta.off?.wars) return "إعلان الحروب طافي من الإدارة.";
  if (a === b) return "ما ينفع تحارب دولتك.";
  if (allied(a, b)) return "هاي دولة حليفة، أنهِ الحلف أول.";
  if (warOf(a)) return "انتو أصلاً بحرب.";
  if (warOf(b)) return "هاي الدولة مشغولة بحرب ثانية.";
  if (!online(b).length) return "ماكو أحد متصل من هاي الدولة، الحرب لازم تكون عادلة.";
  const rest = (meta.history[pair(a, b)] ?? 0) + C.WAR_COOLDOWN_MIN * MIN - Date.now();
  if (rest > 0) return `توكم مخلصين حرب، انتظروا ${Math.ceil(rest / MIN)} دقيقة.`;
  if (!treasury(a, -C.WAR_COST)) return `الخزينة تحتاج $${commas(C.WAR_COST)} لإعلان الحرب.`;
  meta.wars.push({ a, b, sa: 0, sb: 0, phase: "prep", ends: Date.now() + C.WAR_PREP_MIN * MIN, peace: "" });
  saveMeta();
  news(`${ICON.sword} §c§lإعلان حرب!§r ${title(a)} §cعلى§r ${title(b)} §7- تبدي بعد ${C.WAR_PREP_MIN} دقائق`);
  sound("mob.wither.spawn");
  return "";
}

const sound = (id) => {
  for (const p of world.getAllPlayers()) p.playSound(id, { volume: 0.6 });
};

export function score(id, pts, why) {
  const w = warOf(id);
  if (!w || w.phase !== "on") return;
  if (w.a === id) w.sa += pts;
  else w.sb += pts;
  saveMeta();
  const msg = `${ICON.sword} ${title(id)} §e+${pts}§7 ${why} §8(${w.sa} - ${w.sb})`;
  tellNation(w.a, msg);
  tellNation(w.b, msg);
}

export function offerPeace(id) {
  const w = warOf(id);
  if (!w) return "ماكو حرب.";
  if (w.peace && w.peace !== id) {
    endWar(w, null, "§aاتفاق سلام");
    return "";
  }
  w.peace = id;
  saveMeta();
  tellNation(enemyIn(w, id), `§a${title(id)} §aتعرض السلام! الرئيس يوافق من قائمة الحرب.`);
  return "";
}
export function surrender(id) {
  const w = warOf(id);
  if (!w) return "ماكو حرب.";
  endWar(w, enemyIn(w, id), "§eاستسلام");
  return "";
}

/** winner undefined: decided by score. null: nobody. */
export function endWar(w, winner, why = "") {
  meta.wars = meta.wars.filter((o) => o !== w);
  meta.history[pair(w.a, w.b)] = Date.now();
  if (winner === undefined) winner = w.sa === w.sb ? null : w.sa > w.sb ? w.a : w.b;
  if (winner) {
    const loser = enemyIn(w, winner);
    const loot = Math.min(C.WAR_LOOT_MAX, Math.floor(nations[loser].treasury * C.WAR_LOOT));
    treasury(loser, -loot);
    treasury(winner, loot);
    nations[winner].wins++;
    nations[loser].losses++;
    saveNation(winner);
    saveNation(loser);
    news(`${ICON.crown} §6§lانتصار!§r ${title(winner)} §7هزمت§r ${title(loser)} §8(${w.sa} - ${w.sb})§7 وغنمت §a$${commas(loot)} ${why}`);
  } else news(`§7انتهت الحرب بين§r ${title(w.a)} §7و§r ${title(w.b)} §7بالتعادل. ${why}`);
  saveMeta();
  sound("ui.toast.challenge_complete");
}

/* ---------- sectors ---------- */

export const maxSectors = (id) => C.SECTOR_BASE + active(id).length;
export function claimHere(player) {
  if (meta.off?.claims) return "ضم القطاعات طافي من الإدارة.";
  const id = rec(player).nat, l = player.location;
  const z = zoneAt(Math.floor(l.x), Math.floor(l.z), player.dimension.id);
  if (z.kind !== "sector") return "لازم توگف بالأراضي الحرة، وهي ورا حدود الدول.";
  const owner = claims[z.sector];
  if (owner === id) return "هذا القطاع إلكم أصلاً.";
  if (owner) return "هذا القطاع محجوز، تكدر تحتله بالحرب فقط.";
  if (sectorsOf(id).length >= maxSectors(id)) return `وصلتوا الحد (${maxSectors(id)}). كل ما زاد عدد مواطنيكم زاد الحد.`;
  if (!treasury(id, -C.SECTOR_COST)) return `الخزينة تحتاج $${commas(C.SECTOR_COST)}`;
  claims[z.sector] = id;
  saveClaims();
  news(`${title(id)} §7ضمّت قطاع جديد §8[${z.sector}]`);
  return "";
}
export function dropSector(key) {
  delete claims[key];
  saveClaims();
}

/* ---------- ticking: once a second ---------- */

/** capture progress: zone key -> {by, sec} */
const captures = new Map();

export function warTick() {
  const now = Date.now();
  for (const w of [...meta.wars]) {
    if (w.phase === "prep" && now >= w.ends) {
      w.phase = "on";
      w.ends = now + C.WAR_MIN * MIN;
      saveMeta();
      news(`${ICON.sword} §4§lبدت الحرب!§r ${title(w.a)} §cضد§r ${title(w.b)} §7- ${C.WAR_MIN} دقيقة`);
      sound("raid.horn");
    } else if (w.phase === "on" && now >= w.ends) endWar(w, undefined);
  }
  if (!meta.wars.some((w) => w.phase === "on")) {
    captures.clear();
    return;
  }
  // who is standing where?
  const zones = new Map();
  for (const p of world.getAllPlayers()) {
    const id = players.get(p.id)?.nat;
    if (!id || p.dimension.id !== OVERWORLD || (p.getComponent("minecraft:health")?.currentValue ?? 1) <= 0) continue;
    const { x, z } = p.location, zone = zoneAt(Math.floor(x), Math.floor(z));
    let key, owner;
    if (zone.kind === "sector" && claims[zone.sector]) {
      key = zone.sector;
      owner = claims[key];
    } else if (zone.kind === "capital") {
      key = `core:${zone.nation.id}`;
      owner = zone.nation.id;
    } else continue;
    if (id !== owner && !fighting(id, owner)) continue;
    const s = zones.get(key) ?? { owner, attackers: [], defended: false, by: "" };
    if (id === owner) s.defended = true;
    else {
      s.attackers.push(p);
      s.by = id;
    }
    zones.set(key, s);
  }
  for (const key of captures.keys()) if (!zones.get(key)?.attackers.length) captures.delete(key);
  for (const [key, s] of zones) {
    if (!s.attackers.length) continue;
    const core = key.startsWith("core:"), need = core ? C.CORE_CAPTURE_SEC : C.SECTOR_CAPTURE_SEC;
    if (core && now - nations[s.owner].coreAt < C.CORE_COOLDOWN_MIN * MIN) continue;
    const c = captures.get(key) ?? { sec: 0 };
    if (c.sec === 0) tellNation(s.owner, `${ICON.sword} §c§lانتبهوا!§r ${title(s.by)} §cتحتل ${core ? "سبون الدولة" : `القطاع [${key}]`}`);
    if (!s.defended) c.sec++;
    captures.set(key, c);
    const bar = Math.round((c.sec / need) * 20);
    for (const p of s.attackers)
      notice(p, s.defended ? "§cأكو مدافع! لازم تطلعوه أول" : `§eاحتلال §a${"|".repeat(bar)}§8${"|".repeat(20 - bar)}`);
    if (c.sec < need) continue;
    captures.delete(key);
    if (core) {
      nations[s.owner].coreAt = now;
      saveNation(s.owner);
      score(s.by, C.SCORE_CORE, "احتلال سبون الدولة");
    } else {
      claims[key] = s.by;
      saveClaims();
      score(s.by, C.SCORE_SECTOR, `احتلال القطاع [${key}]`);
    }
  }
}

/** Salaries and sector income. */
export function payDay() {
  for (const p of world.getAllPlayers()) {
    const r = rec(p);
    r.seen = Date.now();
    if (r.nat) {
      money(p.id, C.PAY_CITIZEN);
      cash(p, C.PAY_CITIZEN, "راتب المواطنة");
    }
    savePlayer(p.id);
  }
  for (const n of C.NATIONS) {
    const s = sectorsOf(n.id).length;
    if (s && online(n.id).length) treasury(n.id, s * C.PAY_SECTOR);
  }
}

