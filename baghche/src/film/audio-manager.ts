// Audio manager: ONE narrator track (master clock while playing), a quiet generative instrumental score
// (santur-like plucks, soft drone, ney-like lead in Persian modes) that ducks under the narrator,
// and subtle synthesized ambience (wind, fire, charcoal/pencil, footsteps, hooves, birds, room tone).
import narrationUrl from '../assets/audio/narration.mp3';

const E = 0.43; // eighth-note length in seconds
const SCALES: Record<string, number[]> = {
  shur: [0, 150, 300, 500, 700, 800, 1000], // with the neutral (koron) second degree
  mahur: [0, 200, 400, 500, 700, 900, 1100],
  dashti: [0, 200, 300, 500, 700, 850, 1000],
};
const MOODS: Record<string, { scale: string; dens: number; ney: number; level: number }> = {
  warm: { scale: 'mahur', dens: 0.5, ney: 0.3, level: 0.85 }, night: { scale: 'shur', dens: 0.28, ney: 0.6, level: 0.75 }, work: { scale: 'mahur', dens: 0.62, ney: 0.2, level: 0.8 },
  longing: { scale: 'shur', dens: 0.36, ney: 0.7, level: 0.8 }, hope: { scale: 'mahur', dens: 0.55, ney: 0.4, level: 0.85 }, journey: { scale: 'dashti', dens: 0.7, ney: 0.4, level: 0.9 },
  tender: { scale: 'dashti', dens: 0.34, ney: 0.6, level: 0.75 }, perseverance: { scale: 'dashti', dens: 0.66, ney: 0.3, level: 0.9 }, triumph: { scale: 'mahur', dens: 0.7, ney: 0.7, level: 1 }, ending: { scale: 'mahur', dens: 0.5, ney: 0.8, level: 1 },
};
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class AudioManager {
  narr: HTMLAudioElement | null = null; ctx: AudioContext | null = null; volume = 0.9; narrOK = false;
  private master!: GainNode; private music!: GainNode; private sfx!: GainNode; private rev!: ConvolverNode; private noise!: AudioBuffer;
  private nextK = 0; private cont: Record<string, GainNode> = {}; private nextShot: Record<string, number> = {};

  async load() {
    try { const blob = await (await fetch(narrationUrl)).blob(); this.narr = new Audio(URL.createObjectURL(blob)); this.narr.preload = 'auto'; this.narr.volume = this.volume; this.narrOK = true; }
    catch (e) { console.warn('narration failed to load', e); }
  }
  /** must be called from a user gesture */
  init() {
    if (this.ctx) return; const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return;
    const ctx: AudioContext = (this.ctx = new AC());
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(comp);
    this.music = ctx.createGain(); this.music.gain.value = 0.0; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.5; this.sfx.connect(this.master);
    // reverb impulse
    const len = ctx.sampleRate * 2.4; const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = 0.32; this.rev.connect(rg); rg.connect(this.music);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // continuous ambience layers
    const layer = (name: string, type: BiquadFilterType, f: number, q: number, lfo = 0) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true; const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; src.connect(flt); let out: AudioNode = flt;
      if (lfo) { const am = ctx.createGain(); am.gain.value = 0.55; const o = ctx.createOscillator(); o.frequency.value = lfo; const og = ctx.createGain(); og.gain.value = 0.45; o.connect(og); og.connect(am.gain); o.start(); flt.connect(am); out = am; }
      out.connect(g); g.connect(this.sfx); src.start(); this.cont[name] = g;
    };
    layer('wind', 'bandpass', 420, 0.6, 0.13); layer('room', 'lowpass', 240, 0.5); layer('scratch', 'bandpass', 3100, 1.4, 6.3); layer('firebed', 'lowpass', 500, 0.5, 0.4);
  }
  setVolume(v: number) { this.volume = v; if (this.narr) this.narr.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  play(t: number) { this.init(); this.ctx?.resume(); this.nextK = Math.ceil(t / E); if (this.narr && this.narrOK) { try { this.narr.currentTime = Math.min(t, (this.narr.duration || 1e9) - 0.05); } catch { /* not seekable yet */ } this.narr.play().catch(() => (this.narrOK = false)); } }
  pause() { this.narr?.pause(); this.ctx?.suspend(); }
  seek(t: number) { this.nextK = Math.ceil(t / E); if (this.narr) { try { this.narr.currentTime = t; } catch { /* ignore */ } } }
  /** narrator position if it is a usable clock */
  clock(): number | null { return this.narr && this.narrOK && !this.narr.paused && !this.narr.ended ? this.narr.currentTime : null; }

  private pluck(freq: number, when: number, vel: number) {
    const ctx = this.ctx!; const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 6, when); f.frequency.exponentialRampToValueAtTime(freq * 1.5, when + 0.9);
    for (const [mul, type, lv] of [[1, 'triangle', 1], [2.003, 'sine', 0.35], [0.999, 'sawtooth', 0.12]] as any) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq * mul; const og = ctx.createGain(); og.gain.value = lv; o.connect(og); og.connect(f); o.start(when); o.stop(when + 1.8); }
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, when + 1.7);
    f.connect(g); g.connect(this.music); g.connect(this.rev);
  }
  private tone(freq: number, when: number, dur: number, vel: number, vib: boolean) {
    const ctx = this.ctx!; const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq; const g = ctx.createGain();
    if (vib) { const l = ctx.createOscillator(); l.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = freq * 0.006; l.connect(lg); lg.connect(o.frequency); l.start(when); l.stop(when + dur + 0.5);
      const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = freq * 2; nf.Q.value = 3; const ng = ctx.createGain(); ng.gain.value = vel * 0.25; n.connect(nf); nf.connect(ng); ng.connect(g); n.start(when); n.stop(when + dur + 0.5); }
    const at = vib ? 0.18 : 1.4; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + at); g.gain.setValueAtTime(vel, when + Math.max(at, dur - 0.5)); g.gain.linearRampToValueAtTime(0, when + dur + 0.45);
    o.connect(g); g.connect(this.music); g.connect(this.rev); o.start(when); o.stop(when + dur + 0.5);
  }
  private burst(when: number, f: number, q: number, dur: number, vel: number, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx!; const s = ctx.createBufferSource(); s.buffer = this.noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, when + dur); s.connect(fl); fl.connect(g); g.connect(this.sfx); s.start(when, Math.random() * 1.5, dur + 0.05);
  }
  private chirp(when: number, vel: number) {
    const ctx = this.ctx!; const o = ctx.createOscillator(); const g = ctx.createGain(); const f0 = 2600 + Math.random() * 1500;
    o.frequency.setValueAtTime(f0, when); o.frequency.linearRampToValueAtTime(f0 * 1.25, when + 0.05); o.frequency.linearRampToValueAtTime(f0 * 0.95, when + 0.11);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.015); g.gain.linearRampToValueAtTime(0, when + 0.12); o.connect(g); g.connect(this.sfx); o.start(when); o.stop(when + 0.14);
  }
  /** called every frame while playing */
  update(t: number, mood: string, amb: any[], u: number, narrating: boolean, fade: number) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return; const now = ctx.currentTime; const m = MOODS[mood] || MOODS.warm; const sc = SCALES[m.scale];
    this.music.gain.setTargetAtTime(0.2 * m.level * (narrating ? 0.42 : 1) * (1 - fade * 0.85), now, narrating ? 0.25 : 0.9);
    while (this.nextK * E < t + 0.3) {
      const k = this.nextK++; const when = now + Math.max(0, k * E - t); if (k * E < t - 0.1) continue;
      const base = 146.83; const note = (deg: number) => base * Math.pow(2, (sc[((deg % 7) + 7) % 7] + 1200 * Math.floor(deg / 7)) / 1200);
      const contour = Math.round(5 + 3 * Math.sin(k * 0.37 + Math.floor(k / 16) * 1.3) + 2 * Math.sin(k * 0.11));
      if (k % 4 === 0 || hash(k) < m.dens) this.pluck(note(contour + (hash(k + 9) > 0.8 ? 2 : 0)) * 2, when, 0.12 + hash(k + 3) * 0.08 + (k % 8 === 0 ? 0.05 : 0));
      if (k % 16 === 0) { this.tone(base, when, E * 16, 0.07, false); this.tone(base * 1.5, when, E * 16, 0.035, false); this.pluck(base, when, 0.16); }
      if (k % 32 === 8 && hash(k * 1.7) < m.ney) this.tone(note(contour + 7) , when, E * 7, 0.07, true);
      if (k % 32 === 20 && hash(k * 2.3) < m.ney * 0.8) this.tone(note(contour + 6), when, E * 9, 0.06, true);
    }
    // ambience
    const lv: Record<string, number> = {}; for (const [name, a, b, l] of amb) if (u >= a && u <= b) lv[name] = Math.max(lv[name] || 0, l);
    const set = (n: string, v: number) => this.cont[n].gain.setTargetAtTime(v, now, 0.5);
    set('wind', (lv.wind || 0) * 0.22); set('room', (lv.room || 0) * 0.16); set('scratch', (lv.scratch || 0) * 0.07); set('firebed', (lv.fire || 0) * 0.2);
    const every = (n: string, min: number, max: number, f: (w: number, l: number) => void) => { if (!lv[n]) { this.nextShot[n] = 0; return; } if (!this.nextShot[n]) this.nextShot[n] = now + 0.2; if (now + 0.1 >= this.nextShot[n]) { f(this.nextShot[n], lv[n]); this.nextShot[n] += min + Math.random() * (max - min); if (this.nextShot[n] < now) this.nextShot[n] = now + min; } };
    every('fire', 0.08, 0.7, (w, l) => this.burst(w, 2500 + Math.random() * 3000, 2, 0.03, l * 0.25, 'highpass'));
    every('steps', 0.5, 0.56, (w, l) => this.burst(w, 150, 1, 0.09, l * 0.9, 'lowpass'));
    every('hooves', 0.29, 0.31, (w, l) => { this.burst(w, 900, 4, 0.05, l * 0.5); this.burst(w + 0.11, 700, 4, 0.05, l * 0.35); });
    every('birds', 0.7, 3.2, (w, l) => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) this.chirp(w + i * 0.15, l * 0.03); });
    every('work', 1.0, 1.6, (w, l) => { this.burst(w, 1300, 1.2, 0.3, l * 0.2); if (Math.random() > 0.6) this.burst(w + 0.5, 420, 6, 0.06, l * 0.5); });
    every('paper', 2.4, 5, (w, l) => this.burst(w, 4200, 0.8, 0.22, l * 0.12, 'highpass'));
    every('clap', 0.16, 0.34, (w, l) => this.burst(w, 1500, 1.2, 0.05, l * 0.22));
  }
}
