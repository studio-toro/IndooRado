// Lenkwinkel aus den Sensoren eines Handys am Lenker. Reine Rechenlogik, unverändert aus IndooRado GTA (app/handy/lenken.js, dort auch der Test)
//
// Drehrate: genau und schnell, läuft aber langsam weg. Schwerkraft: Die Lenkachse eines Fahrrads steht schräg, deshalb
// kippt das Handy beim Lenken etwas. Das liefert den absoluten Winkel und gleicht das Weglaufen aus.
// Achse, Richtung und voller Einschlag werden einmal eingelernt, darum ist egal, wie das Handy befestigt ist.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const len = a => Math.hypot(...a);
const mul = (a, k) => a.map(v => v * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const TILT_MIN = .35; // m/s²: ab etwa 2 Grad Kippung taugt die Schwerkraft als Maßstab
export class BarSensor {
  // cal: { axis, full, tilt } aus einem früheren Einlernen
  constructor(cal = null) { this.cal = cal; this.phase = 'still'; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.sumR = [0, 0, 0]; this.sumG = [0, 0, 0]; this.turned = [0, 0, 0]; this.calm = 0; this.angle = 0; this.after = 'turn'; }
  // Mitte neu setzen: Lenker gerade, kurz stillhalten. learn: danach auch den Einschlag neu lernen
  center(learn = false) { this.reset(); this.phase = 'still'; this.after = learn || !this.cal ? 'turn' : 'on'; }
  // rate: Drehrate in Grad/s, g: Beschleunigung samt Schwerkraft in m/s², dt in Sekunden
  update(rate, g, dt) {
    dt = clamp(dt, 0, .1);
    if (this.phase === 'still') {
      // erst Ruhe abwarten, dann mitteln. Der Nullpunktfehler der Drehrate ist klein, mehr als 6 Grad/s ist Bewegung.
      if (len(rate) > 6) { this.t = 0; this.n = 0; this.sumR = [0, 0, 0]; this.sumG = [0, 0, 0]; return; }
      this.t += dt; this.n++; this.sumR = add(this.sumR, rate); this.sumG = add(this.sumG, g);
      if (this.t < 1.2 || this.n < 10) return;
      this.bias = mul(this.sumR, 1 / this.n); this.g0 = mul(this.sumG, 1 / this.n); this.g = this.g0;
      this.phase = this.after; this.turned = [0, 0, 0]; this.calm = 0; this.angle = 0;
      return;
    }
    const w = add(rate, this.bias, -1), k = 1 - Math.exp(-dt / .25);
    this.g = add(this.g, add(g, this.g, -1), k);
    if (this.phase === 'turn') { // einlernen: ganz nach links drehen und kurz halten
      this.turned = add(this.turned, w, dt);
      this.calm = len(w) < 5 ? this.calm + dt : 0;
      const full = len(this.turned);
      if (full < 10 || this.calm < .6) return;
      const e = add(this.g, this.g0, -1);
      this.cal = { axis: mul(this.turned, 1 / full), full, tilt: len(e) > TILT_MIN ? e : null };
      this.angle = full; this.phase = 'on'; this.learned = true;
      return;
    }
    const { axis, full, tilt } = this.cal, speed = dot(w, axis);
    this.angle += speed * dt;
    if (tilt) this.angle += (clamp(dot(add(this.g, this.g0, -1), tilt) / dot(tilt, tilt), -1.3, 1.3) * full - this.angle) * (1 - Math.exp(-dt / 5));
    else if (Math.abs(this.angle) < 5) this.angle *= Math.exp(-dt / 20); // ohne Kippung: Wer fast geradeaus fährt, verschiebt langsam die Mitte
    this.calm = len(w) < .8 ? this.calm + dt : 0;
    if (this.calm > 1) this.bias = add(this.bias, w, 1 - Math.exp(-dt / 3));
    this.angle = clamp(this.angle, -1.5 * full, 1.5 * full);
  }
  get ready() { return this.phase === 'on'; }
  // -1 ganz links bis 1 ganz rechts. Um die Mitte sanfter, voll schon kurz vor dem Anschlag
  get steer() {
    if (!this.ready) return 0;
    const a = Math.abs(this.angle), s = clamp((a - 1.5) / Math.max(4, this.cal.full * .85 - 1.5), 0, 1);
    return s ? -Math.sign(this.angle) * s ** 1.25 : 0;
  }
}
