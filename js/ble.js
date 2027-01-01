// Bluetooth-Geräte: FTMS-Trainer, Herzfrequenz, Trittfrequenz (CSC), Lenkertasten
// Alle Verbindungen leben im Speicher der App und überdauern Seitenwechsel innerhalb der App.
import { live, profile } from './state.js';
import { bus, clamp } from './util.js';
import { kv } from './db.js';
import { Link, write, wait, within, reason } from './btlink.js';

const U = {
  ftms: 0x1826, ibd: 0x2ad2, cp: 0x2ad9, resRange: 0x2ad6, powRange: 0x2ad8, hr: 0x180d, hrm: 0x2a37, csc: 0x1816, cscm: 0x2a5b, batt: 0x180f, battL: 0x2a19,
  zw: '00000001-19ca-4651-86e5-fa29dcdd09d1', zwFc: '0000fc82-0000-1000-8000-00805f9b34fb',
};
export const KINDS = {
  trainer: { label: 'Smart-Trainer', hint: 'Rolle mit Bluetooth' },
  hr: { label: 'Herzfrequenz', hint: 'Gurt, Armband oder Uhr' },
  cad: { label: 'Trittfrequenz', hint: 'Kurbel- oder Pedalsensor' },
  click: { label: 'Lenkertasten', hint: 'Zum Aufwecken Taste drücken' },
  click2: { label: 'Lenkertasten, zweite Hälfte', hint: 'Taste der anderen Hälfte drücken, dann verbinden' }, // manche Modelle sind zwei eigene Bluetooth-Geräte
};
export const devs = { trainer: null, hr: null, cad: null, click: null, click2: null };
export const status = { trainer: 'off', hr: 'off', cad: 'off', click: 'off', click2: 'off' };
export const logLines = [];
export function log(m) {
  logLines.unshift(new Date().toLocaleTimeString(document.documentElement.lang) + '  ' + m);
  if (logLines.length > 200) logLines.pop();
  bus.emit('log');
}
function set(kind, st, extra) { status[kind] = st; bus.emit('dev', { kind, st, ...extra }); }

export function support() {
  if (!window.isSecureContext) return { ok: false, reason: 'insecure', text: `Diese Adresse (${location.origin}) gilt nicht als sicher, deshalb sperrt der Browser Bluetooth. Öffne die App über https:// oder über http://localhost bzw. http://127.0.0.1.` };
  if (!navigator.bluetooth) return { ok: false, reason: 'browser', text: 'Dieser Browser bietet kein Web Bluetooth. Nutze Chrome oder Edge auf Android, Windows, macOS oder ChromeOS. Samsung Internet, Firefox und Safari können es nicht.' };
  return { ok: true };
}

const OPTS = {
  trainer: { filters: [{ services: [U.ftms] }], optionalServices: [U.ftms, U.batt] },
  hr: { filters: [{ services: [U.hr] }], optionalServices: [U.batt] },
  cad: { filters: [{ services: [U.csc] }], optionalServices: [U.batt] },
  // Lenkertasten: Erkennung über seine Bluetooth-Dienste
  click: { filters: [{ services: [U.zw] }, { services: [U.zwFc] }, { namePrefix: 'Zwift Click' }], optionalServices: [U.zw, U.zwFc, U.batt] },
};
OPTS.click2 = OPTS.click;
const services = k => [...new Set([...OPTS[k].filters.flatMap(f => f.services || []), ...OPTS[k].optionalServices])];
// Dieselbe Tastenhälfte nicht in beide Plätze legen
function taken(kind, device) {
  const o = { click: 'click2', click2: 'click' }[kind]; if (!o || devs[o]?.device !== device) return false;
  bus.emit('toast', 'Diese Hälfte ist schon verbunden. Drücke eine Taste der anderen Hälfte und wähle sie aus.'); return true;
}

