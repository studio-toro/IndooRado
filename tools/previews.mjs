// Erzeugt die mitgelieferten Vorschaubilder der eingebauten Strecken (img/routes/<id>.webp).
// Nach Änderungen am Aussehen einer Landschaft neu laufen lassen: Webserver im Repo-Ordner auf Port 8765, dann
// `node tools/previews.mjs` (alle) oder `node tools/previews.mjs b-hills b-rom` (einzelne).
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', OUT = new URL('../img/routes/', import.meta.url); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.addInitScript(() => { try { localStorage.setItem('vvLang', 'de'); } catch (e) { } }); await p.route(/supabase\.co|strava\.com/, r => r.abort());
await p.goto(BASE + '#/'); await p.waitForTimeout(1500);
const ids = process.argv.length > 2 ? process.argv.slice(2) : await p.evaluate(async () => (await import('/js/routes.js')).BUILTIN.map(r => r.id));
for (const id of ids) {
  const url = await p.evaluate(async id => {
    const [P, R] = await Promise.all([import('/js/preview.js'), import('/js/routes.js')]), src = await P.render(R.BUILTIN.find(r => r.id === id));
    const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .78);
  }, id);
  const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(new URL(id + '.webp', OUT), buf); console.log(id, Math.round(buf.length / 1024) + ' KB');
}
await b.close();
