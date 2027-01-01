// Test: Einstellungen vollständig (jede Option genau einmal), Übersicht ohne tote Ziele, „Freie Fahrt“ startet ohne Workout,
// Einstellungen in der Fahrt, und der Fahrer steht nach Sprung oder Hopser wieder gerade.
// Start: Webserver im Repo-Ordner auf Port 8765, dann `node tests/menu.mjs`.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', b = await chromium.launch(), fails = [], errs = [];
const check = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) fails.push(t); };
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(() => localStorage.setItem('vvLang', 'de')); await p.route(/supabase\.co|strava\.com/, r => r.abort());
const go = async (h, sel) => { await p.goto(BASE + '#/' + h); await p.waitForSelector(sel, { timeout: 60000, state: 'attached' }); await p.evaluate(() => document.querySelectorAll('.modal,.tour').forEach(m => m.remove())); };
const src = ['ridesettings', 'profile'].map(f => readFileSync(new URL(`../js/pages/${f}.js`, import.meta.url), 'utf8')).join('');
const keys = [...src.matchAll(/\$\{(?:SW|SEL|RNG)\('[ps]', '(\w+)',/g)].map(m => m[1]).concat([2, 3, 4].flatMap(n => ['clickUp' + n, 'clickDn' + n]));
const r = await (async () => { await go('help', '#view h1'); return p.evaluate(async () => { const M = await import('/js/pages/ridesettings.js'), P = await import('/js/pages/profile.js'), n = {}, ids = []; for (const [m, s] of [[M, 'view'], [M, 'sound'], [M, 'adv'], [P, 'profile'], [P, 'app'], [P, 'notify'], [P, 'adv']]) { const e = document.createElement('div'); document.body.append(e); await m.render(e, [s]); for (const x of e.querySelectorAll('[data-k]')) n[x.dataset.k] = (n[x.dataset.k] || 0) + 1; for (const x of e.querySelectorAll('[id]')) ids.push(x.id); e.remove(); } return { n, ids }; }); })();
const bad = [...new Set(keys)].filter(k => r.n[k] !== 1); check(keys.length > 90 && !bad.length, `${new Set(keys).size} Fahrt-Optionen, jede genau einmal${bad.length ? ': ' + bad : ''}`);
const need = ['quality', 'rsAcc', 'rsPlay', 'rsPreS', 'rsPreL', 'rsFit', 'rsReset', 'rsMusTest', 'rsMusFiles', 'rsSndReset', 'name', 'ftp', 'kg', 'hrMax', 'age', 'sex', 'hrRest', 'bike', 'cda', 'circ', 'maxW', 'phoneView', 'tvMode', 'mlyTok', 'saveDemo', 'onbAgain', 'appReload', 'wp', 'bk', 'rs', 'bkSec', 'appLang', 'appTheme', 'appAcc', 'fontScale', 'highContrast', 'reduceMotion', 'cnsList', 'remOn', 'privCard', 'famCard'];
const miss = need.filter(i => r.ids.filter(x => x === i).length !== 1); check(!miss.length, `Alle übrigen Einstellungen genau einmal da${miss.length ? ': ' + miss : ''}`);
await go('settings', '.setlist a'); const links = await p.$$eval('.setlist a', a => a.map(x => x.dataset.k)); let dead = '';
for (const k of links) { await go(k, '#view h1, #view h2'); if (await p.evaluate(k => document.body.dataset.page !== k, k)) dead += k + ' '; } check(links.length === 11 && !dead, 'Übersicht führt zu allen Seiten ' + dead);
// Jahresrückblick nur vom 15.12. bis 31.1.
const yr = await p.evaluate(async () => { const { reviewYear: f } = await import('/js/pages/yearreview.js'); return [[2026, 11, 14], [2026, 11, 15], [2026, 11, 31], [2027, 0, 1], [2027, 0, 31], [2027, 1, 1], [2027, 6, 1]].map(d => f(new Date(...d))).join(); });
check(yr === '0,2026,2026,2026,2026,0,0', 'Jahresrückblick nur vom 15. Dezember bis 31. Januar');
// Suche springt zu einer Option in „Erweitert“ und klappt sie auf
await go('settings', '.setsearch input'); await p.fill('.setsearch input', 'Raumklang'); await p.waitForSelector('.ssitem', { timeout: 40000 }); await p.click('.ssitem:has-text("Raumklang")'); await p.waitForTimeout(2500);
check(await p.evaluate(() => document.body.dataset.page === 'advanced' && [...document.querySelectorAll('details.fold[open]')].some(d => d.textContent.includes('Raumklang'))), 'Suche findet Optionen in „Erweitert“');
// Workout vorgemerkt → „Freie Fahrt“ startet ohne
const ride = async () => { for (let i = 0; i < 120; i++) { if (await p.evaluate(() => !!window.__w?.rider)) return; await p.waitForTimeout(500); } };
await p.evaluate(async () => { const { World } = await import('/js/world.js'), u = World.prototype.update; World.prototype.update = function (...a) { window.__w = this; return u.apply(this, a); }; const s = await import('/js/state.js'), W = await import('/js/workouts.js'); s.sel.workoutId = (await W.listWorkouts())[0].id; s.saveSel(); (await import('/js/ble.js')).setDemo(true); });
await go('routes/b-lake', '#rGo'); await p.click('[data-free]'); await ride();
const st = () => p.evaluate(async () => { const s = (await import('/js/state.js')).sel; return [s.workoutId, s.routeId]; });
check(JSON.stringify(await st()) === '[null,"b-lake"]', '„Freie Fahrt“ startet die Strecke ohne Workout');
await p.evaluate(() => { document.querySelectorAll('.modal,.tour').forEach(m => m.remove()); window.__w.rider.root.rotation.z = .3; }); await p.waitForTimeout(1500);
const z = await p.evaluate(() => Math.abs(window.__w.rider.root.rotation.z)); check(z < .05, `Fahrer richtet sich nach einer Schräglage wieder auf (${z.toFixed(3)})`);
const pop = () => p.evaluate(() => { const P = document.querySelector('#tbPop'), v = () => [...P.querySelectorAll('.tbtn')].filter(b => b.getClientRects().length).map(b => b.id); if (P.hidden) document.querySelector('#tMore').click(); P.classList.remove('xopen'); const a = v(); P.classList.add('xopen'); const r = [a, v(), document.querySelectorAll('#toolbar .tbtn, .toolbar .tbtn').length]; P.classList.remove('xopen'); return r; });
const [front, all] = await pop();
check(front.join() === 'tMode,tEnv,tSnd,tShot,tChat,tSet', '„Mehr“ zeigt genau sechs häufige Knöpfe (' + front + ')');
check(!all.includes('tMap') && !all.includes('tLayout') && all.length <= 16, 'Keine Karte, nichts doppelt unter „Weitere“ (' + all.length + ')');
check(await p.evaluate(() => !document.querySelector('.toolbar #tSet')), 'Nur noch ein Menüknopf in der Leiste');
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
await p.evaluate(() => document.querySelector('#tSet').click()); await p.waitForSelector('.rsbody .rsdo', { state: 'attached' }); await p.waitForTimeout(300);
check(await p.evaluate(() => /ride/.test(location.hash) && !document.querySelector('.rsbody [data-k="mode"], .rsbody [data-k="time"], .rsbody :disabled') && document.querySelectorAll('.rsdlg [data-sec]').length === 2), 'Einstellungen in der Fahrt zeigen nur, was sofort wirkt');
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-set.png') });
await p.evaluate(() => document.querySelector('.rsdlg [data-do=tKeys]').click()); await p.waitForSelector('table.keys', { state: 'attached', timeout: 20000 }).catch(() => { });
check(await p.evaluate(() => !!document.querySelector('table.keys') && !document.querySelector('.rsdlg')), 'Tastenkürzel öffnen aus den Einstellungen');
// Workout-Rahmen: Start oben Mitte, im Uhrzeigersinn, Ende oben Mitte
const rim = await p.evaluate(async () => { const { makeRim } = await import('/js/worim.js'), d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;border-radius:14px'; document.body.append(d); const R = makeRim(d), v = d.querySelector('.val'), L = v.getTotalLength(), q = f => { const a = v.getPointAtLength(L * f); return [Math.round(a.x), Math.round(a.y)]; }; R.set(.25); const r = [q(0), q(.25), q(.5), q(.75), q(1), v.style.strokeDasharray]; d.remove(); return r; });
check(JSON.stringify(rim) === '[[150,2],[298,100],[150,198],[2,100],[150,2],"0.25, 2"]'.replace('"0.25, 2"', JSON.stringify(rim[5])) && /^0\.25/.test(rim[5]), 'Workout-Rahmen läuft ab oben Mitte einmal herum ' + JSON.stringify(rim));
// Watt-Ring: fester Bogen (Radius bleibt), Zone flackert an der Grenze nicht
const zr = await p.evaluate(async () => { const { calmZone } = await import('/js/rideplus.js'), H = {}, seq = []; for (let i = 0; i < 40; i++) seq.push(calmZone(H, i % 2 ? .76 : .74, i * 200)); const far = calmZone(H, 1.1, 9000), v = document.querySelector('#prVal'), L = v.getTotalLength(), r = []; for (let i = 0; i <= 20; i++) { const q = v.getPointAtLength(L * i / 20); r.push(Math.hypot(q.x - 60, q.y - 60)); } return [new Set(seq).size, far, Math.max(...r) - Math.min(...r), v.getAttribute('d')]; });
await p.waitForTimeout(700); check(zr[0] === 1 && zr[1] === 4 && zr[2] < .05 && zr[3] === await p.evaluate(() => document.querySelector('#prVal').getAttribute('d')), `Watt-Ring: Radius fest (${zr[2].toFixed(3)}), Zonenfarbe ruhig`);
await go('advanced', '.advgrp .fold'); check(await p.evaluate(() => { const g = [...document.querySelectorAll('.advgrp > .grph')].map(x => x.textContent).join(), x = new Set([...document.querySelectorAll('.advlist > .card')].map(c => Math.round(c.getBoundingClientRect().left))); return g === 'Bild,Spielwelt,Training,Ton,Fahrer und App' && x.size === 1; }), 'Erweiterte Einstellungen: fünf Überschriften, alles untereinander');
check(!errs.length, 'Keine Skriptfehler ' + errs.slice(0, 3)); await b.close();
console.log(fails.length ? fails.length + ' FEHLER' : 'ALLE MENÜ-TESTS OK'); process.exit(fails.length ? 1 : 0);
