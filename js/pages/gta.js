// GTA San Andreas: Verbindung zur GTA-Seite auf diesem PC (nur mit Freischaltung durch einen Admin, siehe js/app.js und js/gtalink.js)
import { bus } from '../util.js';
import { link, allow, allowed, revoke, start, GTA_ORIGIN } from '../gtalink.js';

let off = null;
export function leave() { off?.(); off = null; }
const TXT = {
  warten: ['Warte auf die GTA-Seite …', ''],
  frage: ['GTA-Seite verbinden?', 'Sie liest FTP, Gewicht, Workouts, Trainingsplan und Fahrten und speichert deine GTA-Fahrten hier. Dein Login bekommt sie nicht.'],
  abgleich: ['Hole deinen aktuellen Stand …', ''],
  uebertragen: ['Übertrage Daten …', ''],
  fertig: ['Alles abgeglichen', 'Das Fenster schließt sich von selbst.'],
  fehler: ['Das hat nicht geklappt', ''],
};
export async function render(el) {
  leave(); start();
  el.innerHTML = `<section class="pagehead"><h1>GTA San Andreas</h1><p class="muted">Fahr mit deiner Rolle durch San Andreas. Workouts, Trainingsplan und Fahrten bleiben mit IndooRado verbunden.</p></section>
    <section class="card form" id="gtaLink" aria-live="polite"></section>
    <section class="card"><h2>So geht es</h2><ol><li>Starte „start.bat“ von IndooRado GTA auf diesem PC.</li><li>Klick auf der GTA-Seite auf „Jetzt abgleichen“.</li><li>Erlaube die Verbindung einmal. Danach gleicht jede beendete Fahrt automatisch ab.</li></ol>
      <p class="small muted">GTA-Fahrten zählen für Fitness, Form und Statistik, bringen aber keine XP. FTP, Gewicht und Trainingsplan änderst du in IndooRado.</p></section>`;
  const box = el.querySelector('#gtaLink');
  const draw = async () => {
    const ok = await allowed(), t = TXT[link.state]; if (!box.isConnected) return;
    const btn = (id, l, c = '') => `<button class="btn ${c}" id="${id}">${l}</button>`;
    box.dataset.state = link.state;
    box.innerHTML = t ? `<h2></h2><p></p>${link.state === 'fertig' ? '<p class="small muted"></p>' : ''}<div class="row">${link.state === 'frage' ? btn('gtaOk', 'Verbinden', 'pri') + btn('gtaNo', 'Abbrechen', 'ghost') : link.state === 'fehler' ? btn('gtaOk', 'Nochmal versuchen', 'pri') : ''}</div>`
      : `<h2>${ok ? 'Verbindung erlaubt' : 'Noch nicht verbunden'}</h2><div class="row"><a class="btn" href="${GTA_ORIGIN}" target="_blank" rel="noopener">GTA-Seite öffnen</a>${ok ? btn('gtaOff', 'Erlaubnis entfernen', 'ghost') : ''}</div>`;
    if (t) { box.querySelector('h2').textContent = t[0]; box.querySelector('p').textContent = link.text || t[1]; const s = box.querySelector('p.small'); if (s) s.textContent = `Neue GTA-Fahrten: ${link.added}`; }
    const on = (id, f) => { const b = box.querySelector('#' + id); if (b) b.onclick = f; };
    on('gtaOk', allow); on('gtaNo', () => window.close()); on('gtaOff', revoke);
  };
  off = bus.on('gtalink', draw); await draw();
}
