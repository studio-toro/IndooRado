// Nachgebautes Backend für tests/gta.mjs: Anmeldung, Profil mit Freischaltung und ein Dateispeicher im Arbeitsspeicher
export const SB = 'https://online.invalid', UID = '11111111-1111-4111-8111-111111111111';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Date.now(), iso = m => new Date(now + m * 6e4).toISOString();
export const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'test@example.com', app_metadata: {}, user_metadata: {}, created_at: iso(-9e5) };
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aal: 'aal2', role: 'authenticated', exp: Math.floor(now / 1000) + 86400, amr: [{ method: 'password', timestamp: 1 }] })}.c2ln`;
export const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(now / 1000) + 86400, user };
// Echtzeitkanal: gibt Nachrichten an alle anderen Verbindungen mit demselben Kanal weiter (M.hub = new Set() schaltet ihn ein)
function realtime(M, ws) {
  const me = { ws, topics: new Set() }; M.hub.add(me); ws.onClose(() => M.hub.delete(me));
  ws.onMessage(t => {
    const m = JSON.parse(t), reply = { topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: { postgres_changes: [] } } };
    if (m.event === 'phx_join') me.topics.add(m.topic); if (m.event === 'phx_leave') me.topics.delete(m.topic);
    if (['phx_join', 'phx_leave', 'heartbeat'].includes(m.event)) return ws.send(JSON.stringify(reply));
    if (m.event === 'broadcast') { (M.sent ||= []).push([m.topic, m.payload]); for (const o of M.hub) if (o !== me && o.topics.has(m.topic)) o.ws.send(JSON.stringify({ topic: m.topic, event: 'broadcast', ref: null, payload: m.payload })); }
  });
}
// M: { profile, users, files: Map, patches: [] }. Die Anmeldung gelingt mit jedem Passwort
export async function mock(ctx, M) {
  await ctx.route('**/online.json', r => r.fulfill({ json: { url: SB, anonKey: 'anon' } }));
  await ctx.routeWebSocket(/online\.invalid/, ws => M.hub ? realtime(M, ws) : undefined);
  await ctx.route(/strava\.com/, r => r.abort());
  await ctx.route(SB + '/**', (r, q) => {
    const u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, one = (q.headers().accept || '').includes('vnd.pgrst.object');
    const ok = (json, status = 200) => r.fulfill({ status, headers: h, json });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
    const p = u.pathname;
    if (p.startsWith('/auth/v1/token')) return ok(session);
    if (p.startsWith('/auth/v1/user')) return ok(user);
    if (p.startsWith('/storage/v1/object/list/')) { const pre = (q.postDataJSON().prefix || '').replace(/\/?$/, '/'); return ok([...M.files.keys()].filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => ({ name: k.slice(pre.length), id: k, metadata: {} }))); }
    if (p.startsWith('/storage/v1/object/')) {
      const k = decodeURIComponent(p.replace(/^\/storage\/v1\/object\/(authenticated\/|public\/)?vault\//, ''));
      if (q.method() === 'GET') return M.files.has(k) ? r.fulfill({ status: 200, headers: h, body: M.files.get(k) }) : ok({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);
      if (q.method() === 'DELETE') return ok([]);
      let body = q.postDataBuffer() || Buffer.alloc(0); const m = /boundary=(.+)$/.exec(q.headers()['content-type'] || '');
      if (m) { // Datei aus dem Formular holen: letzter Teil, hinter der Leerzeile
        const sep = Buffer.from('--' + m[1]), parts = []; for (let i = body.indexOf(sep), n; i >= 0 && (n = body.indexOf(sep, i + 1)) >= 0; i = n) parts.push(body.subarray(i + sep.length, n)); const f = parts.at(-1); body = f.subarray(f.indexOf('\r\n\r\n') + 4, f.length - 2);
      }
      M.files.set(k, body); return ok({ Key: 'vault/' + k, Id: k });
    }
    if (p.endsWith('/profiles')) {
      if (q.method() === 'PATCH') { const d = q.postDataJSON(), id = (u.searchParams.get('id') || '').slice(3), t = (M.users || []).find(x => x.id === id) || M.profile; if (!('last_seen' in d)) M.patches.push([id, d]); Object.assign(t, d); return ok(one ? t : [t]); }
      return ok(one ? M.profile : u.searchParams.get('id') ? [M.profile] : M.users || [M.profile]);
    }
    if (p.includes('/rpc/')) return ok({ schema_version: 99999999, has_access: true, club_overview: [], admin_stats: { users: 2, rides: 0, rides7: 0, active7: 1, km: 0, banned: 0, pending: 0 } }[p.split('/').pop()] ?? (/\/admin_/.test(p) ? [] : null));
    return ok([]);
  });
}
export const state = (kv, x = {}) => JSON.stringify({ app: 'trittwerk', format: 'indoorado-data', schema: 2, savedAt: iso(-60), rev: 3, by: { id: 'pc', name: 'PC' }, devices: {}, kvT: Object.fromEntries(Object.keys(kv).map(k => [k, now - 36e5])), kv, routes: [], workouts: [], ...x });