// all: Auswahl ohne Filter, für Geräte, die ihren Dienst nicht im Funksignal nennen
export async function connect(kind, all = false) {
  const s = support();
  if (!s.ok) { log(s.text); bus.emit('bt-unsupported', s); return; }
  let device;
  try { device = await navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: services(kind) } : OPTS[kind]); }
  catch (e) { pickFailed(e); return; }
  if (taken(kind, device)) return;
  remember(kind, device); attach(kind, device);
}
function pickFailed(e, name) {
  if (e.name === 'NotFoundError' && !/adapter|bluetooth.*(off|unavailable|not available)/i.test(e.message)) { log(name ? 'Auswahl abgebrochen oder ' + name + ' nicht gefunden (eingeschaltet und in der Nähe?).' : 'Auswahl abgebrochen.'); return; }
  log('Auswahl: ' + e.message); bus.emit('toast', e.name === 'NotFoundError' ? 'Bluetooth ist an diesem Gerät ausgeschaltet. Bitte einschalten und noch einmal versuchen.' : 'Bluetooth-Auswahl nicht möglich: ' + e.message);
}
async function remember(kind, device, name) { const map = await kv.get('devmap', {}); map[device.id] = { kind, name: device.name || name || '', at: Date.now() }; kv.set('devmap', map); }
const SETUP = { trainer: (d, s) => setupTrainer(d, s), hr: (d, s) => setupHr(d, s), cad: (d, s) => setupCsc(d, s), click: (d, s) => setupClick(d, s), click2: (d, s) => setupClick(d, s) };
// quiet: bekanntes Gerät still im Hintergrund suchen; sichtbar wird es erst, wenn die Verbindung steht
const seekers = new Set();
function attach(kind, device, quiet = false) {
  if (!quiet) { disconnect(kind); for (const x of [...seekers]) if (x.kind === kind || x.device === device) { seekers.delete(x); x.link.stop(); } }
  const d = { kind, device, battery: null, msg: '' };
  d.link = new Link(device, {
    quiet, log,
    setup: async srv => { await SETUP[kind](d, srv); },
    onLost: () => released(d),
    onState: (st, err) => {
      if (st === 'on' && seekers.delete(d)) { if (devs[kind]) { d.link.stop(); return; } devs[kind] = d; for (const x of [...seekers]) if (x.kind === kind) { seekers.delete(x); x.link.stop(); } }
      if (devs[kind] !== d) return;
      d.msg = err ? reason(err) : ''; if (st === 'error') released(d);
      if (st === 'on') { log((device.name || kind) + ' verbunden.'); remember(kind, device); if (kind === 'trainer') resume(); }
      set(kind, st, { name: device.name });
    },
    // Trainer: nur wenn zuletzt getreten wurde (manche senden im Stand nichts). Pulsgurte senden immer.
    stale: { trainer: 8000, hr: 15000 }[kind], active: kind === 'trainer' ? () => live.power > 0 || live.cadTrainer > 0 : null,
  });
  if (quiet) seekers.add(d); else { devs[kind] = d; log('Verbinde ' + (device.name || kind) + ' …'); }
  return d.link.start();
}
// Verbindung weg: Steuerung stilllegen, aber nur, wenn sie noch zu diesem Gerät gehört
function released(d) {
  if (d.kind === 'trainer' && T.dev === d) { T.cp = null; T.ready = false; T.busy = false; T.ack = null; }
  if (d.kind.startsWith('click')) { clearInterval(d.ka); d.keys = {}; d.locked = false; }
}
// Sofort noch einmal versuchen, statt auf den nächsten automatischen Versuch zu warten
export function retryNow(kind) { const l = devs[kind]?.link; if (l) { l.gaveUp = false; l.missing = 0; l.tries = 0; l.kick(); } }
export const anyConnected = () => Object.values(devs).some(d => d && ['on', 'busy'].includes(d.link.state));
export function disconnect(kind) {
  const d = devs[kind]; if (!d) return;
  devs[kind] = null; released(d); d.link.stop(); log((d.device.name || kind) + ' getrennt.'); set(kind, 'off');
}
async function readBattery(d, srv) {
  try { const c = await within((await within(srv.getPrimaryService(U.batt), 2500)).getCharacteristic(U.battL), 2500); d.battery = (await within(c.readValue(), 2500)).getUint8(0); } catch (e) { }
}

