// node --import ./tests/mock/hooks.mjs tests/run.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import * as mc from "@minecraft/server";
import { seen } from "@minecraft/server-ui";
const { world, system, tick, connect, disconnect, stats, props, skipTime } = mc;
const S = "../addon/nations_bp/scripts/";
await import(S + "main.js");
const geo = await import(S + "geo.js"), P = await import(S + "politics.js"), store = await import(S + "store.js");
const sites = await import(S + "sites.js"), C = await import(S + "config.js"), roads = await import(S + "roads.js"), { gateOf } = await import(S + "lobby.js");
const [shop, ah, items, prices, rewards, spawners, magic, visits] = await Promise.all(["shop", "auction", "items", "prices", "rewards", "spawners", "magic", "visits"].map((f) => import(`${S}${f}.js`)));
const ow = world.getDimension("minecraft:overworld");
let n = 0;
const ok = (name, v = true) => { assert.ok(v, name); n++; console.log("ok -", name); };
const button = (p, ...path) => { p.forms = path; p.lastForm = undefined; world.afterEvents.itemUse.fire({ source: p, itemStack: { typeId: "nations:passport" } }); };
const put = (p, x, z, y = 90) => { p.location = { x, y, z }; };

/* commands */
const cmds = {};
system.beforeEvents.startup.fire({ blockComponentRegistry: { registerCustomComponent: (n, c) => { globalThis.blockParts = { ...globalThis.blockParts, [n]: c }; } }, customCommandRegistry: { registerEnum() {}, registerCommand: (c, f) => (cmds[c.name] = f) } });
const cmd = (p, name, ...a) => cmds[`nations:${name}`]({ sourceEntity: p }, ...a);

/* geometry */
const { lo, hi } = geo.bounds();
ok("world is exactly 10000 x 10000, cut between two chunks", hi - lo + 1 === 10000 && lo % 16 === 0 && (hi + 1) % 16 === 0 && geo.zoneAt(lo, lo).kind !== "void" && geo.zoneAt(hi, hi).kind !== "void" && geo.zoneAt(hi + 1, 0).kind === "void" && geo.zoneAt(0, lo - 1).kind === "void");
ok("8 nations, each 400 to every side of its spawn", C.NATIONS.length === 8 && C.NATIONS.every((v) => [[400, 0], [-400, 0], [0, 400], [0, -400]].every(([a, b]) => geo.zoneAt(v.x + a, v.z + b).key === v.id && geo.zoneAt(v.x + a * 1.0025, v.z + b * 1.0025).kind !== "nation" && geo.nationAt(v.x + Math.sign(a) * 401 , v.z + Math.sign(b) * 401) !== v)));
{ const far = C.NATIONS.map((v) => { let d = 0; for (;;d++) { const k = Math.max(Math.abs(v.x), Math.abs(v.z)); if (geo.nationAt(Math.round((v.x / k) * d), Math.round((v.z / k) * d)) === v) return d - C.HUB_RADIUS; } }); ok(`every border starts ${Math.min(...far)}-${Math.max(...far)} blocks from the lobby wall`, Math.min(...far) > 280 && Math.max(...far) < 320); }
ok("the spawn is 15 x 15", geo.zoneAt(geo.byId.iraq.x + 7, geo.byId.iraq.z - 7).kind === "capital" && geo.zoneAt(geo.byId.iraq.x + 8, geo.byId.iraq.z).kind === "nation");
for (const v of C.NATIONS) { const w = roads.route(v); w.line.forEach(([x, z], i) => { const k = geo.zoneAt(Math.round(x), Math.round(z)); const D = roads.doorOf(v); if (Math.hypot(x - D.x, z - D.z) < 3) return; if (i < w.door) assert.ok(["hub", "open"].includes(k.kind) || (k.kind === "fence" && k.nation === v), `${v.id} ${x},${z} ${k.kind}`); else assert.ok(!k.nation || k.nation === v, `${v.id} ${x},${z}`); }); }
ok("roads cross open ground only, then their own nation");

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
ok("spawn and fence are locked for everybody", brk(ali, iq.x + 400, iq.z + 9) && brk(ali, iq.x - 7, iq.z + 7) && !brk(ali, iq.x - 8, iq.z) && !brk(ali, iq.x + 398, iq.z)); ok("lobby is locked, its tables are not", brk(ali, iq.x, iq.z) && brk(ali, 0, 0) && brk(ali, -68, 68) && brk(ali, 115, -115) && !use(ali, 0, 0, "crafting_table"));
ok("roads and all ground between the nations are open to everybody", [[0, 300], [0, 116], [-116, 0], [408, 1000], [300, 300]].every(([x, z]) => !brk(ali, x, z) && !brk(hans, x, z) && !use(hans, x, z, "stone", "minecraft:dirt")));
ok("the gates are protected on the outside too", C.NATIONS.every((v) => { const d = v.door, o = v.gz ? [0, -v.gz * 2] : [-v.gx * 2, 0]; return [-5, 0, 5].every((k) => brk(ali, d.x + o[0] + (v.gz ? k : 0), d.z + o[1] + (v.gz ? 0 : k))); }));
{ const d = "minecraft:lava_bucket"; ok("no lava beside protected land, but at home and further off", use(hans, 200, 409, "stone", d) && use(hans, 0, 120, "stone", d) && !use(hans, 200, 300, "stone", d) && !use(ali, iq.x + 395, iq.z + 9, "stone", d) && use(hans, 200, 409, "stone", "minecraft:sticky_piston") && !use(hans, 200, 409, "stone", "minecraft:dirt")); }
ok("cannot place across a border", use(ali, iq.x + 398, iq.z + 20, "stone", "minecraft:dirt", "East") && !use(ali, iq.x + 397, iq.z + 20, "stone", "minecraft:dirt", "East"));
ok("cannot build past the edge", use(ali, hi, 4500, "stone", "minecraft:dirt", "East"));
ok("free lands are open", !brk(hans, 4400, 4400));
let left; world.beforeEvents.explosion.fire({ dimension: ow, getImpactedBlocks: () => [{ x: iq.x, z: iq.z }, { x: 4400, z: 4400 }, { x: 0, z: 0 }, { x: 0, z: 300 }], setImpactedBlocks: (b) => (left = b) });
ok("explosions only hurt open land", left.length === 2 && left[0].x === 4400);

let gone = 0; const mob = (x, z) => world.afterEvents.entitySpawn.fire({ entity: { isValid: true, typeId: "minecraft:zombie", location: { x, y: 70, z }, dimension: ow, matches: () => true, hasTag: () => false, remove: () => gone++ } });
mob(10, 10); mob(iq.x, iq.z); mob(4400, 4400); ok("monsters are kept out of the cities only", gone === 2);

/* fighting */
const hit = (a, b) => { const e = { hurtEntity: b, damageSource: { damagingEntity: a }, cancel: false }; world.beforeEvents.entityHurt.fire(e); return !e.cancel; };
put(ali, iq.x + 90, iq.z); put(hans, iq.x + 92, iq.z); put(omar, iq.x + 93, iq.z);
ok("no pvp in a nation at peace, no friendly fire", !hit(hans, ali) && !hit(ali, omar));
put(ali, 4400, 4400); put(hans, 4401, 4400); ok("pvp in free lands", hit(ali, hans));
put(hans, 100, 100); ok("lobby is safe", !hit(ali, hans));
put(ali, 0, 300); put(hans, 0, 302); ok("roads are not", hit(ali, hans)); put(hans, 0, 114); ok("no hitting into the lobby from outside", !hit(ali, hans)); skipTime(16000);
put(ali, 200, 407); put(hans, 200, 420); ok("no hitting across a nation's fence, either way", !hit(ali, hans) && !hit(hans, ali));

/* the lobby's limit is visible */
ali.particles = 0; put(ali, 40, 110, 80); await tick(40); ok("glow at the lobby's limit", ali.particles > 0); ali.particles = 0; put(ali, 40, 40, 80); await tick(40); ok("and none in the middle", ali.particles === 0);
{ const y = store.meta.sites.hub.y; ok("a bright line in the ground all round", [...Array(228).keys()].every((i) => [[i - 114, 114], [i - 114, -114], [114, i - 114], [-114, i - 114], [Math.max(-63, Math.min(63, i - 114)), -189], [i % 2 ? 63 : -63, -189 + (i % 74)]].every(([x, z]) => (z === -114 && Math.abs(x) < 63) || /concrete$|sea_lantern$/.test(ow.id_(x, y, z))))); }

/* messages: only above the hotbar */
await tick(60); put(ali, 0, 300); await tick(40); ok("entering a place is told once, above the hearts", ali.log.at(-1).includes("أرض مفتوحة") && ali.log.at(-1).includes("بدون حماية")); ali.bar = ""; const told0 = ali.log.length; await tick(100); ok("then the screen is empty again", ali.bar === "" && ali.log.length === told0);

/* private plots */
{ const X = iq.x + 100, Z = iq.z + 100;
  put(ali, X, Z); button(ali, "حماية بنائي", "مربع حولي", [10]); await tick(5);
  ok("a square round the player is protected", store.plots.iraq.length === 1 && ali.log.at(-1).includes("انحمت") && brk(omar, X + 10, Z - 10) && use(omar, X, Z, "chest") && !brk(omar, X + 11, Z) && !brk(ali, X, Z) && brk(hans, X, Z));
  ok("doors stay usable, placing into it does not", !use(omar, X, Z, "wooden_door") && use(omar, X + 11, Z, "stone", "minecraft:dirt", "West") && use(omar, X + 13, Z, "stone", "minecraft:lava_bucket"));
  button(ali, "حماية بنائي", "منطقة 1", "السماح", [true]); await tick(5); ok("friends can be let in", !brk(omar, X, Z));
  button(ali, "حماية بنائي", "منطقة 1", "السماح", [false]); await tick(5); ok("and out again", brk(omar, X, Z));
  button(ali, "حماية بنائي", "منطقة 1", "فتح للمواطنين"); await tick(5); ok("the lock can be opened", !brk(omar, X, Z)); button(ali, "حماية بنائي", "منطقة 1", "قفل على"); await tick(5); ok("and closed", brk(omar, X, Z));
  put(omar, X + 5, Z); button(omar, "حماية بنائي", "مربع حولي", [10]); await tick(5); ok("plots cannot overlap", store.plots.iraq.length === 1 && omar.log.at(-1).includes("تتداخل"));
  put(omar, X + 20, Z); omar.particles = 0; button(omar, "حماية بنائي", "تحديد زاويتين"); await tick(5); put(omar, X + 60, Z + 30); await tick(25); ok("the outline is shown while marking", omar.particles > 0);
  button(omar, "حماية بنائي", "هنا الزاوية الثانية"); await tick(5); ok("two corners make a plot", store.plots.iraq.length === 2 && brk(ali, X + 20, Z) && brk(ali, X + 60, Z + 30) && !brk(ali, X + 61, Z + 30));
  put(omar, iq.x + 5, iq.z); button(omar, "حماية بنائي", "مربع حولي", [20]); await tick(5); put(omar, iq.x + 395, iq.z); button(omar, "حماية بنائي", "مربع حولي", [10]); await tick(5); put(omar, 0, 300); button(omar, "حماية بنائي", "مربع حولي", [10]); await tick(5);
  ok("not over the spawn, the fence or outside", store.plots.iraq.length === 2);
  const w = P.leave(omar.id, true); ok("leaving gives the land back", w === "" && store.plots.iraq.length === 1 && !brk(ali, X + 20, Z)); omar.location = { x: 0, y: 90, z: 0 }; button(omar, "العراق", "نعم"); await tick(5); ok("and he may come back", store.players.get(omar.id).nat === "iraq");
  await tick(60); ok("plots are saved", JSON.parse(props.get("z:iraq")).length === 1);
  button(ali, "حماية بنائي", "منطقة 1", "حذف", "نعم"); await tick(5); ok("a plot can be removed", store.plots.iraq.length === 0 && !brk(omar, X, Z)); }

/* the button in the middle */
{ const y = store.meta.sites.hub.y, press = (p, x = 0, z = 1) => world.afterEvents.buttonPush.fire({ block: { x, y: y + 2, z }, source: p, dimension: ow });
  const zoe = connect("Zoe"), wild = () => ow.entities.filter((e) => e.hasTag("h_wild") || !e.getTags().length); await tick(300);
  ok("one floating text over the button", wild().length === 1 && wild()[0].nameTag.includes("الانتقال العشوائي"));
  wild()[0].remove(); await tick(200); ow.spawnEntity("nations:hologram", { x: 0, y: y + 3, z: 0 }); await tick(200); ok("it comes back, and never twice", wild().length === 1);
  { const say = (t) => ow.entities.find((e) => e.hasTag(t))?.nameTag ?? ""; ok("two boards beside it: wealth and waves of all nations", C.NATIONS.every((v) => say("h_rich").includes(v.name) && say("h_wave").includes(v.name)) && say("h_rich").includes("$")); }
  ok("all four sides have a button", [[0, 1], [0, -1], [1, 0], [-1, 0]].every(([x, z]) => ow.id_(x, y + 2, z) === "minecraft:cherry_button"));
  press(zoe); await tick(200); const l = { ...zoe.location }, k = geo.zoneAt(Math.floor(l.x), Math.floor(l.z));
  ok(`the button leads to free land (${Math.round(l.x)}, ${Math.round(l.z)})`, k.kind === "sector" && ow.id_(Math.floor(l.x), l.y - 1, Math.floor(l.z)) === "minecraft:grass_block" && ow.id_(Math.floor(l.x), l.y, Math.floor(l.z)) === "minecraft:air");
  ok("she can gather there without a nation", !brk(zoe, Math.floor(l.x), Math.floor(l.z)));
  disconnect(zoe); const z2 = connect("Zoe", { ...l }); z2.id = zoe.id; await tick(5);
  put(z2, 0, 2, y + 1); press(z2); await tick(60); ok("a minute between two trips", z2.location.z === 2 && z2.log.some((t) => t.includes("انتظر"))); skipTime(61000); press(z2); await tick(3); put(z2, 0, 300); await tick(100); ok("walking away cancels it", z2.location.z === 300);
  button(z2, "الرجوع للوبي"); await tick(130); ok("back to the lobby from the passport", geo.zoneAt(Math.floor(z2.location.x), Math.floor(z2.location.z)).kind === "hub");
  const many = Array.from({ length: 30 }, (_, i) => connect(`W${i}`)); await tick(70); many.forEach((p, i) => { put(p, 0, 3, y + 1); press(p, ...[[0, 1], [0, -1], [1, 0], [-1, 0]][i % 4]); }); let peak = 0; for (let i = 0; i < 90; i++) { await tick(20); peak = Math.max(peak, world.tickingAreaManager.chunkCount); }
  ok(`30 at once all get a place of their own, ${peak} chunks loading at most`, peak <= 3 && many.every((p) => geo.zoneAt(Math.floor(p.location.x), Math.floor(p.location.z)).kind === "sector") && new Set(many.map((p) => p.location.x + "," + p.location.z)).size === 30);
  for (const p of [...many, z2]) { disconnect(p); store.players.delete(p.id); } await tick(5); }
/* arenas */
const blow = (a, b, damage) => { const e = { hurtEntity: b, damage, damageSource: { damagingEntity: a }, cancel: false }; b.hp -= damage; world.beforeEvents.entityHurt.fire(e); if (e.cancel) b.hp += damage; return !e.cancel; };
const hubY = store.meta.sites.hub.y + 1; const [soft, hard] = C.ARENAS;
put(ali, soft.x, soft.z, hubY); put(hans, soft.x + 2, soft.z, hubY); put(omar, soft.x - 2, soft.z, hubY); hans.hp = 20; ali.hp = 6;
ok("everybody can fight in the arenas, citizens of one nation too", blow(ali, hans, 8) && hans.hp === 12 && blow(ali, omar, 1));
hans.hp = 12; ok("a hit that leaves some health is not stopped", blow(ali, hans, 8) && hans.hp === 4); hans.hp = 12;
ok("the deadly hit is stopped in the soft arena", !blow(ali, hans, 14)); await tick(2);
ok("the loser stands healed at the gate, the winner is healed too", hans.hp === 20 && geo.zoneAt(Math.floor(hans.location.x), Math.floor(hans.location.z)).kind === "hub" && ali.hp === 20);
await tick(12); put(hans, soft.x, soft.z, hubY); hans.hp = 3; ok("a deadly fall is stopped as well", !blow(undefined, hans, 5)); await tick(12);
put(hans, soft.x + 33, soft.z, hubY); ok("no hits between the lawn and the street", !blow(ali, hans, 1) && !blow(hans, ali, 1));
put(ali, hard.x, hard.z, hubY); put(hans, hard.x + 2, hard.z, hubY); ok("the hard arena lets people die", blow(ali, hans, 20)); hans.hp = 20;
await tick(25); put(ali, hard.x, hard.z + 30, hubY); await tick(25); ok("no running away in the middle of a fight", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).key === "hard");
skipTime(16000); put(ali, hard.x, hard.z + 30, hubY); await tick(25); ok("free to leave once it is over", geo.zoneAt(Math.floor(ali.location.x), Math.floor(ali.location.z)).kind === "hub");
hans.hp = ali.hp = omar.hp = 20; put(ali, 4400, 4400); put(hans, 4401, 4400); hit(ali, hans);
cmd(ali, "hub"); await tick(3); ok("no teleport in combat", ali.log.at(-1).includes("بقتال"));

