// node --import ./tests/mock/hooks.mjs tests/run.mjs
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import * as mc from "@minecraft/server";
import { seen } from "@minecraft/server-ui";
const { world, system, tick, connect, disconnect, stats, props, skipTime } = mc;
const S = "../addon/nations_bp/scripts/";
await import(S + "main.js");
const geo = await import(S + "geo.js"), P = await import(S + "politics.js"), store = await import(S + "store.js");
const sites = await import(S + "sites.js"), C = await import(S + "config.js"), roads = await import(S + "roads.js"), { gateOf } = await import(S + "lobby.js");
const { SELL, BUY } = await import(S + "market.js");
const ow = world.getDimension("minecraft:overworld");
let n = 0;
const ok = (name, v = true) => { assert.ok(v, name); n++; console.log("ok -", name); };
const button = (p, ...path) => { p.forms = path; p.lastForm = undefined; world.afterEvents.itemUse.fire({ source: p, itemStack: { typeId: "nations:passport" } }); };
const put = (p, x, z, y = 90) => { p.location = { x, y, z }; };

/* commands */
const cmds = {};
system.beforeEvents.startup.fire({ customCommandRegistry: { registerCommand: (c, f) => (cmds[c.name] = f) } });
const cmd = (p, name, ...a) => cmds[`nations:${name}`]({ sourceEntity: p }, ...a);

/* geometry */
const { lo, hi } = geo.bounds();
ok("world is exactly 10000 x 10000, cut between two chunks", hi - lo + 1 === 10000 && lo % 16 === 0 && (hi + 1) % 16 === 0 && geo.zoneAt(lo, lo).kind !== "void" && geo.zoneAt(hi, hi).kind !== "void" && geo.zoneAt(hi + 1, 0).kind === "void" && geo.zoneAt(0, lo - 1).kind === "void");
ok("8 nations, each 400 to every side of its spawn", C.NATIONS.length === 8 && C.NATIONS.every((v) => [[400, 0], [-400, 0], [0, 400], [0, -400]].every(([a, b]) => geo.zoneAt(v.x + a, v.z + b).key === v.id && geo.zoneAt(v.x + a * 1.0025, v.z + b * 1.0025).kind !== "nation" && geo.nationAt(v.x + Math.sign(a) * 401 , v.z + Math.sign(b) * 401) !== v)));
{ const far = C.NATIONS.map((v) => { let d = 0; for (;;d++) { const k = Math.max(Math.abs(v.x), Math.abs(v.z)); if (geo.nationAt(Math.round((v.x / k) * d), Math.round((v.z / k) * d)) === v) return d - C.HUB_RADIUS; } }); ok(`every border starts ${Math.min(...far)}-${Math.max(...far)} blocks from the lobby wall`, Math.min(...far) > 280 && Math.max(...far) < 320); }
ok("the spawn is 15 x 15", geo.zoneAt(geo.byId.iraq.x + 7, geo.byId.iraq.z - 7).kind === "capital" && geo.zoneAt(geo.byId.iraq.x + 8, geo.byId.iraq.z).kind === "nation");
for (const v of C.NATIONS) { const w = roads.route(v); w.line.forEach(([x, z], i) => { const k = geo.zoneAt(Math.round(x), Math.round(z)); const D = roads.doorOf(v); if (Math.hypot(x - D.x, z - D.z) < 3) return; if (i < w.door) assert.equal(k.kind, "hub", `${v.id} ${x},${z}`); else assert.ok(!k.nation || k.nation === v, `${v.id} ${x},${z}`); }); }
ok("roads cross neutral ground only, then their own nation");