// Zuletzt genutzte Geräte (Name je Art), für die Schnellauswahl
export async function knownDevices() {
  const map = await kv.get('devmap', {}), out = {};
  for (const [id, v] of Object.entries(map)) { const e = typeof v === 'string' ? { kind: v, name: '' } : v; if (!e.name) continue; if (!out[e.kind] || (e.at || 0) > (out[e.kind].at || 0)) out[e.kind] = { ...e, id }; }
  return out;
}
// Gibt der Browser erlaubte Geräte ohne Auswahlfenster zurück? Chrome und Edge erst nach einem einmaligen Schalter (Stand Ende 2026)
export const canAuto = () => !!navigator.bluetooth?.getDevices;
export const AUTO_FLAG = (/Edg/.test(navigator.userAgent) ? 'edge' : 'chrome') + '://flags/#enable-web-bluetooth-new-permissions-backend';
// Ein bekanntes Gerät mit einem Antippen wieder verbinden: Auswahlfenster zeigt nur noch dieses Gerät (geht in jedem
// Browser mit Web Bluetooth, braucht aber wie jede Gerätewahl einen Klick)
export async function reconnectByName(kind, name) {
  const s = support(); if (!s.ok) { log(s.text); bus.emit('bt-unsupported', s); return false; }
  let device;
  try { device = await navigator.bluetooth.requestDevice({ filters: [{ name }], optionalServices: services(kind) }); }
  catch (e) { pickFailed(e, name); return false; }
  if (taken(kind, device)) return false;
  remember(kind, device, name); attach(kind, device); return true;
}
// Bereits erlaubte Geräte ohne Auswahldialog neu verbinden. Das geht nur, wenn der Browser der App ihre erlaubten
// Geräte zurückgibt (navigator.bluetooth.getDevices). Chrome macht das bisher oft nur mit einer Zusatzeinstellung.
// Ergebnis: { n: Anzahl gesuchter Geräte, why: Grund, falls keins gesucht wird }
export async function reconnectKnown() {
  if (!support().ok) return { n: 0, why: 'nobt' };
  if (!navigator.bluetooth.getDevices) return { n: 0, why: 'noapi' };
  const map = await kv.get('devmap', {});
  let n = 0, list = [];
  try { list = await navigator.bluetooth.getDevices(); } catch (e) { return { n: 0, why: 'noapi' }; }
  if (!list.length) return { n: 0, why: Object.keys(map).length ? 'empty' : 'none' };
  for (const device of list) {
    const v = map[device.id], kind = typeof v === 'string' ? v : v?.kind; if (!kind || !KINDS[kind] || devs[kind]) continue;
    n++; const x = [...seekers].find(x => x.device === device); if (x) x.link.kick(); else attach(kind, device, true);
  }
  if (n) log(n + ' bekannte Geräte werden gesucht …');
  return { n, why: n ? '' : 'connected' };
}

