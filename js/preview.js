// Vorschaubild je Strecke: ein einzelnes Bild der 3D-Welt vom Start, einmal gerendert und lokal gespeichert.
// Eigene kleine IndexedDB (nicht im Cloud-Abgleich, übersteht App-Updates). Gerendert wird immer nur eine Strecke zur Zeit.
const VER = 3, W = 560, H = 315;
let dbp = null;
function idb() {
  return dbp ||= new Promise((res, rej) => { const r = indexedDB.open('vv-previews', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
const op = (mode, fn) => idb().then(db => new Promise((res, rej) => { const t = db.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }));
const mem = new Map();
// Schlüssel ändert sich, wenn sich das Aussehen der Strecke ändert (Landschaft, echtes Gelände)
export const prevKey = r => `${r.id}|${r.theme || ''}|${r.realTerrain ? 1 : 0}|${VER}${r.kit ? '|' + r.created : ''}`;
export async function cachedPreview(r) {
  const k = prevKey(r); if (mem.has(k)) return mem.get(k);
  const f = await shipped(r); if (f) return f;
  try { const v = await op('readonly', s => s.get(k)); if (v) mem.set(k, v); return v || null; } catch (e) { return null; }
}

// Eingebaute Strecken sehen bei allen gleich aus: ihre Bilder liegen fertig bei (img/routes, erzeugt mit tools/previews.mjs).
// Fehlt eines, wird es wie bei eigenen Strecken auf dem Gerät gerendert.
export const shippedUrl = r => r.builtin && !r.realTerrain ? `img/routes/${r.id}.webp` : null;
const shipped = r => shippedUrl(r) ? new Promise(res => { const u = shippedUrl(r), i = new Image(); i.onload = () => { mem.set(prevKey(r), u); res(u); }; i.onerror = () => res(null); i.src = u; }) : null;

let chain = Promise.resolve();
// Vorschau holen oder erzeugen (Warteschlange: nie zwei WebGL-Welten gleichzeitig)
export function routePreview(r) {
  return cachedPreview(r).then(v => v || (chain = chain.then(() => cachedPreview(r)).then(v2 => v2 || render(r)).catch(() => null)));
}
// Ein Grafikkontext für alle Vorschauen: Ein neuer je Strecke hieße, jedes Mal alle Shader neu zu übersetzen. Nach 8 s Ruhe wird er freigegeben.
let gfx = null, gfxT = 0;
function dropGfx() { if (!gfx) return; const g = gfx; gfx = null; try { g.r.dispose(); g.r.forceContextLoss(); } catch (e) { } g.cv.remove(); }
export async function render(raw) {
  const [{ World }, { getRoute }, { profile }] = await Promise.all([import('./world.js'), import('./routes.js'), import('./state.js')]);
  const R = await getRoute(raw.id);
  clearTimeout(gfxT); if (gfx?.r.getContext().isContextLost()) dropGfx();
  const cv = gfx?.cv || document.createElement('canvas');
  Object.assign(cv.style, { position: 'fixed', left: '-10000px', top: '0', width: W + 'px', height: H + 'px', pointerEvents: 'none' });
  if (!gfx) document.body.appendChild(cv);
  let world = null;
  try {
    world = new World(cv, R, { ...profile, quality: 'medium', living: true }, gfx ? { renderer: gfx.r } : {}); gfx = { cv, r: world.renderer };
    world.resize(); world.setEnv({ time: 'day', weather: 'clear' });
    const d = Math.min(R.total * .02 + 40, R.total * .5);
    world.setRiders?.([]); world.preload(d);
    for (let i = 0; i < 4; i++) { world.update({ dist: d, lat: 1.5, v: 0, crank: 0, npcs: [] }, 1 / 30); await new Promise(f => requestAnimationFrame(f)); }
    world.preload(d);
    const url = world.capture(W).toDataURL('image/jpeg', .82);
    const k = prevKey(raw); mem.set(k, url); op('readwrite', s => s.put(url, k)).catch(() => { });
    return url;
  } catch (e) { dropGfx(); cv.remove(); throw e; }
  finally { try { world?.dispose(true); } catch (e) { } clearTimeout(gfxT); gfxT = setTimeout(dropGfx, 8000); }
}
