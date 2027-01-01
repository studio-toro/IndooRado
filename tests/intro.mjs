// Erster Start: Begrüßung, Einrichtung, Kurs und Rundgang auf Desktop- und Handygröße.
// Aufruf: node tests/intro.mjs (Server auf Port 8765) · SHOTS=<Ordner> legt Bilder ab · LANG2=en prüft eine andere Sprache
import { createRequire } from 'module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch (e) { pw = (await import('playwright')).default; }
const BASE = process.env.BASE || 'http://localhost:8765/', SHOTS = process.env.SHOTS, LG = process.env.LANG2 || 'de';
let bad = 0; const check = (ok, t) => { console.log((ok ? '✓ ' : '✗ ') + t); if (!ok) bad++; };
const b = await pw.chromium.launch();
async function run(name, viewport) {
  const open = async () => {
    const c = await b.newContext({ viewport, serviceWorkers: 'block', hasTouch: viewport.width < 600, locale: 'de-DE' }); await c.addInitScript(l => localStorage.setItem('vvLang', l), LG);
    const p = await c.newPage(); p.setDefaultTimeout(20000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'warning' && /Vorführung/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(BASE); await p.waitForSelector('.onboard [data-way]'); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/${n}_${name}.png` }); } };
  const fits = p => p.evaluate(() => { const c = document.querySelector('.obcard,.lcard,.tour-tip'), r = c.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && c.scrollWidth <= c.clientWidth + 1; });
  const prof = p => p.evaluate(async () => { const { profile } = await import('./js/state.js'); return { ftp: profile.ftp, kg: profile.kg, name: profile.name, learn: profile.learn || {}, starter: profile.starter }; });

  // Weg 1: Einsteiger mit Kurs
  let p = await open(), ok = await fits(p); await shot(p, 'a1');
  await p.click('[data-way=new]'); await p.fill('[data-p=name]', 'Kim'); await p.fill('[data-p=kg]', '80'); await p.click('[data-hab="1"]'); ok &&= await fits(p); await shot(p, 'a2');
  await p.click('[data-a=next]'); await p.waitForSelector('#obDev > *'); ok &&= await fits(p); await shot(p, 'a3');
  await p.click('[data-a=next]'); await p.check('[name=obp][value=first]'); ok &&= await fits(p); await shot(p, 'a4');
  await p.click('[data-a=back]'); await p.click('[data-a=next]'); check(await p.isChecked('[name=obp][value=first]'), name + ': Auswahl bleibt beim Zurückgehen erhalten');
  await p.click('[data-a=next]'); ok &&= await fits(p); await shot(p, 'a5'); check(ok, name + ': Einrichtung passt auf den Bildschirm');
  await p.click('[data-then=learn]'); await p.waitForSelector('.lesson');
  let P = await prof(p); check(P.ftp === 170 && P.kg === 80 && P.name === 'Kim', name + ': Werte übernommen, FTP vorsichtig geschätzt (170 W)');
  // alle Lektionen bis zum Ende
  let n = 0, all = true; while (await p.locator('.lesson').count() && n < 60) { n++; if (!(await fits(p))) { all = false; console.log('  zu groß:', await p.textContent('.lesson h2')); } if (await p.locator('.lzones input').count()) { await p.locator('.lzones input').fill('100'); if (!/170 W/.test(await p.textContent('.lzw'))) { all = false; console.log('  Zonen-Regler falsch'); } } if (SHOTS) { await p.waitForTimeout(350); await shot(p, 'l' + String(n).padStart(2, '0')); } await p.click('[data-l=next]'); await p.waitForTimeout(40); }
  P = await prof(p); check(all && Object.keys(P.learn).length === 7, `${name}: alle 7 Lektionen durchgeblättert (${n} Folien), alles passt`);
  await p.waitForSelector('.starter'); check((await p.locator('.strow.ok').count()) === 2, name + ': Startseite zeigt „Deine ersten Schritte“, Grundlagen und Plan abgehakt'); await p.evaluate(() => scrollTo(0, 0)); await shot(p, 'b1');
  await p.click('[data-starter=ftp]'); await p.waitForSelector('.lesson'); await p.keyboard.press('Escape'); check(!(await p.locator('.lesson').count()), name + ': Esc schließt die Lektion');
  await p.goto(BASE + '#/learn'); await p.waitForSelector('.lles'); check((await p.locator('.lles.ok').count()) === 7, name + ': Kursseite zeigt den Stand'); await shot(p, 'b2');
  await p.click('.lles:nth-child(5)'); for (let i = 0; i < 5; i++) await p.click('[data-l=next]'); await p.click('[data-go=w-ramp]'); await p.waitForFunction(() => location.hash === '#/ride' && window.__ride?.()?.wo?.test === 'ramp', null, { timeout: 60000 });
  check(await p.evaluate(() => window.__ride().adapt.on === false), name + ': Rampentest startet aus dem Kurs, ohne automatische Anpassung');
  check(!p.errs.length, name + ': keine Skriptfehler (Kurs) ' + p.errs.join(' | ')); await p.context().close();

  // Weg 2: umsehen mit Demo-Geräten und Rundgang
  p = await open(); await p.click('[data-way=look]'); await p.waitForSelector('.tour');
  const seen = []; let fit = true; for (let i = 0; i < 20 && await p.locator('.tour').count(); i++) { await p.waitForTimeout(1900); seen.push(await p.evaluate(() => location.hash + (document.querySelector('.tour').classList.contains('mid') ? ':mitte' : ''))); if (!(await fits(p))) { fit = false; console.log('  ragt heraus:', await p.textContent('.tour-t')); }
    if (await p.evaluate(() => { const h = document.querySelector('.tour-hole').getBoundingClientRect(), t = document.querySelector('.tour-tip').getBoundingClientRect(); return h.width > 0 && h.height < innerHeight * .5 && h.left < t.right - 8 && h.right > t.left + 8 && h.top < t.bottom - 8 && h.bottom > t.top + 8; })) { fit = false; console.log('  verdeckt sein Ziel:', await p.textContent('.tour-t')); }
    await shot(p, 't' + i); await p.click('[data-tour=next]'); await p.waitForTimeout(60); }
  check(fit && seen.length === 9 && seen.filter(s => s.includes('mitte')).length === 1, `${name}: Rundgang öffnet die Bereiche und zeigt auf sein Ziel (${seen.join(' ')})`);
  check(await p.evaluate(async () => (await import('./js/ble.js')).demo.on), name + ': Demo-Geräte sind an');
  await p.goto(BASE + '#/help'); await p.click('#hTour'); await p.waitForSelector('.tour'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Escape'); check(!(await p.locator('.tour').count()), name + ': Rundgang unter Hilfe wiederholbar, Tasten gehen');
  check(!p.errs.length, name + ': keine Skriptfehler (Rundgang) ' + p.errs.join(' | ')); await p.context().close();

  // Weg 3: erfahren, FTP bekannt; zweiter Start ohne Begrüßung
  p = await open(); await p.click('[data-way=fit]'); await p.fill('#obFtp input', '265'); await p.click('[data-a=next]'); await p.click('[data-a=next]'); await shot(p, 'c4'); await p.click('[data-a=next]'); await p.click('[data-then=ride]'); await p.waitForFunction(() => location.hash === '#/ride');
  check((await prof(p)).ftp === 265, name + ': bekannte FTP übernommen, Fahrt beginnt'); await p.goto(BASE + '?2'); await p.waitForSelector('#featR, #cNext'); await p.waitForTimeout(1500); check(!(await p.locator('.onboard').count()), name + ': Begrüßung kommt nur einmal'); await p.context().close();
}
const V = { Desktop: { width: 1280, height: 800 }, Handy: { width: 390, height: 844 }, Klein: { width: 360, height: 640 }, Quer: { width: 844, height: 390 } };
await Promise.all(Object.entries(V).filter(([k]) => process.env.ONLY ? k === process.env.ONLY : ['Desktop', 'Handy'].includes(k)).map(([k, v]) => run(k, v).catch(e => { console.log('✗ ' + k + ': ' + e.message.split('\n').slice(0, 3).join(' ')); bad++; })));
await b.close(); console.log(bad ? bad + ' FEHLER' : 'ALLE EINFÜHRUNGS-TESTS OK'); process.exit(bad ? 1 : 0);