/* world start: a first player arrives before anything is built */
world.afterEvents.worldLoad.fire({});
const ali = connect("Ali");
await tick(5);
ok("early player is told to wait", ali.log.some((m) => m.includes("العالم ينبني")));
for (let i = 0; i < 400 && !sites.SITES.every(sites.siteReady); i++) await tick(50);
ok(`all ${sites.SITES.length} sites built in ${Math.round(system.currentTick / 20)}s of game time`, sites.SITES.every(sites.siteReady));
await tick(100);
ok("no ticking areas left behind", world.tickingAreaManager.chunkCount === 0);
ok("player moved to the lobby", Math.hypot(ali.location.x, ali.location.z - 8.5) < 5);
for (const id of sites.SITES) { const s = sites.siteSpawn(id); const w = id === "hub" ? 3 : 2; for (let dx = -w; dx <= w; dx++) for (let dz = -w; dz <= w; dz++) { const at = (dy) => ow.id_(Math.floor(s.x) + dx, s.y + dy, Math.floor(s.z) + dz); assert.ok(!/air|water/.test(at(-1)) && at(0) === "minecraft:air" && at(1) === "minecraft:air", `${id} ${dx},${dz} ${at(-1)} ${at(0)}`); } }
ok("arrivals are on open, solid ground");
ok("nations and arenas are labelled", C.NATIONS.every((v) => stats.signs.some((t) => t.includes(v.name))) && stats.signs.some((t) => t.includes("كيب انفنتوري")));
/* walk every road from the lobby gate to the spawn: never more than a step */
{ let long = [];
  for (const v of C.NATIONS) { let y = store.meta.sites.hub.y; const w = roads.route(v); long.push(w.line.length);
    for (const [i, [px, pz]] of w.line.entries()) { const x = Math.round(px), z = Math.round(pz); let f = y + 2; while (f > y - 6 && ow.raw(x, f, z) === 0) f--; const up = f - y; assert.ok(Math.abs(up) <= 1, `${v.id} step ${up} at ${x},${z} (${i}/${w.line.length}, door ${w.door})`); assert.ok(!/water/.test(ow.id_(x, f, z)), `${v.id} wet at ${x},${z}`); for (let h = 1; h <= 3; h++) assert.equal(ow.id_(x, f + h, z), "minecraft:air", `${v.id} blocked at ${x},${z}: ${ow.id_(x, f + h, z)}`); y = f; }
    assert.equal(y, store.meta.sites[v.id].y); }
  ok(`all 8 roads can be walked (${Math.min(...long)}-${Math.max(...long)} blocks)`); }
/* the fence is closed: everywhere two high, except at the gate */
{ const at = (x, z) => { for (let y = 140; y > 40; y--) if (!/air|water/.test(ow.id_(x, y, z))) return y; };
  for (const v of C.NATIONS) { const d = roads.doorOf(v); let open = 0, high = 0, colour = 0; for (let m = -400; m <= 400; m++) for (const [x, z, ix, iz] of [[v.x + m, v.z - 400, 0, 1], [v.x + m, v.z + 400, 0, -1], [v.x - 400, v.z + m, 1, 0], [v.x + 400, v.z + m, -1, 0]]) {
      if (Math.max(Math.abs(x - d.x), Math.abs(z - d.z)) <= 5) { open++; continue; } const y = at(x, z), id = ow.id_(x, y, z); assert.ok(/_fence$|lantern$/.test(id), `${v.id} fence ${x},${z} ${id}`); assert.ok(/_wall$|concrete$|bricks?$|stone|cobble|quartz|diorite/.test(ow.id_(x, y - 1, z)), ow.id_(x, y - 1, z)); high++;
      if (Math.abs(m) < 396) { const c = [ow.id_(x + ix, at(x + ix, z + iz), z + iz)]; if (/_carpet$/.test(c)) colour++; } }
    assert.ok(open === 11 && high > 3180 && colour > 3130, `${v.id} ${open} ${high} ${colour}`); }
  ok("every nation has a closed fence with one gate and a carpet along it"); }

