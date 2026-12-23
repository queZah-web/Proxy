// node --import ./tests/mock/hooks.mjs tests/run.mjs
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import * as mc from "@minecraft/server";
import { seen } from "@minecraft/server-ui";
const { world, system, tick, connect, disconnect, stats, props, skipTime } = mc;
const S = "../addon/nations_bp/scripts/";
await import(S + "main.js");
const geo = await import(S + "geo.js"), P = await import(S + "politics.js"), store = await import(S + "store.js");
const sites = await import(S + "sites.js"), C = await import(S + "config.js"), edge = await import(S + "edge.js");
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
ok("world is exactly 10000 x 10000", geo.zoneAt(-5000, -5000).kind !== "void" && geo.zoneAt(4999, 4999).kind !== "void" && geo.zoneAt(5000, 0).kind === "void" && geo.zoneAt(0, -5001).kind === "void");
const area = {};
for (let x = -4975; x < 5000; x += 50) for (let z = -4975; z < 5000; z += 50) { const q = geo.zoneAt(x, z), k = q.nation?.id ?? "centre"; area[k] = (area[k] ?? 0) + 1; }
ok("12 nations of equal size", Object.keys(area).length === 13 && C.NATIONS.every((v) => area[v.id] === 2500));
ok("grid is geographic", geo.byId.france.x < geo.byId.germany.x && geo.byId.germany.x < geo.byId.russia.x && geo.byId.russia.x < geo.byId.mongolia.x && geo.byId.iraq.z > geo.byId.russia.z);
for (const [cx, cz] of [[-313, 0], [312, 5], [312, 312], [-313, -313], [320, -320]]) {
  const seenCells = new Set();
  for (const [a, b, c, d] of edge.outsideParts(cx, cz, 5000)) for (let x = a; x <= c; x++) for (let z = b; z <= d; z++) { assert.ok(!geo.inWorld(x, z)); assert.ok(!seenCells.has(x + "," + z)); seenCells.add(x + "," + z); }
  let want = 0; for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) want += !geo.inWorld(cx * 16 + x, cz * 16 + z);
  assert.equal(seenCells.size, want);
}
ok("edge chunks are cut exactly on the line");

/* world start: a first player arrives before anything is built */
world.afterEvents.worldLoad.fire({});
const ali = connect("Ali");
await tick(5);
ok("early player is told to wait", ali.log.some((m) => m.includes("العالم ينبني")));
for (let i = 0; i < 400 && !sites.SITES.every(sites.siteReady); i++) await tick(50);
ok(`all ${sites.SITES.length} sites built in ${Math.round(system.currentTick / 20)}s of game time`, sites.SITES.every(sites.siteReady));
store.meta.autoEdge = false; await tick(400); // the background ring has its own check below
ok("no ticking areas left behind", world.tickingAreaManager.chunkCount === 0);
{ const c0 = store.meta.carve; store.meta.autoEdge = true; await tick(300); store.meta.autoEdge = false; await tick(200); const [tx, tz] = edge.ringTiles()[c0];
  ok(`background edge job moves on (${c0} -> ${store.meta.carve} of ${edge.ringTiles().length})`, store.meta.carve > c0 && ow.raw(tx * 96, 0, tz * 96) === 0 && ow.raw(tx * 96, -64, tz * 96) === 0); }
