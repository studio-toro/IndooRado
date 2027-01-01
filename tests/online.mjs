// Test: Online-Seiten mit nachgebautem Backend (kein echtes Konto, keine echten Daten): drei Reiter, alles erreichbar, alte Adressen.
// Start: Webserver im Repo-Ordner auf Port 8765, dann `node tests/online.mjs`. Optional SHOT=<Ordner>, W=<Breite> und LANG2=<Sprache>.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', W = +process.env.W || 1280, b = await chromium.launch(), fails = [], errs = [], SB = 'https://online.invalid';
const check = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) fails.push(t); };
const now = Date.now(), iso = m => new Date(now + m * 6e4).toISOString(), user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'test@example.com', app_metadata: {}, user_metadata: {}, created_at: iso(-9e5) };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, aal: 'aal1', role: 'authenticated', exp: Math.floor(now / 1000) + 86400, amr: [{ method: 'password', timestamp: 1 }] })}.c2ln`;
const fr = (n, name, status, x = {}) => ({ id: '2222222' + n, display_name: name, status, level: 10 + n, avatar: {}, last_seen: iso(-60 * n), unread: 0, incoming: false, ...x });
const member = (n, name, x) => ({ id: 'm' + n, n, name, joined: true, km: 120 * n, avatar: {}, ...x });
const RPC = {
  friend_list: [fr(1, 'Anna', 'accepted', { unread: 2 }), fr(2, 'Ben', 'accepted'), fr(3, 'Carla', 'pending', { incoming: true })], my_friend_code: 'K7QM2XPA', schema_version: 99999999, has_access: true,
  feed_list: [{ id: 1, name: 'Anna', kind: 'ride', at: iso(-50), avatar: {}, claps: 3, clapped: false, comments: [], data: { title: 'Seenrunde', km: 24.5, dur: 3000, hm: 180 } }],
  event_list: [{ id: 'e1', title: 'Feierabendrunde', kind: 'group', starts_at: iso(180), duration_min: 60, route_id: 'b-lake', riders: 4, me: false, description: 'Locker rollen' }, { id: 'e2', title: 'Bergsprint', kind: 'race', starts_at: iso(1600), duration_min: 30, route_id: 'b-lake', riders: 7, me: true }],
  club_overview: [{ id: 'c1', name: 'Kurbelkumpels', tag: 'KK', color: '#ff6a3d', members: 5, km7: 312, mine: process.env.NOTEAM !== '1' }, { id: 'c2', name: 'Nachteulen', tag: 'NE', color: '#3fa7f5', members: 3, km7: 120, mine: false }],
  club_members_list: [{ display_name: 'Anna', level: 11, km7: 90, is_owner: true }, { display_name: 'Testfahrer', level: 9, km7: 60, is_me: true }],
  quest_list: [{ id: 'q1', kind: 'relay', title: 'Feierabend-Staffel', goal_km: 10, joined: true, my_turn: false, own: true, members: [member(1, 'Testfahrer', { me: true, done: true, time: 1500 }), member(2, 'Ben', { turn: true })] }], turf_map: [], tour_standings: [],
};
const ctx = await b.newContext({ viewport: { width: W, height: 860 }, serviceWorkers: 'block', hasTouch: W < 600, isMobile: W < 600 }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.addInitScript(([s, lang]) => { localStorage.setItem('vvLang', lang); localStorage.setItem('vvRemember', '1'); localStorage.setItem('vv-auth', s); }, [JSON.stringify({ access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(now / 1000) + 86400, user }), process.env.LANG2 || 'de']);
await p.route('**/online.json', r => r.fulfill({ json: { url: SB, anonKey: 'anon' } }));
await p.routeWebSocket(/online\.invalid/, () => { }); // Live-Kanal: verbindet, antwortet aber nie
await p.route(/strava\.com/, r => r.abort());
await p.route(SB + '/**', (r, q) => {
  const u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, one = (q.headers().accept || '').includes('vnd.pgrst.object');
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
  const json = u.pathname.startsWith('/auth/v1/user') ? user : u.pathname.includes('/rpc/') ? RPC[u.pathname.split('/').pop()] ?? null : u.pathname.endsWith('/profiles') ? (x => one ? x : [x])({ id: user.id, display_name: 'Testfahrer', role: 'user', approved: true, last_seen: iso(0), avatar: {} }) : [];
  return r.fulfill({ status: 200, headers: h, json });
});
const txt = () => p.evaluate(() => document.querySelector('#view').textContent);
const go = async (h, sel) => { await p.goto(BASE + '#/' + h); await p.waitForSelector(sel, { timeout: 12000, state: 'attached' }).catch(async e => { console.log('Seite #/' + h + ':', (await txt()).replace(/\s+/g, ' ').slice(0, 400), errs); throw e; }); await p.evaluate(() => document.querySelectorAll('.modal,.tour,.onb').forEach(m => m.remove())); await p.waitForTimeout(400); };
const shot = async n => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/on_${W}_${n}.png`, fullPage: true }); };


