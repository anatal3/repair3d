import type { NarrationClip } from './narrationData';

// ---------------------------------------------------------------------------
// Audio manager:
//  - Exactly ONE Iranian Persian narrator (real fa-IR-FaridNeural MP3 clips
//    inlined into the bundle and locked to the master timeline).
//  - Warm cinematic instrumental underscore (with a gentle joyful melody in
//    Scene 2) that ducks slightly whenever the narrator speaks.
//  - Secondary environmental audio: morning breeze, sparrow chirps, distant
//    unintelligible crowd ambience (which hushes at arrival), soft applause.
// ---------------------------------------------------------------------------

const narrFiles = (import.meta as unknown as {
  glob: (p: string, o: object) => Record<string, string>;
}).glob('../assets/narr/*.mp3', { eager: true, query: '?url&inline', import: 'default' });

const CHORDS: number[][] = [
  [146.8, 220.0, 293.7, 440.0], // D warm
  [174.6, 261.6, 349.2, 523.3], // F bright
  [196.0, 246.9, 293.7, 392.0], // G joyful (flags & music)
  [164.8, 246.9, 329.6, 493.9], // E anticipation
  [130.8, 196.0, 246.9, 329.6], // Cmaj7 quiet night
  [146.8, 220.0, 277.2, 370.0], // Dmaj7 sunrise
  [174.6, 220.0, 261.6, 349.2], // F morning walk
  [196.0, 246.9, 293.7, 440.0], // G organized lines
  [146.8, 220.0, 293.7, 440.0], // D journey
  [130.8, 196.0, 261.6, 392.0], // C great crowd
  [116.5, 174.6, 233.1, 349.2], // Bb arrival hush
  [146.8, 185.0, 220.0, 370.0], // D speech reflective
  [164.8, 196.0, 246.9, 392.0], // Em7 thinking
  [174.6, 220.0, 261.6, 392.0], // Fmaj9 sunset reflection
  [146.8, 220.0, 293.7, 370.0], // D closing warmth
];

const JOY_NOTES = [293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63];

export interface SceneAudioState {
  index: number;
  local: number;
  progress: number;
  music: number;
  joyful?: boolean;
  wind: number;
  murmur: number;
  birds: boolean;
  steps?: boolean;
  water?: boolean;
  /** 0 = lively crowd, 1 = silence before the guest speaks */
  hush?: number;
  clapping?: boolean;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private narrGain!: GainNode;
  private musicGain!: GainNode;
  private windGain!: GainNode;
  private crowdGain!: GainNode;
  private birdGain!: GainNode;
  private applauseGain!: GainNode;
  private voices: OscillatorNode[] = [];
  private chord = -1;
  private nextChirp = 0;
  private nextPluck = 0;
  private nextStep = 0;
  private noise!: AudioBuffer;
  private pluckIdx = 0;
  private volume = 0.88;
  private paused = true;

  // Real Persian narrator audio element routed through Web Audio master gain
  private narrEl: HTMLAudioElement | null = null;
  private currentClipId = '';