ok("player moved to the neutral city", Math.abs(ali.location.z - 40.5) < 1 && ow.id_(0, ali.location.y - 1, 40) !== "minecraft:air" && ow.id_(0, ali.location.y, 40) === "minecraft:air");
for (const v of C.NATIONS) { const s = sites.siteSpawn(v.id), at = (dy) => ow.id_(Math.floor(s.x), s.y + dy, Math.floor(s.z)); assert.ok(at(-1) !== "minecraft:air" && at(0) === "minecraft:air" && at(1) === "minecraft:air", v.id); assert.equal(ow.id_(v.x, s.y, v.z), "minecraft:beacon"); }
ok("every capital has safe arrival and a beacon");
if (process.env.DUMP) {
  for (const id of sites.SITES) {
    const c = id === "hub" ? { x: 0, z: 0 } : geo.byId[id], r = id === "hub" ? 90 : 50, y = store.meta.sites[id].y, rows = [];
    for (let h = y - 1; h < y + 92; h++) for (let x = c.x - r; x <= c.x + r; x++) for (let z = c.z - r; z <= c.z + r; z++) { const t = ow.raw(x, h, z); if (t) rows.push(x - c.x, h - y, z - c.z, ow.id_(x, h, z)); }
    writeFileSync(`${process.env.DUMP}/${id}.json`, JSON.stringify({ r, rows }));
  }
}

/* joining */
await tick(70);
ok("nation picker opened by itself", ali.lastForm?.t === "اختار دولتك" && ali.lastForm.buttons.length === 12);
button(ali, "العراق", "نعم"); await tick(5);
ok("first citizen becomes president", P.isPresident("iraq", ali.id) && store.players.get(ali.id).role === 2);
ok("teleported to Baghdad", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).key === "iraq*");
ok("got flags and tools", ali.inv.s.some((i) => i?.typeId === "nations:flag_iraq"));
const hans = connect("Hans"); await tick(65); button(hans, "ألمانيا", "نعم"); await tick(5);
const omar = connect("Omar"); await tick(65); button(omar, "العراق", "نعم"); await tick(5);
ok("others join", store.players.get(hans.id).nat === "germany" && store.players.get(omar.id).role === 0);
for (const p of [ali, hans, omar]) p.hp = 20;

/* protection */
const brk = (p, x, z) => world.beforeEvents.playerBreakBlock.fire({ player: p, block: { x, y: 70, z, typeId: "minecraft:stone" }, cancel: false }).cancel;
const use = (p, x, z, type, item, face = "Up") => world.beforeEvents.playerInteractWithBlock.fire({ player: p, block: { x, y: 70, z, typeId: `minecraft:${type}` }, blockFace: face, itemStack: item && { typeId: item }, isFirstEvent: true, cancel: false }).cancel;
const iq = geo.byId.iraq, de = geo.byId.germany;
ok("citizens build at home", !brk(ali, iq.x + 300, iq.z) && !use(ali, iq.x + 300, iq.z, "chest"));
ok("foreigners cannot break, open or place", brk(hans, iq.x + 300, iq.z) && use(hans, iq.x + 300, iq.z, "chest") && use(hans, iq.x + 300, iq.z, "stone", "minecraft:tnt"));
ok("capital and hub are locked for everybody", brk(ali, iq.x, iq.z) && brk(ali, 0, 0) && !use(ali, 0, 0, "crafting_table"));
ok("cannot place across a border", use(ali, 0, iq.z, "stone", "minecraft:dirt", "West") && !use(ali, 0, iq.z, "stone", "minecraft:dirt", "East"));
ok("cannot build past the edge", use(ali, 4999, 4000, "stone", "minecraft:dirt", "East"));
ok("free lands are open", !brk(hans, 1000, 1000));
let left; world.beforeEvents.explosion.fire({ dimension: ow, getImpactedBlocks: () => [{ x: iq.x, z: iq.z }, { x: 1000, z: 1000 }, { x: 0, z: 0 }], setImpactedBlocks: (b) => (left = b) });
ok("explosions only hurt free lands", left.length === 1 && left[0].x === 1000);

let gone = 0; const mob = (x, z) => world.afterEvents.entitySpawn.fire({ entity: { isValid: true, typeId: "minecraft:zombie", location: { x, y: 70, z }, dimension: ow, matches: () => true, remove: () => gone++ } });
mob(10, 10); mob(iq.x, iq.z); mob(1000, 1000); ok("monsters are kept out of the cities only", gone === 2);