/* joining */
await tick(70);
ok("nation picker opened by itself", ali.lastForm?.t === "اختار دولتك" && ali.lastForm.buttons.length === 8);
button(ali, "العراق", "نعم"); await tick(5);
ok("first citizen becomes president", P.isPresident("iraq", ali.id) && store.players.get(ali.id).role === 2);
ok("teleported to the spawn of Iraq", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).key === "iraq*");
ok("got flags and tools", ali.inv.s.some((i) => i?.typeId === "nations:flag_iraq"));
const hans = connect("Hans"); await tick(65); button(hans, "ألمانيا", "نعم"); await tick(5);
const omar = connect("Omar"); await tick(65); button(omar, "العراق", "نعم"); await tick(5);
ok("others join", store.players.get(hans.id).nat === "germany" && store.players.get(omar.id).role === 0);
for (const p of [ali, hans, omar]) p.hp = 20;

/* protection */
const brk = (p, x, z) => world.beforeEvents.playerBreakBlock.fire({ player: p, block: { x, y: 70, z, typeId: "minecraft:stone" }, cancel: false }).cancel;
const use = (p, x, z, type, item, face = "Up") => world.beforeEvents.playerInteractWithBlock.fire({ player: p, block: { x, y: 70, z, typeId: `minecraft:${type}` }, blockFace: face, itemStack: item && { typeId: item }, isFirstEvent: true, cancel: false }).cancel;
const iq = geo.byId.iraq, de = geo.byId.germany;
ok("citizens build at home", !brk(ali, iq.x + 90, iq.z) && !use(ali, iq.x + 90, iq.z, "chest"));
ok("foreigners cannot break, open or place", brk(hans, iq.x + 90, iq.z) && use(hans, iq.x + 90, iq.z, "chest") && use(hans, iq.x + 90, iq.z, "stone", "minecraft:tnt"));
ok("spawn, fence and neutral ground are locked for everybody", brk(ali, iq.x + 400, iq.z + 9) && brk(ali, iq.x - 7, iq.z + 7) && !brk(ali, iq.x - 8, iq.z) && !brk(ali, iq.x + 398, iq.z)); ok("lobby is locked, its tables are not", brk(ali, iq.x, iq.z) && brk(ali, 0, 0) && brk(ali, -68, 68) && brk(ali, 0, 300) && brk(ali, 408, 1000) && !use(ali, 0, 0, "crafting_table"));
ok("cannot place across a border", use(ali, iq.x + 398, iq.z + 20, "stone", "minecraft:dirt", "East") && !use(ali, iq.x + 397, iq.z + 20, "stone", "minecraft:dirt", "East"));
ok("cannot build past the edge", use(ali, hi, 4500, "stone", "minecraft:dirt", "East"));
ok("free lands are open", !brk(hans, 4400, 4400));
let left; world.beforeEvents.explosion.fire({ dimension: ow, getImpactedBlocks: () => [{ x: iq.x, z: iq.z }, { x: 4400, z: 4400 }, { x: 0, z: 0 }], setImpactedBlocks: (b) => (left = b) });
ok("explosions only hurt free lands", left.length === 1 && left[0].x === 4400);

let gone = 0; const mob = (x, z) => world.afterEvents.entitySpawn.fire({ entity: { isValid: true, typeId: "minecraft:zombie", location: { x, y: 70, z }, dimension: ow, matches: () => true, remove: () => gone++ } });
mob(10, 10); mob(iq.x, iq.z); mob(4400, 4400); ok("monsters are kept out of the cities only", gone === 2);

