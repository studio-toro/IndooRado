// Kurs „Radtraining lernen“: kurze Lektionen mit Vorführungen. Jeder Text ist ein eigener Schlüssel für die Übersetzung (kein HTML in den Texten).
import { esc, ZONES } from './util.js';
import { profile, sel, saveProfile, saveSel } from './state.js';
import { scene } from './scenes.js';

// Folie: [Vorführung, Titel, Text, Punkte, Besonderes]
export const LESSONS = [
  { id: 'app', i: '🚴', t: 'So funktioniert IndooRado', d: 'Verbinden, losfahren, Anzeige lesen', s: [
    ['ride', 'Radfahren zu Hause', 'Du trittst auf deinem Trainer, in der App fährst du durch eine 3D-Welt. Mehr Kraft heißt mehr Tempo, bergauf wird es schwerer.'],
    ['connect', 'Trainer verbinden', 'Stell den Trainer an und tritt kurz, damit er aufwacht. Dann unter Geräte auf Verbinden tippen und ihn in der Liste auswählen.', ['Bluetooth geht mit Chrome oder Edge.', 'Andere Apps vorher schließen: Die meisten Trainer sprechen nur mit einer App.', 'Kein Trainer da? Die Demo-Geräte zeigen dir alles ohne Hardware.']],
    ['hud', 'Die Anzeige lesen', 'Groß siehst du deine Watt. Die Farbe zeigt, wie anstrengend es gerade ist: Blau ist locker, Grün zügig, Gelb und Rot sind hart.'],
    ['gears', 'Schalten und Steigung', 'In der freien Fahrt schaltest du wie draußen. Nimm bergauf einen leichteren Gang, damit die Beine weiter rund drehen.', ['Schalten mit ↑ und ↓, am Bildschirm oder mit Lenkertasten.']],
    ['save', 'Fahrt beenden', 'Tippe auf Beenden: Die Fahrt wird gespeichert und ausgewertet. Alle Fahrten findest du im Menü unter Fahrten.'],
  ] },
  { id: 'begin', i: '🌱', t: 'Mit dem Training anfangen', d: 'Wie oft, wie lange, wie hart', s: [
    ['week', 'Lieber oft als lang', 'Zwei bis drei Fahrten pro Woche mit je 30 bis 45 Minuten reichen am Anfang völlig. Lass dazwischen einen Tag Pause.'],
    ['talk', 'Meistens locker', 'Fahr die meiste Zeit so, dass du noch in ganzen Sätzen reden kannst. Das fühlt sich fast zu leicht an, baut aber deine Ausdauer auf.', ['Kannst du nur noch einzelne Wörter sagen, bist du zu schnell.', 'Hart fahren reicht ein- bis zweimal pro Woche.']],
    ['cadence', 'Rund treten', 'Angenehm sind meist 80 bis 95 Umdrehungen pro Minute. Das schont die Knie und spart Kraft. Am Anfang dürfen es auch 70 sein.'],
    ['grow', 'Stärker wirst du in der Pause', 'Das Training setzt den Reiz, die Erholung macht dich fitter. Steigere die Zeit langsam, um höchstens etwa 10 Prozent pro Woche.', ['Schwere Beine oder schlecht geschlafen? Dann locker fahren oder pausieren.']],
    ['heart', 'Hör auf deinen Körper', 'Bei Schwindel, Brustschmerzen oder starker Atemnot sofort aufhören und ärztliche Hilfe holen.', ['Nach langer Pause, bei Vorerkrankungen oder in der Schwangerschaft vorher ärztlich fragen.']],
  ] },
  { id: 'fit', i: '🪑', t: 'Sitz und Ausrüstung', d: 'Sattelhöhe, Ventilator, Trinken', s: [
    ['fit', 'Sattelhöhe', 'Setz die Ferse aufs Pedal: Ganz unten soll das Bein gerade sein. Mit dem Fußballen auf dem Pedal bleibt dann ein leichter Knick im Knie.', ['Wackelt das Becken, ist der Sattel zu hoch.', 'Drückt es vorn am Knie, ist er oft zu tief.']],
    ['kit', 'Kühl bleiben', 'Drinnen fehlt der Fahrtwind. Stell einen Ventilator vor dich, leg ein Handtuch über den Lenker und eine Trinkflasche bereit.', ['Trink regelmäßig kleine Schlucke, etwa eine Flasche pro Stunde.']],
    ['warm', 'Ein- und Ausrollen', 'Beginne jede Fahrt mit 5 bis 10 Minuten locker und hör genauso auf. In den Workouts ist das schon eingebaut.'],
  ] },
  { id: 'zones', i: '⚡', t: 'Watt, FTP und Zonen', d: 'Die wichtigsten Begriffe einfach erklärt', s: [
    ['hud', 'Was sind Watt?', 'Watt zeigen, wie viel Leistung du aufs Pedal bringst. Anders als der Puls reagiert der Wert sofort auf jeden Tritt.'],
    ['ftp', 'Was ist die FTP?', 'Die FTP ist die Leistung, die du etwa eine Stunde lang durchhalten könntest. Nach ihr richten sich alle Workouts, deshalb passen sie genau zu dir.', ['W/kg ist die FTP geteilt durch dein Gewicht. Das zählt vor allem am Berg.']],
    [null, 'Deine Zonen', 'Schieb den Regler und sieh, wie sich das anfühlt.', null, 'zones'],
  ] },
  { id: 'ftp', i: '🎯', t: 'Der FTP-Test', d: 'Welcher Test, Vorbereitung, Ablauf', s: [
    ['ftp', 'Warum testen?', 'Mit der richtigen FTP sind Workouts weder zu leicht noch zu schwer. Für die ersten Fahrten reicht die Schätzung. Mach den Test, wenn du dich nach ein bis zwei Wochen sicher fühlst.'],
    ['ramp', 'Rampentest: gut für den Anfang', 'Jede Minute wird es etwas schwerer, bis du nicht mehr kannst. Wirklich hart sind nur die letzten Minuten. Meist ist er nach 15 bis 25 Minuten vorbei.'],
    ['t20', '20-Minuten-Test: für Erfahrene', 'Nach dem Aufwärmen fährst du 20 Minuten so hart, wie du es gleichmäßig schaffst. Das braucht Übung beim Einteilen. Insgesamt dauert er etwa 60 Minuten.'],
    ['prep', 'Gut vorbereitet', 'So wird dein Ergebnis verlässlich:', ['Am Tag davor nur locker fahren oder ausruhen.', 'Etwa zwei Stunden vorher leicht essen und genug trinken.', 'Ventilator an und 10 Minuten einfahren, damit auch der Trainer warm ist.', 'Immer denselben Test nehmen, dann kannst du vergleichen.']],
    ['cadence', 'Während des Tests', 'Tritt gleichmäßig mit 80 bis 95 Umdrehungen. Bekommst du die Beine nicht mehr schnell genug herum, ist der Rampentest geschafft: Tippe auf Beenden.', ['Du darfst jederzeit abbrechen.']],
    ['save', 'Danach', 'Die Zusammenfassung zeigt deine neue FTP. Mit einem Tipp übernimmst du sie, und alle Workouts passen sich an. Wiederhole den Test alle 4 bis 6 Wochen.', null, [['w-ramp', 'Rampentest starten'], ['w-ftp20', '20-Minuten-Test starten']]],
  ] },
  { id: 'wo', i: '🏋️', t: 'Dein erstes Workout', d: 'ERG, Trittfrequenz, Intensität', s: [
    ['erg', 'Der Trainer hält die Watt', 'In Workouts läuft der ERG-Modus: Der Trainer stellt den Widerstand so ein, dass deine Watt stimmen. Du musst nicht schalten, nur weitertreten.'],
    ['cadence', 'Immer in Bewegung bleiben', 'Trittst du langsamer, macht der Trainer schwerer. Halte deshalb die Trittfrequenz und erhöhe sie kurz vor einem harten Abschnitt ein wenig.'],
    ['warm', 'Zu schwer? Kein Problem', 'Du kannst die Intensität während der Fahrt senken oder einen Abschnitt überspringen. Ein leichteres Workout, das du schaffst, bringt mehr als ein abgebrochenes.', null, [['w-easy', 'Lockeres Workout starten']]],
  ] },
  { id: 'plan', i: '📅', t: 'Dranbleiben mit Plan', d: 'Trainingsplan, Fortschritt, Motivation', s: [
    ['plan', 'Ein Plan denkt für dich', 'Er sagt dir, was als Nächstes dran ist, und steigert dich Schritt für Schritt. Für den Anfang passt „Erste Schritte“ mit 3 Fahrten pro Woche.'],
    ['grow', 'Fortschritt sehen', 'Unter Fahrten siehst du Fitness, Ermüdung und Frische. Die Fitness steigt über Wochen. Fällt die Frische stark, plane einen ruhigen Tag ein.'],
    ['ride', 'Bleib dran', 'Missionen, Bestzeiten, Weltreise und gemeinsame Fahrten halten dich bei Laune. Fällt eine Woche aus, steig einfach locker wieder ein.', null, [['#/plans', 'Trainingsplan wählen']]],
  ] },
];
export const GLOSSARY = [
  ['Watt', 'Deine Leistung am Pedal, in jedem Moment.'], ['FTP', 'Leistung, die du etwa eine Stunde halten kannst.'], ['W/kg', 'Watt geteilt durch Körpergewicht.'],
  ['ERG', 'Der Trainer hält die Zielwatt von selbst.'], ['Kadenz', 'Trittfrequenz: Umdrehungen pro Minute.'], ['Sweet Spot', 'Zügig, aber noch gut machbar: knapp unter der FTP.'],
  ['TSS', 'Punkte für die Belastung: eine Stunde an der FTP sind 100.'], ['VO2max', 'Sehr harte Abschnitte von wenigen Minuten.'],
];
const FEEL = ['Ganz leicht, zum Erholen', 'Locker, Reden geht gut', 'Zügig, Reden in kurzen Sätzen', 'Hart, nur noch einzelne Wörter', 'Sehr hart, wenige Minuten möglich', 'Kaum zwei Minuten möglich', 'Voller Sprint, nur Sekunden'];
const done = () => profile.learn || {};
export const lessonDone = id => !!done()[id];
export const learnCount = () => LESSONS.filter(l => lessonDone(l.id)).length;

