// Erster Start: Begrüßung mit Auswahl, kurze Einrichtung (drei Schritte) und danach Kurs oder Rundgang.
// Fahrgefühl, Anzeige und Ton haben gute Voreinstellungen und stehen unter Einstellungen.
import { esc, toast } from './util.js';
import { profile, sel, saveProfile, saveSel } from './state.js';
import { kv } from './db.js';
import { deviceCards } from './components.js';
import { PLANS, startPlan, plan } from './plans.js';
import { scene } from './scenes.js';
import { HABITS, guessFtp, openLesson } from './learn.js';

const WAYS = [
  ['new', '🌱', 'Ich fange gerade an', 'Kurze Einrichtung und ein kleiner Kurs: App, Training, FTP-Test'],
  ['fit', '🚴', 'Ich trainiere schon', 'FTP eintragen, Geräte verbinden, Rundgang'],
  ['look', '👀', 'Erst mal umsehen', 'Sofort los mit Demo-Geräten, ohne Trainer'],
];
const PICKS = { new: ['first', 'base', 'winter'], fit: ['ftp', 'gf', 'climb', 'busy'] };
const steps = [
  { c: 'obwelcome', sc: 'ride', t: 'Willkommen bei IndooRado', h: () => `<p>Radtraining zu Hause mit 3D-Strecken, Workouts und Mitfahrern. Wie möchtest du anfangen?</p>
    <div class="obways">${WAYS.map(([k, i, t, d]) => `<button data-way="${k}"><span class="obi">${i}</span><span><b>${t}</b><small>${d}</small></span><span aria-hidden="true">›</span></button>`).join('')}</div>` },
  { t: 'Über dich', h: w => `
    <div class="grid2 tight"><label class="f">Name<input class="inp" data-p="name" value="${esc(profile.name)}" maxlength="30"></label><label class="f">Gewicht (kg)<input class="inp" data-p="kg" type="number" inputmode="decimal" min="30" max="200" step="0.5" value="${profile.kg}"></label></div>
    <div class="seg" id="obKnow"><button data-v="0" aria-pressed="${!w.know}">FTP schätzen</button><button data-v="1" aria-pressed="${w.know}">Ich kenne meine FTP</button></div>
    <div id="obGuess" ${w.know ? 'hidden' : ''}><h3 class="sub">Wie oft fährst du Rad?</h3><div class="obhab">${HABITS.map(([t], i) => `<button data-hab="${i}" aria-pressed="${w.hab === i}">${t}</button>`).join('')}</div></div>
    <label class="f" id="obFtp" ${w.know ? '' : 'hidden'}>FTP (Watt)<input class="inp" type="number" inputmode="numeric" min="50" max="600" value="${profile.ftp}"></label>
    <div class="obres"><span>Deine FTP</span><b class="num" id="obW"></b><small class="muted" id="obWhy"></small></div>
    <p class="small muted">Die FTP ist die Leistung, die du etwa eine Stunde halten kannst. Danach richtet sich, wie schwer Workouts sind. Später misst du sie genau mit einem Test.</p>`,
    after(box, w) {
      const q = s => box.querySelector(s), kg = () => parseFloat(q('[data-p=kg]').value) || profile.kg;
      const upd = () => { w.ftp = w.know ? Math.max(50, Math.min(600, parseInt(q('#obFtp input').value) || profile.ftp)) : w.hab == null ? null : guessFtp(kg(), HABITS[w.hab][1]); q('#obW').textContent = (w.ftp ?? profile.ftp) + ' W'; q('#obWhy').textContent = w.know ? '' : w.hab == null ? 'Wähle oben aus, was passt' : 'Vorsichtig geschätzt'; };
      q('#obKnow').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; w.know = b.dataset.v === '1'; for (const x of q('#obKnow').children) x.setAttribute('aria-pressed', String(x === b)); q('#obGuess').hidden = w.know; q('#obFtp').hidden = !w.know; upd(); };
      q('.obhab').onclick = e => { const b = e.target.closest('[data-hab]'); if (!b) return; w.hab = +b.dataset.hab; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', String(x === b)); upd(); };
      q('[data-p=kg]').oninput = q('#obFtp input').oninput = upd; upd();
    } },
  { sc: 'connect', t: 'Geräte verbinden', h: () => `<p class="small muted">Trainer einschalten und kurz treten, dann auf Verbinden tippen. Das geht auch später. Ohne Geräte schaltest du die Demo-Geräte ein.</p><div id="obDev"></div>`, after: box => deviceCards(box.querySelector('#obDev')) },
  { sc: 'plan', t: 'Möchtest du einen Trainingsplan?', h: w => `
    <div class="obplans"><label class="obplan"><input type="radio" name="obp" value="" ${w.plan ? '' : 'checked'}><span><b>Erst mal frei fahren</b><small>Einen Plan kannst du jederzeit unter Training wählen</small></span></label>
    ${(PICKS[w.way] || PICKS.new).map(id => PLANS.find(p => p.id === id)).filter(Boolean).map((p, i) => `<label class="obplan" style="--pc:${p.color}"><input type="radio" name="obp" value="${p.id}" ${w.plan === p.id ? 'checked' : ''}><span><b>${esc(p.name)}</b>${i ? '' : ' <i class="obrec">Empfohlen</i>'}<small>${esc(p.level)} · ${p.weeks.length} Wochen · ${p.perWeek}× pro Woche</small></span></label>`).join('')}</div>` },
  { sc: 'save', t: 'Alles bereit!', h: w => `<p>Wie geht es weiter?</p>
    <div class="obways">${(w.way === 'fit' ? ['tour', 'ride', 'learn'] : ['learn', 'tour', 'ride']).map((k, i) => { const [ic, t, d] = { learn: ['🎓', 'Kurs starten', 'Zwei Minuten: So funktionieren App und Training'], tour: ['🧭', 'Rundgang durch die App', 'Wo finde ich was?'], ride: ['🚴', 'Gleich losfahren', 'Freie Fahrt, die Anzeigen werden dabei erklärt'] }[k]; return `<button data-then="${k}" class="${i ? '' : 'on'}"><span class="obi">${ic}</span><span><b>${t}</b><small>${d}</small></span><span aria-hidden="true">›</span></button>`; }).join('')}</div>
    <p class="small muted">Deine Daten bleiben in diesem Browser. Mit einem Konto oder Cloud-Speicher hast du sie auch auf anderen Geräten.</p>` },
];

