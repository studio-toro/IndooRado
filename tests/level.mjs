// Test: Das Level im Online-Profil folgt dem Fortschritt (Freunde und Chat zeigen es an).
// Start: Webserver im Repo-Ordner auf Port 8765, dann `node tests/level.mjs`.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', b = await chromium.launch(), p = await b.newPage();
await p.addInitScript(() => localStorage.setItem('vvLang', 'de'));
await p.route(/supabase\.co|strava\.com/, r => r.abort());
await p.goto(BASE + '#/help'); await p.waitForTimeout(1500);
const r = await p.evaluate(async () => {
  const C = await import('/js/online/client.js'), OS = await import('/js/online/sync.js'), { kv } = await import('/js/db.js'), { levelOf, levelXp } = await import('/js/state.js');
  const o = C.online, sent = []; let row = { id: 'u1', role: 'user', approved: true, level: 1 };
  o.client = { from: () => ({ update: x => { sent.push(x); row = { ...row, ...x }; const q = { eq: () => q, select: () => q, single: async () => ({ data: row }) }; return q; } }) };
  o.user = { id: 'u1' }; o.aal = { currentLevel: 'aal1', nextLevel: 'aal1' }; o.profile = row; o.profileFresh = true;
  const out = [], step = async xp => { await kv.set('progress', { xp }); await OS.syncLevel(); out.push(o.profile.level); };
  await step(levelXp(6)); await step(levelXp(6) + 1); await step(0); await step(levelXp(8));
  o.profileFresh = false; await step(levelXp(20)); o.user = null; return { out: out.join(), sent: JSON.stringify(sent), l: levelOf(levelXp(6)).lv };
});
await b.close(); const ok = r.out === '7,7,7,9,9' && r.sent === '[{"level":7},{"level":9}]';
console.log(ok ? '✓ Level wird nachgezogen, nie gesenkt, nur bei geladenem Profil' : '✗ ' + JSON.stringify(r)); process.exit(ok ? 0 : 1);
