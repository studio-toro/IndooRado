// Zuverlässige Bluetooth-Verbindung für alle Geräte (Trainer, Puls, Trittfrequenz, Tasten, weitere Sensoren, Duo).
// Regeln, die sich aus den Eigenheiten der Bluetooth-Stapel (vor allem Android) ergeben:
// - Es baut immer nur EIN Gerät gleichzeitig seine Verbindung auf, sonst brechen sich die Aufbauten gegenseitig ab.
// - Jeder Schritt hat ein Zeitlimit. Bluetooth-Aufrufe können sonst für immer hängen.
// - Vor jedem neuen Versuch wird die alte Verbindung sauber getrennt.
// - Verlorene Geräte werden weiter gesucht, solange die App offen ist; die Abstände werden dabei größer.
// - Kommt trotz „verbunden“ nichts mehr an, wird einmal neu verbunden.
export const wait = ms => new Promise(r => setTimeout(r, ms));
export function within(p, ms, what = 'Zeitüberschreitung') { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error(what), { name: 'TimeoutError' })), ms); })]).finally(() => clearTimeout(t)); }
// Schreiben mit Zeitlimit; ältere Browser kennen nur writeValue
export const write = (ch, bytes, ms = 4000) => within(ch.writeValueWithResponse ? ch.writeValueWithResponse(bytes) : ch.writeValue(bytes), ms, 'Gerät bestätigt den Befehl nicht');
// Zeiten in ms (Tests kürzen sie)
export const TIMES = { connect: 12000, setup: 20000, settle: 300, check: 2000, back: [500, 1500, 3000, 5000, 8000, 12000, 20000, 30000], slowAfter: 600000, slow: 60000 };

// Verständlicher Grund statt englischer Browsermeldung
export function reason(e) {
  const m = String(e?.message || e);
  if (e?.name === 'TimeoutError' || e?.name === 'NetworkError' || /no longer in range|connection attempt failed|disconnected|GATT Server/i.test(m)) return 'antwortet nicht. Ist es an, in der Nähe und nicht mit einer anderen App, Uhr oder einem anderen Gerät verbunden?';
  if (e?.name === 'NotFoundError') return 'bietet den benötigten Bluetooth-Dienst nicht an.';
  if (e?.name === 'SecurityError' || e?.name === 'NotAllowedError') return 'darf nicht verwendet werden. Bitte über „Verbinden“ neu auswählen.';
  return 'meldet einen Fehler: ' + m;
}

/* ---------- Warteschlange: nur ein Verbindungsaufbau gleichzeitig ---------- */
const waiting = []; let current = null;
function next() {
  if (current || !waiting.length) return;
  const i = Math.max(0, waiting.findIndex(j => !j.low)); current = waiting.splice(i, 1)[0];
  current.run().finally(async () => { await wait(TIMES.settle); current = null; next(); }); // kurze Pause: der Funk-Stapel braucht einen Moment
}
// low: stilles Suchen im Hintergrund. Es macht sofort Platz, sobald jemand selbst ein Gerät verbindet.
function enqueue(job) { waiting.push(job); if (!job.low && current?.low) current.cancel(); next(); }