  async start() {
    if (this.ctx) {
      await this.ctx.resume();
      this.paused = false;
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // Narrator channel (highest priority in mix)
    this.narrGain = ctx.createGain();
    this.narrGain.gain.value = 1.05;
    this.narrGain.connect(this.master);

    this.narrEl = new Audio();
    this.narrEl.preload = 'auto';
    const narrSrc = ctx.createMediaElementSource(this.narrEl);
    narrSrc.connect(this.narrGain);

    // Brown-ish noise buffer for wind, distant crowd ambience, and soft applause
    const len = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }

    this.noise = noiseBuf;

    // Wind / gentle breeze
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuf;
    wind.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 500;
    wf.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(wf).connect(this.windGain).connect(this.master);
    wind.start();

    // Distant crowd ambience (unintelligible soft murmur)
    const crowd = ctx.createBufferSource();
    crowd.buffer = noiseBuf;
    crowd.loop = true;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 420;
    cf.Q.value = 0.45;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0;
    crowd.connect(cf).connect(this.crowdGain).connect(this.master);
    crowd.start();

    // Soft distant applause texture
    const appBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ad = appBuf.getChannelData(0);
    for (let i = 0; i < len; i++) ad[i] = (Math.random() * 2 - 1) * (0.4 + 0.6 * Math.sin(i * 0.002));
    const app = ctx.createBufferSource();
    app.buffer = appBuf;
    app.loop = true;
    const af = ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.value = 1350;
    af.Q.value = 0.9;
    this.applauseGain = ctx.createGain();
    this.applauseGain.gain.value = 0;
    app.connect(af).connect(this.applauseGain).connect(this.master);
    app.start();

    // Warm cinematic string-pad underscore
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    const pf = ctx.createBiquadFilter();
    pf.type = 'lowpass';
    pf.frequency.value = 1250;
    pf.Q.value = 0.4;
    this.musicGain.connect(pf).connect(this.master);
    for (let i = 0; i < 4; i++) {
      for (const detune of [-5.5, 5.5]) {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = CHORDS[0][i];
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = 0.036 / (1 + i * 0.42);
        o.connect(g).connect(this.musicGain);
        o.start();
        this.voices.push(o);
      }
    }

    // Sparrow chirps
    this.birdGain = ctx.createGain();
    this.birdGain.gain.value = 0.42;
    this.birdGain.connect(this.master);

    this.paused = false;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** Synchronizes the single Iranian Persian narrator audio clip to master time `t`. */
  syncNarration(clip: NarrationClip | null, t: number, playing: boolean) {
    if (!this.narrEl || !this.ctx) return;
    if (!playing) {
      if (!this.narrEl.paused) this.narrEl.pause();
      return;
    }
    if (!clip) {
      if (this.currentClipId) {
        this.narrEl.pause();
        this.currentClipId = '';
      }
      return;
    }
    const offset = Math.max(0, t - clip.start);
    if (clip.id !== this.currentClipId) {
      const src = narrFiles[`../assets/narr/${clip.id}.mp3`];
      if (!src) return;
      this.currentClipId = clip.id;
      this.narrEl.src = src;
      this.narrEl.currentTime = offset;
      this.narrEl.play().catch(() => undefined);
    } else {
      if (this.narrEl.paused && offset < clip.duration - 0.12) {
        this.narrEl.currentTime = offset;
        this.narrEl.play().catch(() => undefined);
      } else if (Math.abs(this.narrEl.currentTime - offset) > 0.35 && offset < clip.duration - 0.15) {
        this.narrEl.currentTime = offset;
      }
    }
  }

  stopNarration() {
    if (this.narrEl) this.narrEl.pause();
    this.currentClipId = '';
  }

  update(scene: SceneAudioState, speaking: boolean) {
    if (!this.ctx || this.paused) return;
    const now = this.ctx.currentTime;
    const ramp = (node: AudioParam, v: number, tc = 0.55) => node.setTargetAtTime(v, now, tc);

    // Music ducks politely beneath the narrator's voice so narration is always crystal clear
    const duck = speaking ? 0.62 : 1.0;
    ramp(this.musicGain.gain, 0.28 * scene.music * duck);
    ramp(this.windGain.gain, (0.012 + scene.wind * 0.035) * duck);

    // the crowd falls silent as everyone notices the guest
    const murmur = scene.murmur * (1 - 0.95 * (scene.hush ?? 0));
    ramp(this.crowdGain.gain, murmur * 0.034 * duck, 0.5);
    ramp(this.applauseGain.gain, scene.clapping ? 0.013 * duck : 0, 0.5);

    // footsteps of the walking children: soft, irregular, several feet at once
    if (scene.steps && now >= this.nextStep) {
      this.tap(now, 160 + Math.random() * 120, 0.03 * duck, 0.07);
      if (Math.random() > 0.4) this.tap(now + 0.05 + Math.random() * 0.12, 240 + Math.random() * 160, 0.02 * duck, 0.05);
      this.nextStep = now + 0.24 + Math.random() * 0.1;
    }
    // water splashing on the pavement
    if (scene.water && now >= this.nextStep) {
      this.tap(now, 1500 + Math.random() * 1800, 0.012 * duck, 0.16);
      this.nextStep = now + 0.05 + Math.random() * 0.06;
    }

    if (scene.index !== this.chord) {
      this.chord = scene.index;
      const chord = CHORDS[scene.index % CHORDS.length];
      this.voices.forEach((o, i) => {
        o.frequency.setTargetAtTime(chord[Math.floor(i / 2) % 4], now, 1.3);
      });
    }

    // Gentle joyful plucked instrumental motif in Scene 3 
    if (scene.joyful && now >= this.nextPluck) {
      this.pluck(now, JOY_NOTES[this.pluckIdx % JOY_NOTES.length], 0.022 * duck);
      this.pluckIdx++;
      this.nextPluck = now + 0.58;
    }

    // Sparrow chirps in bird scenes
    if (scene.birds && now >= this.nextChirp) {
      this.chirp(now, duck);
      this.nextChirp = now + 0.7 + Math.random() * 1.9;
    }
  }

  /** One filtered noise burst (footstep, water drop). */
  private tap(at: number, freq: number, gain: number, len: number) {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain * 6, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(f).connect(g).connect(this.master);
    src.start(at, Math.random() * 1.8, len + 0.02);
  }

  private pluck(now: number, freq: number, gainPeak: number) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    o.connect(g).connect(this.master);
    o.start(now);
    o.stop(now + 0.8);
  }

  private chirp(now: number, duck: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const at = now + i * (0.09 + Math.random() * 0.05);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f0 = 3300 + Math.random() * 1500;
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f0 * (1.22 + Math.random() * 0.28), at + 0.03);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.88, at + 0.075);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime((0.036 + Math.random() * 0.02) * duck, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.095);
      o.connect(g).connect(this.birdGain);
      o.start(at);
      o.stop(at + 0.11);
    }
  }

  setPlaying(playing: boolean) {
    this.paused = !playing;
    if (!this.ctx) return;
    if (playing) {
      this.ctx.resume();
    } else {
      this.ctx.suspend();
      if (this.narrEl && !this.narrEl.paused) this.narrEl.pause();
    }
  }
}
