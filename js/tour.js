// Interaktive Einführung in der ersten Fahrt: hebt nacheinander die wichtigsten Anzeigen hervor und erklärt sie.
// Weiter mit Tippen/Enter, Überspringen mit Esc. Später erneut über „Mehr › Einstellungen“ (ganz unten).
import { profile, saveProfile } from './state.js';
import { scene } from './scenes.js';
const STEPS = [
  { s: '#hPw', t: 'Deine Leistung', x: 'Hier siehst du deine Watt. Die Farbe zeigt die Trainingszone, der Ring füllt sich bis zu deiner FTP.' },
  { s: '#hSpd', t: 'Tempo und Strecke', x: 'Geschwindigkeit, gefahrene Kilometer und Zeit. Bergauf wirst du langsamer, im Windschatten anderer schneller.' },
  { s: '#hGear', t: 'Virtuelle Gänge', x: 'Mit ↑/↓, deinen Lenkertasten oder hier antippen schaltest du. Schwerer Gang = mehr Widerstand.' },
  { s: '#elev', t: 'Höhenprofil', x: 'Was vor dir liegt: Anstiege, Sprints und dein Standort. Gipfel und Sprints bringen XP und Bestzeiten.' },
  { s: '#mini', t: 'Karte', x: 'Die Übersicht. Antippen öffnet die große Karte – dort kannst du zoomen und an jede Stelle beamen.' },
  { s: '#riders', t: 'Mitfahrer', x: 'Wer um dich herum fährt. Echte Spieler sind hervorgehoben, Bots kannst du mit N ein- und ausblenden.' },
  { s: '#tPause', t: 'Pause', x: 'Pausiert die Fahrt (Leertaste). Sobald du wieder trittst, geht es weiter.' },
  { s: '#tMore', t: 'Mehr', x: 'Das einzige Menü der Fahrt: Widerstand, Wetter, Ton, Foto, Chat und Einstellungen. „Weitere“ zeigt den Rest.' },
  { s: '#tEnd', t: 'Beenden', x: 'Speichert die Fahrt mit Auswertung, Fotos und Bestwerten. Viel Spaß – und tritt einfach los!' },
];
let active = null;
const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]'); };
const find = (root, s) => { for (const q of [].concat(s || [])) for (const e of root.querySelectorAll(q)) if (visible(e)) return e; return null; };
// Schritt: s = Ziel (oder mehrere zur Auswahl), t/x = Texte, sc = Vorführung (scenes.js), go = Seite, die dafür geöffnet wird.
// Schritte ohne sichtbares Ziel stehen in der Mitte (nur mit mid oder go), sonst entfallen sie.
export function startTour(root = document, { onEnd, steps: list = STEPS, flag = 'tourDone', last = 'Los geht’s' } = {}) {
  if (active) return; const steps = list.filter(s => s.mid || s.go != null || find(root, s.s));
  if (!steps.length) return;
  const box = document.createElement('div'); box.className = 'tour'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<div class="tour-hole"></div><div class="tour-tip"><div class="tour-sc"></div><div aria-live="polite"><b class="tour-t"></b><p class="tour-x"></p></div><div class="tour-dots" aria-hidden="true"></div><div class="row between"><button class="btn sm ghost" data-tour="skip">Überspringen</button><span class="row"><button class="btn sm" data-tour="back">Zurück</button><button class="btn sm pri" data-tour="next">Weiter</button></span></div></div>';
  document.body.appendChild(box);
  const q = s => box.querySelector(s), tip = q('.tour-tip'); let i = 0, sc = null, run = 0, self = 0;
  const place = () => {
    const st = steps[i], hit = find(root, st.s), el = hit && ((st.near === false ? null : hit.closest('.hbox.main, .w, .hudw, .tbtn, .card')) || hit), hole = q('.tour-hole').style, pad = 6;
    const tw = Math.min(360, innerWidth - 24); tip.style.width = tw + 'px'; const th = tip.offsetHeight; let r = el?.getBoundingClientRect();
    if (r && !el.closest('#nav, .topbar')) { // Ziel ins Bild holen: passt es ganz, in die Mitte, sonst mit der Oberkante unter die Kopfzeile
      const fit = r.height < innerHeight - 120, off = fit ? r.top < 50 || r.bottom > innerHeight - 50 : Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) < innerHeight / 2;
      if (off) { el.scrollIntoView({ block: fit ? 'center' : 'start' }); if (!fit) scrollBy(0, -70); r = el.getBoundingClientRect(); }
    }
    box.classList.toggle('mid', !r);
    if (!r) { Object.assign(hole, { left: innerWidth / 2 + 'px', top: innerHeight / 2 + 'px', width: 0, height: 0 }); Object.assign(tip.style, { left: (innerWidth - tw) / 2 + 'px', top: Math.max(12, (innerHeight - th) / 2) + 'px' }); return; }
    const top = Math.max(pad, r.top), bot = Math.min(innerHeight - pad, r.bottom);
    Object.assign(hole, { left: r.left - pad + 'px', top: top - pad + 'px', width: r.width + pad * 2 + 'px', height: bot - top + pad * 2 + 'px' });
    const y = bot + 14 + th <= innerHeight - 8 ? bot + 14 : top - 14 - th >= 8 ? top - 14 - th : null, side = y == null && r.right + tw + 26 < innerWidth;
    Object.assign(tip.style, { left: (side ? r.right + 16 : y == null ? innerWidth - tw - 12 : Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2))) + 'px', top: (y ?? Math.max(8, innerHeight - th - 12)) + 'px' });
  };
  const show = async () => {
    const st = steps[i], n = ++run; sc?.stop(); sc = null;
    q('.tour-t').textContent = st.t; q('.tour-x').textContent = st.x; q('.tour-sc').replaceChildren(); tip.classList.toggle('has-sc', !!st.sc); if (st.sc) sc = scene(q('.tour-sc'), st.sc);
    q('.tour-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
    q('[data-tour="back"]').hidden = !i; q('[data-tour="skip"]').style.visibility = i === steps.length - 1 ? 'hidden' : ''; q('[data-tour="next"]').textContent = i === steps.length - 1 ? last : 'Weiter';
    q('[data-tour="next"]').focus({ preventScroll: true });
    if (st.go != null && location.hash.replace(/^#\/?/, '') !== st.go) { self = performance.now(); location.hash = '#/' + st.go; }
    place(); // Seite baut sich noch auf: kurz nachrücken
    for (const t of [120, 300, 500, 800]) { await new Promise(r => setTimeout(r, t)); if (n !== run || !active) return; place(); }
  };
  const end = () => { run++; sc?.stop(); box.remove(); document.removeEventListener('keydown', key, true); removeEventListener('resize', place); removeEventListener('hashchange', away); active = null; profile[flag] = true; saveProfile(); onEnd?.(); };
  const away = () => { if (performance.now() - self > 1500) end(); }; // selbst weggeklickt (z. B. Zurück-Taste)
  const step = d => { if (d > 0 && i === steps.length - 1) return end(); i = Math.max(0, i + d); show(); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest?.('[data-tour="skip"],[data-tour="back"]'))) { e.preventDefault(); e.stopPropagation(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (i) step(-1); } else if (e.key !== 'Tab') e.stopPropagation(); };
  box.addEventListener('click', e => { const a = e.target.closest('[data-tour]')?.dataset.tour; if (a === 'skip') end(); else if (a) step(a === 'back' ? -1 : 1); });
  document.addEventListener('keydown', key, true); addEventListener('resize', place); addEventListener('hashchange', away);
  active = box; show();
}

// Rundgang durch die App: öffnet die Bereiche selbst und zeigt die wichtigste Stelle. Start über Einrichtung, Kurs oder Hilfe.
const APP_STEPS = [
  { mid: 1, go: '', sc: 'ride', t: 'Rundgang durch die App', x: 'In einer Minute weißt du, wo alles ist.' },
  { s: ['#featR', '#cNext'], go: '', near: false, t: 'Losfahren', x: 'Deine aktuelle Strecke. Freie Fahrt startet sofort, daneben gibt es Rennen gegen Bots und Spielmodi.' },
  { s: '#nav a[data-k="workouts"]', go: 'workouts', sc: 'erg', t: 'Training', x: 'Einzelne Workouts, Trainingspläne und alle Strecken – mit Routenplaner für echte Strecken und Baukasten für eigene.' },
  { s: '.devmain', go: 'devices', sc: 'connect', t: 'Geräte', x: 'Smart-Trainer, Puls- und Trittfrequenzsensor sowie Lenkertasten verbinden. Ohne Geräte probierst du alles im Demo-Modus.' },
  { s: '#nav a[data-k="history"]', go: 'history', sc: 'save', t: 'Fahrten', x: 'Alle Fahrten mit Kalender und Auswertung, dazu Fortschritt, Bestwerte und die Saison.' },
  { s: '#nav a[data-k="lobby"]', go: 'lobby', sc: 'talk', t: 'Online', x: 'Gemeinsam fahren, Freunde, Events und Teams. Dafür brauchst du ein Konto – ohne Konto bleibt alles auf diesem Gerät.' },
  { s: ['#nav a[data-k="settings"]', '#navMore'], go: 'settings', t: 'Einstellungen', x: 'Übersicht mit Profil, Fahrt, Ton und App. Seltenes steht unter „Erweiterte Einstellungen“, oben kannst du alles durchsuchen.' },
  { s: '[data-go="learn"], #hLearn', go: 'help', sc: 'grow', t: 'Kurs und Hilfe', x: 'Unter Hilfe findest du den Kurs „Radtraining lernen“, diesen Rundgang und die ganze Anleitung.' },
  { s: '.ridebtn', go: '', t: 'Schnellstart', x: 'Sofort losfahren mit der zuletzt gewählten Strecke. Viel Spaß!' },
];
export const startAppTour = (opts = {}) => startTour(document, { steps: APP_STEPS, flag: 'appTourDone', last: 'Fertig', ...opts });