const links = new Set();
export class Link {
  // o: { setup(server, link), onState(state, error), onLost(), log(text), stale: ms ohne Daten, active(): sollten gerade Daten kommen?, quiet, once }
  constructor(device, o) {
    this.device = device; this.o = o; this.name = device.name || 'Gerät'; this.state = 'off'; this.tries = 0; this.missing = 0; this.lostAt = 0; this.stopped = false; this.beats = 0; this.last = 0; this.quiet = !!o.quiet;
    this.first = new Promise(r => { this._first = r; });
    this.drop = () => { if (this.stopped || this.device.gatt.connected) return; if (this.failSetup) this.failSetup(Object.assign(new Error('GATT Server disconnected'), { name: 'NetworkError' })); else if (this.state === 'on') this.lost(); };
    device.addEventListener('gattserverdisconnected', this.drop); links.add(this);
  }
  set(st, err) { this.state = st; this.o.onState?.(st, err); }
  log(t) { this.o.log?.(t); }
  start() { this.kick(); return this.first; }
  // Sofort versuchen (Start, Gerät meldet sich, App wieder im Vordergrund)
  kick() {
    if (this.stopped || this.queued || this.state === 'on') return;
    clearTimeout(this.timer); this.timer = null; this.queued = true;
    enqueue({ low: this.quiet || this.tries > 0, run: () => this.attempt(), cancel: () => { this.canceled = true; this.failSetup?.(new Error('abgelöst')); this.failConnect?.(new Error('abgelöst')); } });
  }
  async attempt() {
    if (this.stopped) { this.queued = false; return; }
    this.canceled = false; this.stopScan(); if (!this.quiet) this.set('busy');
    const g = this.device.gatt; let err = null;
    try {
      if (g.connected) { try { g.disconnect(); } catch (e) { } await wait(TIMES.settle); }
      if (this.canceled) throw new Error('abgelöst');
      const srv = await within(Promise.race([g.connect(), new Promise((_, rej) => { this.failConnect = rej; })]), TIMES.connect);
      this.failConnect = null;
      const dropped = new Promise((_, rej) => { this.failSetup = rej; });
      this.beats = 0; await within(Promise.race([this.o.setup(srv, this), dropped]), TIMES.setup);
      if (!g.connected) throw Object.assign(new Error('GATT Server disconnected'), { name: 'NetworkError' });
    } catch (e) { err = e; }
    this.failConnect = this.failSetup = null; this.queued = false;
    if (this.stopped) { this.close(); return; }
    if (!err) { this.tries = 0; this.missing = 0; this.lostAt = 0; this.quiet = false; this.last = performance.now(); this.set('on'); this._first(true); return; }
    this.close(); // auch einen noch laufenden Verbindungsversuch abbrechen
    if (this.canceled) { if (!this.quiet) this.set('error', this.err); this.later(TIMES.back[1]); return; }
    this.fail(err);
  }
  fail(err) {
    this.tries++; this.err = err; this.lostAt ||= performance.now();
    if (!this.quiet) { this.log(`${this.name} ${reason(err)} (Versuch ${this.tries}: ${err.message})`); this.set('error', err); }
    this._first(false);
    // Fehlt der Dienst wirklich, hilft Wiederholen nicht. Direkt nach dem Verbinden wird er aber manchmal nur noch nicht gefunden.
    this.missing = err.name === 'NotFoundError' ? this.missing + 1 : 0;
    if (this.o.once || this.missing >= 3) { this.gaveUp = true; return; }
    this.retry();
  }
  lost() { this.lostAt = performance.now(); this.o.onLost?.(); this.log(this.name + ' getrennt, verbinde neu …'); this.set('error'); this.retry(); }
  retry() { const B = TIMES.back; this.later(performance.now() - this.lostAt > TIMES.slowAfter ? TIMES.slow : B[Math.min(this.tries, B.length - 1)]); this.scan(); }
  later(ms) { clearTimeout(this.timer); if (!this.stopped) this.timer = setTimeout(() => this.kick(), ms); }
  // Wo der Browser es kann: auf das Funksignal des Geräts warten und dann sofort verbinden
  async scan() {
    if (this.stopped || this.ac || !this.device.watchAdvertisements) return;
    const ac = this.ac = new AbortController();
    this.device.addEventListener('advertisementreceived', () => { if (this.ac !== ac) return; this.stopScan(); this.kick(); }, { signal: ac.signal, once: true });
    try { await this.device.watchAdvertisements({ signal: ac.signal }); } catch (e) { if (this.ac === ac) this.ac = null; }
  }
  stopScan() { const ac = this.ac; this.ac = null; try { ac?.abort(); } catch (e) { } }
  // Daten sind angekommen
  beat() { this.beats++; this.last = performance.now(); }
  check(now) {
    if (this.state !== 'on' || !this.o.stale || this.calm || now - this.last < this.o.stale) return;
    if (this.revived && !this.beats) { this.calm = true; return; } // Neuverbinden brachte nichts: Das Gerät schweigt im Ruhezustand eben
    if (!this.beats && this.o.active || this.o.active && !this.o.active()) return;
    this.revived = true; this.log(this.name + ' sendet nichts mehr, verbinde neu …'); this.o.onLost?.(); this.close(); this.lostAt = now; this.set('error'); this.retry();
  }
  close() { try { this.device.gatt.disconnect(); } catch (e) { } }
  stop() {
    if (this.stopped) return; this.stopped = true; clearTimeout(this.timer); this.stopScan(); links.delete(this);
    this.device.removeEventListener('gattserverdisconnected', this.drop);
    this.failConnect?.(new Error('beendet')); this.failSetup?.(new Error('beendet')); this.close(); this.state = 'off'; this._first(false);
  }
}
// Wächter: verbundene Geräte, die verstummt sind. Im Hintergrund drosselt der Browser alles, dann zählt die Zeit nicht.
setInterval(() => { if (document.hidden) return; const now = performance.now(); for (const l of links) l.check(now); }, 500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return; const now = performance.now();
  for (const l of links) { l.last = now; if (l.state === 'on' && !l.device.gatt.connected) l.drop(); else if (l.state !== 'on' && !l.gaveUp) { l.tries = Math.min(l.tries, 1); l.lostAt = now; l.kick(); } }
});