/* fighting */
const hit = (a, b) => { const e = { hurtEntity: b, damageSource: { damagingEntity: a }, cancel: false }; world.beforeEvents.entityHurt.fire(e); return !e.cancel; };
put(ali, iq.x + 300, iq.z); put(hans, iq.x + 302, iq.z); put(omar, iq.x + 303, iq.z);
ok("no pvp in a nation at peace, no friendly fire", !hit(hans, ali) && !hit(ali, omar));
put(ali, 1000, 1000); put(hans, 1001, 1000); ok("pvp in free lands", hit(ali, hans));
put(hans, 100, 100); ok("hub is safe", !hit(ali, hans));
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
put(ali, 1000, 1000); button(ali, "دولتي", "ضم القطاع"); await tick(5);
ok("sector claimed", store.claims["4,4"] === "iraq" && store.nations.iraq.treasury === 6560 && brk(hans, 1000, 1000) && !brk(omar, 1000, 1000));

/* giant flag */
put(ali, iq.x + 400, iq.z, 121); ali.yaw = 180; const m2 = pr.money;
button(ali, "الأعلام", "علم عملاق"); await tick(200);
ok("giant flag is built", pr.money === m2 - C.BIG_FLAG_COST && ow.id_(iq.x + 400, 121 + 6 + 30, iq.z - 8) === "minecraft:red_concrete");
button(ali, "الأعلام", "علم عملاق"); await tick(5); ok("refuses an occupied place", pr.money === m2 - C.BIG_FLAG_COST);

/* war */
button(ali, "الحرب", "ألمانيا", "إعلان الحرب", "نعم"); await tick(5);
ok("war declared", P.warOf("iraq")?.phase === "prep" && store.nations.iraq.treasury === 4560);
put(hans, iq.x + 300, iq.z); put(ali, iq.x + 301, iq.z); ok("no fighting while preparing", !hit(ali, hans));
skipTime(C.WAR_PREP_MIN * 60000); await tick(25); ok("war started", P.fighting("iraq", "germany") && hit(ali, hans));
world.afterEvents.entityDie.fire({ deadEntity: hans, damageSource: { damagingEntity: ali } });
ok("kill scores", P.warOf("iraq").sa === 1 && pr.kills === 1);
put(omar, de.x + 2, de.z + 2, store.meta.sites.germany.y + 1); put(ali, 1000, 1000); put(hans, 1005, 1000);
await tick(20 * 30); ok("defended? sector is not taken", store.claims["4,4"] === "iraq");
await tick(20 * 35); ok("capital core captured", P.warOf("iraq").sa === 1 + C.SCORE_CORE);
put(ali, iq.x + 300, iq.z); await tick(20 * 65); ok("undefended sector captured", store.claims["4,4"] === "germany" && P.warOf("iraq").sb === C.SCORE_SECTOR);
P.treasury("germany", 10000); const t0 = store.nations.iraq.treasury;
skipTime(C.WAR_MIN * 60000); await tick(25);
ok("winner takes the loot", !P.warOf("iraq") && store.nations.iraq.wins === 1 && store.nations.iraq.treasury === t0 + 2000 && store.nations.germany.treasury === 8000);
button(ali, "الحرب", "ألمانيا", "إعلان الحرب", "نعم"); await tick(5); ok("war cooldown", !P.warOf("iraq") && ali.log.at(-1).includes("انتظروا"));

/* diplomacy */
button(ali, "الحرب", "ألمانيا", "طلب حلف"); await tick(5); button(hans, "الحرب", "العراق", "قبول الحلف"); await tick(5);
ok("alliance", P.allied("iraq", "germany")); put(ali, 1500, 1500); put(hans, 1501, 1500); ok("allies cannot fight", !hit(ali, hans));