/* fighting */
const hit = (a, b) => { const e = { hurtEntity: b, damageSource: { damagingEntity: a }, cancel: false }; world.beforeEvents.entityHurt.fire(e); return !e.cancel; };
put(ali, iq.x + 90, iq.z); put(hans, iq.x + 92, iq.z); put(omar, iq.x + 93, iq.z);
ok("no pvp in a nation at peace, no friendly fire", !hit(hans, ali) && !hit(ali, omar));
put(ali, 4400, 4400); put(hans, 4401, 4400); ok("pvp in free lands", hit(ali, hans));
put(hans, 100, 100); ok("lobby is safe", !hit(ali, hans));
/* arenas */
const blow = (a, b, damage) => { const e = { hurtEntity: b, damage, damageSource: { damagingEntity: a }, cancel: false }; b.hp -= damage; world.beforeEvents.entityHurt.fire(e); if (e.cancel) b.hp += damage; return !e.cancel; };
const hubY = store.meta.sites.hub.y + 1; const [soft, hard] = C.ARENAS;
put(ali, soft.x, soft.z, hubY); put(hans, soft.x + 2, soft.z, hubY); put(omar, soft.x - 2, soft.z, hubY); hans.hp = 20; ali.hp = 6;
ok("everybody can fight in the arenas, citizens of one nation too", blow(ali, hans, 8) && hans.hp === 12 && blow(ali, omar, 1));
hans.hp = 12; ok("a hit that leaves some health is not stopped", blow(ali, hans, 8) && hans.hp === 4); hans.hp = 12;
ok("the deadly hit is stopped in the soft arena", !blow(ali, hans, 14)); await tick(2);
ok("the loser stands healed at the gate, the winner is healed too", hans.hp === 20 && geo.zoneAt(Math.floor(hans.location.x), Math.floor(hans.location.z)).kind === "hub" && ali.hp === 20);
await tick(12); put(hans, soft.x, soft.z, hubY); hans.hp = 3; ok("a deadly fall is stopped as well", !blow(undefined, hans, 5)); await tick(12);
put(hans, soft.x + 24, soft.z, hubY + 6); ok("no hits between floor and seats", !blow(ali, hans, 1) && !blow(hans, ali, 1));
put(ali, hard.x, hard.z, hubY); put(hans, hard.x + 2, hard.z, hubY); ok("the hard arena lets people die", blow(ali, hans, 20)); hans.hp = 20;
await tick(25); put(ali, hard.x, hard.z + 30, hubY); await tick(25); ok("no running away in the middle of a fight", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).key === "hard");
skipTime(16000); put(ali, hard.x, hard.z + 30, hubY); await tick(25); ok("free to leave once it is over", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).kind === "hub");
hans.hp = ali.hp = omar.hp = 20; put(ali, 4400, 4400); put(hans, 4401, 4400); hit(ali, hans);
cmd(ali, "hub"); await tick(3); ok("no teleport in combat", ali.log.at(-1).includes("بقتال"));

/* money */
const pr = store.players.get(ali.id); P.money(ali.id, 10000);
ali.inv.s[20] = new mc.ItemStack("minecraft:diamond", 10); const m0 = pr.money;
button(ali, "السوق", "بيع", "ألماس x10"); await tick(5);
ok("selling pays price minus tax", pr.money === m0 + 1200 - 60 && store.nations.iraq.treasury === 60 && !ali.inv.s[20]);
const m1 = pr.money; button(ali, "السوق", "شراء", "ستيك"); await tick(5); ok("buying", pr.money === m1 - 80);
button(ali, "دولتي", "تبرع", ["٨٠٠٠"]); await tick(5); ok("donation with Arabic digits", store.nations.iraq.treasury === 8060);
button(ali, "دولتي", "تبرع", ["99999999"]); await tick(5); ok("cannot donate more than you have", store.nations.iraq.treasury === 8060);
button(ali, "تحويل", "Hans", ["100"]); await tick(5); ok("player transfer", store.players.get(hans.id).money === C.START_MONEY + 100);
for (const [t, , a, price] of BUY) { const s = SELL.find((v) => v[0] === t); assert.ok(!s || s[2] * a < price, t); new mc.ItemStack(`minecraft:${t}`); }
for (const [t] of SELL) new mc.ItemStack(`minecraft:${t}`);
ok("no buy-and-resell loop, all goods exist");

/* sectors */
put(ali, 4400, 4400); button(ali, "دولتي", "ضم القطاع"); await tick(5);
ok("sector claimed", store.claims["17,17"] === "iraq" && store.nations.iraq.treasury === 6560 && brk(hans, 4400, 4400) && !brk(omar, 4400, 4400));

