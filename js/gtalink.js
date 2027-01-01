// Direkte Verbindung zu IndooRado GTA (GTA San Andreas mit der Rolle fahren, läuft auf diesem PC unter http://localhost:47800).
// Die GTA-Seite öffnet IndooRado in einem Fenster (#/gta), beide reden per postMessage – ohne Server und ohne Zugangsdaten.
// Ablauf: hallo → (einmal erlauben) → abgleichen → daten → fahrten → fertig. Angenommen wird nur, was von genau dieser Adresse
// und aus dem Fenster kommt, das uns geöffnet hat. Fahrten werden neu aufgebaut und nachgerechnet, nichts ungeprüft gespeichert.
import { db, kv } from './db.js';
import { bus } from './util.js';
import { loadState } from './state.js';
import * as plans from './plans.js';
import { rideFromGta } from './importer.js';

export const GTA_ORIGIN = 'http://localhost:47800';
const V = 1, FULL = 30; // so viele Fahrten gehen mit Sekundenwerten hinüber, ältere nur als Zusammenfassung
// Zustand: leer | warten | frage | abgleich | uebertragen | fertig | fehler
export const link = { state: 'leer', text: '', added: 0 };
let peer = null, running = false;
const set = (state, text = '') => { link.state = state; link.text = text; bus.emit('gtalink'); };
const send = m => { try { peer?.postMessage({ app: 'indoorado-gta', v: V, ...m }, GTA_ORIGIN); } catch (e) { console.warn(e); } };

// Erlaubnis gilt je Konto und nur auf diesem Gerät
const okKey = async () => { const O = await import('./online/client.js'); return 'vvGtaLink:' + (O.online.user?.id || ''); };
export async function allowed() { try { return localStorage.getItem(await okKey()) === '1'; } catch (e) { return false; } }
export async function revoke() { try { localStorage.removeItem(await okKey()); } catch (e) { } set(peer ? 'frage' : 'leer'); }
export async function allow() { try { localStorage.setItem(await okKey(), '1'); } catch (e) { } return go(); }

export function start() {
  if (peer || !window.opener) return;
  peer = window.opener; set('warten');
  addEventListener('message', async e => {
    const m = e.data; if (e.origin !== GTA_ORIGIN || e.source !== peer || m?.app !== 'indoorado-gta') return;
    if (m.v !== V) { set('fehler', 'Die GTA-Seite und IndooRado haben verschiedene Versionen. Bitte beide aktualisieren.'); return send({ type: 'fehler', text: link.text }); }
    if (m.type === 'hallo') {
      hello = m; send({ type: 'da', state: link.state });
      if (['warten', 'fertig'].includes(link.state)) (await allowed()) ? go() : set('frage');
    } else if (m.type === 'fahrten' && running) receive(m).catch(fail);
  });
}
let hello = null, wait = null;
const fail = e => { running = false; clearTimeout(wait); console.warn('GTA', e); set('fehler', e.message); send({ type: 'fehler', text: e.message }); };

async function go() {
  if (running || !hello) return; running = true; set('abgleich');
  try { await fresh(); await offer(); } catch (e) { fail(e); }
}
// Erst den Stand aus dem Konto holen: Ein neues Fenster kennt sonst nur die Standardwerte und würde eine falsche FTP weitergeben
async function fresh() {
  const O = await import('./online/client.js'), S = await import('./sync.js');
  if (!O.loggedIn() || !O.access().ok) return;
  for (let i = 0; i < 80 && !S.sync.online; i++) await new Promise(r => setTimeout(r, 250));
  await S.pushNow();
  if (!S.sync.online || !S.sync.last) throw new Error('Deine Daten ließen sich nicht aus dem Konto laden.');
  await loadState(); await plans.loadPlan();
}
async function offer() {
  const p = await kv.get('profile', null), have = new Set(hello.have || []), gone = new Set(await kv.get('deletedRides', [])), rides = (await db.all('rides')).sort((a, b) => a.date < b.date ? 1 : -1), mine = new Set(rides.map(r => r.id));
  const full = new Set(rides.slice(0, FULL).map(r => r.id));
  send({
    type: 'daten', ftp: p?.ftp ?? null, kg: p?.kg ?? null, workouts: await db.all('workouts'), customPlans: await kv.get('customPlans', []), plan: await kv.get('plan', null),
    rides: rides.filter(r => !have.has(r.id)).map(r => full.has(r.id) ? r : { ...r, samples: [] }),
    brauche: (hello.have || []).filter(id => /^gta-/.test(id) && !mine.has(id) && !gone.has(id)),
  });
  set('uebertragen'); clearTimeout(wait); wait = setTimeout(() => fail(new Error('Die GTA-Seite antwortet nicht mehr.')), 60000);
}
async function receive(m) {
  clearTimeout(wait);
  const gone = new Set(await kv.get('deletedRides', [])); let n = 0;
  for (const x of Array.isArray(m.rides) ? m.rides : []) { const r = rideFromGta(x); if (!r || gone.has(r.id) || await db.get('rides', r.id)) continue; await db.put('rides', r); n++; }
  plans.mergeDone(m.plan?.id, m.plan?.done);
  link.added = n; send({ type: 'fertig', neu: n });
  // Gleich ins Konto hochladen, bevor sich das Fenster schließt. Ohne Netz holt das der nächste Abgleich nach
  let up = true; try { const S = await import('./sync.js'); if (S.sync.online) await S.pushNow(); } catch (e) { up = false; }
  running = false; set('fertig', up ? '' : 'Noch nicht ins Konto hochgeladen, das holt der nächste Abgleich nach.');
  if (up) setTimeout(() => { if (link.state === 'fertig') window.close(); }, 2500);
}