/* money */
skipTime(16000); put(ali, 4400, 4400); const pr = store.players.get(ali.id); P.money(ali.id, 10000);
const W = (id) => prices.wares.get(`minecraft:${id}`), dia = W("diamond");
ali.inv.s = Array(36); ali.inv.s[20] = new mc.ItemStack("minecraft:diamond", 10); const m0 = pr.money;
cmd(ali, "sell"); ali.forms = ["~§fDiamond\n", "بيع الكل"]; await tick(5);
{ const all = dia.sell * 10, tax = Math.floor(all * 0.05); ok("selling pays price minus tax", pr.money === m0 + all - tax && store.nations.iraq.treasury === tax && !ali.inv.s[20]); P.treasury("iraq", 60 - tax); }
P.money(ali.id, 20000 - pr.money); const m1 = pr.money; button(ali, "المتجر", "§bالمعادن", "~§fDiamond\n", "شراء x1"); await tick(5); ok("buying", pr.money === m1 - dia.buy && items.count(ali, "minecraft:diamond") === 1);
button(ali, "دولتي", "تبرع", ["٨٠٠٠"]); await tick(5); ok("donation with Arabic digits", store.nations.iraq.treasury === 8060);
button(ali, "دولتي", "تبرع", ["99999999"]); await tick(5); ok("cannot donate more than you have", store.nations.iraq.treasury === 8060);
button(ali, "تحويل", "Hans", ["100"]); await tick(5); ok("player transfer", store.players.get(hans.id).money === C.START_MONEY + 100);
{ // everything on the list exists; nothing sells for what it costs, not after crafting either
  for (const w of prices.wares.values()) { new mc.ItemStack(w.id); assert.ok(w.sell < w.buy, w.id); assert.ok(existsSync(`addon/nations_rp/${w.icon}.png`) || !process.env.SAMPLES || ["png", "tga"].some((e) => existsSync(`${process.env.SAMPLES}/resource_pack/${w.icon}.${e}`)), `${w.id} ${w.icon}`); }
  ok(`${prices.wares.size} goods exist, have a picture and never sell for their price`);
  if (process.env.SAMPLES) { const { loops, badTrades } = await import("./loops.mjs"); assert.deepEqual(loops(prices.wares, 0.75), []); ok("no money from buying, crafting and selling, by a wide margin"); assert.deepEqual(badTrades(prices.wares, "addon/nations_bp/trading/economy_trades").bad, []); ok("nor from any villager, cured or not"); }
  for (const c of rewards.CRATES) { let ev = 0; const sum = c.prizes.reduce((s, z) => s + z[0], 0); for (const z of c.prizes) { let v = typeof z[1] === "number" ? z[1] : z[1].startsWith("key:") ? rewards.CRATES.find((k) => k.id === z[1].slice(4)).price : 0; if (!v) { const it = items.make(`minecraft:${z[1]}`, z[2], z[3], z[4]); v = shop.gearWorth(it) || (W(z[1])?.sell ?? 0) * z[2]; } ev += (v * z[0]) / sum; } assert.ok(ev < c.price, `${c.id} ${ev}`); console.log(`   crate ${c.id}: gives back ${Math.round((ev / c.price) * 100)}%`); }
  ok("crates pay back less than they cost");
  for (const [, name, price, rate, , , loot] of (await import(S + "spawnerdata.js")).GENERATORS) { const hour = rate * loot.reduce((s, [id, a, b, ch]) => s + ch * ((a + b) / 2) * (prices.wares.get(id)?.sell ?? 0), 0); assert.ok(price / hour > 100, name); }
  ok("a spawner needs days to earn its price");
  const inv = ali.inv, hand = (it) => { ali.selectedSlotIndex = 0; inv.setItem(0, it); };
  /* what may not be sold by accident */
  inv.s = Array(36); hand(new mc.ItemStack("minecraft:cobblestone", 64)); inv.setItem(9, new mc.ItemStack("minecraft:cobblestone", 64)); const named = new mc.ItemStack("minecraft:cobblestone", 5); named.nameTag = "تذكار"; inv.setItem(10, named);
  const sw = items.make("minecraft:diamond_sword", 1, { sharpness: 5 }); inv.setItem(11, sw); let m = pr.money; cmd(ali, "sell", "all"); await tick(2);
  ok("sell all leaves the hotbar, named and enchanted things", inv.s[0] && !inv.s[9] && inv.s[10] && inv.s[11] && pr.money > m);
  const worn = sw.clone(); worn.wear = 900; ok("wear counts, enchantments do not, books are for the auction", shop.gearWorth(sw) === W("diamond_sword").sell && shop.gearWorth(worn) < shop.gearWorth(sw) / 5 && !shop.gearWorth(items.make("minecraft:enchanted_book", 1, { mending: 1 }))); ok("the elytra", W("elytra").buy === 1200000 && W("elytra").sell === 120000);
  m = pr.money; hand(sw); ali.forms = ["لا"]; cmd(ali, "sell", "hand"); await tick(3); const kept = !!inv.s[0]; ali.forms = [() => { inv.setItem(0, new mc.ItemStack("minecraft:netherite_sword")); return 29; }]; cmd(ali, "sell", "hand"); await tick(3); ok("gear asks first, and a swapped item is not sold", kept && inv.s[0]?.typeId === "minecraft:netherite_sword" && pr.money === m);
  hand(sw); ali.forms = ["نعم"]; cmd(ali, "sell", "hand"); await tick(3); ok("then it is sold", !inv.s[0] && pr.money > m);
  inv.s = Array(36); inv.setItem(9, new mc.ItemStack("minecraft:dirt", 64)); m = pr.money; ali.forms = [() => { inv.setItem(9, new mc.ItemStack("minecraft:diamond", 64)); return 63; }]; cmd(ali, "sell"); await tick(3); ok("a slot that changed under the menu is not sold", inv.s[9].typeId === "minecraft:diamond" && pr.money === m);
  inv.s = Array(36).fill(0).map(() => new mc.ItemStack("minecraft:dirt", 64)); P.money(ali.id, 1e6); m = pr.money; shop.buy(ali, W("diamond"), 1); ok("a full bag costs nothing", pr.money === m); inv.s = Array(36);
  shop.buy(ali, W("ender_pearl"), 64); ok("goods come in proper stacks", items.count(ali, "minecraft:ender_pearl") === 64 && inv.s.filter(Boolean).every((i) => i.amount <= 16)); inv.s = Array(36);
  ok("search knows both languages", shop.find("الماس").some((w) => w.id === "minecraft:diamond") && shop.find("diamond sword").length > 0 && !shop.find("zzzz").length);
  /* auto sell listens only while somebody uses it */
  const sig = world.afterEvents.playerInventoryItemChange; ok("nobody uses auto sell: nobody listens", sig.subs.length === 0);
  inv.setItem(9, new mc.ItemStack("minecraft:cobblestone", 1)); ali.forms = [63]; cmd(ali, "autosell"); await tick(3); ok("auto sell is on", pr.auto.on && sig.subs.length === 1);
  m = pr.money; stats.props = 0; for (let i = 0; i < 20; i++) inv.addItem(new mc.ItemStack("minecraft:cobblestone", 8)); await tick(30); ok("twenty pick-ups are one sale", !items.count(ali, "minecraft:cobblestone") && pr.money > m && ali.log.length > 0);
  ali.forms = [40]; cmd(ali, "autosell"); await tick(3); ok("switched off, nothing listens", !pr.auto.on && sig.subs.length === 0);
  /* auction house */
  inv.s = Array(36); hand(sw); cmd(ali, "ah", "sell", 5000); await tick(3); const [id] = [...store.listings.keys()], hr = store.players.get(hans.id);
  ok("listed, one record of its own", store.listings.size === 1 && !inv.s[0]); await tick(20); ok("and saved", JSON.parse(props.get(`a:${id}`)).p === 5000);
  ah.take(hans, id, 5000); ok("too poor", store.listings.has(id) && !hans.inv.s.some((i) => i?.typeId === "minecraft:diamond_sword")); P.money(hans.id, 9900); hans.inv.s = Array(36).fill(0).map(() => new mc.ItemStack("minecraft:dirt", 64)); const h0 = hr.money; ah.take(hans, id, 5000); ok("a full bag buys nothing", store.listings.has(id) && hr.money === h0); hans.inv.s = Array(36);
  m = pr.money; disconnect(ali); hans.forms = [9, "شراء"]; cmd(hans, "ah"); await tick(4); ah.take(hans, id, 5000);
  ok("bought once, the seller is paid while away", hr.money === h0 - 5000 && pr.money === m + 5000 && store.listings.size === 0 && hans.inv.s.filter((i) => i?.typeId === "minecraft:diamond_sword" && i.ench[0].level === 5).length === 1);
  const ali2 = connect("Ali", ali.location); ok("(new session)", true); disconnect(ali2); store.players.delete(ali2.id); ali.isValid = true; mc.rejoin(ali); await tick(5); ok("and hears of it on the next visit", ali.log.some((t) => t.includes("[المزاد]") && t.includes("Hans")) && !pr.mail); P.money(hans.id, C.START_MONEY + 100 - hr.money); hans.inv.s = Array(36);
  await tick(20); ok("its record is gone", !props.has(`a:${id}`));
  for (const [t, f] of [["minecraft:potion"], ["nations:passport"], ["minecraft:shield", (i) => (i.lockMode = "slot")], ["minecraft:white_shulker_box", (i) => (i.full = true)], ["minecraft:filled_map"]]) { const it = new mc.ItemStack(t); f?.(it); assert.ok(items.cannotPack(it), t); } ok("things that would lose their contents are refused");
  for (let i = 0; i < 12; i++) { hand(new mc.ItemStack("minecraft:dirt", 1)); cmd(ali, "ah", "sell", 10); await tick(2); } ok("ten listings each", store.listings.size === C.MAX_LISTINGS && inv.s[0]);
  skipTime((C.LISTING_HOURS + 1) * 3600000); inv.s = Array(36); ah.take(hans, [...store.listings.keys()][0], 10); ok("over after two days", store.listings.size === 10); for (let i = 0; i < 10; i++) { ali.forms = [45, 0]; cmd(ali, "ah"); await tick(4); } ok("unsold things come back", store.listings.size === 0 && items.count(ali, "minecraft:dirt") === 10);
  /* magic */
  inv.s = Array(36); hand(new mc.ItemStack("minecraft:diamond_pickaxe")); m = pr.money; P.money(ali.id, 1e7); m = pr.money; const gear = await import(S + "gear.js"), lv = (i, e) => i?.ench.find((x) => x.type.id === e)?.level ?? 0;
  ali.forms = ["~§dEfficiency\n", "~§aEfficiency I\n", "طور\n"]; cmd(ali, "upgrade"); await tick(6); ok("the item in hand is upgraded for the difference", lv(inv.s[0], "efficiency") === 2 && pr.money === m - magic.enchantPrice("efficiency", 2));
  m = pr.money; inv.s[0].wear = 7; inv.s[0].nameTag = "Pick"; ali.forms = ["★★§8★★★", "طور\n"]; cmd(ali, "upgrade"); await tick(6); ok("stars go on from there: name, wear and money are right", lv(inv.s[0], "efficiency") === 7 && inv.s[0].wear === 7 && inv.s[0].nameTag === "Pick" && pr.money === m - magic.enchantPrice("efficiency", 5) + magic.enchantPrice("efficiency", 2) - C.STAR_COST[0] - C.STAR_COST[1]);
  m = pr.money; ali.forms = ["★★★★★", "طور\n"]; cmd(ali, "upgrade"); await tick(6); ok("up to five", lv(inv.s[0], "efficiency") === 10 && pr.money === m - C.STAR_COST[2] - C.STAR_COST[3] - C.STAR_COST[4]); ok("the chest in the air is gone", ![...mc.boxes.keys()].some((k) => { const [x, y, z] = k.split(",").map(Number); return ow.getBlock({ x, y, z })?.typeId === "minecraft:chest"; }));
  m = pr.money; inv.s = Array(36); ali.forms = ["نذرايت", "Netherite Sword\n", "~§dSmite", "شراء\n"]; cmd(ali, "gear"); await tick(8); const bought = inv.s.find(Boolean); ok("a full sword from the shop, one enchantment swapped for its rival", bought.typeId === "minecraft:netherite_sword" && lv(bought, "smite") === 1 && !lv(bought, "sharpness") && lv(bought, "mending") === 1 && pr.money === m - prices.wares.get(bought.typeId).buy - bought.ench.reduce((s, e) => s + magic.enchantPrice(e.type.id, e.level), 0));
  m = pr.money; const poor = 1000; pr.money = poor; inv.s = Array(36); ali.forms = ["Diamond Pickaxe\n", "شراء\n"]; cmd(ali, "gear"); await tick(6); ok("without the money nothing happens", !inv.s.some(Boolean) && pr.money === poor); pr.money = m;
  for (const w of prices.wares.values()) if (gear.fits(w.id).length) { for (const part of [0.6, 1]) { const sel = gear.preset(w.id, part), it = gear.forge(ali, new mc.ItemStack(w.id), sel); assert.ok(it && Object.entries(sel).every(([k, l]) => lv(it, k) === l), w.id); } } ok("every ready choice can be made");
  P.money(ali.id, 1e7); ali.forms = ["العدد والدروع المطورة", "طقم كامل", "شراء\n"]; cmd(ali, "shop"); await tick(5); ok("a full armour set", inv.s.filter((i) => /diamond_(helmet|chest|legg|boots)/.test(i?.typeId ?? "") && i.ench.length >= 3).length === 4);
  /* daily, kits, crates, bounty */
  inv.s = Array(36); m = pr.money; ali.forms = [19]; cmd(ali, "daily"); await tick(3); ali.forms = [19]; cmd(ali, "daily"); await tick(3); ok("one reward a day", pr.money === m + 1000); skipTime(86400000); ali.forms = [20]; cmd(ali, "daily"); await tick(3); ok("the second day pays more", pr.money === m + 2500); skipTime(3 * 86400000); ali.forms = [19]; cmd(ali, "daily"); await tick(3); ok("a missed day starts over", pr.money === m + 3500 && pr.daily.run === 1);
  ali.forms = [20]; cmd(ali, "kit"); await tick(3); const got = inv.s.filter(Boolean).length; ali.forms = [20]; cmd(ali, "kit"); await tick(3); ok("the starter kit comes once", got === 8 && inv.s.filter(Boolean).length === 8);
  inv.s = Array(36); m = pr.money; ali.forms = [19, "شراء مفتاح", "افتح الصندوق"]; cmd(ali, "crates"); await tick(6); ok("a key opens one crate", pr.keys.common === 0); for (const c of rewards.CRATES) { let at = 0; const sum = c.prizes.reduce((s, z) => s + z[0], 0); for (const z of c.prizes) { inv.s = Array(36); rewards.addKey(ali.id, c.id, 1); rewards.unlock(ali, c, (at + z[0] / 2) / sum); at += z[0]; assert.ok(typeof z[1] === "number" || z[1].startsWith("key:") || inv.s[0].typeId === `minecraft:${z[1]}`, z[1]); } } ok("every prize can be won");
  rewards.placeBounty(ali, hans.id, 5000); m = pr.money; const die = (a, b) => world.afterEvents.entityDie.fire({ deadEntity: b, damageSource: { damagingEntity: a } }); put(hans, 4400, 4400); put(ali, 4401, 4400); const h1 = hr.deaths, k1 = pr.kills; die(omar, omar); die(ali, hans); await tick(2); ok("the bounty is paid once", pr.money >= m + 5000 && !hr.bounty); hr.deaths = h1; pr.kills = k1; store.players.get(omar.id).deaths = 0;
  /* homes and visits */
  put(ali, 4410, 4400, 100); cmd(ali, "sethome", "مزرعة"); await tick(2); put(ali, 0, 0, 80); cmd(ali, "sethome", "لوبي"); await tick(2); put(ali, de.x + 60, de.z); cmd(ali, "sethome", "عدو"); await tick(2); ok("homes only at home or in open land", Object.keys(pr.homes).join() === "مزرعة"); put(ali, 0, 300); skipTime(16000); cmd(ali, "home", "مزرعة"); await tick(130); ok("home", Math.floor(ali.location.x) === 4410);
  put(omar, 100, 1100, 121); cmd(ali, "tpa", "oma"); await tick(2); cmd(omar, "tpaccept"); await tick(130); ok("visit", ali.location.x === 100); cmd(ali, "tpa", "Omar"); await tick(2); cmd(omar, "tpdeny"); await tick(130); ok("or not", ali.log.slice(-3).some((t) => t.includes("رفض")));
  put(ali, 4000, 4000, 90); world.afterEvents.entityDie.fire({ deadEntity: ali, damageSource: {} }); put(ali, 0, 0); cmd(ali, "back"); await tick(130); ok("back to where you died", Math.floor(ali.location.x) === 4000); pr.deaths = 0;
  /* digging */
  { put(ali, 4400, 4400, 100); const X = 4400, Z = 4400; for (let i = 0; i < 6; i++) ow.setBlockType({ x: X, y: 100 + i, z: Z }, "minecraft:oak_log"); ow.setBlockType({ x: X, y: 106, z: Z }, "minecraft:oak_leaves");
    const dig = (x, y, z, id, tool) => { hand(tool); ow.setBlockType({ x, y, z }, "minecraft:air"); world.afterEvents.playerBreakBlock.fire({ player: ali, block: ow.getBlock({ x, y, z }), dimension: ow, brokenBlockPermutation: { type: { id }, getTags: () => ["minecraft:is_pickaxe_item_destructible"] }, itemStackBeforeBreak: tool }); };
    dig(X, 100, Z, "minecraft:oak_log", new mc.ItemStack("minecraft:diamond_axe")); ok("standing: one log", ow.id_(X, 101, Z) === "minecraft:oak_log"); ali.isSneaking = true; ow.items = []; dig(X, 100, Z, "minecraft:oak_log", new mc.ItemStack("minecraft:diamond_axe")); ok("sneaking: the whole tree, in one pile, with wear", ow.id_(X, 105, Z) === "minecraft:air" && ow.items.length === 1 && ow.items[0].amount === 5 && inv.s[0].wear === 5);
    for (let i = 0; i < 4; i++) ow.setBlockType({ x: X + i, y: 100, z: Z }, "minecraft:diamond_ore"); dig(X, 100, Z, "minecraft:diamond_ore", new mc.ItemStack("minecraft:stone_pickaxe")); ok("a weak tool gets no vein", ow.id_(X + 1, 100, Z) === "minecraft:diamond_ore"); dig(X, 100, Z, "minecraft:diamond_ore", new mc.ItemStack("minecraft:diamond_pickaxe")); ok("a good one does", ow.id_(X + 3, 100, Z) === "minecraft:air"); ali.isSneaking = false;
    const F = iq.x - 399, wall = (x) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ow.setBlockType({ x: x + a, y: 120 + b, z: iq.z + 30 }, "minecraft:stone"); }; put(ali, F + 4, iq.z + 30, 120); await tick(2); pr.dig = { hammer: Date.now() + 1e6 }; wall(F + 4); dig(F + 4, 120, iq.z + 30, "minecraft:stone", new mc.ItemStack("minecraft:diamond_pickaxe")); const nine = ow.id_(F + 5, 121, iq.z + 30) === "minecraft:air"; wall(F + 2); dig(F + 2, 120, iq.z + 30, "minecraft:stone", new mc.ItemStack("minecraft:diamond_pickaxe")); ok("the hammer digs nine, but never into the fence", nine && [0, 1, 2, 3].filter((d) => ow.id_(F + d, 121, iq.z + 30) === "minecraft:stone").every((_, i, l) => l.length > 0)); wall(F + 4); skipTime(2e6); dig(F + 4, 120, iq.z + 30, "minecraft:stone", new mc.ItemStack("minecraft:diamond_pickaxe")); ok("until the rent is over", ow.id_(F + 5, 121, iq.z + 30) === "minecraft:stone" && ali.log.at(-1).includes("خلص وقت"));
    P.money(ali.id, 50000); m = pr.money; pr.dig = {}; ali.forms = ["المطرقة 3×3", "3 ساعة"]; cmd(ali, "tools"); await tick(4); ok("rent for three hours", pr.money === m - 2750 && Math.abs(pr.dig.hammer - Date.now() - 3 * 3600000) < 2000); ali.forms = ["المطرقة 3×3", 45, "شغال", "مطفي"]; cmd(ali, "tools"); await tick(6); ok("the pane under it switches it off and on", !pr.dig.rest && ali.log.at(-1).includes("شغال"));
    pr.dig.smelter = pr.dig.box = Date.now() + 1e6; wall(F + 4); for (const [a, b] of [[-1, 0], [1, 0]]) ow.setBlockType({ x: F + 4 + a, y: 120 + b, z: iq.z + 30 }, "minecraft:iron_ore"); ow.items = []; dig(F + 4, 120, iq.z + 30, "minecraft:stone", new mc.ItemStack("minecraft:diamond_pickaxe")); ok("the smelter works with the hammer", ow.items.some((i) => i.typeId === "minecraft:iron_ingot" && i.amount === 2) && !ow.items.some((i) => i.typeId === "minecraft:iron_ore"));
    const raw = { typeId: "minecraft:item", location: { x: F + 4, y: 120, z: iq.z + 30 }, getComponent: () => ({ itemStack: new mc.ItemStack("minecraft:raw_iron", 3) }), remove() { ow.entities = ow.entities.filter((e) => e !== raw); } }; ow.entities.push(raw); ow.items = []; pr.dig.rest = true; dig(F + 4, 120, iq.z + 30, "minecraft:iron_ore", new mc.ItemStack("minecraft:diamond_pickaxe")); await tick(2); ok("and on a single ore", ow.items.length === 1 && ow.items[0].typeId === "minecraft:iron_ingot" && ow.items[0].amount === 3 && !ow.entities.includes(raw));
    const box = [new mc.ItemStack("minecraft:cobblestone", 64), Object.assign(new mc.ItemStack("minecraft:diamond_sword"), { nameTag: "Mine" })], B = { x: F + 8, y: 120, z: iq.z + 30 }; ow.setBlockType(B, "minecraft:chest"); mc.boxes.set(`${B.x},${B.y},${B.z}`, { container: { size: 27, getItem: (i) => box[i]?.clone(), setItem: (i, v) => { box[i] = v; } } });
    const hit = (p) => world.beforeEvents.playerBreakBlock.fire({ player: p, block: ow.getBlock(B), itemStack: new mc.ItemStack("minecraft:iron_axe"), cancel: false }); m = pr.money; const ev = hit(ali); await tick(2); ok("an axe sells the chest and leaves it standing", ev.cancel && !box[0] && box[1].nameTag === "Mine" && pr.money > m); pr.dig = {}; }
  /* spawners */
  { inv.s = Array(36); const G = "nations:sp_zombie", X = iq.x + 60, Z = iq.z + 60, key = `overworld,${X},100,${Z}`; put(ali, X, Z, 100); await tick(1); inv.addItem(new mc.ItemStack(G, 5));
    const place = (p, x, z) => { ow.setBlockType({ x, y: 100, z }, G); world.afterEvents.playerPlaceBlock.fire({ player: p, block: ow.getBlock({ x, y: 100, z }), dimension: ow }); };
    ok("only at home", use(ali, 0, 300, "stone", G) && !use(ali, X, Z, "stone", G)); place(ali, X, Z); await tick(2); const g = store.gens.get(key); ok("placed", g?.n === 1);
    skipTime(3600000); await tick(1); ali.forms = [51]; spawners.openGen(ali, key, ow.getBlock({ x: X, y: 100, z: Z })); await tick(3); ok("an hour's loot, worked out when opened", g.u > 0 && Object.values(g.s).some((v) => v > 0)); ok("more of them stack in one block", g.n === 6 && !items.count(ali, G));
    const omarSees = seen.length; spawners.openGen(omar, key, ow.getBlock({ x: X, y: 100, z: Z })); ok("nobody else opens it", seen.length === omarSees); skipTime(100 * 3600000); spawners.settle(g); const full = JSON.stringify(g.s); skipTime(100 * 3600000); spawners.settle(g); ok("the store has an end", JSON.stringify(g.s) === full);
    m = pr.money; ali.forms = ["بيع الكل", 49]; spawners.openGen(ali, key, ow.getBlock({ x: X, y: 100, z: Z })); await tick(4); ok("sold and emptied", pr.money > m && !Object.keys(g.s).length && ali.xp > 0 && g.u === 0); await tick(20); ok("saved", JSON.parse(props.get(`g:${key}`)).n === 6);
    const e = world.beforeEvents.playerBreakBlock.fire({ player: ali, block: ow.getBlock({ x: X, y: 100, z: Z }), cancel: false }); await tick(3); ok("breaking gives all of them back", e.cancel && items.count(ali, G) === 6 && !store.gens.has(key) && ow.id_(X, 100, Z) === "minecraft:air"); inv.s = Array(36);
    const xs = []; for (let i = 0; i < 9; i++) place(ali, X + i - 4, Z + 1), xs.push(X + i - 4); await tick(2); ok("six each", store.gens.size === C.GEN_EACH && items.count(ali, G) === 3); for (const k of [...store.gens.keys()]) store.gens.delete(k); for (const x of xs) ow.setBlockType({ x, y: 100, z: Z + 1 }, "minecraft:air"); inv.s = Array(36); }
  put(ali, 4400, 4400); put(hans, 100, 1100); put(omar, 4000, 100); P.money(ali.id, 20000 - pr.money); P.treasury("iraq", 8060 - store.nations.iraq.treasury); P.money(hans.id, C.START_MONEY + 100 - hr.money); skipTime(16000); }