/* ---------------- FTMS ---------------- */
const T = { cp: null, ready: false, busy: false, pending: null, last: '', lastT: 0, resRange: null, powRange: null, dev: null, ack: null, cmd: null };
export const trainer = T;
async function setupTrainer(d, srv) {
  T.dev = d; T.mute = 0; T.cp = null; T.ready = false; T.busy = false; T.ack = null; T.last = '';
  const s = await srv.getPrimaryService(U.ftms);
  const ibd = await s.getCharacteristic(U.ibd);
  ibd.addEventListener('characteristicvaluechanged', e => { d.link.beat(); parseIbd(e.target.value); });
  await ibd.startNotifications();
  let cp = null;
  try { cp = await s.getCharacteristic(U.cp); } catch (e) { if (e.name !== 'NotFoundError') throw e; log('Dieser Trainer sendet nur Werte, er lässt sich nicht steuern.'); }
  if (cp) {
    cp.addEventListener('characteristicvaluechanged', e => { const v = e.target.value; if (v.getUint8(0) === 0x80) T.ack?.(v.getUint8(1), v.getUint8(2)); });
    await cp.startNotifications();
    const res = await order(cp, [0x00]); // Steuerung anfordern, nur wer sie hat, darf regeln
    if (res && res !== 1) log('Der Trainer gibt die Steuerung noch nicht frei (Code ' + res + '). Ist eine andere App verbunden?');
    await order(cp, [0x07]);
  }
  // Bereiche, die der Trainer selbst meldet: Widerstandsstufen (0,1er Schritte) und Leistung (W)
  try { const v = await (await s.getCharacteristic(U.resRange)).readValue(); T.resRange = { min: v.getInt16(0, true) / 10, max: v.getInt16(2, true) / 10, inc: v.getUint16(4, true) / 10 }; log(`Widerstand einstellbar: ${T.resRange.min} … ${T.resRange.max} (Schritt ${T.resRange.inc})`); } catch (e) { T.resRange = null; }
  try { const v = await (await s.getCharacteristic(U.powRange)).readValue(); T.powRange = { min: v.getInt16(0, true), max: v.getInt16(2, true), inc: v.getUint16(4, true) }; log(`Leistung regelbar: ${T.powRange.min} … ${T.powRange.max} W`); } catch (e) { T.powRange = null; }
  await readBattery(d, srv);
  if (devs.trainer !== d && !seekers.has(d)) return; // inzwischen getrennt oder ersetzt
  T.cp = cp; T.ready = !!cp;
  // Modell am Namen erkennen und passende Voreinstellungen (z. B. Max-Leistung) übernehmen
  try { const DB = await import('./devicedb.js'), t = DB.onTrainer(d.device?.name, T); log(t ? `Erkannt: ${t.name} – max. ${profile.maxW} W` : `Unbekannter Trainer „${d.device?.name || '?'}“ – Einstellungen unter Geräte prüfen`); } catch (e) { }
  bus.emit('trainerInfo');
}
function parseIbd(v) {
  const f = v.getUint16(0, true); let o = 2;
  if (!(f & 1)) { live.speedTrainer = v.getUint16(o, true) / 100; o += 2; }
  if (f & 2) o += 2;
  if (f & 4) { live.cadTrainer = v.getUint16(o, true) / 2; live.cadTrainerT = performance.now(); live.cadEst = false; o += 2; }
  if (f & 8) o += 2;
  if (f & 16) o += 3;
  if (f & 32) o += 2;
  // Leistung vom Trainer, außer ein Powermeter ist als Quelle gewählt und sendet gerade
  if (f & 64) { if (!(profile.powerSource === 'meter' && performance.now() - (live.meterT || 0) < 3000)) { live.power = Math.max(0, v.getInt16(o, true)); live.powerT = performance.now(); } o += 2; }
  if (f & 128) o += 2;
  if (f & 256) o += 5;
  if (f & 512) { const h = v.getUint8(o); if (h && !devs.hr) { live.hr = h; live.hrT = performance.now(); } o += 1; }
  bus.emit('data');
}
// Befehl schreiben und kurz auf die Antwort des Trainers warten. Ergebnis: 1 = angenommen, 0 = keine Antwort, sonst Fehlercode
async function order(cp, bytes) {
  let got; const answer = new Promise(r => { got = r; }); T.ack = (op, res) => { if (op === bytes[0]) got(res); };
  await write(cp, new Uint8Array(bytes));
  const res = await Promise.race([answer, wait(T.mute >= 3 ? 0 : 1500).then(() => 0)]);
  T.mute = res ? 0 : (T.mute || 0) + 1; return res; // Trainer, die nie antworten, bremsen die Steuerung nicht aus
}
function queue(bytes) {
  T.cmd = bytes; // letzter Wunsch: wird nach einer Unterbrechung erneut gesendet
  const key = Array.from(bytes).join(',');
  if (key === T.last && performance.now() - T.lastT < 4000) return;
  T.pending = bytes; pump();
}
// Nach dem (Wieder-)Verbinden: Ziel von vorher erneut setzen, sonst bliebe der Trainer ohne Widerstand
function resume() { if (T.cmd && (control.target != null || control.grade != null || control.res != null)) queue(T.cmd); }
let fails = 0;
async function pump() {
  if (T.busy || !T.pending || !T.cp || !T.ready) return;
  T.busy = true; const cp = T.cp, b = T.pending; T.pending = null; let again = 0;
  try {
    const res = await order(cp, b); if (T.cp !== cp) { T.pending ||= b; return; } // Verbindung wurde inzwischen erneuert
    fails = 0; T.last = Array.from(b).join(','); T.lastT = performance.now();
    if (res > 1) log('Trainer lehnt Befehl 0x' + b[0].toString(16) + ' ab (Code ' + res + ')');
    if (res === 5 && performance.now() - (T.askT ?? -1e9) > 5000) { T.askT = performance.now(); log('Steuerung wird neu angefordert …'); await order(cp, [0x00]); await order(cp, [0x07]); T.pending ||= b; T.last = ''; } // Steuerung verloren (z. B. an eine andere App)
  } catch (e) {
    if (T.cp !== cp) { T.pending ||= b; return; }
    T.pending ||= b; again = 400; log('Senden fehlgeschlagen: ' + e.message);
    if (++fails >= 4) { fails = 0; T.busy = false; T.cp = null; T.ready = false; log('Trainer nimmt keine Befehle mehr an, verbinde neu …'); T.dev?.link.close(); return; }
  } finally { if (T.cp === cp) T.busy = false; }
  if (T.pending) setTimeout(pump, again);
}
export const control = { target: null, grade: null, sent: null, res: null };
// Rollen-Trimm: Faktor je Wattstufe (Profil › ergTrim = [[W, k], …]), linear dazwischen
export function trimK(w, list = profile.ergTrim) {
  if (!list?.length) return 1; const L = [...list].sort((a, b) => a[0] - b[0]);
  if (w <= L[0][0]) return L[0][1]; if (w >= L.at(-1)[0]) return L.at(-1)[1];
  for (let i = 1; i < L.length; i++) if (w <= L[i][0]) { const [w0, k0] = L[i - 1], [w1, k1] = L[i]; return k0 + (k1 - k0) * (w - w0) / (w1 - w0); }
  return 1;
}
export const resLimits = () => T.resRange && T.resRange.max > T.resRange.min ? T.resRange : { min: 0, max: 100, inc: 1 };
// Startwert für den Widerstand je Wattstufe (aus der Kalibrierung, Profil › resMap = [[W, Stufe], …])
export const resGuess = w => profile.resMap?.length ? trimK(w, profile.resMap) : resLimits().min + (resLimits().max - resLimits().min) * clamp(w / Math.max(300, profile.maxW), .05, 1) * .6;
// Ziel-Leistung: ERG (Trainer regelt, mit Trimm) oder Widerstand (App regelt die Bremse selbst nach)
export function setPower(w, raw = false) {
  w = Math.round(clamp(w, 0, profile.maxW)); control.target = w; control.grade = null;
  if (profile.ctrlMode === 'res' && !raw) { if (control.res == null || Math.abs((control.resFor ?? -999) - w) > 40) { control.res = resGuess(w); sendRes(control.res); } control.resFor = w; startResLoop(); return; }
  stopResLoop(); control.res = null;
  const cap = Math.max(profile.maxW * 1.6, T.powRange?.max || 0);
  const sent = Math.round(clamp(raw ? w : w * trimK(w), 0, cap)); control.sent = sent;
  const b = new Uint8Array(3); b[0] = 0x05; new DataView(b.buffer).setInt16(1, sent, true); queue(b);
}
// Widerstand direkt (FTMS 0x04, Auflösung 0,1)
export function setResistance(level) { stopResLoop(); control.target = null; control.grade = null; control.res = level; sendRes(level); }
function sendRes(level) {
  const L = resLimits(); level = clamp(level, L.min, L.max); control.res = level;
  const raw = Math.round(level * 10);
  const b = raw <= 255 && raw >= 0 ? new Uint8Array([0x04, raw]) : (() => { const x = new Uint8Array(3); x[0] = 0x04; new DataView(x.buffer).setInt16(1, raw, true); return x; })();
  queue(b);
}
// Regelkreis im Widerstandsmodus: jede Sekunde die Bremse nachstellen, bis die Ist-Watt bei den Ziel-Watt liegen
let resTimer = null;
function startResLoop() {
  if (resTimer) return;
  resTimer = setInterval(() => {
    if (control.target == null || profile.ctrlMode !== 'res') return stopResLoop();
    if (!live.fresh || (live.cadence || 0) < 30) return;
    const L = resLimits(), err = control.target - live.power, span = L.max - L.min;
    if (Math.abs(err) < Math.max(4, control.target * .02)) return;
    const d = clamp(err / Math.max(120, control.target) * span * .18, -span * .06, span * .06);
    sendRes(control.res + d);
  }, 1000);
}
function stopResLoop() { clearInterval(resTimer); resTimer = null; }
export function setGrade(g) {
  stopResLoop(); control.grade = g; control.target = null; control.res = null;
  const b = new Uint8Array(7), dv = new DataView(b.buffer);
  b[0] = 0x11; dv.setInt16(1, 0, true); dv.setInt16(3, Math.round(clamp(g, -20, 20) * 100), true); b[5] = 40; b[6] = 51; queue(b);
}

