// Test: GTA nur mit Freischaltung durch einen Admin, und die Verbindung zur GTA-Seite nimmt nur geprüfte Daten vom richtigen Absender.
// Start: Webserver im Repo-Ordner auf Port 8765, dann `node tests/gta.mjs`. Optional SHOT=<Ordner>, LANG2=<Sprache>.
import { createRequire } from 'node:module';
import { mock, state, session, UID } from './gtamock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', GTA = 'http://localhost:47800', b = await chromium.launch(), fails = [], errs = [];
const check = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) fails.push(t); };
const open = async (prof, users) => {
  const M = { patches: [], users, profile: { id: UID, display_name: 'Testfahrer', role: 'user', approved: true, last_seen: new Date().toISOString(), created_at: '2026-01-01', level: 1, avatar: {}, ...prof }, files: new Map([[UID + '/sync/state.json', Buffer.from(state({ profile: { name: 'Testfahrer', ftp: 263, kg: 81, avatar: {} }, onboarded: true, deletedRides: ['gta-weg'], plan: { id: 'ftp', start: '2026-12-19T10:00:00.000Z', done: {} } }))]]) };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' }); ctx.on('page', p => p.on('pageerror', e => errs.push(p.url().split('#')[1] + ' ' + e.message + (e.stack || '').split('\n').slice(1, 3).join(' '))));
  await ctx.addInitScript(([s, o, l]) => { if (location.origin !== o) return; localStorage.setItem('vvLang', l); localStorage.setItem('vvRemember', '1'); localStorage.setItem('vv-auth', s); }, [JSON.stringify(session), new URL(BASE).origin, process.env.LANG2 || 'de']);
  await mock(ctx, M); return { ctx, M };
};
const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/gta_${n}.png`, fullPage: true }); };
const hash = p => p.evaluate(() => location.hash);

// 1. Ohne Freischaltung: unsichtbar, Adresse führt zurück
{ const { ctx } = await open({ gta: false }), p = await ctx.newPage(); await p.goto(BASE + '#/settings'); await p.waitForSelector('.setlist a'); await p.waitForTimeout(1500);
  check(!await p.locator('[data-k="gta"]').count(), 'Ohne Freischaltung steht GTA nicht in den Einstellungen');
  await p.evaluate(() => location.hash = '#/gta'); await p.waitForFunction(() => location.hash === '#/', null, { timeout: 15000 }).catch(() => { }); check(await hash(p) === '#/' && !await p.locator('#gtaLink').count(), 'Ohne Freischaltung führt #/gta zur Startseite'); await ctx.close(); }
// 2. Admin schaltet frei und entzieht wieder; Gym bleibt unberührt
{ const { ctx, M } = await open({ role: 'admin' }, [{ id: 'u2', display_name: 'Anna', role: 'user', approved: true, gym: true, created_at: '2026-01-01', level: 3 }]), p = await ctx.newPage(); await p.goto(BASE + '#/admin'); await p.waitForFunction(async () => !!(await import('/js/sync.js')).sync.last, null, { timeout: 20000 }); await p.waitForTimeout(1500); /* nach dem Erstabgleich zeichnet die App neu */ await p.waitForSelector('[data-gta]', { timeout: 20000 });
  await p.evaluate(() => document.querySelectorAll('.modal,.tour').forEach(m => m.remove())); const c = p.locator('tr[data-id="u2"] [data-gta]'); check(!await c.isChecked() && await p.locator('tr[data-id="u2"] [data-gym]').isChecked(), 'Admin sieht GTA und Gym getrennt'); await c.scrollIntoViewIfNeeded(); await shot(p, 'admin');
  await c.click(); await p.waitForTimeout(400); await c.click(); await p.waitForTimeout(400); check(JSON.stringify(M.patches.filter(x => x[0] === 'u2')) === '[["u2",{"gta":true}],["u2",{"gta":false}]]', 'Admin schaltet GTA frei und entzieht es wieder'); await ctx.close(); }
// 3. Freigeschaltet: Verbindung mit nachgebauter GTA-Seite
{ const { ctx, M } = await open({ gta: true }); await ctx.route(GTA + '/**', r => r.fulfill({ contentType: 'text/html', body: '<button id=x>x</button>' })); await ctx.route('http://localhost:47999/**', r => r.fulfill({ contentType: 'text/html', body: '<button id=x>x</button>' }));
  const p = await ctx.newPage(); await p.goto(BASE + '#/settings'); await p.waitForSelector('.setlist [data-k="gta"]', { timeout: 15000 }).catch(() => { }); check(await p.locator('.setlist [data-k="gta"]').count() === 1, 'Mit Freischaltung steht GTA in den Einstellungen');
  const opener = async url => { const g = await ctx.newPage(); await g.goto(url); await g.evaluate(B => { window.got = []; addEventListener('message', e => got.push(e.data)); document.querySelector('#x').onclick = () => { window.w = window.open(B + '#/gta', 'ir', 'popup,width=560,height=760'); window.t = setInterval(() => w.postMessage({ app: 'indoorado-gta', v: 1, type: 'hallo', have: ['gta-a1', 'gta-weg', 'x9'] }, '*'), 300); }; }, BASE); const [w] = await Promise.all([ctx.waitForEvent('page'), g.click('#x')]); await w.waitForSelector('#gtaLink'); return [g, w]; };
  const [f, fw] = await opener('http://localhost:47999/'); await fw.waitForTimeout(2500); check(!await fw.locator('#gtaOk').count() && !(await f.evaluate(() => got.length)), 'Fremde Seite bekommt keine Antwort und keine Frage'); await fw.close(); await f.close();
  const [g, w] = await opener(GTA + '/'); await w.waitForSelector('#gtaOk', { timeout: 15000 }); await shot(w, 'frage'); check(!(await g.evaluate(() => got.some(m => m.type === 'daten'))), 'Vor der Erlaubnis fließen keine Daten');
  await w.click('#gtaOk'); await g.waitForFunction(() => got.some(m => m.type === 'daten'), null, { timeout: 20000 }); const d = await g.evaluate(() => { clearInterval(t); return got.find(m => m.type === 'daten'); });
  check(d.ftp === 263 && d.kg === 81 && d.plan.id === 'ftp', 'FTP, Gewicht und Plan kommen aus dem Konto, nicht die Standardwerte'); check(d.brauche.join() === 'gta-a1', 'Gelöschte Fahrten werden nicht wieder angefordert');
  check(Object.keys(d).sort().join() === 'app,brauche,customPlans,ftp,kg,plan,rides,type,v,workouts', 'Nur die nötigen Daten, keine Anmeldedaten');
  await g.evaluate(() => { const S = Array.from({ length: 120 }, (_, i) => ({ ts: i, p: 200, hr: 130, v: 8, d: i * 8, e: 1, g: 4, wt: i })), R = (id, x = {}) => ({ id, start: '2027-01-01T10:00:00.000Z', samples: S, ...x });
    w.postMessage({ app: 'indoorado-gta', v: 1, type: 'fahrten', plan: { id: 'ftp', done: { 'p-ftp-1-2': { rideId: 'gta-a1', date: '2027-01-01T10:00:00.000Z' }, 'p-ftp-9-9': {}, __proto__x: {} } }, rides: [R('gta-a1', { title: '<img src=x onerror=alert(1)>', sum: { avgP: '<b>' }, xp: 99999, workoutId: 'p-ftp-1-2', workoutName: 'Test <b>', workoutDone: true, workout: { segs: [{ dur: 60, a: .5, b: .5, text: '<i>' }, { dur: 60, a: '<b>', b: 1 }] } }), R('gta-weg'), R('x9'), R('gta-kurz', { samples: [] }), null] }, '*'); });
  await g.waitForFunction(() => got.some(m => m.type === 'fertig'), null, { timeout: 15000 }); const neu = await g.evaluate(() => got.find(m => m.type === 'fertig').neu); await shot(w, 'fertig');
  const r = await w.evaluate(async () => { const { db, kv } = await import('/js/db.js'); return { rides: await db.all('rides'), plan: await kv.get('plan') }; }), x = r.rides[0];
  check(neu === 1 && r.rides.length === 1 && x.id === 'gta-a1', 'Nur die gültige, angeforderte Fahrt ist gespeichert'); check(x.sum.avgP === 200 && x.xp === 0 && !/</.test(x.title.replace('Test <b>', '')) && x.workout.segs[1].a === null && x.ftpUsed === 263, 'Fahrt ist neu gerechnet, fremde Werte verworfen, keine XP');
  check(Object.keys(r.plan.done).join() === 'p-ftp-1-2', 'Nur vorhandene Plan-Einheiten werden abgehakt');
  await w.waitForEvent('close', { timeout: 12000 }).catch(() => { }); check(w.isClosed() && M.files.has(UID + '/sync/rides/gta-a1.json'), 'Fahrt liegt im Konto, das Fenster schließt sich');
  await p.goto(BASE + '#/summary/gta-a1'); await p.waitForSelector('#view h1, #view h2'); await p.waitForTimeout(800); check(/GTA San Andreas/.test(await p.textContent('#view')) && !await p.locator('#view img[src="x"]').count(), 'Fahrt öffnet sich in IndooRado'); await shot(p, 'fahrt');
  // 4. Entzug wirkt auch in der offenen App
  M.profile.gta = false; await p.goto(BASE + '#/gta'); await p.reload(); await p.waitForFunction(() => location.hash === '#/', null, { timeout: 15000 }).catch(() => { }); check(await hash(p) === '#/' && await p.evaluate(() => !document.documentElement.classList.contains('gtaok')), 'Nach dem Entzug ist GTA wieder weg'); await ctx.close(); }
check(!errs.length, 'Keine Skriptfehler ' + errs.slice(0, 3));
console.log(fails.length ? fails.length + ' FEHLER' : 'ALLE GTA-TESTS OK'); process.exit(fails.length ? 1 : 0);
