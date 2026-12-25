// Central timeline: built directly from narration_timing.json (which is measured from the final audio).
// Scene boundaries, sentence times, on-screen titles and fades all derive from it.
import timing from './data/narration_timing.json';

export interface Cue { id: string; text: string; start: number; end: number; showFrom: number; showTo: number }
export interface SceneTime { id: number; title: string; start: number; end: number; dur: number; s: number[]; e: number }
export interface TitleCard { t0: number; t1: number; kind: 'main' | 'place' | 'name' | 'message' | 'final'; text: string; sub?: string }

export class TimelineManager {
  duration: number = (timing as any).duration;
  scenes: SceneTime[] = [];
  cues: Cue[] = [];
  titles: TitleCard[] = [];
  meta = timing as any;
  private speech: number[][] = [];

  constructor() {
    for (const sc of (timing as any).scenes) {
      const s = sc.sentences.map((x: any) => x.start - sc.start);
      this.scenes.push({ id: sc.id, title: sc.title, start: sc.start, end: sc.end, dur: sc.end - sc.start, s, e: sc.sentences.length ? sc.narrationEnd - sc.start : 0 });
      for (const sen of sc.sentences) { this.speech.push([sen.start, sen.end]); for (const c of sen.cues) this.cues.push(c); }
    }
    const S = (n: number) => this.scenes[n - 1];
    this.titles.push({ t0: 2.6, t1: 11.2, kind: 'main', text: 'باغچه‌ی اطفال', sub: 'داستان زندگی جبار باغچه‌بان' });
    this.titles.push({ t0: S(6).start + 1.4, t1: S(6).start + 5.6, kind: 'place', text: 'قفقاز' });
    this.titles.push({ t0: S(7).start + S(7).s[1] + 0.6, t1: S(7).start + S(7).s[1] + 4.8, kind: 'place', text: 'مرند' });
    this.titles.push({ t0: S(7).start + S(7).s[2] + 1.2, t1: S(7).end - 1.2, kind: 'place', text: 'تبریز' });
    this.titles.push({ t0: S(8).start + 1.2, t1: S(8).start + 5, kind: 'place', text: 'تبریز' });
    this.titles.push({ t0: S(9).start + S(9).s[2] + 0.3, t1: S(9).end - 1.4, kind: 'name', text: 'باغچه‌ی اطفال', sub: 'نخستین کودکستان ایران — تبریز' });
    const f = S(16);
    this.titles.push({ t0: f.start + f.dur * 0.6, t1: f.end - 15.5, kind: 'message', text: 'با اراده، پشتکار و امید، می‌توان راه‌های تازه‌ای برای بهتر کردن زندگی دیگران ساخت.' });
    this.titles.push({ t0: f.end - 12.5, t1: f.end - 1.5, kind: 'final', text: 'هیچ کودکی را نباید از یادگیری محروم کرد.', sub: 'با تلاش، خلاقیت و مهربانی می‌توان راهی برای شکوفایی استعدادهای هر کودک پیدا کرد.' });
  }
  sceneIndex(t: number) { for (let i = this.scenes.length - 1; i >= 0; i--) if (t >= this.scenes[i].start) return i; return 0; }
  narrating(t: number) { for (const [a, b] of this.speech) if (t >= a - 0.25 && t <= b + 0.3) return true; return false; }
  /** black overlay 0..1 for film start / end and scene boundaries */
  fade(t: number) {
    const sm = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    let f = 1 - sm(t / 2.6);
    f = Math.max(f, sm((t - (this.duration - 16)) / 3.2));
    for (let i = 1; i < this.scenes.length; i++) { const b = this.scenes[i].start; f = Math.max(f, 1 - sm(Math.abs(t - b) / 1.0)); }
    return f;
  }
}
