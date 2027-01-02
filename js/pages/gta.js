// GTA San Andreas: Verbindung zur GTA-Seite auf diesem PC (nur mit Freischaltung durch einen Admin, siehe js/app.js und js/gtalink.js)
import { bus } from '../util.js';
import { link, allow, allowed, revoke, start, GTA_ORIGIN } from '../gtalink.js';
import * as H from '../gtahandy.js'; // schon geladen, damit Vollbild und Sensoren direkt am Klick hängen

let off = null;
export function leave() { off?.(); off = null; if (!/^#\/gta\b/.test(location.hash)) H.close(); } // neu gezeichnet (z. B. nach dem Abgleich): Fernbedienung bleibt offen
const TXT = {
  warten: ['Warte auf die GTA-Seite …', ''],
  frage: ['GTA-Seite verbinden?', 'Sie liest FTP, Gewicht, Workouts, Trainingsplan und Fahrten und speichert deine GTA-Fahrten hier. Dein Login bekommt sie nicht.'],
  abgleich: ['Hole deinen aktuellen Stand …', ''],
  uebertragen: ['Übertrage Daten …', ''],
  fertig: ['Alles abgeglichen', 'Das Fenster schließt sich von selbst.'],
  fehler: ['Das hat nicht geklappt', ''],
  fern: ['Warte auf dein Handy …', 'Öffne dort IndooRado und dann Einstellungen › GTA San Andreas › Fernbedienung öffnen.'],
};
export async function render(el) {
  off?.(); off = null; start(); const popup = !!window.opener;
  el.innerHTML = `<section class="pagehead"><h1>GTA San Andreas</h1><p class="muted">Fahr mit deiner Rolle durch San Andreas. Workouts, Trainingsplan und Fahrten bleiben mit IndooRado verbunden.</p></section>
    ${popup ? '' : `<section class="card form" id="gtaFern"><h2>Handy als Fernbedienung</h2><p>Lenken, bremsen, schalten und Workouts steuern, auf Wunsch lenkt das Handy am Lenker mit. Beide Geräte brauchen dasselbe Konto.</p>
      <ol><li>Klick am PC auf der GTA-Seite auf „Handy verbinden“.</li><li>Öffne hier auf dem Handy die Fernbedienung.</li></ol><div class="row"><button class="btn pri" id="gtaRemote">Fernbedienung öffnen</button></div></section>`}
    <section class="card form" id="gtaLink" aria-live="polite"></section>
    <section class="card"><h2>So geht es</h2><ol><li>Starte „start.bat“ von IndooRado GTA auf diesem PC.</li><li>Klick auf der GTA-Seite auf „Jetzt abgleichen“.</li><li>Erlaube die Verbindung einmal. Danach gleicht jede beendete Fahrt automatisch ab.</li></ol>
      <p class="small muted">GTA-Fahrten zählen für Fitness, Form und Statistik, bringen aber keine XP. FTP, Gewicht und Trainingsplan änderst du in IndooRado.</p></section>`;
  const rb = el.querySelector('#gtaRemote'); if (rb) rb.onclick = () => H.open();
  const box = el.querySelector('#gtaLink');
  const draw = async () => {
    const ok = await allowed(), t = link.state !== 'fern' ? TXT[link.state] : !link.page ? ['Die GTA-Seite antwortet nicht mehr.', ''] : link.handy ? ['Handy verbunden', link.direct ? 'Direkt verbunden. Lass dieses Fenster offen, es darf hinter dem Spiel liegen.' : 'Über den Server verbunden. Lass dieses Fenster offen, es darf hinter dem Spiel liegen.'] : TXT.fern; if (!box.isConnected) return;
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
