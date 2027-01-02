// Test: Handy-Fernbedienung für GTA. Zwei getrennte Browser-Profile (PC und Handy) mit demselben Konto, dazwischen ein nachgebauter
// Echtzeitkanal. Einmal mit direkter Verbindung, einmal ohne WebRTC (nur über den Server).
// Start: Webserver im Repo-Ordner auf Port 8765, dann `node tests/gtafern.mjs`. Optional SHOT=<Ordner>.
import { createRequire } from 'node:module';
import { mock, state, session, UID } from './gtamock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', GTA = 'http://localhost:47800', b = await chromium.launch(), fails = [], errs = [];
const check = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) fails.push(t); };
const until = (p, f, a, ms = 15000) => p.waitForFunction(f, a, { timeout: ms, polling: 50 }).then(() => true, () => false);
const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/fern_${n}.png` }); };
const world = gta => ({ patches: [], hub: new Set(), sent: [], profile: { id: UID, display_name: 'Testfahrer', role: 'user', approved: true, gta, last_seen: new Date().toISOString(), created_at: '2026-01-01', level: 1, avatar: {} }, files: new Map([[UID + '/sync/state.json', Buffer.from(state({ profile: { name: 'Testfahrer', ftp: 263, kg: 81, avatar: {} }, onboarded: true }))]]) });
const device = async (M, opt, rtc) => {
  const ctx = await b.newContext({ serviceWorkers: 'block', ...opt }); ctx.on('page', p => p.on('pageerror', e => errs.push(e.message)));
  await ctx.addInitScript(([s, o, rtc]) => { delete Element.prototype.requestFullscreen; if (!rtc) delete window.RTCPeerConnection; else { window.pcs = []; const R = window.RTCPeerConnection; window.RTCPeerConnection = class extends R { constructor(c) { super(c); pcs.push(this); } }; } if (location.origin !== o) return; localStorage.setItem('vvLang', 'de'); localStorage.setItem('vvRemember', '1'); localStorage.setItem('vv-auth', s); }, [JSON.stringify(session), new URL(BASE).origin, rtc]);
  await ctx.addInitScript(() => new MutationObserver(() => document.querySelectorAll('.modal.onboard,.tour').forEach(m => m.remove())).observe(document, { childList: true, subtree: true })); // Erststart-Dialog gehört nicht zum Test
  await mock(ctx, M); return ctx;
};
const VIEW = { watts: 184, kmh: 27, grade: 3.5, gear: 2, auto: true, ftp: 250, hr: 141, state: 'run', wo: ['Test <img src=x>', '2/5', '230 W', '4', '3:20', '', '', 'links', 'rechts', '400', 'H3H3X5X5'] };
const PHONE = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36' };
const openPhone = async ctx => { const h = await ctx.newPage(); await h.goto(BASE + '#/gta'); await h.waitForFunction(async () => !!(await import('/js/sync.js')).sync.last, null, { timeout: 20000 }); await h.waitForTimeout(1200); /* neues Gerät: nach dem Erstabgleich zeichnet die App neu */ await h.click('#gtaRemote', { timeout: 8000 }); await h.waitForSelector('.gtah'); return h; };

await Promise.all([true, false].map(async rtc => {
  const way = rtc ? 'direkt: ' : 'über den Server: ', M = world(true), A = await device(M, { viewport: { width: 1200, height: 800 } }, rtc), B = await device(M, PHONE, rtc);
  await A.route(GTA + '/**', r => r.fulfill({ contentType: 'text/html', body: '<button id=x>x</button>' }));
  const g = await A.newPage(); await g.goto(GTA + '/');
  await g.evaluate(([B, view]) => { window.got = []; window.now = {}; addEventListener('message', e => { got.push(e.data); if (e.data.type === 'handy') window.now = e.data; }); document.querySelector('#x').onclick = () => { window.w = window.open(B + '#/gta', 'fern', 'popup,width=480,height=460'); setInterval(() => w.postMessage({ app: 'indoorado-gta', v: 1, type: 'fern', view, game: true }, '*'), 250); }; }, [BASE, VIEW]);
  const [[w], h] = await Promise.all([Promise.all([A.waitForEvent('page'), g.click('#x')]), openPhone(B)]);
  check(await until(h, t => document.querySelector('.gh-state').textContent === t, rtc ? 'Direkt verbunden' : 'Über den Server verbunden', 30000), way + 'Handy findet den PC und verbindet sich (' + await h.textContent('.gh-state') + ')');
  await until(h, () => /184/.test(document.querySelector('.gh-w').textContent));
  check(await h.textContent('.gh-w') === '0184 W' && /27 km\/h {2}3,5 %/.test(await h.textContent('.gh-kmh')) && await h.textContent('.gh-goal') === '230 W' && !await h.locator('.gtah img').count(), way + 'Handy zeigt Werte und Workout aus dem Spiel');
  check(/Handy verbunden/.test(await w.textContent('#gtaLink')), way + 'Fenster am PC zeigt die Verbindung'); await Promise.all([shot(h, 'handy_' + rtc), shot(w, 'pc_' + rtc)]);
  const n0 = M.sent.filter(x => x[1].event === 'gta' && x[1].payload.t === 'd').length, t0 = Date.now();
  const down = (s, on) => h.dispatchEvent(s, on ? 'pointerdown' : 'pointerup', { pointerId: 7, bubbles: true });
  await down('[data-steer="-1"]', true); const left = await until(g, () => now.steer === -1, null, 3000), ms = Date.now() - t0; await down('.gh-brake', true); check(left && await until(g, () => now.brake === 1 && now.steer === -1, null, 3000), way + `links und Bremse gehalten (${ms} ms)`);
  await h.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange'))); /* Seite zeichnet sich darunter neu */ await h.waitForTimeout(1800); check(await g.evaluate(() => now.steer === -1 && now.brake === 1), way + 'gehaltene Tasten bleiben gehalten');
  await down('[data-steer="-1"]', false); await down('.gh-brake', false); check(await until(g, () => !now.steer && now.brake === 0, null, 3000), way + 'loslassen lässt los');
  await h.tap('[data-cmd="gear+"]'); await h.tap('[data-cmd="pilot"]'); await h.tap('[data-key="2"]'); await h.waitForTimeout(1200);
  const d = await g.evaluate(() => got.filter(m => m.type === 'handy')); check(d.flatMap(m => m.cmds).join() === 'gear+,pilot' && d.some(m => m.keys === 2) && d.at(-1).keys === 0, way + 'Schalten, Autopilot und Klingel kommen genau einmal an');
  const load = M.sent.filter(x => x[1].event === 'gta' && x[1].payload.t === 'd').length - n0, rate = load / (Date.now() - t0) * 1000; check(rtc ? load === 0 : rate < 8, way + (rtc ? 'keine Steuerdaten über den Server' : `höchstens 8 Nachrichten je Sekunde (${rate.toFixed(1)})`));
  check(M.sent.every(x => x[0] === 'realtime:remote:' + UID || x[1].event !== 'gta'), way + 'nur über den Kanal des eigenen Kontos');
  if (rtc) { // Direktverbindung reißt ab: über den Server weiter. Zweites Handy wird abgewiesen
    const C = await device(M, PHONE, rtc), h2 = await openPhone(C); check(await until(h2, () => /anderes Handy/.test(document.querySelector('.gh-state').textContent)), 'Zweites Handy wird abgewiesen, solange eines steuert'); await C.close();
    await h.setViewportSize({ width: 780, height: 360 }); const over = await h.evaluate(() => [...document.querySelectorAll('.gtah button')].filter(b => b.offsetParent && (b.getBoundingClientRect().bottom > innerHeight + 1 || b.getBoundingClientRect().right > innerWidth + 1)).length); await shot(h, 'quer'); check(!over, 'Querformat: alle Tasten im Bild');
    await h.setViewportSize({ width: 360, height: 640 }); check(!await h.evaluate(() => [...document.querySelectorAll('.gtah button')].filter(b => b.offsetParent && b.getBoundingClientRect().bottom > innerHeight + 1).length), 'Hochformat 360 × 640: alle Tasten im Bild');
  }
  if (rtc) { // Direktverbindung reißt mitten im Lenken ab: über den Server geht es weiter
    await down('[data-steer="1"]', true); await until(g, () => now.steer === 1, null, 3000); await h.evaluate(() => pcs.forEach(c => c.close())); const t = Date.now(), ok = await until(h, () => document.querySelector('.gh-state').textContent === 'Über den Server verbunden', null, 6000), gap = Date.now() - t;
    check(ok && await until(g, () => now.steer === 1 && !now.direkt, null, 3000), `Abriss der Direktverbindung: nach ${gap} ms über den Server weiter`); await down('[data-steer="1"]', false); check(await until(g, () => !now.steer, null, 3000), 'Loslassen kommt auch danach an');
  }
  await h.click('.gh-close'); check(await until(g, () => got.at(-1).type === 'handystand' && !got.at(-1).da, null, 8000) && !await h.locator('.gtah').count(), way + 'Schließen trennt das Handy');
  const closed = w.waitForEvent('close', { timeout: 6000 }).then(() => true, () => false); await g.close(); check(await closed, way + 'Fenster schließt sich mit der GTA-Seite'); await A.close(); await B.close();
}));
// Ohne Freischaltung keine Fernbedienung
{ const M = world(false), A = await device(M, PHONE, true), h = await A.newPage(); await h.goto(BASE + '#/gta'); await until(h, () => location.hash === '#/'); check(!await h.locator('#gtaRemote').count(), 'Ohne Freischaltung keine Fernbedienung'); await A.close(); }
// Neues Gerät, langsames Netz: Die Online-Einstellung kommt spät. Die Seite muss trotzdem aufgehen statt zur Startseite zu schicken
{ const M = world(true), A = await device(M, PHONE, true), h = await A.newPage(); await A.route('**/online.json', async r => { await new Promise(f => setTimeout(f, 1500)); await r.fallback(); }); await h.goto(BASE + '#/gta'); check(await h.waitForSelector('#gtaRemote', { timeout: 15000 }).then(() => true, () => false), 'Erster Aufruf bei langsamem Netz führt zur GTA-Seite'); await A.close(); }
// Ungültige Steuerwerte
{ const A = await b.newContext(), p = await A.newPage(); await p.goto(BASE); const r = await p.evaluate(async () => { const { control } = await import('/js/gtafern.js'); return JSON.stringify([control({ steer: 9, brake: 'x', keys: 99, cmds: ['rm', 'pilot', {}] }), control(null), control({ steer: 'NaN', cmds: 'pilot' })]); }); check(r === '[{"steer":1,"brake":1,"keys":7,"cmds":["pilot"]},{"steer":null,"brake":0,"keys":0,"cmds":[]},{"steer":0,"brake":0,"keys":0,"cmds":[]}]', 'Ungültige Steuerwerte werden verworfen'); await A.close(); }
check(!errs.length, 'Keine Skriptfehler ' + errs.slice(0, 3));
console.log(fails.length ? fails.length + ' FEHLER' : 'ALLE FERNBEDIENUNGS-TESTS OK'); process.exit(fails.length ? 1 : 0);