/* ---------------- Herzfrequenz ---------------- */
async function setupHr(d, srv) {
  const c = await (await srv.getPrimaryService(U.hr)).getCharacteristic(U.hrm);
  c.addEventListener('characteristicvaluechanged', e => {
    d.link.beat(); const v = e.target.value, f = v.getUint8(0);
    const h = f & 1 ? v.getUint16(1, true) : v.getUint8(1);
    if (h > 0) { live.hr = h; live.hrT = performance.now(); bus.emit('data'); }
    if (f & 16) import('./sensors.js').then(m => m.addRr('main-hr', m.hrFrom(v).rr, d.device.name || 'Pulsgurt')).catch(() => { }); // RR-Abstände → HRV
  });
  await c.startNotifications(); await readBattery(d, srv);
}

/* ---------------- Trittfrequenz ---------------- */
const C = { rev: null, time: null, lastChange: 0 };
async function setupCsc(d, srv) {
  const c = await (await srv.getPrimaryService(U.csc)).getCharacteristic(U.cscm);
  c.addEventListener('characteristicvaluechanged', e => { d.link.beat(); parseCsc(e.target.value); });
  C.rev = null; await c.startNotifications(); await readBattery(d, srv);
}
function parseCsc(v) {
  const f = v.getUint8(0); let o = 1;
  if (f & 1) o += 6;
  if (!(f & 2)) return;
  const rev = v.getUint16(o, true), t = v.getUint16(o + 2, true), now = performance.now();
  if (C.rev != null) {
    const dr = (rev - C.rev + 65536) % 65536, dt = ((t - C.time + 65536) % 65536) / 1024;
    if (dr > 0 && dt > 0) { const rpm = dr / dt * 60; if (rpm < 220) { live.cadSensor = live.cadSensor == null ? rpm : live.cadSensor * 0.35 + rpm * 0.65; C.lastChange = now; } }
    else if (now - C.lastChange > 2500) live.cadSensor = 0;
  }
  C.rev = rev; C.time = t; live.cadT = now; bus.emit('data');
}

