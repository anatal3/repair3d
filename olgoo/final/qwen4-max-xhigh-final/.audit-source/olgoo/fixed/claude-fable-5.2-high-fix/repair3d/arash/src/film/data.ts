import timeline from './timeline.json';

export type SetId = 'battlefield' | 'tent' | 'village' | 'vista' | 'terrace' | 'foot' | 'ascent' | 'summit' | 'flight' | 'jeyhun';
export type Mood = 'war' | 'weary' | 'proposal' | 'worry' | 'tension' | 'hero' | 'solemn' | 'ascent' | 'resolve' | 'prayer' | 'climax' | 'release' | 'flight' | 'border' | 'elegy' | 'legend' | 'finale';
export interface Scene { id: number; title: string; set: SetId; mood: Mood; start: number; duration: number; end: number }
export interface Cue { id: string; sceneId: number; start: number; end: number; text: string }

const META: [string, SetId, Mood][] = [
  ['سرزمین کهن ایران', 'battlefield', 'war'], ['جنگ طولانی و فرساینده', 'battlefield', 'weary'],
  ['افراسیاب و پیشنهاد تورانیان', 'tent', 'proposal'], ['خبر در میان مردم', 'village', 'worry'],
  ['آزمونی دشوار', 'vista', 'tension'], ['آرش کمان‌گیر', 'terrace', 'hero'],
  ['پای کوه دماوند', 'foot', 'solemn'], ['صعود به قله', 'ascent', 'ascent'],
  ['تصمیم بزرگ', 'summit', 'resolve'], ['نیایش بر فراز قله', 'summit', 'prayer'],
  ['کشیدن زه کمان', 'summit', 'climax'], ['رها شدن تیر', 'summit', 'release'],
  ['پرواز بزرگ', 'flight', 'flight'], ['مرز تازه', 'jeyhun', 'border'],
  ['فداکاری', 'summit', 'elegy'], ['افسانه‌ای که زنده می‌ماند', 'jeyhun', 'legend'],
  ['پیام داستان', 'vista', 'finale'],
];

export const SCENES: Scene[] = timeline.scenes.map((s, i) => ({
  id: s.id, title: META[i][0], set: META[i][1], mood: META[i][2], start: s.start, duration: s.duration, end: s.start + s.duration,
}));
export const CUES: Cue[] = timeline.cues;
export const TOTAL = timeline.total;

export const sceneAt = (t: number): Scene => SCENES.find((s) => t >= s.start && t < s.end) ?? SCENES[SCENES.length - 1];
export const cueAt = (t: number): Cue | null => CUES.find((c) => t >= c.start && t <= c.end + 0.35) ?? null;
export const cue = (id: string): Cue => CUES.find((c) => c.id === id)!;
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