let open = false;
export async function onboarding(force = false) {
  if (open || (!force && await kv.get('onboarded', false))) return;
  open = true;
  let i = 0, off = null, sc = null; const st = { way: 'new', know: false, hab: null, ftp: null, plan: plan.active?.id || '' };
  const w = document.createElement('div'); w.className = 'modal on onboard'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
  document.body.appendChild(w);
  const read = () => {
    for (const inp of w.querySelectorAll('[data-p]')) { const num = inp.type === 'number', v = num ? parseFloat(inp.value) : inp.value.trim(); if (num ? isNaN(v) || v < +inp.min || v > +inp.max : !v) continue; profile[inp.dataset.p] = v; }
    if (steps[i].t === 'Über dich' && st.ftp && st.ftp !== profile.ftp) { profile.ftp = st.ftp; profile.ftpHistory = [...(profile.ftpHistory || []), { date: new Date().toISOString(), ftp: st.ftp, source: 'Einrichtung' }]; }
    const pp = w.querySelector('[name=obp]:checked'); if (pp) st.plan = pp.value;
    saveProfile(); saveSel();
  };
  const show = () => {
    off?.(); off = null; sc?.stop(); const s = steps[i], last = i === steps.length - 1;
    w.innerHTML = `<div class="card dlg obcard ${s.c || ''}">${i ? `<div class="obsteps" aria-hidden="true">${steps.slice(1).map((_, k) => `<i class="${k + 1 < i ? 'done' : k + 1 === i ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      ${s.sc ? '<div class="lscene"></div>' : ''}<h2>${s.t}</h2><div class="obbody">${s.h(st)}</div>
      <div class="row between"><button class="btn ghost" data-a="back">${i ? 'Zurück' : 'Überspringen'}</button>${i && !last ? '<button class="btn pri" data-a="next">Weiter</button>' : ''}</div></div>`;
    if (s.sc) sc = scene(w.querySelector('.lscene'), s.sc);
    off = s.after?.(w, st) || null; w.querySelector('.obcard').scrollTop = 0;
  };
  w.addEventListener('click', async e => {
    const way = e.target.closest('[data-way]')?.dataset.way, then = e.target.closest('[data-then]')?.dataset.then, a = e.target.closest('[data-a]')?.dataset.a;
    if (way) { st.way = way; st.know = way === 'fit'; if (way === 'new') st.hab ??= 1; if (way === 'look') { const B = await import('./ble.js'); if (!B.demo.on) B.setDemo(true); return finish('tour'); } i = 1; return show(); }
    if (then) return finish(then);
    if (!a) return; read();
    if (a === 'back') { if (!i) return finish('skip'); i--; show(); } else { i++; show(); }
  });
  const finish = async then => {
    off?.(); sc?.stop();
    if (st.plan && plan.active?.id !== st.plan) startPlan(st.plan);
    if (!force && then !== 'skip') profile.starter = true;
    profile.appTourDone = true; saveProfile(); // Rundgang startet nur noch auf Wunsch
    await kv.set('onboarded', true); w.remove(); open = false;
    if (then === 'ride') { sel.workoutId = null; saveSel(); location.hash = '#/ride'; return; }
    const home = !location.hash || location.hash === '#/'; if (home) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/';
    if (then === 'skip') return void toast('Kurs und Rundgang findest du jederzeit unter Hilfe', 5000);
    setTimeout(() => then === 'learn' ? openLesson('app', { onEnd: () => window.dispatchEvent(new HashChangeEvent('hashchange')) }) : import('./tour.js').then(T => T.startAppTour()), 500);
  };
  show();
}