/* the edge */
const water = (() => { for (let z = 0; z < 2000; z++) if (mc.surface(4999, z) < 60) return z; })();
put(ali, 4990, water ?? 0, 100); await tick(20 * 60);
const air = (x, z) => { for (let y = -64; y < 320; y++) if (ow.raw(x, y, z)) return false; return true; };
let clean = true; for (let x = 5000; x < 5000 + 190; x += 3) for (let z = (water ?? 0) - 60; z < (water ?? 0) + 60; z += 7) clean &&= air(x, z);
ok("nothing at all past the edge", clean); ok("last column is untouched", !air(4999, water ?? 0));
if (water !== undefined) ok("ocean is held back", ow.id_(4999, 61, water) === "minecraft:barrier" && ow.id_(4998, 61, water) === "minecraft:water");
put(ali, 5040, 20, -100); await tick(25); ok("walking off brings you back", geo.inWorld(ali.location.x, ali.location.z) && ali.location.y > 0);
ok("posts on the border", (() => { put(ali, 2490, 3500, 100); return true; })()); await tick(60);
ok("border posts built in both colours", [...Array(3)].some((_, i) => { const z = 2500 + (Math.floor((3500 - 2500) / 32) + i - 1) * 32 + 16; const y = [...Array(200)].map((_, k) => 60 + k).find((k) => ow.id_(2499, k, z) === "minecraft:cyan_concrete"); return y && ow.id_(2500, y, z) === "minecraft:purple_concrete"; }));
ok("border glow shown", ali.particles > 0);

/* president leaves, persistence */
button(ali, "دولتي", "ترك الدولة", "نعم"); await tick(5);
ok("next citizen takes over", P.isPresident("iraq", omar.id) && store.players.get(omar.id).role === 2);
button(ali, "العراق", "نعم"); await tick(5); ok("must wait before joining again", store.players.get(ali.id).nat === "");
cmd(omar, "nc", "هلا"); await tick(2); ok("nation chat", omar.log.at(-1).includes("هلا") && !hans.log.at(-1).includes("هلا"));
await tick(100); ok("state is saved", JSON.parse(props.get("n:iraq")).wins === 1 && JSON.parse(props.get(`p:${omar.id}`)).role === 2 && JSON.parse(props.get("claims"))["4,4"] === "germany");

/* 80 players, everywhere, for ten minutes */
const crowd = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 80; i++) { const p = connect(`P${i}`); crowd.push(p); if (i % 8 === 7) await tick(1); }
await tick(70);
for (const p of crowd) { const pick = (f) => f.buttons.filter((b) => !b.t.includes("ممتلئة"))[Math.floor(rnd() * f.buttons.filter((b) => !b.t.includes("ممتلئة")).length)].t; button(p, pick, "نعم"); }
await tick(5);
const sizes = C.NATIONS.map((v) => P.members(v.id).length);
ok(`80 players spread evenly: ${sizes}`, crowd.every((p) => store.players.get(p.id).nat) && Math.max(...sizes) <= 14);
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
stats.maxTickVolume = 0; crowd.slice(0, 20).forEach((p, i) => put(p, 4900, -4000 + i * 400));
for (let i = 0; i < 60; i++) { crowd.slice(0, 20).forEach((p) => (p.location.z += 5.6)); await tick(20); }
ok(`20 runners at the edge: at most ${stats.maxTickVolume} blocks cleared in one tick`, stats.maxTickVolume > 0 && stats.maxTickVolume <= 6 * 32768 + 16 * 384 * 4);
for (const p of crowd) disconnect(p);
await tick(40);

/* menus: walk every button once */
const op = connect("Admin"); await tick(65); button(op, "العراق", "نعم"); await tick(5);
P.setRole("iraq", op.id, 2); P.money(op.id, 1e6); P.treasury("iraq", 1e6); put(op, 1300, 1300, 100);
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
store.meta.sites.iraq.done = 0; await sites.buildSites; const pr2 = sites.buildSites(); await tick(1500); await pr2; ok("interrupted site is rebuilt", sites.siteReady("iraq"));
assert.deepEqual(stats.warnings, []); ok("no warnings logged");
console.log(`\n${n} checks passed`);
process.exit(0);
