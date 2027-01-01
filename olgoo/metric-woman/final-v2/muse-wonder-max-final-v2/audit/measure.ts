/**
 * اندازه‌گیری مستقل هندسهٔ کشیده‌شده.
 * هیچ‌کدام از فرمول‌ها یا توابع نسخهٔ تحت آزمون (pathBox ،closedArmX ،auditDraft …)
 * اینجا استفاده نمی‌شود؛ منحنی‌ها با نمونه‌برداری متراکم و دِکاستلژویِ نوشته‌شده در همین فایل سنجیده می‌شوند.
 */
export interface Pt {
  x: number;
  y: number;
}
export type Seg =
  | { k: "L"; a: Pt; b: Pt }
  | { k: "C"; a: Pt; c1: Pt; c2: Pt; b: Pt };

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** ارزیابی نقطهٔ روی قطعه با دِکاستلژو (مستقل از bezier.ts برنامه) */
export function evalSeg(s: Seg, t: number): Pt {
  if (s.k === "L") return lerp(s.a, s.b, t);
  const p01 = lerp(s.a, s.c1, t);
  const p12 = lerp(s.c1, s.c2, t);
  const p23 = lerp(s.c2, s.b, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  return lerp(p012, p123, t);
}

/** نمونه‌برداری یکنواخت از یک مسیر؛ هر قطعه n نمونه (بدون تکرار نقطهٔ اتصال) */
export function samplePath(segs: Seg[], per = 400): Pt[] {
  const out: Pt[] = [];
  for (const s of segs) {
    const n = s.k === "L" ? 2 : per;
    for (let i = 0; i < n; i++) out.push(evalSeg(s, i / n));
  }
  if (segs.length) out.push(evalSeg(segs[segs.length - 1], 1));
  return out;
}

/** طول چندخطیِ تقریبی متراکم (cm یا mm بسته به ورودی) */
export function polyLen(pts: Pt[]): number {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}
export const pathLenDense = (segs: Seg[], per = 600): number => polyLen(samplePath(segs, per));

/** دوران نقطه حول مرکز؛ زاویه رادیان، همان قرارداد مختصات صفحه (y رو به پایین) */
export const rotPt = (p: Pt, c: Pt, ang: number): Pt => {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};
/** دوران قطعه: دوران هر چهار نقطهٔ یک بزیهٔ مکعبی، خودِ منحنیِ چرخیده است */
export const rotSeg = (s: Seg, c: Pt, ang: number): Seg =>
  s.k === "L"
    ? { k: "L", a: rotPt(s.a, c, ang), b: rotPt(s.b, c, ang) }
    : { k: "C", a: rotPt(s.a, c, ang), c1: rotPt(s.c1, c, ang), c2: rotPt(s.c2, c, ang), b: rotPt(s.b, c, ang) };

/**
 * باریک‌ترین x حلقهٔ جلو وقتی پنس سینه بسته است:
 * کل حلقه دور نوک سینه به اندازهٔ ‎−theta می‌چرخد و کمینهٔ x روی نمونه‌های متراکم خوانده می‌شود.
 * برمی‌گرداند: کمینهٔ x و جای پارامتری آن (کدام قطعه و چه tای) تا معلوم شود چه چیزی محدودکننده است.
 */
export function closedArmMinX(arm: Seg[], bp: Pt, theta: number, per = 1200): { minX: number; seg: number; t: number } {
  let minX = Infinity;
  let seg = -1;
  let tt = 0;
  arm.forEach((s, i) => {
    const r = rotSeg(s, bp, -theta);
    const n = r.k === "L" ? 2 : per;
    for (let j = 0; j <= n; j++) {
      const p = evalSeg(r, j / n);
      if (p.x < minX) {
        minX = p.x;
        seg = i;
        tt = j / n;
      }
    }
  });
  return { minX, seg, t: tt };
}

/** کمینهٔ x یک مسیر (نمونه‌برداری متراکم) */
export function pathMinX(segs: Seg[], per = 1200): number {
  let m = Infinity;
  for (const p of samplePath(segs, per)) m = Math.min(m, p.x);
  return m;
}

/** تقاطع سرهٔ دو پاره‌خط (تماس در سرها تقاطع شمرده نمی‌شود) */
function properCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const s = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const s1 = s(a, b, c);
  const s2 = s(a, b, d);
  const s3 = s(c, d, a);
  const s4 = s(c, d, b);
  return ((s1 > 0 && s2 < 0) || (s1 < 0 && s2 > 0)) && ((s3 > 0 && s4 < 0) || (s3 < 0 && s4 > 0));
}

export interface CrossReport {
  crossings: number;
  /** رفت‌وبرگشت: نقطه‌ای که مسیر پس از دور شدن دست‌کم minArc میلی‌متر، دوباره به کمتر از eps میلی‌متری آن برمی‌گردد */
  revisits: number;
}

/**
 * خودتقاطعی و زائدهٔ رفت‌وبرگشتی یک خط بسته/باز، روی چندخطیِ متراکم.
 * revisits برای گرفتن «دندانه‌ای که جلو می‌رود و برمی‌گردد» است؛ حتی اگر دقیقاً روی خودش نیفتد.
 */
export function polylineFaults(ptsIn: Pt[], eps: number, minArc: number): CrossReport {
  // رقیق‌سازی تا سقف ۱۶۰۰ نقطه: منحنی‌های آفست نرم‌اند و وتر ۲میلی‌متری از خود منحنی بیش از چندصدم میلی‌متر دور نمی‌شود
  let pts = ptsIn;
  if (pts.length > 1600) {
    const k = Math.ceil(pts.length / 1600);
    pts = pts.filter((_, i) => i % k === 0 || i === pts.length - 1);
  }
  const n = pts.length;
  let crossings = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ax0 = Math.min(a.x, b.x);
    const ax1 = Math.max(a.x, b.x);
    const ay0 = Math.min(a.y, b.y);
    const ay1 = Math.max(a.y, b.y);
    for (let j = i + 2; j < n - 1; j++) {
      const c = pts[j];
      const d = pts[j + 1];
      if (Math.max(c.x, d.x) < ax0 || Math.min(c.x, d.x) > ax1 || Math.max(c.y, d.y) < ay0 || Math.min(c.y, d.y) > ay1) continue;
      if (properCross(a, b, c, d)) crossings++;
    }
  }
  // بازبینی: فاصلهٔ اقلیدسی کوچک با فاصلهٔ کمانی بزرگ
  const arc: number[] = [0];
  for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  let revisits = 0;
  // روی نمونه‌های رقیق‌شده (حداکثر ~۹۰۰ نقطه) برای سرعت
  const step = Math.max(1, Math.floor(n / 900));
  const q: Pt[] = [];
  const qa: number[] = [];
  for (let i = 0; i < n; i += step) {
    q.push(pts[i]);
    qa.push(arc[i]);
  }
  const m = q.length;
  outer: for (let i = 0; i < m; i++) {
    for (let j = i + 2; j < m; j++) {
      if (qa[j] - qa[i] < minArc) continue;
      if (Math.hypot(q[j].x - q[i].x, q[j].y - q[i].y) < eps) {
        revisits++;
        continue outer;
      }
    }
  }
  return { crossings, revisits };
}

/** حلقهٔ بسته است؟ نقطهٔ پایانی چندخطی با نقطهٔ آغاز یکی است */
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