/* giant flag */
put(ali, 100, 1100, 121); ali.yaw = 180; const m2 = pr.money;
button(ali, "الأعلام", "علم عملاق"); await tick(200);
ok("giant flag is built", pr.money === m2 - C.BIG_FLAG_COST && ow.id_(100, 121 + 6 + 30, 1092) === "minecraft:red_concrete");
button(ali, "الأعلام", "علم عملاق"); await tick(5); ok("refuses an occupied place", pr.money === m2 - C.BIG_FLAG_COST);

/* war */
button(ali, "الحرب", "ألمانيا", "إعلان الحرب", "نعم"); await tick(5);
ok("war declared", P.warOf("iraq")?.phase === "prep" && store.nations.iraq.treasury === 4560);
put(hans, iq.x + 90, iq.z); put(ali, iq.x + 91, iq.z); ok("no fighting while preparing", !hit(ali, hans));
skipTime(C.WAR_PREP_MIN * 60000); await tick(25); ok("war started", P.fighting("iraq", "germany") && hit(ali, hans));
world.afterEvents.entityDie.fire({ deadEntity: hans, damageSource: { damagingEntity: ali } });
ok("kill scores", P.warOf("iraq").sa === 1 && pr.kills === 1);
put(omar, de.x + 2, de.z + 2, store.meta.sites.germany.y + 1); put(ali, 4400, 4400); put(hans, 4405, 4400);
await tick(20 * 30); ok("defended? sector is not taken", store.claims["17,17"] === "iraq");
await tick(20 * 35); ok("spawn captured", P.warOf("iraq").sa === 1 + C.SCORE_CORE);
put(ali, iq.x + 90, iq.z); await tick(20 * 65); ok("undefended sector captured", store.claims["17,17"] === "germany" && P.warOf("iraq").sb === C.SCORE_SECTOR);
P.treasury("germany", 10000); const t0 = store.nations.iraq.treasury;
skipTime(C.WAR_MIN * 60000); await tick(25);
ok("winner takes the loot", !P.warOf("iraq") && store.nations.iraq.wins === 1 && store.nations.iraq.treasury === t0 + 2000 && store.nations.germany.treasury === 8000);
button(ali, "الحرب", "ألمانيا", "إعلان الحرب", "نعم"); await tick(5); ok("war cooldown", !P.warOf("iraq") && ali.log.at(-1).includes("انتظروا"));

/* diplomacy */
button(ali, "الحرب", "ألمانيا", "طلب حلف"); await tick(5); button(hans, "الحرب", "العراق", "قبول الحلف"); await tick(5);
ok("alliance", P.allied("iraq", "germany")); put(ali, 4600, 4600); put(hans, 4601, 4600); ok("allies cannot fight", !hit(ali, hans));

/* the edge: nothing is ever erased while people play */
stats.fills = 0; stats.volume = 0; put(ali, hi - 5, 0, 100); await tick(20 * 60);
ok("standing at the edge changes no block at all", stats.fills === 0 && stats.volume === 0);
put(ali, hi + 40, 20, -100); await tick(25); ok("walking off brings you back", geo.inWorld(ali.location.x, ali.location.z) && ali.location.y > 0);
put(ali, hi - 9, 4400, 100); await tick(40);
ok("border glow shown", ali.particles > 0);

/* president leaves, persistence */
button(ali, "دولتي", "ترك الدولة", "نعم"); await tick(5);
ok("next citizen takes over", P.isPresident("iraq", omar.id) && store.players.get(omar.id).role === 2);
button(ali, "العراق", "نعم"); await tick(5); ok("must wait before joining again", store.players.get(ali.id).nat === "");
cmd(omar, "nc", "هلا"); await tick(2); ok("nation chat", omar.log.at(-1).includes("هلا") && !hans.log.at(-1).includes("هلا"));
await tick(100); ok("state is saved", JSON.parse(props.get("n:iraq")).wins === 1 && JSON.parse(props.get(`p:${omar.id}`)).role === 2 && JSON.parse(props.get("claims"))["17,17"] === "germany");

