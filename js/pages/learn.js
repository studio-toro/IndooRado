// Seite „Radtraining lernen“: Übersicht der Lektionen und kleine Begriffserklärung
import { esc } from '../util.js';
import { LESSONS, GLOSSARY, openLesson, lessonDone, learnCount } from '../learn.js';
import { scene } from '../scenes.js';
let sc = null;
export async function render(el, [id] = []) {
  const draw = () => {
    sc?.stop(); const n = learnCount(), nx = LESSONS.find(l => !lessonDone(l.id)) || LESSONS[0];
    el.innerHTML = `<section class="card learnhead"><div class="lscene"></div><div class="lhtxt"><h1>Radtraining lernen</h1><p class="muted">Kurze Lektionen für den Einstieg: App, Training und FTP-Test.</p>
      <div class="lprog"><i style="width:${n / LESSONS.length * 100}%"></i></div><div class="row"><button class="btn pri" data-les="${nx.id}">${n === 0 ? 'Loslegen' : n === LESSONS.length ? 'Noch einmal ansehen' : 'Weiterlernen'}</button><button class="btn" id="lTour">🧭 <span>Rundgang durch die App</span></button></div></div></section>
      <div class="lgrid">${LESSONS.map(l => `<button class="card lles ${lessonDone(l.id) ? 'ok' : ''}" data-les="${l.id}"><span class="lic">${l.i}</span><span><b>${esc(l.t)}</b><small class="muted">${esc(l.d)}</small></span><span class="lst">${lessonDone(l.id) ? '✓' : '›'}</span></button>`).join('')}</div>
      <section class="card"><h2>Begriffe</h2><dl class="lgls">${GLOSSARY.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></section>`;
    sc = scene(el.querySelector('.lscene'), 'ride');
    el.querySelector('#lTour').onclick = () => import('../tour.js').then(T => T.startAppTour());
  };
  draw(); el.onclick = e => { const b = e.target.closest('[data-les]'); if (b) openLesson(b.dataset.les, { onEnd: () => el.isConnected && draw() }); };
  if (id) openLesson(id, { onEnd: () => el.isConnected && draw() });
}
export function leave() { sc?.stop(); sc = null; }