/* ---------------- Lenkertasten ---------------- */
export const click = { map: null, learn: null, lastId: '' };
const DEFAULT_MAP = { '37:1': 'up', '37:2': 'down', '23:4096': 'up', '23:8192': 'down', '23:256': 'up', '23:512': 'down', '23:2': 'up', '23:8': 'down' };
// Zwift Click v2: linke Hälfte mit Steuerkreuz und −, rechte mit A/B/Y/Z und +. Eigene Kennung „c2“, weil dort 256 Minus ist (sonst Plus links)
export const C2_MAP = { 'c2:4096': 'up', 'c2:256': 'down', 'c2:1': 'left', 'c2:4': 'right', 'c2:2': 'cam', 'c2:8': 'map', 'c2:16': 'rideon', 'c2:32': 'pause', 'c2:64': 'music', 'c2:128': 'pup' };
export const C2_NAMES = { 'c2:256': '−', 'c2:4096': '+', 'c2:1': '◀', 'c2:4': '▶', 'c2:2': '▲', 'c2:8': '▼', 'c2:16': 'A', 'c2:32': 'B', 'c2:64': 'Y', 'c2:128': 'Z' };
export const clickName = id => C2_NAMES[id] || id;
const withC2 = m => Object.keys(m).some(k => k.startsWith('c2:')) ? m : { ...m, ...C2_MAP };
export async function loadClickMap() { click.map = withC2(await kv.get('clickmap', null) || { ...DEFAULT_MAP }); }
export function resetClickMap() { click.map = withC2({ ...DEFAULT_MAP }); kv.set('clickmap', click.map); bus.emit('clickmap'); }
export function setClickAct(id, act) { click.map[id] = act; kv.set('clickmap', click.map); bus.emit('clickmap'); }
// Der Befehlskanal nimmt je nach Modell nur Schreiben ohne Bestätigung an
const sendClick = (ch, bytes) => ch.properties?.writeWithoutResponse && !ch.properties.write && ch.writeValueWithoutResponse ? within(ch.writeValueWithoutResponse(bytes), 4000) : write(ch, bytes);
async function setupClick(d, srv) {
  d.keys = {}; d.locked = false; d.c2 = /zwift click/i.test(d.device.name || '');
  let s, v2 = false;
  try { s = await srv.getPrimaryService(U.zw); } catch (e) { if (e.name !== 'NotFoundError') throw e; s = await srv.getPrimaryService(U.zwFc); v2 = true; }
  const chars = await s.getCharacteristics();
  const find = n => chars.find(c => c.uuid.startsWith('0000000' + n));
  const notify = find(2), wr = find(3), ind = find(4);
  if (!notify || !wr) throw new Error('Controller-Merkmale nicht gefunden');
  notify.addEventListener('characteristicvaluechanged', e => { d.link.beat(); parseClick(d, e.target.value); });
  await notify.startNotifications();
  if (ind) {
    ind.addEventListener('characteristicvaluechanged', e => {
      const v = e.target.value, b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      if (b[0] === 0xff) { if (!d.locked && !d.pressed) { d.locked = true; log('Der Controller ist gesperrt. Manche Modelle müssen regelmäßig in der App des Herstellers verbunden werden.'); set(d.kind, status[d.kind], { name: d.device.name }); } }
      else if (b[0] === 0x52) log('Controller antwortet (RideOn).');
    });
    try { await ind.startNotifications(); } catch (e) { }
  }
  const ride = [0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e];
  const hs = new Uint8Array(v2 ? ride.concat([2, 3]) : ride);
  d.pressed = false; await sendClick(wr, hs); await readBattery(d, srv);
  clearInterval(d.ka); let ping = false;
  if (v2) d.ka = setInterval(async () => { if (ping) return; ping = true; try { await sendClick(wr, hs); } catch (e) { } ping = false; }, 3000);
  d.v2 = v2;
}
function varints(b, o) {
  const out = {};
  while (o < b.length) {
    let key = 0, sh = 0, x;
    do { x = b[o++]; key |= (x & 127) << sh; sh += 7; } while (x & 128 && o < b.length);
    const fld = key >>> 3, wt = key & 7;
    if (wt === 0) { let val = 0; sh = 0; do { x = b[o++]; val += (x & 127) * 2 ** sh; sh += 7; } while (x & 128 && o < b.length); out[fld] = val; }
    else if (wt === 2) { const len = b[o++]; o += len; }
    else break;
  }
  return out;
}
function parseClick(d, v) {
  const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), type = b[0];
  if (type === 0x37) { const f = varints(b, 1); for (const k of [1, 2]) if (k in f) press(d, '37:' + k, f[k] === 0); }
  else if (type === 0x23) { const f = varints(b, 1); const m = f[1], pre = d.c2 ? 'c2:' : '23:'; if (m == null) return; for (let bit = 1; bit <= 0x8000; bit <<= 1) press(d, pre + bit, !(m & bit)); }
}
const lastPress = {}; // Taste → { d, t }
function press(d, id, down) {
  const was = d.keys[id]; d.keys[id] = down;
  if (!down || was) return;
  d.pressed = true; if (d.locked) { d.locked = false; set(d.kind, status[d.kind], { name: d.device.name }); }
  // Sind beide Hälften verbunden, kann eine die Tasten der anderen mitmelden: nur einmal werten
  const L = lastPress[id], now = performance.now(); lastPress[id] = { d, t: now };
  if (id.startsWith('c2:') && L && L.d !== d && (L.d.keys?.[id] || now - L.t < 250)) { lastPress[id] = L; return; }
  click.lastId = id;
  if (click.learn) {
    const pre = id.split(':')[0];
    for (const k in click.map) if (click.map[k] === click.learn && k.split(':')[0] === pre) delete click.map[k];
    click.map[id] = click.learn; kv.set('clickmap', click.map);
    log('Taste ' + clickName(id) + ' → ' + (click.learn === 'up' ? 'Hochschalten' : 'Runterschalten'));
    click.learn = null; bus.emit('clickmap'); return;
  }
  const a = click.map?.[id];
  bus.emit('clickpress', id);
  if (a === 'up' || a === 'down') clickTap(a === 'up' ? 1 : -1); else if (a && a !== 'none') bus.emit('remoteCmd', a);
}