/* 80 players, everywhere, for ten minutes */
const crowd = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 80; i++) { const p = connect(`P${i}`); crowd.push(p); if (i % 8 === 7) await tick(1); }
await tick(70);
// a nation can fill up between looking and choosing: then they simply choose again
for (let round = 0; round < 3; round++) { for (const p of crowd.filter((v) => !store.players.get(v.id).nat)) { const pick = (f) => f.buttons.filter((b) => !b.t.includes("ممتلئة"))[Math.floor(rnd() * f.buttons.filter((b) => !b.t.includes("ممتلئة")).length)].t; button(p, pick, "نعم"); } await tick(5); }
await tick(5);
const sizes = C.NATIONS.map((v) => P.members(v.id).length);
ok(`80 players spread evenly: ${sizes}`, crowd.every((p) => store.players.get(p.id).nat) && Math.max(...sizes) <= P.capacity());
stats.props = 0; stats.maxTickVolume = 0; const t1 = performance.now(); let worst = 0;
for (const p of crowd) put(p, (rnd() - 0.5) * 9000, (rnd() - 0.5) * 9000);
for (let i = 0; i < 12000 / 20; i++) {
  for (const p of crowd) { p.location.x += (rnd() - 0.5) * 12; p.location.z += (rnd() - 0.5) * 12; }
  const a = performance.now(); await tick(20); if (i > 5) worst = Math.max(worst, (performance.now() - a) / 20);
}
const per = (performance.now() - t1) / 12000;
ok(`script time with 82 players: ${per.toFixed(2)} ms/tick average, ${worst.toFixed(2)} ms worst second`, per < 10);
ok(`${(stats.props / 12000).toFixed(2)} saves per tick`, stats.props / 12000 < 1);
/* twenty people running along the edge at once */
stats.fills = 0; crowd.slice(0, 20).forEach((p, i) => put(p, 4900, -4000 + i * 400));
for (let i = 0; i < 60; i++) { crowd.slice(0, 20).forEach((p) => (p.location.z += 5.6)); await tick(20); }
ok("20 runners at the edge: not one block is touched", stats.fills === 0);
for (const p of crowd) disconnect(p);
await tick(40);

/* menus: walk every button once */
const op = connect("Admin"); await tick(65); button(op, "العراق", "نعم"); await tick(5);
P.setRole("iraq", op.id, 2); P.money(op.id, 1e6); P.treasury("iraq", 1e6); put(op, 4300, 4300, 100);
const icons = new Set(); let visited = 0;
const walk = async (start, path, depth) => {
  op.forms = path.slice(); const before = seen.length; start(); await tick(30);
  const f = seen.at(-1); if (seen.length - before !== path.length + 1 || !f.buttons.length) return;
  for (const b of f.buttons) if (b.icon) icons.add(b.icon);
  if (depth === 0) return;
  for (let i = 0; i < f.buttons.length; i++) { const t = f.buttons[i].t; if (/رجوع|الانتقال|ترك|طرد|نقل|إعادة|إنهاء|استسلام|إعلان الحرب/.test(t)) continue; visited++; await walk(start, [...path, i], depth - 1); }
};
await walk(() => world.afterEvents.itemUse.fire({ source: op, itemStack: { typeId: "nations:passport" } }), [], 2);
await walk(() => cmd(op, "nadmin"), [], 2);
const RP = "addon/nations_rp/", vanilla = process.env.SAMPLES;
for (const i of icons) assert.ok(existsSync(`${RP}${i}.png`) || (vanilla ? existsSync(`${vanilla}/resource_pack/${i}.png`) : !i.includes("nations")), i);
ok(`${visited} menu paths open without errors`);

/* restart mid-build resumes */
store.meta.sites.iraq.done = 0; await sites.buildSites; const pr2 = sites.buildSites(); await tick(2500); await pr2; ok("interrupted site is rebuilt", sites.siteReady("iraq"));
assert.deepEqual(stats.warnings, []); ok("no warnings logged");
console.log(`\n${n} checks passed`);
process.exit(0);