/* ---------- Aus der Radgewohnheit eine vorsichtige FTP schätzen ---------- */
export const HABITS = [['Selten oder nie', 1.6], ['Ab und zu', 2.1], ['Jede Woche', 2.6], ['Mehrmals pro Woche', 3.1]];
export const guessFtp = (kg, wkg) => Math.max(60, Math.round((kg || 75) * wkg / 5) * 5);

function zoneBox(el) {
  const ftp = profile.ftp;
  el.innerHTML = `<div class="lzb"><b class="num lzw"></b><span class="lzn"></span><small class="lzf"></small></div><input type="range" min="40" max="160" value="65" aria-label="Leistung"><div class="lzbar">${ZONES.slice(0, 6).map((z, i) => `<i style="flex:${[15, 20, 15, 15, 15, 40][i]};background:${z.c}"></i>`).join('')}</div><p class="small muted">Berechnet mit deiner FTP von ${ftp} W</p>`;
  const r = el.querySelector('input'), upd = () => { const f = r.value / 100, i = ZONES.findIndex(z => f < z.max); el.querySelector('.lzw').textContent = Math.round(ftp * f) + ' W'; el.querySelector('.lzn').textContent = ZONES[i].n; el.querySelector('.lzf').textContent = FEEL[i]; el.style.setProperty('--zc', ZONES[i].c); };
  r.oninput = upd; upd();
}

