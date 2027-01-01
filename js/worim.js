// Workout-Fortschritt als Rahmen um die Workout-Karte: beginnt oben in der Mitte und läuft im Uhrzeigersinn
// einmal um den Rand, bis er am Ende des Workouts wieder oben in der Mitte ankommt.
export function rimPath(w, h, r, i = 2) {
  const x0 = i, y0 = i, x1 = w - i, y1 = h - i, q = Math.max(0, Math.min(r - i, (x1 - x0) / 2, (y1 - y0) / 2)), a = (x, y) => `A${q} ${q} 0 0 1 ${x} ${y}`;
  return `M${w / 2} ${y0}H${x1 - q}${a(x1, y0 + q)}V${y1 - q}${a(x1 - q, y1)}H${x0 + q}${a(x0, y1 - q)}V${y0 + q}${a(x0 + q, y0)}H${w / 2}`;
}
export function makeRim(box) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), mk = c => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); p.setAttribute('pathLength', '1'); s.append(p); return p; };
  s.setAttribute('class', 'worim'); s.setAttribute('aria-hidden', 'true'); const trk = mk('trk'), val = mk('val'); box.append(s);
  let last = '';
  const fit = () => { const w = box.offsetWidth, h = box.offsetHeight; if (!w || !h) return; const d = rimPath(w, h, parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0); if (d !== last) { last = d; trk.setAttribute('d', d); val.setAttribute('d', d); } };
  const ro = new ResizeObserver(fit); ro.observe(box); fit();
  return { fit, set(f) { f = Math.min(1, Math.max(0, f)); const v = f.toFixed(4); if (v === val.dataset.f) return; val.dataset.f = v; val.style.strokeDasharray = `${v} 2`; val.style.visibility = f > 0 ? '' : 'hidden'; }, off: () => ro.disconnect() };
}