await go('lobby', '.evcard');
const tabs = await p.$$eval('#subnav a', a => a.map(x => x.getAttribute('href'))); check(tabs.join() === '#/lobby,#/friends,#/community', 'Online hat genau drei Reiter (' + tabs + ')');
await p.evaluate(async () => { const P = await import('/js/online/presence.js'), { bus } = await import('/js/util.js'); P.P.peers.set('s1', { uid: '22222221', name: 'Anna', where: 'ride', route: 'b-lake', routeName: 'Seenrunde', look: {}, host: { id: 'l1', title: 'Annas Runde', route: 'b-lake', routeName: 'Seenrunde', startAt: Date.now() + 240e3, settings: {} } }); P.P.peers.set('s2', { uid: '22222229', name: 'Dora', where: 'menu', look: {} }); bus.emit('presence'); });
await p.waitForTimeout(300); await shot('lobby');
check(await p.evaluate(() => document.querySelectorAll('.lobby').length === 1 && document.querySelectorAll('.plrow').length === 2 && document.querySelectorAll('.evcard').length === 2), 'Gruppenfahrten, Events und Spieler stehen auf einer Seite');
check(await p.evaluate(() => document.querySelector('#lbForm').hidden), 'Formular für neue Gruppenfahrt ist zu');
await p.click('#lbNew'); await p.fill('#gTitle', 'Testrunde'); await shot('form'); await p.click('#gGo'); await p.waitForTimeout(300);
check(await p.evaluate(() => document.querySelector('#lbForm').hidden && [...document.querySelectorAll('.lobby b')].some(x => x.textContent === 'Testrunde')), 'Gruppenfahrt anlegen klappt und schließt das Formular');
await p.evaluate(async () => (await import('/js/online/presence.js')).leaveLobby());
await go('friends', '.fitem'); await shot('friends');
check(await p.evaluate(() => document.querySelectorAll('.frrow').length === 3 && !document.querySelector('.frfind').open && !document.querySelector('.feedset').open), 'Freunde und Neuigkeiten auf einer Seite, Seltenes eingeklappt');
await p.click('.frfind > summary'); check(await p.isVisible('#frCode') && await p.evaluate(() => document.querySelector('#frMy').textContent === 'K7QM-2XPA'), 'Freunde hinzufügen klappt auf, Freundescode da');
await go('community', '.quest'); await p.waitForSelector('#tourCard .spinner', { state: 'detached', timeout: 15000 }).catch(() => { }); await shot('teams');
check(await p.evaluate(() => !!document.querySelector('.turfmap') && !!document.querySelector('.cllist') && !!document.querySelector('#tourCard')), 'Team, Gebiete, gemeinsame Reisen und Tour auf einer Seite');
for (const [h, k, s] of [['players', 'lobby', '#secPlayers'], ['events', 'lobby', '.evcard'], ['feed', 'friends', '.fitem'], ['quests', 'community', '.quest'], ['turf', 'community', '.turf'], ['clubs', 'community', '.cllist']]) {
  await go('', '#view *'); await go(h, s); await p.waitForTimeout(1700);
  const r = await p.evaluate(s => { const q = document.querySelector(s).getBoundingClientRect(); return [document.body.dataset.page, q.top < innerHeight && q.bottom > 0]; }, s); check(r[0] === k && r[1], `Alte Adresse #/${h} führt zum richtigen Abschnitt`);
}
check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Nichts ragt seitlich heraus');
check(!errs.length, 'Keine Skriptfehler ' + errs.slice(0, 3)); await b.close();
console.log(fails.length ? fails.length + ' FEHLER' : 'ALLE ONLINE-TESTS OK'); process.exit(fails.length ? 1 : 0);