// Lektion als Vollbild-Folge; onEnd(fertig)
let cur = null;
export function openLesson(id, { onEnd } = {}) {
  cur?.(false); const L = LESSONS.find(l => l.id === id); if (!L) return;
  const back = document.activeElement, w = document.createElement('div'); w.className = 'modal on lesson'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', L.t);
  document.body.append(w); let i = 0, sc = null;
  const next = LESSONS[LESSONS.indexOf(L) + 1];
  const show = () => {
    const [sn, t, x, pts, sp] = L.s[i], end = i === L.s.length - 1; sc?.stop();
    w.innerHTML = `<div class="card dlg lcard"><div class="row between"><span class="small muted">${L.i} <span>${esc(L.t)}</span></span><button class="btn xs ghost" data-l="x" aria-label="Schließen">✕</button></div>
      <div class="obsteps" aria-hidden="true">${L.s.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</div>
      ${sn ? '<div class="lscene"></div>' : ''}<div class="lbody" aria-live="polite"><h2>${esc(t)}</h2><p>${esc(x)}</p>${pts ? `<ul class="lpts">${pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}${sp === 'zones' ? '<div class="lzones"></div>' : ''}
      ${Array.isArray(sp) ? `<div class="lact">${sp.map(([go, l]) => `<button class="btn" data-go="${go}">▶ <span>${esc(l)}</span></button>`).join('')}</div>` : ''}</div>
      <div class="row between lnav"><button class="btn" data-l="back" ${i ? '' : 'disabled'}>Zurück</button><button class="btn pri" data-l="next">${end ? (next ? 'Nächste Lektion' : 'Fertig') : 'Weiter'}</button></div></div>`;
    if (sn) sc = scene(w.querySelector('.lscene'), sn); if (sp === 'zones') zoneBox(w.querySelector('.lzones'));
    w.querySelector('[data-l=next]').focus({ preventScroll: true });
    if (end) { profile.learn = { ...done(), [L.id]: 1 }; saveProfile(); }
  };
  const close = ok => { sc?.stop(); w.remove(); cur = null; document.removeEventListener('keydown', key, true); removeEventListener('hashchange', away); back?.focus?.({ preventScroll: true }); onEnd?.(ok); };
  const away = () => close(false);
  const step = d => { if (d < 0) { if (i) { i--; show(); } return; } if (i < L.s.length - 1) { i++; show(); return; } const e = onEnd; if (next) { onEnd = null; close(true); openLesson(next.id, { onEnd: e }); } else close(true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } else if (e.target.type !== 'range' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowRight' ? 1 : -1); } };
  w.addEventListener('click', e => {
    const g = e.target.closest('[data-go]')?.dataset.go;
    if (g) { close(true); if (g[0] === '#') location.hash = g; else { sel.workoutId = g; saveSel(); location.hash = '#/ride'; } return; }
    const a = e.target.closest('[data-l]')?.dataset.l; if (a === 'x') close(false); else if (a) step(a === 'next' ? 1 : -1);
  });
  let tx = null; w.addEventListener('touchstart', e => { tx = e.target.type === 'range' ? null : e.touches[0].clientX; }, { passive: true });
  w.addEventListener('touchend', e => { if (tx == null) return; const d = e.changedTouches[0].clientX - tx; tx = null; if (Math.abs(d) > 60) { if (d < 0 && i === L.s.length - 1) return; step(d < 0 ? 1 : -1); } }, { passive: true });
  document.addEventListener('keydown', key, true); addEventListener('hashchange', away); cur = close; show();
}

/* ---------- Karte „Deine ersten Schritte“ auf der Startseite (nur nach einer neuen Einrichtung) ---------- */
export function starterHtml(rides, hasPlan) {
  if (!profile.starter || profile.kid) return '';
  const T = [[lessonDone('app') && lessonDone('begin'), 'Grundlagen lernen', 'Zwei kurze Lektionen', 'learn'], [rides.length > 0, 'Erste Fahrt', '15 Minuten locker reichen', 'ride'], [rides.length > 2 || hasPlan, 'Regelmäßig fahren', 'Trainingsplan wählen oder 3 Fahrten machen', 'plans'], [rides.some(r => r.test), 'FTP-Test', 'Nach ein bis zwei Wochen', 'ftp']];
  const n = T.filter(t => t[0]).length; if (n === T.length) return '';
  const nx = T.findIndex(t => !t[0]);
  return `<section class="card starter"><div class="row between"><h2>Deine ersten Schritte</h2><span class="row"><span class="small muted num">${n} / ${T.length}</span><button class="btn xs ghost" data-starter="off" aria-label="Ausblenden" title="Ausblenden">✕</button></span></div>
    <div class="stlist">${T.map(([ok, t, d, k], i) => `<button class="strow ${ok ? 'ok' : i === nx ? 'nx' : ''}" data-starter="${k}"><span class="stc">${ok ? '✓' : i + 1}</span><span><b>${t}</b><small class="muted">${d}</small></span><span class="stgo" aria-hidden="true">›</span></button>`).join('')}</div></section>`;
}
export function starterClick(k, again) {
  if (k === 'off') { profile.starter = false; saveProfile(); again(); }
  else if (k === 'learn') openLesson(lessonDone('app') ? 'begin' : 'app', { onEnd: again });
  else if (k === 'ftp') openLesson('ftp', { onEnd: again });
  else if (k === 'plans') location.hash = '#/plans';
  else { sel.workoutId = null; saveSel(); location.hash = '#/ride'; }
}