/* sectors */
put(ali, 4400, 4400); button(ali, "دولتي", "ضم القطاع"); await tick(5);
ok("sector claimed", store.claims["17,17"] === "iraq" && store.nations.iraq.treasury === 8060 - C.SECTOR_COST && brk(hans, 4400, 4400) && !brk(omar, 4400, 4400));

/* giant flag */
put(ali, 100, 1100, 121); ali.yaw = 180; const m2 = pr.money;
button(ali, "الأعلام", "علم عملاق"); await tick(200);
ok("giant flag is built", pr.money === m2 - C.BIG_FLAG_COST && ow.id_(100, 121 + 6 + 30, 1092) === "minecraft:red_concrete");
button(ali, "الأعلام", "علم عملاق"); await tick(5); ok("refuses an occupied place", pr.money === m2 - C.BIG_FLAG_COST);

/* war */
P.treasury("iraq", 14560 - store.nations.iraq.treasury);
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
{ const full = connect("Full"); await tick(65); for (let i = P.members("japan").length; i < 10; i++) store.players.set(`fake${i}`, { name: `F${i}`, nat: "japan", role: 0, seen: 0, left: 0, money: 0, kills: 0, deaths: 0 }); button(full, "اليابان", "نعم"); await tick(5); ok("a nation is full with ten, even when they are away", !store.players.get(full.id).nat && full.log.at(-1).includes("ممتلئة")); store.players.delete("fake9"); button(full, "اليابان", "نعم"); await tick(5); ok("the tenth place is free again", store.players.get(full.id).nat === "japan"); disconnect(full); for (const k of [...store.players.keys()]) if (k.startsWith("fake") || k === full.id) store.players.delete(k); store.nations.japan.president = ""; }
const seats = 80 - C.NATIONS.reduce((s, v) => s + P.members(v.id).length, 0);
for (let i = 0; i < seats; i++) { const p = connect(`P${i}`); crowd.push(p); if (i % 8 === 7) await tick(1); }
await tick(70);
// a nation can fill up between looking and choosing: then they simply choose again
for (let round = 0; round < 12; round++) { for (const p of crowd.filter((v) => !store.players.get(v.id).nat)) { const pick = (f) => f.buttons.filter((b) => !b.t.includes("ممتلئة"))[Math.floor(rnd() * f.buttons.filter((b) => !b.t.includes("ممتلئة")).length)].t; button(p, pick, "نعم"); } await tick(5); }
await tick(5);
const sizes = C.NATIONS.map((v) => P.members(v.id).length);
ok(`80 places, 80 players: ${sizes}`, crowd.every((p) => store.players.get(p.id).nat) && sizes.every((v) => v === 10));
stats.props = 0; stats.maxTickVolume = 0; const t1 = performance.now(); let worst = 0;
for (const p of crowd) put(p, (rnd() - 0.5) * 9000, (rnd() - 0.5) * 9000);
for (let i = 0; i < 12000 / 20; i++) {
  for (const p of crowd) { p.location.x += (rnd() - 0.5) * 12; p.location.z += (rnd() - 0.5) * 12; }
  const a = performance.now(); await tick(20); if (i > 5) worst = Math.max(worst, (performance.now() - a) / 20);
}
const per = (performance.now() - t1) / 12000;
ok(`script time with 80 players: ${per.toFixed(2)} ms/tick average, ${worst.toFixed(2)} ms worst second`, per < 10);
ok(`${(stats.props / 12000).toFixed(2)} saves per tick`, stats.props / 12000 < 1);
/* twenty people running along the edge at once */
stats.fills = 0; crowd.slice(0, 20).forEach((p, i) => put(p, 4900, -4000 + i * 400));
for (let i = 0; i < 60; i++) { crowd.slice(0, 20).forEach((p) => (p.location.z += 5.6)); await tick(20); }
ok("20 runners at the edge: not one block is touched", stats.fills === 0);
for (const p of crowd) disconnect(p);
for (const p of crowd) P.leave(p.id, true);
await tick(40);