// Mehrfachklicks auf Plus/Minus (Lenkertasten, Fernbedienung): 2×, 3×, 4× schnell hintereinander lösen eine einstellbare
// Aktion aus. Damit dabei nicht erst dreimal geschaltet und dann zurückgeschaltet wird, wartet ein Klick kurz (0,3 s), ob
// noch einer kommt. Wer keine Mehrfach-Aktion für eine Richtung belegt hat (oder die Zusatzfunktionen aus hat), schaltet sofort.
export const CLICK_GAP = 300;
export const clickActs = dir => { const pre = dir > 0 ? 'clickUp' : 'clickDn'; return { 2: profile[pre + 2] ?? 'shift', 3: profile[pre + 3] ?? (dir > 0 ? 'next' : 'restart'), 4: profile[pre + 4] ?? 'shift' }; };
const tap = { dir: 0, n: 0, t: null };
export function clickTap(dir) {
  const acts = clickActs(dir), used = profile.tripleSkip !== false ? [2, 3, 4].filter(n => acts[n] && acts[n] !== 'shift') : [];
  if (!used.length) { flushTap(); bus.emit('shift', dir); return; }
  if (tap.n && tap.dir !== dir) flushTap();
  tap.dir = dir; tap.n++; clearTimeout(tap.t);
  if (tap.n >= Math.max(...used)) return flushTap(); // mehr kann nicht kommen: gleich ausführen
  tap.t = setTimeout(flushTap, CLICK_GAP);
}
function flushTap() {
  clearTimeout(tap.t); const { dir, n } = tap; tap.n = 0; tap.dir = 0; if (!n) return;
  const act = n >= 2 ? clickActs(dir)[Math.min(4, n)] : 'shift';
  if (n >= 2 && act && act !== 'shift' && profile.tripleSkip !== false) bus.emit('clickmulti', { dir, n, act });
  else for (let i = 0; i < n; i++) bus.emit('shift', dir);
}

