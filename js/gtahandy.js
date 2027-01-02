// GTA-Fernbedienung auf dem Handy: bildschirmfüllend über der App, steuert das Spiel über js/gtafern.js
import { appFullscreen } from './util.js';
import { Fern } from './gtafern.js';
import { BarSensor } from './gtalenken.js';
import { remote } from './tv.js';

const store = { get(k) { try { return JSON.parse(localStorage.getItem('vvGtaH_' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('vvGtaH_' + k, JSON.stringify(v)); } catch (e) { } } };
const COLORS = ['#56606a', '#9aa39a', '#4aa0f0', '#5acf7a', '#f5c83c', '#ff8c3d', '#f04a4a', '#b06cf0'];
const HTML = `<section class="gh-info"><div class="gh-w gh-out">–</div><div class="gh-kmh gh-out">–</div><div class="gh-bar" aria-hidden="true"><i></i></div><div class="gh-state" role="status">Suche den PC …</div></section>
  <button class="gh-radar" aria-label="Lenkung einstellen"><span class="gh-road"></span><svg class="gh-arrow" viewBox="-50 -50 100 100"><path d="M0-44 32 38 0 20-32 38z"/></svg><span class="gh-n">Lenkung</span></button>
  <section class="gh-wo" hidden><div class="gh-top"><span class="gh-name"></span><span class="gh-left"></span></div><div class="gh-big gh-out"><span class="gh-goal"></span><span class="gh-time"></span></div><canvas aria-hidden="true"></canvas>
    <div class="gh-set"><button data-cmd="wo-prev">Zurück</button><button data-cmd="wo-pause" class="gh-pause">Pause</button><button data-cmd="wo-next">Weiter</button><button data-cmd="wo-">−2 %</button><button data-cmd="wo+">+2 %</button></div></section>
  <section class="gh-extra"><button data-cmd="pilot" class="gh-pilot">Autopilot</button><button data-cmd="wo-start" class="gh-start">Workout</button><button data-key="1">Ansicht</button><button data-key="2">Klingel</button><button data-key="4">Absteigen</button><button class="gh-close">Schließen</button></section>
  <section class="gh-gears gh-set"><button data-cmd="gear-">Leichter</button><div class="gh-gear"><span><span class="gh-g">0</span><small>Gang</small></span></div><button data-cmd="gear+">Schwerer</button></section>
  <section class="gh-drive gh-set"><button data-steer="-1"><svg viewBox="0 0 24 24"><path d="M15 3 5 12l10 9z"/></svg><span>Links</span></button><button class="gh-brake">Bremse</button><button data-steer="1"><svg viewBox="0 0 24 24"><path d="m9 3 10 9-10 9z"/></svg><span>Rechts</span></button></section>
  <dialog class="gh-dlg"><h2></h2><p></p><button class="gh-go"></button><button class="gh-center">Nur Mitte neu setzen</button><button class="gh-swap">Links und rechts tauschen</button><button class="gh-off">Mit Tasten lenken</button></dialog>`;
let quit = null;
export const isOpen = () => !!quit;
export function close() { quit?.(); }
const css = () => new Promise(res => { if (document.querySelector('#gtahCss')) return res(); const l = Object.assign(document.createElement('link'), { id: 'gtahCss', rel: 'stylesheet', href: 'css/gtahandy.css', onload: res, onerror: res }); document.head.append(l); });

// Aus einem Klick heraus öffnen: Vollbild, Bildschirmsperre und Sensoren brauchen ihn
export async function open() {
  if (quit) return; quit = () => { };
  const fs = appFullscreen() || document.fullscreenElement ? null : document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { });
  await css();
  const root = document.createElement('div'), $ = s => root.querySelector(s), all = s => root.querySelectorAll(s), ac = new AbortController(), listen = (t, e, f) => t.addEventListener(e, f, { signal: ac.signal });
  root.className = 'gtah'; root.innerHTML = HTML; document.body.append(root); document.body.classList.add('gtahon');
  const bar = new BarSensor(store.get('lenker')), steerHeld = new Set();
  let useBar = false, swap = !!store.get('tausch'), held = 0, brake = 0, keys = 0, cmds = [], view = null, game = false, viewT = 0, lastMotion = 0, barOk = false, wasHeld = false, lastMsg = '', lastT = 0, wake = null, drawn;

  /* ---------- Verbindung ---------- */
  const fern = new Fern(false, d => { view = d?.view && typeof d.view === 'object' ? d.view : null; game = !!d?.game; viewT = Date.now(); paint(); }, () => { if (!fern?.on) view = null; paint(); });
  const sensorOn = () => useBar && bar.ready && performance.now() - lastMotion < 500;
  const steer = () => held ? Math.sign(held) : sensorOn() ? Math.round(bar.steer * (swap ? -1 : 1) * 100) / 100 : null; // Tasten vor Lenker
  function send(now = false) {
    if (!fern.on) { cmds = []; return; }
    const s = steer(), state = { steer: s ?? (wasHeld ? 0 : null), brake, keys }, msg = JSON.stringify(state), t = Date.now(), gap = t - lastT;
    const urgent = now || cmds.length, changed = msg !== lastMsg; // Lenkwinkel: direkt 20-mal, über den Server höchstens 7-mal je Sekunde
    if (!(urgent && (changed || cmds.length)) && !(changed && gap >= (fern.direct ? 45 : 140)) && gap < (fern.direct ? 250 : 500)) return;
    lastMsg = msg; lastT = t; wasHeld = s != null; fern.send({ ...state, cmds }); cmds = [];
  }

  /* ---------- Tasten ---------- */
  const buzz = () => navigator.vibrate?.(12);
  function hold(el, down, up) {
    const pointers = new Set(), end = e => { if (!pointers.delete(e.pointerId) || pointers.size) return; el.classList.remove('down'); up(); send(true); };
    listen(el, 'pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { } const first = !pointers.size; pointers.add(e.pointerId); if (!first) return; el.classList.add('down'); buzz(); down(); send(true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(el, t, end);
    listen(el, 'click', e => { if (e.detail) return; down(); send(true); setTimeout(() => { up(); send(true); }, 250); }); // Tastatur, Vorlesehilfe
  }
  for (const b of all('[data-steer]')) { const d = +b.dataset.steer, set = () => { held = [...steerHeld].reduce((a, v) => a + v, 0); }; hold(b, () => { steerHeld.add(d); set(); }, () => { steerHeld.delete(d); set(); }); }
  hold($('.gh-brake'), () => { brake = 1; }, () => { brake = 0; });
  for (const b of all('[data-cmd]')) hold(b, () => cmds.push(b.dataset.cmd), () => { });
  for (const b of all('[data-key]')) { const k = +b.dataset.key; let t = 0; hold(b, () => { keys |= k; t = performance.now(); }, () => { setTimeout(() => { keys &= ~k; send(true); }, Math.max(0, 200 - (performance.now() - t))); }); } // kurze Tipper lang genug halten
  listen(root, 'contextmenu', e => e.preventDefault());

  /* ---------- Lenken mit dem Lenker ---------- */
  const dlg = $('.gh-dlg'), say = (a, b) => { dlg.querySelector('h2').textContent = a; dlg.querySelector('p').textContent = b; };
  const guide = () => { if (!useBar || !dlg.open) return; if (bar.phase === 'still') say('Lenker gerade', 'Stell den Lenker gerade und halte ihn zwei Sekunden still.'); else if (bar.phase === 'turn') say('Jetzt ganz nach links', 'Dreh den Lenker ganz nach links und halte ihn dort kurz.'); };
  const motion = e => {
    const g = e.accelerationIncludingGravity, r = e.rotationRate, now = performance.now(); if (g?.x == null || r?.alpha == null) return;
    const dt = lastMotion ? (now - lastMotion) / 1000 : 0; lastMotion = now; bar.update([r.alpha, r.beta, r.gamma], [g.x, g.y, g.z], dt);
    if (bar.learned) { bar.learned = false; store.set('lenker', bar.cal); buzz(); }
    if (bar.ready && !barOk) { barOk = true; buzz(); say('Fertig', bar.cal.tilt ? 'Dreh den Lenker zurück. Die Mitte hält sich von selbst.' : 'Dreh den Lenker zurück. Die Mitte kann bei deinem Lenker mit der Zeit wandern. Tippe dann auf den Kreis und setze sie neu.'); setTimeout(() => dlg.close(), 2500); } else if (!bar.ready) { barOk = false; guide(); }
  };
  async function sensors() {
    if (!window.DeviceMotionEvent) return 'Dieses Handy gibt keine Bewegungsdaten heraus.';
    try { if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') return 'Der Zugriff auf die Bewegungssensoren wurde abgelehnt. Lade die Seite neu und erlaube ihn.'; } catch (e) { return 'Der Zugriff auf die Bewegungssensoren ist nicht möglich.'; }
    removeEventListener('devicemotion', motion); listen(window, 'devicemotion', motion);
    const t = performance.now(); while (performance.now() - t < 1500) { await new Promise(r => setTimeout(r, 100)); if (lastMotion > t) return ''; }
    return 'Es kommen keine Sensordaten. Öffne die Seite in Chrome oder Safari.';
  }
  const buttons = () => { $('.gh-center').hidden = !bar.cal; $('.gh-off').hidden = !useBar; $('.gh-go').textContent = bar.cal ? 'Lenker neu einrichten' : 'Lenker einrichten'; };
  const useSensor = async learn => { const bad = await sensors(); if (bad) { useBar = false; return say('Geht hier nicht', bad); } useBar = true; barOk = false; store.set('sensor', true); bar.center(learn); guide(); buttons(); };
  const setup = () => { say('Lenken mit dem Lenker', 'Befestige das Handy fest am Lenker. Dann misst es den Lenkeinschlag. Ohne Sensor lenkst du mit den Tasten.'); buttons(); dlg.showModal(); };
  $('.gh-radar').onclick = setup; $('.gh-go').onclick = () => useSensor(true); $('.gh-center').onclick = () => useSensor(false);
  $('.gh-swap').onclick = () => { swap = !swap; store.set('tausch', swap); say('Getauscht', 'Links und rechts sind für den Lenker jetzt vertauscht.'); };
  $('.gh-off').onclick = () => { useBar = false; store.set('sensor', false); removeEventListener('devicemotion', motion); dlg.close(); };
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };

  /* ---------- Anzeige ---------- */
  const N = (v, n = 0) => Number.isFinite(+v) ? (+v).toFixed(n).replace('.', ',') : '–', S = v => String(v ?? '').slice(0, 60);
  function paint() {
    if (!root.isConnected) return; const v = view, w = v?.watts == null ? null : N(v.watts);
    $('.gh-state').textContent = !fern.on ? fern.busy ? 'Ein anderes Handy steuert schon' : remote.err ? 'Keine Verbindung zum Server' : 'Suche den PC …' : !game ? 'Warte auf GTA oder ein Fahrrad' : fern.direct ? 'Direkt verbunden' : 'Über den Server verbunden';
    const W = $('.gh-w'); W.textContent = w == null ? '–' : w + ' W'; if (w != null && w.length < 4) { const z = document.createElement('span'); z.textContent = '0'.repeat(4 - w.length); W.prepend(z); }
    $('.gh-kmh').textContent = v ? `${N(v.kmh)} km/h  ${N(v.grade, 1)} %` + (v.hr ? `  ♥ ${N(v.hr)}` : '') : '–';
    $('.gh-bar i').style.width = v ? Math.min(100, (+v.watts || 0) / (+v.ftp || 200) / 1.3 * 100) + '%' : 0;
    $('.gh-g').textContent = v ? (v.gear > 0 ? '+' : '') + N(v.gear) : '–'; $('.gh-pilot').classList.toggle('on', !!v?.auto);
    const L = Array.isArray(v?.wo) && v.wo.length > 10 ? v.wo : null; $('.gh-wo').hidden = !L; $('.gh-start').hidden = !!L; if (!L) return;
    $('.gh-wo').style.borderColor = $('.gh-goal').style.color = COLORS[+L[3]] || '#fff';
    $('.gh-name').textContent = `${S(L[0])} (${S(L[1])})`; $('.gh-left').textContent = `${S(L[7])} · ${S(L[8])}`; $('.gh-goal').textContent = S(L[2]); $('.gh-time').textContent = S(L[4]); $('.gh-pause').textContent = v.state === 'pause' ? 'Los' : 'Pause';
    const c = $('canvas'), d = devicePixelRatio || 1, cw = c.width = c.clientWidth * d, H = c.height = c.clientHeight * d, x = c.getContext('2d'), cols = String(L[10]).slice(0, 400), n = cols.length >> 1;
    for (let i = 0; i < n; i++) { x.globalAlpha = i / n * 1000 < L[9] ? .35 : 1; x.fillStyle = COLORS[cols[i * 2 + 1]] || COLORS[0]; const h = (cols.charCodeAt(i * 2) - 48) / 40 * H; x.fillRect(Math.floor(i * cw / n), H - h, Math.ceil(cw / n), h); }
    x.globalAlpha = 1; x.fillStyle = '#fff'; x.fillRect(L[9] / 1000 * cw - d, 0, 2 * d, H);
  }
  const timer = setInterval(() => { send(); if (view && Date.now() - viewT > 4000) { view = null; paint(); } const s = steer() ?? 0; if (s !== drawn) { drawn = s; $('.gh-arrow').style.transform = `rotate(${s * 70}deg)`; $('.gh-road').style.transform = `rotate(${-s * 20}deg)`; } }, 50), slow = setInterval(paint, 1000);

  const awake = async () => { try { if (!wake || wake.released) wake = await navigator.wakeLock?.request('screen'); } catch (e) { } };
  listen(document, 'visibilitychange', () => { if (document.hidden) { held = brake = keys = 0; steerHeld.clear(); all('.down').forEach(b => b.classList.remove('down')); send(true); } else awake(); });
  quit = () => { quit = null; held = brake = keys = 0; send(true); fern.close(); ac.abort(); clearInterval(timer); clearInterval(slow); wake?.release?.().catch(() => { }); root.remove(); document.body.classList.remove('gtahon'); if (fs && document.fullscreenElement) document.exitFullscreen?.().catch(() => { }); };
  $('.gh-close').onclick = close; awake(); paint();
  if (store.get('sensor') && bar.cal) { setup(); say('Lenker wieder benutzen?', 'Lenker gerade stellen und die Mitte setzen.'); }
}
