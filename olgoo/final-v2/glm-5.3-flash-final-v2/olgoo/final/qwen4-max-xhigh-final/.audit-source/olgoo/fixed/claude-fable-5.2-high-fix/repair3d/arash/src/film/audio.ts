import { voiceUrls } from './assets';
import { CUES, Mood, Scene, SCENES, cue } from './data';

/** Persian modal material (D-based, Homayoun / Esfahan flavours), frequencies in Hz */
const N = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25, 587.33, 622.25, 739.99];
interface Score { bpm: number; chord: number[]; santur: number[]; ney: number[]; drum: number; pad: number; wind: number; river?: number }
const SCORE: Record<Mood, Score> = {
  war: { bpm: 56, chord: [0, 4], santur: [], ney: [7, 8, 9, -1, 8, 7, -1, -1], drum: 1, pad: 0.8, wind: 0.5 },
  weary: { bpm: 50, chord: [0, 3], santur: [], ney: [8, 7, 5, -1, 4, -1, 5, -1], drum: 0.5, pad: 0.8, wind: 0.8 },
  proposal: { bpm: 66, chord: [3, 7], santur: [7, -1, 9, 10, -1, 11, 10, -1], ney: [], drum: 0, pad: 0.6, wind: 0.1 },
  worry: { bpm: 60, chord: [0, 5], santur: [10, -1, -1, 8, -1, -1, 7, -1], ney: [-1, -1, 10, 8, -1, 7, -1, -1], drum: 0, pad: 0.7, wind: 0.3 },
  tension: { bpm: 72, chord: [0, 4], santur: [7, 11, 7, 12, 7, 11, 7, 9], ney: [], drum: 0.8, pad: 0.8, wind: 0.6 },
  hero: { bpm: 80, chord: [0, 4, 7], santur: [7, 9, 11, 14, 13, 11, 10, 11], ney: [14, -1, -1, 13, 11, -1, -1, -1], drum: 0.7, pad: 1, wind: 0.3 },
  solemn: { bpm: 58, chord: [3, 7, 10], santur: [], ney: [7, -1, 10, 11, -1, 10, 8, -1], drum: 0.25, pad: 0.9, wind: 0.6 },
  ascent: { bpm: 84, chord: [0, 4, 7], santur: [7, 9, 10, 11, 9, 10, 11, 12], ney: [11, -1, 12, -1, 14, -1, 11, -1], drum: 1, pad: 1, wind: 1.3 },
  resolve: { bpm: 56, chord: [4, 7], santur: [11, -1, -1, 10, -1, -1, 9, -1], ney: [-1, 11, 10, 9, -1, 7, -1, -1], drum: 0, pad: 0.8, wind: 1.1 },
  prayer: { bpm: 50, chord: [0, 7, 11], santur: [], ney: [14, 13, 11, -1, 10, 9, 10, 11], drum: 0, pad: 1, wind: 0.7 },
  climax: { bpm: 92, chord: [0, 4, 7], santur: [7, 7, 11, 7, 12, 7, 14, 7], ney: [14, -1, -1, -1, 15, -1, 16, -1], drum: 1.2, pad: 1.1, wind: 1.3 },
  release: { bpm: 96, chord: [7, 11, 14], santur: [11, 14, 16, 14, 11, 14, 16, 14], ney: [16, -1, 14, -1, -1, -1, 14, -1], drum: 1.1, pad: 1.2, wind: 1.4 },
  flight: { bpm: 92, chord: [0, 7, 9], santur: [7, 11, 14, 13, 11, 10, 11, 14], ney: [14, -1, 16, 14, -1, 13, 11, -1], drum: 0.8, pad: 1.1, wind: 1.1 },
  border: { bpm: 62, chord: [3, 7, 10], santur: [14, -1, 11, -1, 10, -1, 9, -1], ney: [-1, -1, 11, 10, 9, -1, 7, -1], drum: 0, pad: 0.8, wind: 0.4, river: 1 },
  elegy: { bpm: 46, chord: [0, 5], santur: [], ney: [11, 10, 8, -1, 7, 5, 7, -1], drum: 0, pad: 0.85, wind: 0.5 },
  legend: { bpm: 70, chord: [0, 4, 7], santur: [7, 9, 11, 14, 13, 11, 14, -1], ney: [14, -1, 11, -1, 9, 11, 14, -1], drum: 0.3, pad: 1.1, wind: 0.3, river: 0.7 },
  finale: { bpm: 58, chord: [0, 7, 11], santur: [14, -1, 11, -1, 9, -1, 11, -1], ney: [-1, -1, 14, -1, -1, 11, 14, -1], drum: 0, pad: 1, wind: 0.3 },
};

interface SfxEvent { t: number; play: () => void }

