// Übersicht der Einstellungen: wenige Gruppen, jede Zeile führt zu einer kurzen Seite. Seltenes steckt unter „Erweitert“.
const GROUPS = [
  ['Ich', [['profile', '👤', 'Profil', 'Name, FTP, Gewicht, Puls, Familie'], ['avatar', '🎨', 'Avatar', 'Trikot, Helm, Rad und Begleittier'], ['account', '🔐', 'Konto', 'Anmeldung, Abgleich, Sicherheit']]],
  ['Fahren', [['ridesettings', '🚴', 'Fahrt', 'Widerstand, Bild, Spielwelt, Mitfahrer, Workouts'], ['sound', '🔊', 'Ton', 'Lautstärke, Musik, Sprachansagen'], ['devices', '🔌', 'Geräte', 'Trainer, Puls, Lenkertasten']]],
  ['App', [['appsettings', '💾', 'App & Daten', 'Sprache, Aussehen, Schrift, Sicherung'], ['notify', '🔔', 'Mitteilungen & Privatsphäre', 'Was dich erreicht und wer dich findet'], ['connect', '🔗', 'Verbindungen', 'Strava und Cloud-Speicher'], ['gta', '🎮', 'GTA San Andreas', 'Fahrten, Workouts und Plan mit dem Spiel abgleichen']]],
  ['Mehr', [['advanced', '⚙️', 'Erweiterte Einstellungen', 'Alle Feinheiten, nach Themen sortiert'], ['help', '❓', 'Hilfe', 'Kurs, Rundgang und Anleitung']]],
];
export async function render(el) {
  const kid = document.body.classList.contains('kidmode'), gta = !kid && document.documentElement.classList.contains('gtaok'); // GTA nur mit Freischaltung durch einen Admin
  el.innerHTML = '<section class="pagehead"><h1>Einstellungen</h1></section><div class="sethub">' + GROUPS.map(([t, rows]) => `<section><h2>${t}</h2><div class="setlist">${rows.filter(r => !(kid && r[0] === 'account') && (r[0] !== 'gta' || gta)).map(([k, i, l, d]) => `<a href="#/${k}" data-k="${k}"><span class="seti" aria-hidden="true">${i}</span><span class="sett"><b>${l}</b><small>${d}</small></span><i class="setgo" aria-hidden="true">›</i></a>`).join('')}</div></section>`).join('') + '</div>';
}