/* ---------------- Demo-Geräte ---------------- */
export const demo = { on: false, cad: 88, effort: 1, pw: 0, hr: 70, timer: null };
export function setDemo(on) {
  demo.on = on; kv.set('demo', on); clearInterval(demo.timer);
  if (on) {
    T.ready = false;
    demo.timer = setInterval(() => {
      const now = performance.now();
      const cad = demo.cad ? demo.cad + Math.sin(now / 900) * 2.5 : 0;
      live.cadSensor = cad; live.cadT = now;
      // Demo-Trainer: ERG schafft über 300 W nur 75 % des Mehrs (wie manche Rollen), Widerstand: Watt ~ Stufe × Kadenz
      const ergW = s => s > 300 ? 300 + (s - 300) * .75 : s, L = resLimits();
      let want = control.res != null && (profile.ctrlMode === 'res' || control.target == null) && control.grade == null ? cad * (.6 + (control.res - L.min) / (L.max - L.min) * 6) : control.target != null ? ergW(control.sent ?? control.target) : (cad > 20 ? cad * 2.1 * demo.effort : 0);
      if (control.grade != null && control.target == null) want = cad > 20 ? Math.max(60, 150 + control.grade * 25) * demo.effort : 0;
      if (demo.wSet != null) want = demo.wSet; // in der Demo-Steuerung fest eingestellte Watt haben Vorrang
      if (cad < 20) want = 0;
      demo.pw += (want - demo.pw) * 0.3;
      live.power = Math.max(0, Math.round(demo.pw + (Math.random() - 0.5) * 10)); live.powerT = now;
      const hrT = 62 + live.power * 0.42; demo.hr += (hrT - demo.hr) * 0.02;
      live.hr = Math.round(demo.hr); live.hrT = now;
      bus.emit('data');
    }, 250);
    for (const k of ['trainer', 'hr', 'cad']) if (!devs[k]) set(k, 'demo');
  } else for (const k of ['trainer', 'hr', 'cad']) if (!devs[k]) set(k, 'off');
}