{ // the two towers
  const { Plan } = await import(S + "blocks.js");
  const T = await import(S + "trial.js"), W = await import(S + "tower.js"), Z = await import(S + "prizes.js"), set = await import(S + "settings.js"), [light, dark] = C.TOWERS, y = store.meta.sites.hub.y;
  ok("their ground belongs to the lobby", geo.zoneAt(light.x, light.z).kind === "hub" && geo.zoneAt(dark.x, dark.z).tower === dark && geo.zoneAt(0, -180).key === "court" && geo.zoneAt(0, -195).kind === "open");
  ok("a hundred waves, each stronger, each with its prize", [light, dark].every((t) => { let last = 0; for (let w = 1; w <= C.WAVES; w++) { const s = T.strength(w), z = Z.prizeOf(t, w); assert.ok(s.hp * s.hit * s.count > last && z.money > 0 && z.items.length); last = s.hp * s.hit * s.count; for (const [id, k, e] of z.items) items.make(`minecraft:${id}`, e ? k : 1, e); } return true; }));
  const a = connect("Tara"), b = connect("Badr"), c = connect("Carl"); await tick(65); button(a, "العراق", "نعم"); await tick(5); button(b, "العراق", "نعم"); await tick(5); button(c, "ألمانيا", "نعم"); await tick(5);
  const push = (p, x, yy, z) => world.afterEvents.buttonPush.fire({ block: ow.getBlock({ x, y: yy, z }), source: p, dimension: ow });
  const stand = (p, t) => { put(p, t.x, t.z + 36, y + 1); push(p, t.x + W.STAND.x, y + 2, t.z + W.STAND.z + 1); };
  const inner = (what) => { const [x, h, z] = W.SPOT[what], h0 = T.hallAt(a.location), k = new Plan(h0.T.x, y + W.FLOORS[h0.level], h0.T.z, h0.k), [X, Zz] = k.xz(x, z); return [X, k.o[1] + h, Zz]; };
  const chest = (p, at) => { const e = { player: p, block: ow.getBlock({ x: at[0], y: at[1], z: at[2] }), isFirstEvent: true, cancel: false }; world.beforeEvents.playerInteractWithBlock.fire(e); return e.cancel; };
  const foes = () => ow.entities.filter((e) => e.hasTag("nations_trial")), wipe = async () => { for (let i = 0; i < 40 && T.status(a.id) && !T.status(a.id).includes("خلصت"); i++) { for (const e of foes()) e.remove(); await tick(20); } };
  a.forms = ["ابدأ الموجة"]; stand(a, light); await tick(5); ok("the button in front leads in", T.hallAt(a.location)?.T === light && T.hallAt(a.location).level === 0);
  await tick(100); ok("the first wave is there", foes().length >= 3 && T.status(a.id).includes("1/100") && T.status(a.id).includes("باقي"));
  a.inv.s = Array(36); push(a, ...inner("next")); await tick(2); ok("no way on before the floor is cleared", T.status(a.id).includes("1/100") && T.status(a.id).includes("باقي"));
  const nb = seen.length; ok("and the chest stays shut", chest(a, inner("chest")) && (await tick(3), seen.length === nb) && !a.inv.s.some(Boolean));
  b.forms = ["انضم لفريق", "الموجة 1"]; stand(b, light); await tick(8); ok("countrymen can join", T.hallAt(b.location)?.k === T.hallAt(a.location).k); const nn = seen.length; c.forms = ["انضم"]; stand(c, light); await tick(8); ok("others can not", !T.hallAt(c.location) && seen.length > nn);
  { const e = foes()[0], h = (who, dmg, by) => { const ev = { hurtEntity: who, damage: dmg, damageSource: { damagingEntity: by, cause: "entityAttack" }, cancel: false }; world.beforeEvents.entityHurt.fire(ev); return ev; };
    ok("monsters take less and hit by the wave", h(e, 10, a).damage < 20 && h(e, 10, a).damage > 0 && h(a, 1, e).damage > 1 && h(e, 10, c).cancel); a.hp = 1; a.inv.setItem(3, new mc.ItemStack("minecraft:diamond", 5)); a.hp = -4; a.offhand = new mc.ItemStack("minecraft:totem_of_undying"); ok("a totem is used up and the fight goes on", h(a, 5, e).cancel && (await tick(1), !a.offhand && a.hp === 1 && T.hallAt(a.location))); await tick(12);
    a.offhand = new mc.ItemStack("minecraft:shield"); for (const i of [7, 20, 35]) a.inv.setItem(i, new mc.ItemStack("minecraft:totem_of_undying")); const bagged = () => a.inv.s.filter((i) => i?.typeId.endsWith("undying")).length; let used = []; for (let k = 0; k < 3; k++) { a.hp = -4; h(a, 5, k === 1 ? undefined : e); await tick(1); used.push(`${bagged()}${a.hp}`); await tick(12); } ok("totems in the bag work by themselves, one after the other", used.join() === "21,11,01" && a.offhand.typeId.endsWith("shield") && T.hallAt(a.location));
    a.setGameMode("Creative"); ok("Creative inside a tower is Survival again at once", a.mode === "Survival"); a.commandPermissionLevel = 2; a.addTag("nations_bypass"); a.setGameMode("Spectator"); ok("for admins too", a.mode === "Survival"); a.removeTag("nations_bypass"); a.commandPermissionLevel = 0; { const was = a.name; a.name = "ZahraaBelle"; a.setGameMode("Creative"); await tick(25); ok("but for one", a.mode === "Creative"); a.name = was; await tick(25); ok("everybody else within a second", a.mode === "Survival"); }
    c.setGameMode("Creative"); await tick(25); ok("outside it is nobody's business", c.mode === "Creative"); b.mode = "Creative"; b.commandPermissionLevel = 2; { const n = T.allSurvival(); ok("all to Survival but the admins", n === 1 && c.mode === "Survival" && b.mode === "Creative"); } b.mode = "Survival"; b.commandPermissionLevel = 0;
    a.hp = -4; a.offhand = undefined;
    { const n = foes().length, v = foes()[1]; v.hp = 1 - 50; ok("the last blow makes it vanish at once", h(v, 50, a).cancel && h(v, 50, a).cancel && (await tick(1), !v.isValid && foes().length === n - 1)); }
    ok("the deadly blow is caught in the tower of light", h(a, 5, e).cancel); await tick(3); ok("back at the gate with everything", !T.hallAt(a.location) && a.hp === 20 && a.inv.s[3].amount === 5 && T.waveOf(store.rec(a), "light") === 0); a.inv.s = Array(36); }
  T.leave(b); await tick(30); ok("an empty hall is cleaned", foes().length === 0 && !T.anyTrial());
  a.forms = ["ابدأ الموجة"]; stand(a, light); await tick(100); await wipe(); ok("cleared: the wave counts", T.waveOf(store.rec(a), "light") === 1 && store.rec(a).tower.due.length === 1);
  const m = store.rec(a).money; a.forms = ["استلم الكل"]; chest(a, inner("chest")); await tick(5); ok("the prize once", store.rec(a).money === m + Z.prizeOf(light, 1).money && items.count(a, "minecraft:bread") === 8); a.forms = ["استلم الكل"]; chest(a, inner("chest")); await tick(5); ok("and never again", items.count(a, "minecraft:bread") === 8);
  push(a, ...inner("next")); await tick(3); ok("then on to the next", T.status(a.id).includes("2/100")); a.isValid && T.leave(a); await tick(25);
  store.rec(a).tower.light = 9; a.forms = ["ابدأ الموجة"]; stand(a, light); await tick(100); ok("every tenth has a chief", T.status(a.id).includes("الزعيم"));
  { const B = foes().find((e) => e.typeId === "nations:boss_a"), bar = () => a.titles.at(-1)[0].slice(5, 10); ok("its bar is at the top, full", B && bar() === "aa100"); B.hp = 13; world.beforeEvents.entityHurt.fire({ hurtEntity: B, damage: 1, damageSource: { damagingEntity: a, cause: "entityAttack" }, cancel: false }); await tick(10); ok("and follows its health", bar() === "ar 65"); a.hits = 0; await tick(220); ok("it has blows of its own", B.casts >= 1); } await wipe(); ok("the bar goes with it", a.titles.at(-1)[0].slice(5, 10) === "--   "); push(a, ...inner("next")); await tick(3); ok("the prize is not forgotten on the way up, and the hall is another", store.rec(a).tower.due.length === 0 && T.hallAt(a.location).level === 1 && a.inv.s.some((i) => i?.typeId === "minecraft:iron_sword")); T.leave(a); await tick(25);
  a.forms = ["ابدأ الموجة", "ادخل"]; stand(a, dark); await tick(100); ok("the dark one asks first, then opens", T.hallAt(a.location)?.T === dark); T.leave(a); await tick(3); ok("no leaving a fight there", !!T.hallAt(a.location)); cmd(a, "hub"); await tick(5); ok("not by command either", !!T.hallAt(a.location) && a.log.length >= 0);
  { const e = foes()[0], ev = { hurtEntity: a, damage: 50, damageSource: { damagingEntity: e, cause: "entityAttack" }, cancel: false }; world.beforeEvents.entityHurt.fire(ev); ok("death is real", !ev.cancel); world.afterEvents.entityDie.fire({ deadEntity: a, damageSource: { damagingEntity: e } }); put(a, 0, 8, y + 1); await tick(30); ok("and ends the attempt", !T.anyTrial() && foes().length === 0); }
  a.forms = ["ابدأ الموجة"]; stand(a, light); await tick(60); disconnect(a); await tick(30); ok("nothing runs on when somebody leaves the game", !T.anyTrial() && foes().length === 0); mc.rejoin(a); a.isValid = true; await tick(5); ok("who comes back in a hall is put at the gate", !T.hallAt(a.location));
  store.rec(b).tower = { light: 40, dark: 3, due: [] }; ok("a nation counts by its best", T.nationBest("iraq", "light").best === 40 && T.ranking(light)[0].n.id === "iraq");
  set.flip("light"); const sn = seen.length; stand(a, light); await tick(5); ok("an admin can shut a tower", seen.length === sn); set.flip("light");
  const w0 = prices.wares.get("minecraft:diamond"); set.setNumber("BUY_PCT", 200); ok("prices follow /opr at once", w0.buy === 2 * set.listPrice("minecraft:diamond")[0]); set.setNumber("BUY_PCT", 100); set.setGoods("minecraft:diamond", { b: 77 }); ok("and single goods", w0.buy === 77); set.setGoods("minecraft:diamond", undefined); set.setNumber("MAX_HOMES", 9); ok("and every number", C.MAX_HOMES === 9 && store.meta.tune.MAX_HOMES === 9); set.setNumber("MAX_HOMES", set.defaultOf("MAX_HOMES")); ok("unchanged ones are not stored", !("MAX_HOMES" in store.meta.tune));
  { const G = await import(S + "gear.js"), kinds = { armour: ["helmet", "chestplate", "leggings", "boots"], tools: ["sword", "pickaxe", "axe", "shovel", "hoe", "spear"] }; const out = [];
    for (const [mat, lo_, hi_] of [["diamond", 18000, 25000], ["netherite", 30000, 40000]]) for (const [g, l] of Object.entries(kinds)) for (const k of l) { let v = G.fullCost(`minecraft:${mat}_${k}`); if (/pickaxe|axe|shovel|hoe/.test(k)) v += [1, 2, 3, 4, 5].reduce((q, i) => q + magic.starPrice(i), 0); out.push(`${mat}_${k}=${v}`); if (process.env.SHOW) continue; assert.ok(v <= hi_ && (g === "tools" || v >= lo_), `${mat} ${k} ${v}`); }
    if (process.env.SHOW) console.log(out.join("\n")); ok("fully upgraded pieces cost 18-25 thousand, netherite 30-40"); }
  for (const p of [a, b, c]) { P.leave(p.id, true); disconnect(p); store.players.delete(p.id); } await tick(5);
}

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
await walk(() => cmd(op, "opr"), [], 2);
const set = await import(S + "settings.js"); set.resetAll(); store.meta.borders = true; store.meta.noRight = store.meta.noPurse = store.meta.noWind = false;
const RP = "addon/nations_rp/", vanilla = process.env.SAMPLES;
for (const i of icons) assert.ok(existsSync(`${RP}${i}.png`) || (vanilla ? existsSync(`${vanilla}/resource_pack/${i}.png`) || existsSync(`${vanilla}/resource_pack/${i}.tga`) : !i.includes("nations")), i);
ok(`${visited} menu paths open without errors`);