export class FilmAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private voice!: GainNode;
  private sfx!: GainNode;
  private verb!: ConvolverNode;
  private windG!: GainNode;
  private windF!: BiquadFilterNode;
  private riverG!: GainNode;
  private noise!: AudioBuffer;
  private buffers = new Map<string, AudioBuffer>();
  private plucks = new Map<number, AudioBuffer>();
  private src: { id: string; node: AudioBufferSourceNode; startedAt: number; offset: number } | null = null;
  private nextBeat = 0;
  private beat = 0;
  private lastT = 0;
  private events: SfxEvent[] = [];
  private volume = 0.85;
  private muted = false;

  init(): void {
    if (this.ctx) return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(comp);
    this.voice = this.bus(1.25);
    this.music = this.bus(0.6);
    this.sfx = this.bus(0.8);
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.8, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2);
    }
    this.verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.verb.connect(wet);
    wet.connect(this.music);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < nd.length; i++) {
      last = (last + 0.05 * (Math.random() * 2 - 1)) / 1.05;
      nd[i] = last * 3.2;
    }
    const loop = (type: BiquadFilterType, f: number, q: number): [GainNode, BiquadFilterNode] => {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(fl).connect(g).connect(this.sfx);
      s.start();
      return [g, fl];
    };
    [this.windG, this.windF] = loop('bandpass', 420, 0.8);
    [this.riverG] = loop('highpass', 900, 0.4);
    this.buildEvents();
    void this.decodeAll();
  }

  private bus(v: number) {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    g.connect(this.master);
    return g;
  }

  private async decodeAll() {
    for (const c of CUES) {
      const url = voiceUrls[`../assets/voice/${c.id}.mp3`];
      if (!url || !this.ctx) continue;
      try {
        const data = await (await fetch(url)).arrayBuffer();
        this.buffers.set(c.id, await this.ctx.decodeAudioData(data));
      } catch (e) {
        console.warn('voice clip failed', c.id, e);
      }
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && !this.muted) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }
  resume() {
    this.init();
    void this.ctx!.resume();
  }
  pause() {
    this.stopVoice();
    void this.ctx?.suspend();
  }
  seek(t: number) {
    this.stopVoice();
    this.lastT = t;
  }
  private stopVoice() {
    try {
      this.src?.node.stop();
    } catch {
      /* already stopped */
    }
    this.src = null;
  }

  /** keep the narrator locked to the film clock */
  update(time: number, scene: Scene): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const c = CUES.find((q) => time >= q.start && time < q.end - 0.02);
    if (c) {
      const buf = this.buffers.get(c.id);
      const off = time - c.start;
      const drift = this.src && this.src.id === c.id ? Math.abs(now - this.src.startedAt + this.src.offset - off) : 0;
      if (buf && (this.src?.id !== c.id || drift > 0.3)) {
        this.stopVoice();
        const node = ctx.createBufferSource();
        node.buffer = buf;
        node.connect(this.voice);
        node.start(0, Math.min(off, buf.duration - 0.01));
        this.src = { id: c.id, node, startedAt: now, offset: off };
      }
    }

    const sc = SCORE[scene.mood];
    this.music.gain.setTargetAtTime(c ? 0.44 : 1.0, now, c ? 0.15 : 0.6);
    this.windG.gain.setTargetAtTime(sc.wind * 0.11 * (c ? 0.7 : 1), now, 0.6);
    this.windF.frequency.setTargetAtTime(320 + sc.wind * 260 + Math.sin(time * 0.6) * 130 + Math.sin(time * 1.7) * 60, now, 0.4);
    this.riverG.gain.setTargetAtTime((sc.river ?? 0) * 0.03, now, 0.8);

    if (now >= this.nextBeat - 0.05) {
      if (now - this.nextBeat > 1) this.nextBeat = now;
      const step = 60 / sc.bpm / 2;
      const i = this.beat % 8;
      const t = Math.max(now, this.nextBeat);
      if (this.beat % 16 === 0) sc.chord.forEach((n) => this.pad(N[n] / (n < 7 ? 2 : 1), t, step * 17, 0.045 * sc.pad));
      const s = sc.santur.length ? sc.santur[i] : -1;
      if (s >= 0) this.pluck(N[s], t, 0.16);
      const y = sc.ney.length && this.beat % 2 === 0 ? sc.ney[(this.beat >> 1) % 8] : -1;
      if (y >= 0) this.ney(N[y], t, step * 3.6, 0.075);
      if (sc.drum && (i === 0 || (i === 3 && sc.drum >= 0.8) || (i === 4 && sc.drum >= 1))) this.drum(t, 0.3 * sc.drum * (i === 0 ? 1 : 0.55));
      this.beat++;
      this.nextBeat = t + step;
    }

    if (time > this.lastT && time - this.lastT < 0.8) for (const e of this.events) if (e.t > this.lastT && e.t <= time) e.play();
    this.lastT = time;
  }

  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private pad(f: number, t: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + dur * 0.3);
    g.gain.setValueAtTime(v, t + dur * 0.65);
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
    lp.connect(g);
    g.connect(this.music);
    g.connect(this.verb);
    for (const det of [-9, 0, 8]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur * 1.2);
    }
  }
  /** Karplus-Strong hammered string, santur-like */
  private pluck(f: number, t: number, v: number) {
    const ctx = this.ctx!;
    let b = this.plucks.get(f);
    if (!b) {
      const sr = ctx.sampleRate;
      b = ctx.createBuffer(1, sr * 1.8, sr);
      const d = b.getChannelData(0);
      for (const det of [1, 1.003]) {
        const n = Math.round(sr / (f * 2 * det));
        const ring = Array.from({ length: n }, () => Math.random() * 2 - 1);
        for (let i = 0; i < d.length; i++) {
          const k = i % n;
          const s = ring[k];
          ring[k] = (s + ring[(k + 1) % n]) * 0.4975;
          d[i] += s * 0.5;
        }
      }
      this.plucks.set(f, b);
    }
    const s = ctx.createBufferSource();
    s.buffer = b;
    const g = ctx.createGain();
    g.gain.value = v;
    s.connect(g);
    g.connect(this.music);
    g.connect(this.verb);
    s.start(t);
  }
  /** breathy end-blown flute */
  private ney(f: number, t: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    this.env(g, t, dur * 0.25, v, dur * 0.9);
    g.connect(this.music);
    g.connect(this.verb);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.14);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
    lfo.connect(lg).connect(o.frequency);
    o.connect(g);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 14;
    const ng = ctx.createGain();
    ng.gain.value = 2.2;
    n.connect(bp).connect(ng).connect(g);
    for (const x of [o, lfo, n]) {
      x.start(t);
      x.stop(t + dur * 1.2);
    }
  }
  private drum(t: number, v: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.3);
    this.env(g, t, 0.005, v, 0.5);
    o.connect(g);
    g.connect(this.music);
    g.connect(this.verb);
    o.start(t);
    o.stop(t + 0.6);
  }
  private burst(type: BiquadFilterType, f0: number, f1: number, dur: number, v: number, q = 1) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    this.env(g, t, Math.min(0.06, dur * 0.2), v, dur);
    s.connect(fl).connect(g).connect(this.sfx);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.1);
  }
  private tone(f0: number, f1: number, dur: number, v: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, 0.005, v, dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  private buildEvents() {
    const s = (id: number) => SCENES[id - 1];
    const ev: SfxEvent[] = [];
    // boots on rock during the ascent; hooves and cloth elsewhere
    for (let t = s(8).start + 0.4; t < s(8).end - 1; t += 0.74) ev.push({ t, play: () => this.burst('bandpass', 900 + Math.random() * 500, 300, 0.14, 0.35, 0.9) });
    for (let t = s(4).start + 0.3; t < s(4).start + 8.4; t += 0.56) ev.push({ t, play: () => this.burst('lowpass', 700, 200, 0.1, 0.25) });
    for (const t of [3, 9, 17, 22]) ev.push({ t: s(1).start + t, play: () => this.burst('bandpass', 260, 180, 1.4, 0.18, 3) });
    const creak = () => {
      this.tone(96, 150, 1.6, 0.05, 'sawtooth');
      this.burst('bandpass', 700, 1100, 1.6, 0.1, 9);
    };
    ev.push({ t: cue('S11_02').start + 0.8, play: creak }, { t: cue('S11_02').start + 4.6, play: creak }, { t: cue('S11_03a').start + 1, play: creak });
    ev.push({
      t: cue('S12_01').start - 0.15,
      play: () => {
        this.tone(230, 70, 0.55, 0.5, 'triangle');
        this.tone(470, 180, 0.2, 0.18, 'square');
        this.burst('bandpass', 2600, 240, 2.2, 0.55, 1.4);
      },
    });
    for (let t = s(13).start + 0.5; t < s(13).end - 3; t += 4.3) ev.push({ t, play: () => this.burst('bandpass', 1500, 500, 2.4, 0.16, 2) });
    ev.push({
      t: s(14).start + 6.4,
      play: () => {
        this.tone(190, 50, 0.28, 0.8);
        this.burst('lowpass', 1800, 200, 0.18, 0.6);
      },
    });
    this.events = ev;
  }

  dispose() {
    this.stopVoice();
    void this.ctx?.close();
    this.ctx = null;
  }
}
