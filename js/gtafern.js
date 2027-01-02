// GTA-Fernbedienung: Handy ↔ IndooRado-Fenster auf dem Spiel-PC, beide mit demselben Konto angemeldet.
// Kennenlernen über den privaten Kanal des Kontos („remote:<Nutzer-ID>“, siehe tv.js), dann wie beim Videoanruf direkt von Gerät
// zu Gerät (WebRTC-Datenkanal). Lässt das WLAN das nicht zu, laufen dieselben Nachrichten gedrosselt weiter über den Kanal.
import { bus } from './util.js';

const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.nextcloud.com:443'] }];
const V = 1, LOST = 5000, STALL = 1500, RETRY = 20000;
export const CMDS = ['gear+', 'gear-', 'pilot', 'wo-start', 'wo-pause', 'wo-next', 'wo-prev', 'wo+', 'wo-', 'wo-stop'];
const ID = /^[0-9a-f]{16}$/, newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const num = (v, a, b) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : 0;
// Steuerung vom Handy, nur bekannte Werte
export const control = d => ({ steer: d?.steer == null ? null : num(d.steer, -1, 1), brake: d?.brake ? 1 : 0, keys: num(d?.keys, 0, 7) | 0, cmds: (Array.isArray(d?.cmds) ? d.cmds : []).filter(c => CMDS.includes(c)).slice(0, 10) });

export class Fern {
  // pc: true auf dem Spiel-PC. onData(d), onChange()
  constructor(pc, onData, onChange) {
    Object.assign(this, { pc, onData, onChange, me: newId(), peer: null, busy: false, rx: 0, rxDc: 0, n: 0, seen: 0, lastTry: 0, conn: null, dc: null, cid: '', ice: [] });
    this.off = bus.on('gtaFern', p => this.receive(p).catch(e => console.warn('GTA-Fernbedienung', e)));
    this.timer = setInterval(() => this.check(), 1000); this.check();
  }
  get direct() { return this.dc?.readyState === 'open' && Date.now() - this.rxDc < STALL; }
  get on() { return !!this.peer; }
  async post(m, to = this.peer || 'alle') { const T = await import('./tv.js'); await T.broadcast('gta', { v: V, pc: this.pc, from: this.me, to, ...m }); }
  send(d) {
    if (!this.peer) return; const n = ++this.n;
    if (this.direct) try { this.dc.send(JSON.stringify({ n, d })); return; } catch (e) { }
    this.post({ t: 'd', n, d });
  }
  check() {
    const now = Date.now();
    if (this.peer && now - this.rx > LOST) this.lose();
    if (this.dc && this.dc.readyState === 'open' && !this.direct) this.hangup(); // Leitung hängt: über den Kanal weiter
    if (this.pc) return;
    if (!this.peer) this.post({ t: 'hallo' }); else if (!this.conn && now - this.lastTry > RETRY) this.call();
  }
  lose() { this.hangup(); this.peer = null; this.onChange(); }
  async receive(p) {
    if (!p || p.v !== V || p.pc === this.pc || !ID.test(p.from) || (p.to !== this.me && !(this.pc && p.to === 'alle'))) return;
    if (p.t === 'hallo') {
      if (!this.pc) return;
      if (this.peer && this.peer !== p.from) return this.post({ t: 'besetzt' }, p.from); // ein Handy steuert schon
      this.meet(p.from); return this.post({ t: 'da' });
    }
    if (p.t === 'besetzt') { if (!this.peer && !this.busy) { this.busy = true; this.onChange(); } return; }
    if (p.t === 'da') { if (this.pc || this.peer && this.peer !== p.from) return; const fresh = !this.peer; this.busy = false; this.meet(p.from); if (fresh) this.call(); return; }
    if (p.from !== this.peer) return;
    this.rx = Date.now();
    if (p.t === 'd') this.take(p);
    else if (p.t === 'tschuess') this.lose();
    else if (p.t === 'angebot' && this.pc) {
      const c = this.open(p.cid); await c.setRemoteDescription({ type: 'offer', sdp: String(p.sdp) }); await c.setLocalDescription(await c.createAnswer());
      if (c === this.conn) { this.post({ t: 'antwort', cid: this.cid, sdp: c.localDescription.sdp }); this.flush(); }
    } else if (p.cid !== this.cid || !this.conn) return;
    else if (p.t === 'antwort' && !this.pc) { await this.conn.setRemoteDescription({ type: 'answer', sdp: String(p.sdp) }); this.flush(); }
    else if (p.t === 'weg') { if (this.conn.remoteDescription) await this.conn.addIceCandidate(p.c); else this.ice.push(p.c); }
  }
  meet(id) { this.rx = Date.now(); if (this.peer === id) return; this.hangup(); this.peer = id; this.seen = 0; this.onChange(); }
  take(m) { if (!(m.n > this.seen)) return; this.seen = m.n; this.onData(m.d); } // Reihenfolge gilt über beide Wege
  flush() { for (const c of this.ice.splice(0)) this.conn?.addIceCandidate(c).catch(() => { }); }
  open(cid) {
    this.hangup(); this.cid = String(cid).slice(0, 20); const c = this.conn = new RTCPeerConnection({ iceServers: ICE });
    c.onicecandidate = e => { if (e.candidate && c === this.conn) this.post({ t: 'weg', cid: this.cid, c: e.candidate.toJSON() }); };
    c.onconnectionstatechange = () => { if (c === this.conn && ['failed', 'closed'].includes(c.connectionState)) this.hangup(); };
    c.ondatachannel = e => { if (c === this.conn) this.wire(e.channel); };
    return c;
  }
  async call() {
    this.lastTry = Date.now(); if (typeof RTCPeerConnection === 'undefined') return;
    const c = this.open(newId()); this.wire(c.createDataChannel('gta'));
    await c.setLocalDescription(await c.createOffer()); if (c === this.conn) this.post({ t: 'angebot', cid: this.cid, sdp: c.localDescription.sdp });
    setTimeout(() => { if (c === this.conn && !this.direct) this.hangup(); }, 15000);
  }
  wire(dc) {
    this.dc = dc; dc.onopen = () => { if (dc === this.dc) { this.rxDc = Date.now(); this.onChange(); } }; dc.onclose = () => { if (dc === this.dc) this.hangup(); };
    dc.onmessage = e => { if (dc !== this.dc) return; this.rx = this.rxDc = Date.now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; } this.take(m || {}); };
  }
  hangup() { const c = this.conn, had = !!this.dc; this.conn = this.dc = null; this.cid = ''; this.ice = []; try { c?.close(); } catch (e) { } if (had) this.onChange(); }
  close() { if (this.peer) this.post({ t: 'tschuess' }); clearInterval(this.timer); this.off?.(); this.onChange = () => { }; this.hangup(); this.peer = null; }
}