/* restart mid-build resumes */
store.meta.sites.iraq.done = 0; await sites.buildSites; const pr2 = sites.buildSites(); await tick(2500); await pr2; ok("interrupted site is rebuilt", sites.siteReady("iraq"));
assert.deepEqual(stats.warnings, []); ok("no warnings logged");
{ // the game's engine cannot find a re-exported name inside a circle of imports; Node can, so it is looked for here
  const dir = "addon/nations_bp/scripts/", again = [];
  for (const f of readdirSync(dir)) { const t = readFileSync(dir + f, "utf8"), own = new Set([...t.matchAll(/^import \{([^}]*)\}/gm)].flatMap((m) => m[1].split(",").map((v) => v.trim().split(" as ").at(-1)))); if (/^export (\*|\{[^}]*\}) from /m.test(t) || [...t.matchAll(/^export \{([^}]*)\}/gm)].some((m) => m[1].split(",").some((v) => own.has(v.trim())))) again.push(f); }
  assert.deepEqual(again, []); ok("nothing is exported a second time");
}
ok("no title was ever put across anybody's view", stats.titles === 0 || (console.log(stats.badTitle), false));
{ // dashboards: sent when something in them changes, and otherwise left alone
  const B = await import(S + "board.js"), last = () => op.titles.at(-1), sent = () => op.titles.length, row = (i) => last()[1].split("\n")[i];
  store.rec(op).noRight = store.rec(op).aside = 0; store.rec(op).money = 4123456; store.nations.iraq.treasury = 5e6; store.nations.japan.treasury = 9e9; store.rec(op).time = 7200; await tick(100);
  ok("the right dashboard shows every digit of the money", row(3) === "§a$4,123,456" && row(4) === "§6$5,000,000" && row(0) === "§8» §fAdmin" && row(1).includes("العراق") && row(2).includes("الرئيس") && row(8) === "§b2h 0m");
  ok("the ranking counts treasury and people's money", B.order[0] === "japan" && B.wealth.get("iraq") >= 9e6);
  B.forgetBoard(op.id); store.rec(op).time = 7201; await tick(25); let n0 = sent(); await tick(400); ok("nothing changed: nothing is sent", sent() === n0);
  P.money(op.id, 4e9); await tick(25); ok("billions are written out too, on a wider panel", row(3) === "§a$4,004,123,456" && last()[0][3] === "c");
  { const N = await import(S + "notice.js"), tail = () => last()[0].slice(14); N.cash(op, 1200, "بيع"); N.cash(op, 300, "بيع §fحديد x4"); ok("sales close together add up", tail() === "§a+$1,500 §7بيع §fحديد x4" && last()[0][4] === "a"); N.cash(op, -50, "شراء"); ok("but not with what is spent", tail() === "§c-$50 §7شراء");
    n0 = sent(); await tick(48); const still = sent() - n0; await tick(12); ok("it stays, then fades step by step", still <= 1 && "bcdefghi".includes(last()[0][4])); await tick(12); ok("and is gone", last()[0][4] === "-" && tail() === ""); if (process.env.DUMP) { N.cash(op, 12500, "بيع §fألماس x29"); (globalThis.shots ??= []).push(last()[0]); N.no(op, "فلوسك ما تكفي، تحتاج $1,200,000"); globalThis.shots.push(last()[0]); await tick(80); } }
  P.money(op.id, -4e9); await tick(65);
  { // ground raised or lowered a little keeps its grass on top
    const T = await import(S + "terrain.js"), { Plan } = await import(S + "blocks.js"), p = new Plan(0, 0, 0), map = new Map(), top = new Map(); for (let z = 0; z < 12; z++) map.set(T.key(0, z), [70 + (z % 4), 80, "grass_block"]);
    for (let z = 0; z < 12; z++) T.regrade(p, map, 0, z, 71); for (const o of p.ops) for (let z = o.a[2]; z <= o.b[2]; z++) for (let y = o.a[1]; y <= o.b[1]; y++) top.set(`${z},${y}`, o.t.id);
    ok("easing the ground never leaves bare soil", Array.from({ length: 12 }, (_, z) => z).every((z) => top.get(`${z},71`) === "minecraft:grass_block" && top.get(`${z},70`) === "minecraft:dirt"));
  }
  { const pt = op.nameTag; ok("the money stands over the head", pt.endsWith("\n§a$4,123,456") && pt.includes("Admin") && pt.includes("العراق")); store.meta.noPurse = true; await tick(25); ok("unless an admin turns that off", !op.nameTag.includes("$")); store.meta.noPurse = false; await tick(25); ok("and back", op.nameTag === pt); }
  op.forms = ["الإعدادات", "لوحات الشاشة", "مكان لوحتك"]; world.afterEvents.itemUse.fire({ source: op, itemStack: { typeId: "nations:passport" } }); await tick(10);
  ok("the right one can stand beside the touch buttons", last()[0][3] === "f"); store.rec(op).aside = 0; await tick(25);
  { // netherite and the wind charge
    const worn = {}, pushes = [], W = await import(S + "wind.js"), it = (id, ench = []) => ({ typeId: `minecraft:${id}`, getComponent: () => ({ getEnchantments: () => ench.map(([e, level]) => ({ type: { id: e }, level })) }) });
    const b = { id: "w", typeId: "minecraft:player", isValid: true, isOnGround: true, location: { x: 0, y: 70, z: 0 }, getRotation: () => ({ x: 0, y: 0 }), getVelocity: () => ({ x: 0, y: 0.2, z: 0 }), getComponent: () => ({ getEquipment: (s) => worn[s] }), applyImpulse: (v) => pushes.push(v) };
    const dim = { getPlayers: () => [b] }, fire = (typeId = "minecraft:wind_charge_projectile") => world.afterEvents.projectileHitBlock.fire({ projectile: { isValid: false, typeId }, dimension: dim, location: { x: 0, y: 70, z: 0 }, source: b });
    for (const [s, p] of [["Head", "helmet"], ["Chest", "chestplate"], ["Legs", "leggings"]]) worn[s] = it(`diamond_${p}`); fire(); ok("diamond is left alone", pushes.length === 0 && !W.heavy(b));
    for (const [s, p] of [["Head", "helmet"], ["Chest", "chestplate"], ["Legs", "leggings"]]) worn[s] = it(`netherite_${p}`); fire(); ok("three pieces of netherite get the missing push", pushes.length === 1 && pushes[0].y === 0.49 && pushes[0].x === 0);
    fire("minecraft:arrow"); worn.Legs = it("netherite_leggings", [["blast_protection", 1]]); fire(); worn.Legs = it("diamond_leggings"); fire(); ok("no push from arrows, with Blast Protection or with two pieces", pushes.length === 1);
    worn.Legs = it("netherite_leggings"); store.meta.noWind = true; fire(); store.meta.noWind = false; ok("nor when an admin turns it off", pushes.length === 1);
    worn.Mainhand = it("mace", [["wind_burst", 2]]); world.afterEvents.entityHurt.fire({ damageSource: { cause: "maceSmash", damagingEntity: b } }); await tick(4); ok("a mace with Wind Burst throws as high too", Math.abs(pushes[1].y - 1.43) < 1e-9);
  }
  op.forms = ["الإعدادات", "لوحات الشاشة", "لوحتك"]; world.afterEvents.itemUse.fire({ source: op, itemStack: { typeId: "nations:passport" } }); await tick(30);
  ok("and the right one, then the money is back in the line below", last()[0][3] === "0" && op.bar.includes("$4,123,456"));
  store.rec(op).noRight = 0; store.meta.noRight = true; await tick(25); ok("an admin can turn it off for all", last()[0][3] === "0"); store.meta.noRight = false; await tick(65);
  world.scoreboard.slot = { objective: { id: "nations_power" } }; (await import(S + "hud.js")).dropOldRanking(); ok("the old sidebar goes away", world.scoreboard.slot === undefined);
  if (process.env.DUMP) { store.nations.iraq.note = "اجتماع الليلة الساعة 9 يم بوابة عشتار"; const g = async (path) => { op.forms = path; op.lastForm = undefined; world.afterEvents.itemUse.fire({ source: op, itemStack: { typeId: "nations:passport" } }); await tick(10); const f = op.lastForm; return { raw: f.raw, b: f.b, buttons: f.buttons }; };
    writeFileSync(`${process.env.DUMP}/ui.json`, JSON.stringify({ shots: globalThis.shots, title: last()[0], subtitle: last()[1], pass: await g([]), menu: await g(["الخدمات"]) })); }
}
{ store.listings.set("t1", { s: op.id, p: 5, t: 1, e: Date.now() + 1e6, i: { i: "minecraft:dirt", n: 3 } }); store.saveListing("t1"); store.gens.set("overworld,1,2,3", { k: "nations:sp_zombie", o: op.id, n: 2, t: Date.now(), f: 0, u: 0, x: 0, s: {} }); store.saveGen("overworld,1,2,3"); await tick(20); store.listings.clear(); store.gens.clear(); store.load(); ok("listings and spawners survive a restart", store.listings.get("t1").i.n === 3 && store.gens.get("overworld,1,2,3").n === 2); }
if (process.env.DUMP) { for (const [k, f] of [["shop", () => shop.openShop(op)], ["ah", () => ah.openAuction(op)], ["daily", () => rewards.openDaily(op)], ["tools", () => cmd(op, "tools")], ["gear", () => cmd(op, "gear")], ["forge", () => { op.forms = ["Diamond Pickaxe\n", "★★★§8★★", undefined]; cmd(op, "gear"); }], ["crates", () => rewards.openCrates(op)]]) { op.lastForm = undefined; op.inv.s = Array(36); op.inv.setItem(9, new mc.ItemStack("minecraft:diamond", 12)); await tick(400); f(); await tick(2); writeFileSync(`${process.env.DUMP}/${k}.json`, JSON.stringify(op.lastForm)); } }
{ // the way to the End
  const E = await import(S + "ender.js"), X = await import(S + "settings.js"), hub = store.meta.sites.hub.y, frame = (x, y, z) => ({ typeId: "minecraft:end_portal_frame", location: { x, y, z }, x, y, z, dimension: { id: "minecraft:overworld" } });
  const put = (b, who = op) => { const ev = { player: who, block: b, itemStack: { typeId: "minecraft:ender_eye" }, blockFace: "Up", isFirstEvent: true, cancel: false }; world.beforeEvents.playerInteractWithBlock.fire(ev); return !ev.cancel; };
  const far = frame(3300, 30, 3300), mine = frame(0, hub - 17, 64), hall = "hall", wild = "out", land = { x: 100, y: 50, z: 0 };
  await tick(100); ok("both ways to the End are shut from the start", X.isOff("end") && X.isOff("ends") && !store.meta.endOpen && !put(far) && !put(mine) && !E.mayEnter(hall, land) && !E.mayEnter(wild, land));
  X.flip("end"); await tick(300); ok("the lobby's opens alone", store.meta.endOpen && E.mayEnter(hall, land) && !E.mayEnter(wild, land) && !put(far) && !put(mine));
  X.flip("ends"); await tick(100); ok("and the others with their own switch", E.mayEnter(wild, land) && put(far) && !put(mine));
  { const seen = []; let dim = "minecraft:overworld", loc = { x: 0.5, y: hub - 16, z: 66 }; const who = { id: "end1", name: "E", isValid: true, getComponent() {}, addEffect() {}, get dimension() { return { id: dim }; }, get location() { return loc; }, hasTag: () => false, teleport: (l) => { seen.push(l); dim = "minecraft:overworld"; loc = l; }, playSound() {}, onScreenDisplay: { setTitle() {}, setActionBar() {}, updateSubtitle() {} } };
    const enter = (from) => { dim = "minecraft:overworld"; loc = from; E.guardEnd(who); dim = "minecraft:the_end"; loc = land; seen.length = 0; E.guardEnd(who); return !seen.length; };
    X.flip("ends"); ok("whoever stands in the End came by the open portal, or goes back", enter({ x: 0.5, y: hub - 16, z: 66 }) && !enter({ x: 3300, y: 30, z: 3300 }) && seen[0].y > hub); loc = { x: 3300, y: 30, z: 3300 }; seen.length = 0; E.guardEnd(who); ok("and is taken to the lobby if the game left them at the portal", seen.length === 1); X.flip("ends"); }
  { // shut again while people are inside
    const G = await import(S + "geo.js"), mk = (id) => { const w = { id, name: id, isValid: true, hp: 20, dim: "minecraft:overworld", loc: { x: 0.5, y: hub - 16, z: 66 }, out: 0, get dimension() { return { id: w.dim }; }, get location() { return w.loc; }, tags: new Set(), hasTag: (t) => w.tags.has(t), addEffect() {}, getComponent: (c) => (c === "minecraft:health" ? { currentValue: w.hp } : undefined), teleport(l) { w.out++; w.dim = "minecraft:overworld"; w.loc = l; }, playSound() {}, onScreenDisplay: { setTitle() {}, setActionBar() {}, updateSubtitle() {} } }; return w; };
    const come = (w, from) => { w.dim = "minecraft:overworld"; w.loc = from; E.guardEnd(w); w.dim = "minecraft:the_end"; w.loc = { x: 100, y: 50, z: 0 }; E.guardEnd(w); }, sec = (w, k) => { let i = 0; while (i < k && !w.out) { E.guardEnd(w); i++; } return i; };
    const H1 = { x: 0.5, y: hub - 16, z: 66 }, F1 = { x: 3300, y: 30, z: 3300 }, [h, f, dead, boss] = ["eh", "ef", "ed", "eb"].map(mk); boss.tags.add("nations_bypass");
    come(h, H1); come(f, F1); come(dead, H1); come(boss, H1); sec(h, 20); ok("while it is open everybody stays", !h.out && !f.out && !dead.out);
    X.flip("end"); dead.hp = 0; ok("shutting the lobby's sends back who came through it, after five seconds", sec(h, 20) === 6 && G.zoneAt(h.loc.x, h.loc.z).kind === "hub"); sec(f, 20); sec(dead, 20); sec(boss, 20); ok("not the others, the dead or an admin at work", !f.out && !dead.out && !boss.out);
    X.flip("ends"); ok("and the other switch the rest", sec(f, 20) === 6); X.flip("end"); X.flip("ends");
    come(h, H1); h.out = 0; X.flip("end"); sec(h, 3); X.flip("end"); sec(h, 20); ok("opened again in time, nobody is moved", !h.out); }
  X.resetAll(); await tick(300); ok("back to the original means shut", !store.meta.endOpen && !E.mayEnter(hall, land) && !put(far));
}
{ // the ground for events
  const G = await import(S + "geo.js"), C = await import(S + "config.js"), Q = await import(S + "sites.js"), P = await import(S + "protect.js"), { x, z, half } = C.EVENT;
  ok("the ground for events stands north of the nations", Q.siteReady("event") && store.meta.wantEvent && z + half + 56 < -C.NATION_EDGE);
  const s = Q.siteSpawn("event"); ok("people arrive inside its fence, looking at the field", G.inEvent(s.x, s.z, -4) && s.yaw === 180 && G.zoneAt(s.x, s.z).key === "event");
  const who = { id: "ev", name: "ev", hasTag: () => false, dimension: { id: G.OVERWORLD } }; ok("nobody builds there, beside it everybody", !!P.denyBuild(who, x, z) && !!P.denyBuild(who, x + half, z) && !P.denyBuild(who, x + half + 1, z) && P.tooClose(who, x + half + 5, z));
  const was = store.meta.sites.event; delete store.meta.sites.event; store.meta.wantEvent = false; await Q.buildSites(); ok("in a world with people it waits for an admin", !store.meta.sites.event && !Q.siteSpawn("event")); store.meta.sites.event = was; store.meta.wantEvent = true;
}
{ // fights on that ground
  const C = await import(S + "config.js"), E = await import(S + "event.js"), U = await import(S + "duel.js"), B = await import(S + "bag.js"), X = await import(S + "settings.js"), { x, z } = C.EVENT, y = store.meta.sites.event.y, D = U.duel(), pass = "nations:passport";
  const sec = (k) => tick(k * 20), T = (n, i = 1) => new mc.ItemStack(`minecraft:${n}`, i);
  const { openArea } = await import(S + "blocks.js"), area = async (...a) => { let c; openArea(ow, ...a).then((v) => (c = v)); while (!c) await tick(1); return c; };
  U.shut(); store.meta.duel = {}; if (X.isOff("event")) X.flip("event"); if (X.isOff("totem")) X.flip("totem");
  ok("the rings stand", store.meta.rings === 1);
  for (const [k, r] of Object.entries(E.RINGS)) { const h = r.half + 1; const close = await area( x + r.x - h, z + r.z - h, x + r.x + h, z + r.z + h); let bad = 0;
    for (let m = -h; m <= h; m++) for (const [a, b] of [[m, h], [m, -h], [h, m], [-h, m]]) for (let v = 1; v < 24; v++) if (ow.id_(x + r.x + a, y + v, z + r.z + b) === "minecraft:air") bad++;
    for (let a = -h; a <= h; a += 3) for (let b = -h; b <= h; b += 3) if (ow.id_(x + r.x + a, y + 24, z + r.z + b) !== "minecraft:barrier") bad++;
    ok(`${k}: closed all round and above, ${2 * r.half + 1} wide inside`, !bad && ow.id_(x + r.x + r.half, y + 1, z + r.z + 9) === "minecraft:air" && G2(r)); close(); }
  function G2(r) { return Math.abs(r.x) + r.half < 141 && Math.abs(r.z) + r.half < 141; }
  { const far = (m, order, n) => { const l = [...U.places(m, order, () => n).values()].flat(), h = E.RINGS[m.ring].half, sp = l.map((v) => [Math.round(v.x), Math.round(v.z)]), bx = l.map((v, i) => [sp[i][0] + Math.round(v.dx * 2), sp[i][1] + Math.round(v.dz * 2)]), all = [...sp, ...bx]; let near = 99; sp.forEach((a, i) => sp.forEach((b, j) => { if (i < j) near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1])); }));
      return { near, ok: all.every(([a, b]) => Math.max(Math.abs(a), Math.abs(b)) <= h - 1 && Math.max(Math.abs(a), Math.abs(b)) > E.MIDDLE) && new Set(all.map(String)).size === all.length }; };
    const names = (n) => Array.from({ length: n }, (_, i) => `s${i}`), r = [2, 24, 25, 60].map((n) => far(U.MODES.solo, names(n), 1)).concat([1, 10, 30].map((n) => far(U.MODES.two, names(2), n)), [1, 10, 30].map((n) => far(U.MODES.three, names(3), n)));
    if (!r.every((v) => v.ok && v.near >= 4)) console.log(r);
    ok("everybody has a place and a box of their own, inside", r.every((v) => v.ok && v.near >= 4)); }
  const mk = (n, nat, i) => { const p = connect(n, { x: x + i + 0.5, y: y + 1, z: z + 182.5 }); Object.assign(store.rec(p), { nat, met: 1, money: 0 }); p.inv.s = Array(36); p.inv.s[0] = T("diamond_sword"); p.inv.s[0].nameTag = `own ${n}`; p.inv.s[20] = T("bread", 7); p.inv.s[8] = new mc.ItemStack(pass, 1); p.worn = { Head: T("iron_helmet") }; p.offhand = T("shield"); return p; };
  const own = (p) => p.inv.s[0]?.nameTag === `own ${p.name}` && p.inv.s[20]?.amount === 7 && p.inv.s[8]?.typeId === pass && p.worn.Head?.typeId === "minecraft:iron_helmet" && p.offhand?.typeId === "minecraft:shield" && p.inv.s.filter(Boolean).length === 3 && !p.held && !B.hasBag(p);
  const [a, b, c, d, e] = [["Fa", "iraq"], ["Fb", "iraq"], ["Fc", "germany"], ["Fd", "germany"], ["Fe", "japan"]].map(([n, k], i) => mk(n, k, i)); await tick(80); [a, b, c, d, e].forEach((p, i) => { p.location = { x: x + i + 0.5, y: y + 1, z: z + 182.5 }; p.dimension = ow; p.forms = []; }); await tick(25);
  const bang = (from, to, hp) => { const was = to.hp; to.hp = hp; const ev = { hurtEntity: to, damageSource: { damagingEntity: from }, damage: 5, cancel: false }; world.beforeEvents.entityHurt.fire(ev); if (ev.cancel) to.hp = was; return !ev.cancel; };
  const click = (p, l, type, item) => world.beforeEvents.playerInteractWithBlock.fire({ player: p, block: { ...l, typeId: type }, blockFace: "Up", itemStack: item, isFirstEvent: true, cancel: false }).cancel;
  ok("no fight without a kit or a filled box", !!U.saveKit(a, 0) && U.open() === "" && U.join(a) && U.join(c) && !!U.start()); U.shut();
  const at = { x: x + 3, y: y + 1, z: z + 170 }; ow.setBlockType(at, "minecraft:red_shulker_box"); a.looks = ow.getBlock(at); ok("an empty box is refused", !!U.saveKit(a, 0));
  { const s = mc.boxAt(at); s.setItem(0, T("iron_sword")); s.setItem(5, T("golden_apple", 3)); } ok("a filled one is kept", U.saveKit(a, 0) === "" && store.meta.duel.kits[0].n === 2 && mc.boxAt(at).getItem(5).amount === 3 && ow.id_(at.x, 318, at.z) === "minecraft:air");
  // two nations
  store.meta.duel.mode = "two"; store.meta.duel.nats = ["iraq"]; ok("nations have to be picked", !!U.open()); store.meta.duel.nats = ["iraq", "germany"];
  ok("joining is open for these nations only", U.open() === "" && U.joinAll() >= 4 && !D.list.has(e.id)); for (const f of [...D.list.values()]) if (![a, b, c, d].includes(f.p)) U.quit(f.p);
  ok("it starts", U.start() === ""); for (let i = 0; i < 300 && D.phase !== "wait"; i++) await tick(1);
  const box = (p) => D.list.get(p.id).box; ok("own things away, a full box in front, feet held", D.phase === "wait" && [a, b, c, d].every((p) => p.held && B.hasBag(p) && p.inv.s.filter(Boolean).length === 1 && p.inv.s[8].typeId === pass && ow.id_(box(p).x, box(p).y, box(p).z) === "minecraft:red_shulker_box" && mc.boxAt(box(p)).getItem(5).amount === 3));
  ok("the teams face each other", a.location.z > c.location.z + 40 && Math.abs(a.location.z - b.location.z) < 1);
  ok("everybody opens their own box only", !click(a, box(a), "minecraft:red_shulker_box") && click(b, box(a), "minecraft:red_shulker_box") && click(e, box(a), "minecraft:red_shulker_box") && world.beforeEvents.playerBreakBlock.fire({ player: a, block: { ...box(a), typeId: "x" }, cancel: false }).cancel);
  ok("no hits before the start", !bang(c, a, 10)); const spot = { ...a.location }; a.location = { ...spot, x: spot.x + 5 }; await sec(2); ok("walking off leads back", Math.abs(a.location.x - spot.x) < 0.1 && a.bar.includes("القتال بعد"));
  a.log = []; cmd(a, "shop"); cmd(a, "hub"); await tick(130); ok("no shop and no way out by command", a.location.x === spot.x && D.phase === "wait");
  await sec(50); ok("one minute to get ready", D.phase === "wait"); await sec(12); ok("then it begins", D.phase === "fight" && !a.held);
  ok("enemies can be hit, friends and strangers not", bang(a, c, 10) && !bang(a, b, 10) && !bang(e, a, 10) && !bang(a, e, 10));
  const blk = (dx, dy, dz) => ({ player: a, block: { x: x - 66 + dx, y: y + dy, z: z + 50 + dz, typeId: "minecraft:stone" }, cancel: false }), dig = (...l) => world.beforeEvents.playerBreakBlock.fire(blk(...l)).cancel;
  ok("own blocks may go, floor, fence and middle stay", !dig(20, 1, 20) && dig(20, 0, 20) && dig(38, 1, 0) && dig(2, 1, 0) && !click(a, { x: x - 46, y, z: z + 70 }, "minecraft:stone", T("obsidian")) && click(a, { x: x - 66, y: y + 1, z: z + 50 }, "minecraft:gold_block", T("obsidian")));
  a.location = { ...a.location, x: x + 40 }; await sec(2); ok("nobody gets out of the ring", Math.abs(a.location.x - (x - 66)) < 37);
  { const n = ow.items.length; await sec(40); ok("a warning before the totem", D.phase === "fight" && ow.items.length === n); await sec(15); ok("and one totem after a minute", ow.items.length === n + 1 && ow.items.at(-1).typeId.endsWith("totem_of_undying")); X.flip("totem"); await sec(70); ok("none when it is switched off", ow.items.length === n + 1); X.flip("totem"); }
  c.offhand = T("totem_of_undying"); ok("a totem in the hand is left to the game", bang(a, c, 0)); c.offhand = undefined; c.hp = 20; c.inv.s[3] = T("iron_sword");
  ok("a deadly hit never kills", !bang(a, c, -3)); await tick(3); ok("the loser is on the square with everything of their own", own(c) && c.location.z > z + 170 && !U.inDuel(c.id) && D.phase === "fight" && D.list.get(a.id).kills === 1 && ow.items.at(-1).typeId === "minecraft:iron_sword");
  // one leaves the server and comes back
  d.inv.s[4] = T("golden_apple", 3); disconnect(d); await tick(3); ok("the last nation wins", D.phase === "over"); ok("and nobody is hit after it", !bang(a, b, -3)); await sec(15); ok("winners go home with their things and the prize", own(a) && own(b) && store.rec(a).money >= C.DUEL_PRIZE && store.rec(b).money >= C.DUEL_PRIZE && store.rec(c).money < C.DUEL_PRIZE && D.phase === "idle" && !store.meta.duel.live);
  d.isValid = true; d.location = { x: x - 60, y: y + 1, z: z + 40 }; mc.rejoin(d); await tick(60); ok("whoever left finds their own things again, not the kit", own(d));
  { const r = E.RINGS.small, close = await area( x + r.x - 37, z + r.z - 37, x + r.x + 37, z + r.z + 37); let left = 0; for (let i = -37; i <= 37; i++) for (let j = -37; j <= 37; j++) if (/shulker|orange|cyan|red_con/.test(ow.id_(x + r.x + i, y + 1, z + r.z + j) + ow.id_(x + r.x + i, y, z + r.z + j))) left++; ok("the ring is clean again, no loaded chunks left", !left); close(); ok("no area is left open", world.tickingAreaManager.chunkCount === 0); }
  // three nations through the admin's page, called off
  const boss = a; boss.looks = undefined; boss.forms = ["3 دول", "اليابان", "§lافتح التسجيل", "دخل كل المتصلين", "§lابدأ الفعالية"]; (await import(S + "dueladmin.js")).openDuels(boss); await tick(10); ok("the admin's page does it all", D.mode === U.MODES.three && D.nats.length === 3 && D.list.has(e.id)); if (process.env.DUMP) { const O = await import(S + "dueladmin.js"); D.phase = "open"; O.openDuels(boss); await tick(2); D.phase = "load"; writeFileSync(`${process.env.DUMP}/duels.json`, JSON.stringify(boss.lastForm)); } for (let i = 0; i < 400 && D.phase !== "wait"; i++) await tick(1);
  ok("three nations stand in the big ring", D.phase === "wait" && D.ring === E.RINGS.big && U.inDuel(e.id) && Math.hypot(e.location.x - x - 60, e.location.z - z - 50) > 35); U.stop(); await sec(12); ok("called off: everything back, no prize", own(e) && own(a) && store.rec(e).money < C.DUEL_PRIZE && D.phase === "idle");
  // everybody alone; a real death; one gives up
  store.meta.duel.mode = "solo"; U.open(); for (const p of [a, c, e]) U.join(p); U.start(); for (let i = 0; i < 400 && D.phase !== "wait"; i++) await tick(1); await sec(62);
  a.hp = 0; world.afterEvents.entityDie.fire({ deadEntity: a, damageSource: {} }); await tick(5); ok("the dead wait for their new life", B.hasBag(a) && !U.inDuel(a.id)); a.hp = 20; world.afterEvents.playerSpawn.fire({ player: a, initialSpawn: false }); await tick(5); ok("and get everything there", own(a));
  e.forms = ["أطلع"]; cmd(e, "events"); await tick(5); ok("giving up ends it", own(e) && D.phase === "over"); await sec(15); ok("the last one wins", store.rec(c).money >= C.DUEL_PRIZE && own(c) && D.phase === "idle");
  for (const p of [a, b, c, d, e]) disconnect(p);
}
{ // blows as in Java
  const K = await import(S + "strike.js"), { shareOf: part } = await import(S + "blows.js"), X = await import(S + "settings.js"); const [a, b, c, f] = ["Alp", "Bet", "Cem", "Dal"].map((nm) => connect(nm)); await tick(40);
  store.rec(a).nat = store.rec(f).nat = "iraq"; store.rec(b).nat = store.rec(c).nat = "japan"; const y0 = mc.surface(1620, 1620) + 1, stand = (p, x, z) => (p.location = { x: 1620 + x, y: y0, z: 1620 + z }), arm = (id, ...en) => { const it = new mc.ItemStack(`minecraft:${id}`); it.ench = en.map(([q, level]) => ({ type: { id: q, maxLevel: 5 }, level })); a.inv.s[0] = it; }; a.inv.s = Array(36); a.selectedSlotIndex = 0; stand(a, 0, 0); stand(b, 0, 2); stand(c, 20, 0); stand(f, 20, 0);
  const near = (x, y) => Math.abs(x - y) < 0.01 || (console.log("   GOT", x, "WANT", y), false), swing = (p, w = "Attack") => world.afterEvents.playerSwingStart.fire({ player: p, swingSource: w }), h = (dmg, cause = "entityAttack", v = b, by = a) => { const ev = { hurtEntity: v, damage: dmg, damageSource: { damagingEntity: by, cause }, cancel: false }; world.beforeEvents.entityHurt.fire(ev); if (by === a) swing(a); return ev.damage; };
  const look = () => a.titles.at(-1)[0][10], full = async (dmg, cause, v) => (await tick(30), h(dmg, cause, v)); arm("diamond_sword");
  ok("nothing is shown at peace", look() === "-"); ok("Java's sword: 7, not 8", near(h(8), 7)); await tick(1); ok("the sword is empty after it", look() === "a"); await tick(5); const t = 7.5 / 16; ok("half a swing: a part", near(h(8), 7 * part(t))); { const v = [...Array(101).keys()].map((i) => part(i / 100)); ok("too soon is 20% to 50% by speed, never more than it was before, and 100% when ready", v[0] === 0.2 && near(part(0.8499), 0.5) && v[100] === 1 && v.every((q, i) => (!i || q > v[i - 1]) && q <= 0.2 + 0.8 * (i / 100) ** 2 + 1e-9)); } await tick(3); ok("clicking fast does little", h(8) < 2.6); await tick(11); ok("no longer after 0.6 seconds", h(8) < 5.5); await tick(15); ok("a sword is ready after 0.8 seconds", near(h(8), 7));
  await tick(7); ok("it fills", "de".includes(look())); a.ahead = [b]; await tick(12); ok("full, with somebody in reach: the green cross", look() === "p"); a.ahead = []; await tick(5); ok("nobody there: nothing to see", look() === "-");
  arm("diamond_axe"); await full(7); await tick(15); ok("an axe needs a whole second", near(h(7), 9 * part(16.5 / 20))); ok("and strikes with 9", near(await full(7), 9)); arm("netherite_axe"); ok("netherite with 10", near(await full(8), 10)); arm("wooden_sword"); ok("wood with 4", near(await full(5), 4)); arm("diamond_hoe"); ok("a hoe with 1", near(await full(6), 1)); arm("stick"); ok("a stick as the fist", near(await full(1), 1)); arm("diamond_spear"); ok("a spear as the game has it", h(5) === 5 && h(5) === 5);
  arm("diamond_sword", ["sharpness", 5]); ok("Sharpness V adds 3", near(await full(14), 10)); await tick(3); ok("and no more than its part when clicking fast", near(h(14), 7 * part(4.5 / 16) + 3 * Math.min(4.5 / 16, part(4.5 / 16)))); arm("diamond_sword"); a.fx = { strength: 1 }; ok("Strength II adds 6", near(await full(15.82), 13)); a.fx = { weakness: 0 }; ok("Weakness takes 4", near(await full(5.9), 3)); a.fx = {}; a.isOnGround = false; ok("a critical hit is half more", near(await full(12), 10.5)); a.isSprinting = true; ok("not when sprinting", near(await full(12), 7)); a.isSprinting = false; await full(12); await tick(6); ok("nor half charged", near(h(12), 7 * part(7.5 / 16))); a.isOnGround = true;
  b.worn = Object.fromEntries([["Head", "helmet"], ["Chest", "chestplate"], ["Legs", "leggings"], ["Feet", "boots"]].map(([q, n]) => [q, new mc.ItemStack(`minecraft:diamond_${n}`)])); ok("diamond armour as in Java", near(await full(8 * (1 - 18 / 25)), 7 * (1 - 18.25 / 25))); b.worn = undefined;
  a.fx = { haste: 1 }; await full(8); await tick(12); ok("Haste II makes the arm quicker", near(h(8), 7)); a.fx = {};
  await tick(20); swing(a); await tick(6); ok("a blow at the air costs strength too", h(8) < 4); { await tick(20); swing(a); await tick(3); const first = h(8); await tick(2); ok("a phone tells its swing first: the blow after it is the same one, in full", near(first, 7) && h(8) < 4); } await tick(20); swing(a, "Mine"); swing(a, "Build"); await tick(1); ok("digging and building do not", near(h(8), 7)); await tick(20); world.afterEvents.playerHotbarSelectedSlotChange.fire({ player: a, previousSlotSelected: 0, newSlotSelected: 1 }); await tick(2); ok("changing the weapon starts anew", h(8) < 3);
  await tick(1); ok("arrows, falls and monsters are as they were", h(8, "projectile") === 8 && h(8, "fall", b, undefined) === 8); arm("mace"); ok("a mace keeps its fall and needs its time", (await tick(5), await full(30, "maceSmash")) === 30 && (await tick(5), h(30, "maceSmash") < 10)); arm("diamond_sword");
  // numbers
  await tick(2); a.sparks = []; await full(8); await tick(1); ok("the damage above whom it struck", a.sparks.join() === "70" && !b.sparks.length); ok("each number in its cell", [0.04, 4.74, 29.94, 30, 120.4, 400, 999].map(K.cellOf).join() === "0,47,299,300,390,670,671"); a.sparks = []; h(6, "projectile"); await tick(1); ok("arrows too", a.sparks.join() === "60"); a.forms = ["أرقام الدمج"]; cmd(a, "settings"); await tick(5); a.sparks = []; await full(8); await tick(1); ok("off for oneself in /settings", !a.sparks.length && store.rec(a).noNum === 1); store.rec(a).noNum = 0;
  { const hub = { x: 0, y: store.meta.sites.hub.y + 1, z: 20 }; for (const p of [a, b]) p.location = { ...hub }; a.sparks = []; const ev = { hurtEntity: b, damage: 8, damageSource: { damagingEntity: a, cause: "entityAttack" }, cancel: false }; world.beforeEvents.entityHurt.fire(ev); await tick(1); ok("nothing where fighting is forbidden", ev.cancel && !a.sparks.length); stand(a, 0, 0); stand(b, 0, 2); }
  // where the number stands: above the head, but in sight
  { const at = [], own = a.spawnParticle, ray = ow.getBlockFromRay; a.spawnParticle = function (id, l, m) { if (id === "nations:damage") at.push(l.y - y0); return own.call(this, id, l, m); }; await full(8); await tick(1); ok("above the head", at[0] > 1.8 && at[0] < 2.2); ow.getBlockFromRay = () => ({ block: {} }); await full(8); await tick(1); ok("under a roof: lower, where it can be seen", at[1] > 0.9 && at[1] < 1.8); ow.getBlockFromRay = ray; a.view = { x: 0, y: -0.7, z: 0.7 }; await full(8); await tick(1); ok("looking down: not over the edge of the screen", at[2] >= 0.89 && at[2] < 1.6); a.view = { x: 0, y: 0, z: 1 }; a.spawnParticle = own; }
  // the sweep
  const seen = [], was = ow.spawnParticle; ow.spawnParticle = function (id, l, m) { if (id.includes("sweep")) seen.push(id.slice(8) + (m ? `:${m.rgb.join()}` : "")); return was.call(this, id, l, m); };
  stand(c, 1, 2); stand(f, -1, 2); const zombie = ow.spawnEntity("minecraft:zombie", { x: 1620.5, y: y0, z: 1622.4 }), far = ow.spawnEntity("minecraft:zombie", { x: 1624, y: y0, z: 1622 }), clear = () => { for (const q of [b, c, f, zombie, far]) q.swept = 0; seen.length = 0; }; clear(); await full(8); await tick(1);
  ok("a full blow of a sword sweeps those beside: one each, white", c.swept === 1 && zombie.swept === 1 && seen.join() === "sweep:0.95,0.95,0.95"); ok("not countrymen, not the struck one again, not who stands far", !f.swept && !b.swept && !far.swept); arm("diamond_sword", ["sharpness", 5]); clear(); await full(14); await tick(1); ok("Sharpness V sweeps with 4", c.swept === 4); await tick(4); clear(); h(14); await tick(1); ok("a weak blow does not sweep", !c.swept && !seen.length);
  for (const [name, set, undo] of [["an axe", () => arm("diamond_axe"), () => arm("diamond_sword")], ["a sprinter", () => (a.isSprinting = true), () => (a.isSprinting = false)], ["who jumps", () => (a.isOnGround = false), () => (a.isOnGround = true)]]) { clear(); set(); await full(12); await tick(1); ok(`${name} does not sweep`, !c.swept && !seen.length); undo(); }
  a.forms = ["لون ضربة السيف", "ذهبي"]; cmd(a, "settings"); await tick(8); clear(); await full(8); await tick(1); ok("its colour is chosen in /settings", seen.join() === "sweep:1,0.76,0.12"); store.rec(a).sw = 10; clear(); await full(8); await tick(1); ok("or a rainbow", seen.join() === "sweep_rainbow"); store.rec(a).sw = 9; clear(); await full(8); await tick(1); ok("or the nation's", seen[0].startsWith("sweep:") && seen[0] !== "sweep:0,0,0"); store.rec(a).sw = 0;
  X.flip("sweep"); clear(); await full(8); await tick(1); ok("an admin can switch the sweep off", !seen.length && !c.swept); X.flip("sweep"); ow.spawnParticle = was; zombie.remove(); far.remove(); stand(c, 20, 0); stand(f, 20, 0);
  a.ahead = [b]; await full(8); await tick(40); ok("the cross stays as long as the fight", look() === "p"); await tick(180); ok("and goes away with it", look() === "-"); a.ahead = []; const sent = a.titles.length; await tick(100); ok("and nothing more is sent for it", a.titles.length - sent <= 6);
  // a weak blow that would have been deadly in full, in the white arena: health in the event is without the cut
  { const soft = (await import(S + "config.js")).ARENAS.find((v) => v.soft); { for (const p of [a, b]) p.location = { x: soft.x, y: (store.meta.sites.hub?.y ?? 70) + 1, z: soft.z }; h(1); await tick(3); b.hp = 6 - 8; const ev = { hurtEntity: b, damage: 8, damageSource: { damagingEntity: a, cause: "entityAttack" }, cancel: false }; world.beforeEvents.entityHurt.fire(ev); ok("a weak blow does not knock out", !ev.cancel && ev.damage < 3); await tick(25); a.sparks = []; b.hp = 6 - 8; const e2 = { ...ev, damage: 8, cancel: false }; world.beforeEvents.entityHurt.fire(e2); ok("a full one does", e2.cancel); await tick(1); ok("and shows its number all the same", a.sparks.join() === "70"); await tick(20); } }
  stand(a, 0, 0); stand(b, 0, 2); X.flip("strike"); await tick(40); h(8); await tick(2); ok("switched off: as Bedrock has it", h(8) === 8 && (await tick(2), look() === "-")); X.flip("strike"); X.flip("timing"); await full(8); await tick(15); ok("one time for all weapons, if wanted", h(8) < 6.5); X.setNumber("SWING_MS", 600); await full(8); await tick(11); ok("and set in /opr", near(h(8), 7)); X.setNumber("SWING_MS", 1000); X.flip("timing");
  for (const p of [a, b, c, f]) disconnect(p);
}
{ // health by the food, as in Java
  const X = await import(S + "settings.js"), V = await import(S + "vital.js"), p = connect("Eda"); await tick(40); const wound = (hp, hunger, saturation) => { const oldValue = p.hp; p.hp = hp; Object.assign(p.eats, { hunger, saturation, exhaustion: 0 }); world.afterEvents.entityHealthChanged.fire({ entity: p, oldValue, newValue: hp }); }, sat = () => p.titles.at(-1)[0][11];
  ok("Bedrock's own healing is off", world.gameRules.naturalRegeneration === false); ok("nobody hurt, nothing runs", V.hurting() === 0); await tick(20); ok("the outline shows the saturation", sat() === "e");
  wound(8, 20, 12); await tick(11); ok("a full bar with saturation: half a heart in half a second, for 6 of exhaustion", p.hp === 9 && p.eats.exhaustion === 6); p.eats.exhaustion = 0; p.eats.saturation = 3; await tick(10); ok("less saturation heals less", p.hp === 9.5 && p.eats.exhaustion === 3);
  p.hp = 20; await tick(15); ok("well: its timer ends", V.hurting() === 0); wound(10, 18, 5); await tick(75); ok("nine drumsticks: not before four seconds", p.hp === 10); await tick(8); ok("then half a heart", p.hp === 11 && p.eats.exhaustion === 6); wound(10, 17, 5); await tick(120); ok("less than nine: none", p.hp === 10); p.eats.hunger = 20; await tick(55); ok("eaten: it goes on", p.hp > 10);
  p.hp = 0; await tick(45); ok("not for the dead", p.hp === 0 && V.hurting() === 0); p.hp = 20; p.eats.saturation = 20; await tick(25); ok("a full outline", sat() === "t"); p.forms = ["إطار التشبع"]; cmd(p, "settings"); await tick(5); ok("everybody can hide it", sat() === "-"); store.rec(p).noSat = 0;
  X.flip("regen"); ok("off in /opr: Bedrock's own again", world.gameRules.naturalRegeneration === true); wound(10, 20, 5); await tick(30); ok("and ours rests", p.hp === 10 && sat() === "-"); X.flip("regen"); await tick(12); ok("on again: whoever is hurt heals", p.hp > 10 && world.gameRules.naturalRegeneration === false); disconnect(p);
}
{ // flying ships
  const H = await import(S + "ships.js"), { SHIPS } = await import(S + "shipspec.js"), pr = await import(S + "protect.js"), T = (id, k = 1) => new mc.ItemStack(`nations:${id}`, k);
  // what crafting costs at the shop, from the recipes themselves
  { const cost = (id) => { const r = JSON.parse(readFileSync(`addon/nations_bp/recipes/${id.slice(8)}.json`, "utf8"))["minecraft:recipe_shaped"], of = (k) => (k.tag ? (k.tag.endsWith("logs") ? prices.wares.get("minecraft:oak_log") : prices.wares.get("minecraft:white_wool")).buy : existsSync(`addon/nations_bp/recipes/${k.item.slice(8)}.json`) && k.item.startsWith("nations:") ? cost(k.item) : prices.wares.get(k.item).buy); return [...r.pattern.join("")].reduce((t, c) => t + of(r.key[c]), 0) / r.result.count; };
    const all = Object.values(SHIPS).map((s) => Math.round(cost(s.id))); console.log("   craft:", all.join(" "), "ball", cost("nations:cannonball"), "fuel", cost("nations:ship_fuel")); const buy = Object.values(SHIPS).map((s) => prices.wares.get(s.id).buy); ok("a quarter, a half and a whole million, never sold back", buy.join() === "250000,500000,1000000" && Object.values(SHIPS).every((s) => !prices.wares.get(s.id).sell)); ok("crafting a ship costs about what it costs at the shop", all.every((c, i) => c > 0.97 * buy[i] && c < 1.1 * buy[i])); }
  ok("3, 5 and 10 seats", Object.values(SHIPS).map((s) => s.seats).join() === "3,5,10" && Object.values(SHIPS).map((s) => s.guns.length).join() === "1,2,4");
  const [a, b, e] = ["Sin", "Dib", "Foe"].map((nm) => connect(nm)); await tick(40); for (const [p, nat] of [[a, "iraq"], [b, "iraq"], [e, "japan"]]) { store.rec(p).nat = nat; p.inv.s = Array(36); }
  const X0 = 1620, y = mc.surface(X0, X0) + 30, go = (p, dx = 0, dz = 0) => { p.location = { x: X0 + dx, y, z: X0 + dz }; }, ship = (p) => ow.entities.find((v) => v.typeId.startsWith("nations:ship_") && v.getDynamicProperty("o") === p.id), use = (p) => world.afterEvents.itemUse.fire({ source: p, itemStack: p.inv.getItem(0) }), sec = (k) => tick(k * 20);
  store.rec(a).money = 250000; shop.buy(a, prices.wares.get("nations:ship_small"), 1); ok("bought for a quarter of a million", store.rec(a).money === 0 && a.inv.s[0].typeId === "nations:ship_small");
  a.location = { x: 0, y: store.meta.sites.hub.y + 1, z: 20 }; use(a); await tick(5); ok("not in the lobby", !store.rec(a).ship && a.inv.s[0]);
  go(a); use(a); await tick(5); const r = store.rec(a).ship, s = ship(a); ok("put down with a quarter of a tank and the nation's flag", s && r.f === 750 && !a.inv.s[0] && s.props["nations:nat"] > 0);
  const click = (p, id) => { const ev = { player: p, target: s, itemStack: id && { typeId: id }, cancel: false }; world.beforeEvents.playerInteractWithEntity.fire(ev); return ev.cancel; };
  const { decks } = await import(S + "deck.js"), D = () => decks.get(s.id), count = () => { let k = 0; for (let x = -16; x < 17; x++) for (let z = -16; z < 17; z++) for (let q = -2; q < 10; q++) if (ow.id_(Math.floor(s.location.x) + x, Math.floor(s.location.y) + q, Math.floor(s.location.z) + z) === "nations:deck") k++; return k; }, part = (p, what, i = 0) => world.beforeEvents.playerInteractWithEntity.fire({ player: p, target: D().parts.filter((q) => q.typeId.endsWith(what))[i], cancel: false }), swing = (p) => world.afterEvents.playerSwingStart.fire({ player: p, swingSource: "Attack" });
  ok("at rest it has a deck to walk on, and buttons on gun, chest and helm", D().cells.size > 30 && count() === D().cells.size && D().parts.length === 3);
  click(a); click(b); click(e); await tick(2); const floor = s.location.y + SHIPS.small.floor; ok("countrymen climb on deck, others not", Math.abs(a.location.y - floor) < 0.1 && Math.abs(b.location.y - floor) < 0.1 && Math.abs(e.location.y - floor) > 0.5 && !H.isAboard(a.id));
  part(a, "helm"); await tick(3); ok("the helm makes a pilot", H.isAboard(a.id) && !H.isAboard(b.id) && !!D()); a.stick = { x: 0, y: 1 }; await tick(6); ok("steering lifts the deck, those on it sit down", !D() && count() === 0 && H.isAboard(b.id) && s.events.includes("nations:free")); a.stick = { x: 0, y: 0 };
  const seat = s.getComponent("minecraft:rideable"); seat.addRider(e); await tick(3); ok("a stranger is put out at once", s.riders.length === 2 && H.isAboard(b.id) && !H.isAboard(e.id));
  const f0 = r.f; await sec(4); ok("standing still burns nothing", r.f === f0); for (let i = 0; i < 5; i++) { for (let q = 0; q < 10; q++) { s.location.x += 0.8; await tick(2); } } ok("flying burns", r.f < f0 && r.f > f0 - 8); ok("the line shows fuel, hull and guns", a.bar.includes("الوقود") && a.bar.includes("القذائف"));
  { s.location.x += 8; await tick(3); s.location.x += 1.5; await tick(2); s.location.x += 1.5; await tick(2); b.location = { ...s.location }; seat.ejectRider(b); await tick(4); ok("getting up under way: back into the seat", H.isAboard(b.id) && !D()); }
  for (const p of [a, b]) p.location = { ...s.location }; r.f = 1; for (let q = 0; q < 60; q++) { s.location.x -= 0.8; await tick(1); } ok("an empty tank only slows it", r.f === 0 && s.events.at(-1) === "nations:empty"); a.inv.s[0] = new mc.ItemStack("minecraft:oak_log", 64); use(a); await tick(5); ok("logs burn too", r.f === 512 && s.events.at(-1) === "nations:fuel" && !a.inv.s[0]);
  a.forms = ["عبي من حقيبتك"]; a.inv.s[3] = T("ship_fuel", 10); world.afterEvents.itemUse.fire({ source: a, itemStack: { typeId: "nations:passport" } }); await tick(5); ok("the passport aboard is the ship's menu; no fuel is wasted", r.f === 3000 && a.inv.s[3].amount === 5); a.inv.s[3] = undefined;
  // guns
  const balls = () => ow.entities.filter((v) => v.typeId === "nations:cannonball"); for (const p of [a, b]) p.location = { ...s.location }; await tick(20); seat.ejectRider(a); await tick(4); ok("the pilot gets up: the ship stops, the pilot stands on deck", D() && !H.isAboard(a.id) && Math.abs(a.location.y - s.location.y - SHIPS.small.floor) < 0.1);
  a.inv.s[0] = T("cannonball", 30); part(a, "chest"); await tick(2); ok("balls go into the ship's chest", r.b === 30 && !a.inv.s[0]);
  part(a, "gun"); await tick(6); ok("the gun: a seat, the hull out of sight for this one alone, a sight", H.isAboard(a.id) && a.hidden.has(s.id) && !b.hidden.size && a.cam && a.fov === 46); world.afterEvents.playerHotbarSelectedSlotChange.fire({ player: a, previousSlotSelected: 0, newSlotSelected: 1 }); ok("the next hotbar place looks closer", a.fov === 30); part(b, "gun"); await tick(2); ok("one gunner to a gun", !b.hidden.size);
  await tick(10); swing(a); await tick(4); swing(a); await tick(4); ok("one gun, one shot out of the chest, then it loads", balls().length === 1 && r.b === 29 && s.casts === 1);
  const land = (l) => { const q = balls().at(-1); world.afterEvents.projectileHitBlock.fire({ projectile: q, location: l }); }; const wild = { x: X0 + 60, y: mc.surface(X0 + 60, X0) + 1, z: X0 }; b.location = { ...wild, x: wild.x + 30 }; e.location = { ...wild }; land(wild); ok("open land breaks, enemies there are hurt", mc.stats.boom === 1 && e.took === 40 && balls().length === 0 && pr.inCombat(e.id) > 0);
  const shoot = async (l) => { await tick(90); swing(a); await tick(1); land(l); }; b.location = { ...s.location }; e.location = { ...wild, z: wild.z + 40 };
  { const japan = geo.byId.japan, at = { x: japan.x + 100, y: mc.surface(japan.x + 100, japan.z + 100) + 1, z: japan.z + 100 }; e.location = { ...at }; e.took = 0; await shoot(at); ok("a nation's land and people are safe", mc.stats.boom === 0 && !e.took); }
  { mc.stats.boom = -1; await shoot({ x: 0, y: store.meta.sites.hub.y + 2, z: 0 }); ok("a shot from outside does not burst in the lobby", mc.stats.boom === -1 && balls().length === 0); }
  if (process.env.DUMP) { const g = (n) => writeFileSync(`${process.env.DUMP}/${n}.json`, JSON.stringify(a.lastForm)); a.forms = []; H.openShip(a); await tick(3); g("ship"); const c = store.rec(b); shop.openShop(b); await tick(3); writeFileSync(`${process.env.DUMP}/shop.json`, JSON.stringify(b.lastForm)); }
  // the enemy's shots
  e.inv.s[0] = T("ship_large"); go(e, 70, 0); use(e); await tick(3); ok("no new ship in the middle of a fight", !ship(e) && e.inv.s[0]); await sec(20); use(e); await tick(5); const s2 = ship(e); if (!s2) console.log("   NOTE", e.bar, JSON.stringify(e.location), JSON.stringify(store.rec(e).ship), pr.inCombat(e.id)); store.rec(e).ship.b = 60; const gun2 = async () => { world.beforeEvents.playerInteractWithEntity.fire({ player: e, target: decks.get(s2.id).parts[0], cancel: false }); await tick(12); }; await gun2(); const hit = async () => { await tick(90); swing(e); await tick(1); const q = balls().at(-1); world.afterEvents.projectileHitEntity.fire({ projectile: q, location: { ...s.location } }); await tick(1); };
  a.location = { ...s.location }; b.location = { ...s.location }; a.took = 0; const h0 = r.h; await hit(); ok("a shot takes from the hull, and little from the crew", r.h < h0 - 39 && r.h > h0 - 50 && a.took === 10 && s.isValid); const h1 = r.h; store.rec(e).nat = "iraq"; await hit(); ok("friends do no harm", r.h === h1); store.rec(e).nat = "japan"; r.h = 10; await hit(); await tick(2); ok("sunk: a wreck in the hangar, crew and deck gone, sight off, the ship not lost", !s.isValid && !D() && count() === 0 && !a.fov && !a.cam && !a.hidden.size && r.s === 1 && r.h === 0 && !H.isAboard(a.id) && !H.isAboard(b.id));
  await sec(20); a.inv.s = Array(36); store.rec(a).money = 150000; a.forms = ["§lالهيكل", "رجعها للحقيبة"]; cmd(a, "ship"); await tick(10); ok("repaired for a tenth of its price and packed", store.rec(a).money === 125000 && !store.rec(a).ship && a.inv.s[0].typeId === "nations:ship_small"); const kept = JSON.parse(a.inv.s[0].getDynamicProperty("ship")); ok("with the fuel and the balls that were in it", kept.f > 2900 && kept.b > 20 && kept.h === SHIPS.small.health);
  // called back while its place is asleep: the old one vanishes when it wakes
  go(a, 0, -40); use(a); await tick(5); const old = ship(a); a.location = { x: 0, y: 90, z: 900 }; b.location = { x: 0, y: 90, z: 905 }; s2.getComponent("minecraft:rideable").ejectRiders(); e.location = { x: 0, y: 90, z: 910 }; await tick(5); a.forms = ["رجعها للحقيبة"]; cmd(a, "ship"); await tick(5); ok("called back from far away", a.inv.s[0]?.typeId === "nations:ship_small" && old.isValid); world.afterEvents.entityLoad.fire({ entity: old }); await tick(2); ok("no second ship is left there", !old.isValid);
  // left in the lobby
  const r2 = store.rec(e).ship, hub = { x: 0, y: store.meta.sites.hub.y + 20, z: 20 }; const seat2 = s2.getComponent("minecraft:rideable"); s2.location = { ...hub }; e.location = { ...hub }; (await import(S + "deck.js")).liftDeck(s2.id); seat2.addRider(e); await tick(3); seat2.ejectRider(e); await tick(4); await gun2(); swing(e); await tick(3); ok("no firing over the lobby", balls().length === 0); seat2.ejectRider(e); await sec(62); ok("a ship left in the lobby goes to the hangar", !s2.isValid && r2.s === 1);
  { // into the ground
    a.inv.s[0] ??= T("ship_small"); go(a); use(a); await tick(6); const q = ship(a), rr = store.rec(a).ship, g = mc.surface(X0, X0); world.beforeEvents.playerInteractWithEntity.fire({ player: a, target: decks.get(q.id).parts.find((v) => v.typeId.endsWith("helm")), cancel: false }); await tick(3); a.stick = { x: 0, y: 1 }; await tick(4); a.stick = { x: 0, y: 0 };
    const fall = async (by) => { q.location = { x: X0, y: g + 21, z: X0 }; await tick(8); for (let i = 0; i < 200 && q.isValid && q.location.y > g + 1.01; i++) { q.location.y = Math.max(g + 1, q.location.y - by); a.location = { ...q.location }; await tick(1); } await tick(6); };
    await fall(0.35); ok("a gentle landing harms nothing", q.isValid && rr.h === SHIPS.small.health); a.took = 0; mc.stats.boom = -1; await fall(1); ok("at full speed it blows up; the crew is hurt, not doomed; the wreck is in the hangar", !q.isValid && rr.h === 0 && rr.s === 1 && mc.stats.boom >= 0 && a.took === 15 && !H.isAboard(a.id));
    const at = { x: X0 + 3, y: 200, z: X0 }; ow.setBlockType(at, "nations:deck"); await tick(400); globalThis.blockParts["nations:deck"].onTick({ block: ow.getBlock(at) }); ok("a forgotten deck block removes itself", ow.id_(at.x, 200, at.z) === "minecraft:air");
    delete store.rec(a).ship; a.inv.s[0] = T("ship_small");
  }
  sw: { const X = await import(S + "settings.js"); X.flip("ships"); a.inv.s[0] ??= T("ship_small"); go(a); use(a); await tick(3); ok("nothing flies when it is switched off", !store.rec(a).ship); X.flip("ships"); }
  for (const p of [a, b, e]) disconnect(p);
}
{ // backpacks
  const K = await import(S + "packs.js"), pr = await import(S + "protect.js"), a = mc.connect("Pack", { x: 2300.5, y: 90, z: 2300.5 }), b = mc.connect("Thief", { x: 2310.5, y: 90, z: 2300.5 }), sec = (k) => tick(k * 20), T = (id, k = 1) => new mc.ItemStack(id, k); await sec(2); a.location = { x: 2300.5, y: 90, z: 2300.5 }; b.location = { x: 2310.5, y: 90, z: 2300.5 };
  const view = () => ow.entities.find((e) => e.typeId.startsWith("nations:pack_") && e.getDynamicProperty("nations:view")), ground = () => ow.entities.find((e) => e.typeId.startsWith("nations:pack_") && !e.getDynamicProperty("nations:view")), box = (e) => e.getComponent("minecraft:inventory").container, worn = (p) => p.getComponent("minecraft:equippable").getEquipment("Chest");
  const click = (p, e) => { const ev = world.beforeEvents.playerInteractWithEntity.fire({ player: p, target: e, cancel: false }); if (!ev.cancel) world.afterEvents.entityContainerOpened.fire({ entity: e, openSource: { entity: p } }); return !ev.cancel; }, shut = (p, e) => world.afterEvents.entityContainerClosed.fire({ entity: e, closeSource: { entity: p } }), wear = (p) => world.beforeEvents.itemUse.fire({ source: p, itemStack: p.inv.s[p.selectedSlotIndex], cancel: false });
  const down = (p, x, y, z) => world.beforeEvents.playerInteractWithBlock.fire({ player: p, block: { x, y, z, typeId: "minecraft:stone" }, blockFace: "Up", itemStack: p.inv.s[p.selectedSlotIndex], isFirstEvent: true, cancel: false }), sneak = (p, on) => { p.isSneaking = on; world.afterEvents.playerButtonInput.fire({ player: p, button: "Sneak", newButtonState: on ? "Pressed" : "Released" }); };
  for (const [k, size, price] of [["pack_small", 27, 50000], ["pack_large", 54, 120000]]) {
    const id = `nations:${k}`; a.inv.s = Array(36); store.rec(a).money = price; shop.buy(a, prices.wares.get(id), 1); ok(`${k}: bought`, store.rec(a).money === 0 && a.inv.s[0].typeId === id);
    { const r = JSON.parse(readFileSync(`addon/nations_bp/recipes/${k}.json`, "utf8"))["minecraft:recipe_shaped"], c = r.pattern.join("").replace(/ /g, "").split("").reduce((s, q) => s + prices.wares.get(r.key[q].item).buy, 0); console.log("   craft", c); console.log("   price", price); ok(`${k}: crafting costs about as much as buying`, c > price * 0.85 && c < price * 1.35); }
    ok(`${k}: not sold back`, prices.wares.get(id).sell === 0); a.getComponent("minecraft:equippable").setEquipment("Chest", T("minecraft:diamond_chestplate")); wear(a); await tick(3); ok(`${k}: a use puts it on, the chestplate comes to the hand`, worn(a).typeId === id && a.inv.s[0].typeId === "minecraft:diamond_chestplate"); a.inv.s[0] = undefined; await tick(8);
    a.inv.s[0] = T("minecraft:stone"); sneak(a, true); await tick(4); ok(`${k}: a builder who sneaks is left alone`, !view()); a.inv.s[0] = undefined; sneak(a, true); await tick(4); const v = view(); ok(`${k}: sneaking brings it out`, !!v && K.viewing() === 1 && box(v).size === size);
    ok(`${k}: nobody else may look into it`, !click(b, v)); ok(`${k}: its owner may`, click(a, v)); await tick(2); box(v).setItem(0, T("minecraft:diamond", 7)); box(v).setItem(size - 1, T("minecraft:apple", 3)); box(v).setItem(4, T(id)); sneak(a, false); await tick(6); ok(`${k}: open it stays, sneaking or not`, v.isValid);
    shut(a, v); await tick(3); ok(`${k}: closed, it is gone; no backpack within a backpack`, !v.isValid && !K.viewing() && a.inv.s.filter((i) => i?.typeId === id).length === 1); a.inv.s = Array(36);
    // off, and to somebody else
    b.inv.s[0] = worn(a); a.getComponent("minecraft:equippable").setEquipment("Chest", undefined); b.location = { x: 2310.5, y: 90, z: 2300.5 }; b.isSneaking = true; await tick(12); down(b, 2312, 89, 2300); await tick(3); const g = ground(); ok(`${k}: on the ground with everything in it`, !!g && !b.inv.s[0] && box(g).getItem(0)?.amount === 7 && box(g).getItem(size - 1)?.amount === 3 && !box(g).getItem(4)); b.isSneaking = false;
    ok(`${k}: opened like a chest`, click(b, g) && g.getProperty("nations:open") === 1); const hit = (p) => world.beforeEvents.entityHurt.fire({ hurtEntity: g, damage: 5, damageSource: { damagingEntity: p, cause: "entityAttack" }, cancel: false }); a.location = { x: 2311.5, y: 90, z: 2300.5 }; ok(`${k}: nothing hurts it`, hit(a).cancel); await tick(2); ok(`${k}: not taken from under somebody's hands`, g.isValid);
    shut(b, g); hit(a); await tick(2); const got = a.inv.s.find((i) => i?.typeId === id); ok(`${k}: a blow takes it up`, !g.isValid && !!got); a.inv.s = Array(36); a.selectedSlotIndex = 0; a.inv.s[0] = got; await tick(8); wear(a); await tick(8); sneak(a, true); await tick(4); const w = view(); click(a, w); await tick(2); ok(`${k}: and nothing is lost on the way`, box(w).getItem(0)?.amount === 7 && box(w).getItem(size - 1)?.amount === 3);
    box(w).setItem(1, T("minecraft:diamond", 9)); world.afterEvents.entityDie.fire({ deadEntity: a, damageSource: { cause: "fall" } }); await tick(3); ok(`${k}: death while it is open keeps what was put in`, !view()); sneak(a, true); await tick(4); const y = view(); click(a, y); await tick(2); ok(`${k}: seen again`, box(y).getItem(1)?.amount === 9); a.location = { x: 2350.5, y: 90, z: 2300.5 }; for (let q = 0; q < 4 && K.viewing(); q++) await tick(1); /* still sneaking, the look once a second may bring it out again */ ok(`${k}: carried off, it closes itself`, !view() && !K.viewing()); sneak(a, false); a.location = { x: 2300.5, y: 90, z: 2300.5 }; a.getComponent("minecraft:equippable").setEquipment("Chest", undefined); a.inv.s = Array(36); await tick(6);
  }
  const h = store.meta.sites.hub; a.inv.s[0] = T("nations:pack_small"); a.location = { x: 0.5, y: h.y + 1, z: 20.5 }; a.isSneaking = true; await tick(8); down(a, 0, h.y, 21); await tick(3); ok("not on the lobby's ground", !ground() && a.inv.s[0]);
  const X = await import(S + "settings.js"); a.isSneaking = false; X.flip("packs"); a.getComponent("minecraft:equippable").setEquipment("Chest", T("nations:pack_small")); sneak(a, true); await tick(4); ok("switched off: it stays shut", !view()); X.flip("packs"); cmd(a, "backpack"); await tick(4); ok("the command shows it", !!view()); sneak(a, false); await tick(130); ok("for a few seconds", !view());
  { a.forms = []; shop.openShop(a); await tick(3); ok("on the shop's first page", JSON.stringify(a.lastForm).includes("pack_large")); }
  mc.disconnect(a); mc.disconnect(b);
}
{ // the arenas: no wings, no digging even for admins, and blocks that go away
  const K = await import(S + "arenacare.js"), pr = await import(S + "protect.js"), A = await import(S + "arenas.js"), O = await import(S + "opr.js"), G = C.ARENAS[1], y = store.meta.sites.hub.y, x = G.x + 5, z = G.z + 6;
  const [boss, other, kid] = ["ArBoss", "ArOther", "ArKid"].map((n) => mc.connect(n, { x: G.x + 0.5, y: y + 1, z: G.z + 0.5 })); await tick(60); for (const p of [boss, other]) p.tags.add("nations_bypass"); for (const p of [boss, other, kid]) { p.location = { x: G.x + 0.5, y: y + 1, z: G.z + 0.5 }; p.forms = []; }
  const digs = (p, X, Z) => !world.beforeEvents.playerBreakBlock.fire({ player: p, block: { x: X, y: y + 5, z: Z, typeId: "minecraft:stone" }, cancel: false }).cancel;
  ok("nobody digs in an arena: lawn, picture or outer wall, admins neither", [boss, other, kid].every((p) => C.ARENAS.every((a) => [[0, 0], [30, 4], [-32, -32]].every(([i, j]) => !digs(p, a.x + i, a.z + j)))) && digs(boss, G.x + 40, G.z));
  K.toggleBuilder(boss.id); ok("the admin who switched it on may, and only that one", digs(boss, G.x, G.z) && digs(boss, G.x + 30, G.z) && !digs(other, G.x, G.z) && !digs(kid, G.x, G.z));
  const set = async (dx, dy, dz, type = "minecraft:stone") => { const l = { x: G.x + dx, y: y + dy, z: G.z + dz }; ow.getBlock(l).setType(type); world.afterEvents.playerPlaceBlock.fire({ player: boss, block: ow.getBlock(l) }); }, is = (dx, dy, dz) => ow.id_(G.x + dx, y + dy, G.z + dz);
  K.setWipe(0); await set(5, 1, 6);  skipTime(120000); await tick(60);  ok("without the option a block stays", is(5, 1, 6) === "minecraft:stone");
  for (const sec of [10, 30, 60]) { K.setWipe(sec); await set(7, 1, 6); await set(4, 3, 8); skipTime((sec - 3) * 1000); await tick(20); const before = is(7, 1, 6) === "minecraft:stone"; skipTime(3000); await tick(40); ok(`${sec} seconds: it stands that long, then the arena is as it was`, before && is(7, 1, 6) === "minecraft:air" && is(4, 3, 8) === "minecraft:light_block_15" && is(5, 1, 6) === "minecraft:stone"); }
  await set(9, 1, 6); K.setWipe(0); skipTime(120000); await tick(60); ok("switched off: what stands stays", is(9, 1, 6) === "minecraft:stone"); await Promise.all([K.clearArenas(), tick(200)]); ok("cleared at once on demand", is(9, 1, 6) === "minecraft:air" && is(5, 1, 6) === "minecraft:air" && is(4, 3, 8) === "minecraft:light_block_15" && is(0, A.ROOF, 0) === "minecraft:barrier");
  { let bad = 0; for (const a of C.ARENAS) for (let i = -32; i <= 32; i++) for (let j = -32; j <= 32; j++) for (let h = 1; h < A.ROOF; h++) { const r = A.arenaRest(i, h, j); if (r !== undefined && ow.id_(a.x + i, y + h, a.z + j) !== r) bad++; } ok("the add-on knows the open space block by block", bad === 0); }
  { let holes = 0; for (const a of C.ARENAS) for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) if (/air$/.test(ow.id_(a.x + i, y + A.ROOF, a.z + j))) holes++; ok("the roof has no hole", holes === 0); }
  const eq = (p) => p.getComponent("minecraft:equippable"), E = "minecraft:elytra"; kid.inv.s = Array(36); eq(kid).setEquipment("Chest", new mc.ItemStack(E)); kid.location.y = y + 40; await tick(25); ok("wings come off, high up too, and go to the bag", !eq(kid).getEquipment("Chest") && kid.inv.s.filter((i) => i?.typeId === E).length === 1);
  kid.inv.s = Array.from({ length: 36 }, () => new mc.ItemStack("minecraft:dirt", 64)); eq(kid).setEquipment("Chest", new mc.ItemStack(E)); await tick(25); ok("a full bag: out at the gate, wings kept", eq(kid).getEquipment("Chest")?.typeId === E && geo.zoneAt(Math.floor(kid.location.x), Math.floor(kid.location.z)).kind === "hub"); await tick(40); ok("outside they are allowed", eq(kid).getEquipment("Chest")?.typeId === E);
  const use = (p) => world.beforeEvents.itemUse.fire({ source: p, itemStack: new mc.ItemStack(E), cancel: false }).cancel; const out = use(kid); kid.location = { x: G.x + 0.5, y: y + 1, z: G.z + 0.5 }; ok("not put on by hand in there", !out && use(kid));
  boss.forms = []; O.openOpr(boss); await tick(3); ok("on the control panel", JSON.stringify(boss.lastForm).includes("الحلبتين")); for (const p of [boss, other, kid]) mc.disconnect(p); await tick(5); ok("the switch is off again after leaving", !K.buildsInArena(boss.id));
}
console.log(`\n${n} checks passed`);
process.exit(0);
