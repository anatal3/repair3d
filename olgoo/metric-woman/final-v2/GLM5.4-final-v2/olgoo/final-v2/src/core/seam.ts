/**
 * جای دوخت: آفست موازی منحنی‌ها.
 * آفستِ یک بزیهٔ مکعبی خودش بزیه نیست؛ پس هر قطعه با هرمیتِ مشتقِ دقیق آفست
 *   Q(t) = B(t) + d·n(t)   و   Q'(t) = B'(t)·(1 + d·κ(t))
 * تقریب زده و آن‌قدر نصف می‌شود که خطا زیر ۰٫۰۱ میلی‌متر برود.
 */
import {
  type P, type Seg, add, at, cubic, curvature, d1, dist, line, meet, mul, pt, split, tangent,
} from "./bezier";
import type { Edge } from "./draft";
import type { Seam } from "./fields";

const TOL = 0.001; // cm
const MITER = 2.4;

const outward = (t: P): P => pt(t.y, -t.x);
const offPt = (s: Seg, t: number, d: number): P => add(at(s, t), outward(tangent(s, t)), d);

export function offsetSeg(s: Seg, d: number, depth = 0): Seg[] {
  if (d === 0) return [s];
  if (s.k === "L") return [line(offPt(s, 0, d), offPt(s, 1, d))];
  const q0 = offPt(s, 0, d);
  const q3 = offPt(s, 1, d);
  const v0 = mul(d1(s, 0), 1 + d * curvature(s, 0));
  const v1 = mul(d1(s, 1), 1 + d * curvature(s, 1));
  const q = cubic(q0, add(q0, v0, 1 / 3), add(q3, v1, -1 / 3), q3);
  let err = 0;
  for (const t of [0.25, 0.5, 0.75]) err = Math.max(err, dist(at(q, t), offPt(s, t, d)));
  if (err < TOL || depth >= 7) return [q];
  const [a, b] = split(s, 0.5);
  return [...offsetSeg(a, d, depth + 1), ...offsetSeg(b, d, depth + 1)];
}

interface Run {
  segs: Seg[];
  d: number;
  /** نقطهٔ واقعی درز در ابتدای این تکه */
  v: P;
  t0: P;
  t1: P;
}

/** کوتاه کردن انتهای مسیر تا خط (p, dir)؛ برای گوشه‌های تو رفته */
function trimEnd(segs: Seg[], p: P, dir: P): Seg[] {
  const side = (q: P) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
  for (let i = segs.length - 1; i >= Math.max(0, segs.length - 4); i--) {
    const s = segs[i];
    const a = side(s.a);
    const b = side(s.b);
    if (a === 0 || a * b > 0) continue;
    let lo = 0;
    let hi = 1;
    for (let n = 0; n < 50; n++) {
      const m = (lo + hi) / 2;
      if (side(at(s, m)) * a > 0) lo = m;
      else hi = m;
    }
    return [...segs.slice(0, i), split(s, hi)[0]];
  }
  return segs;
}

/** انتهای مسیر را تا صفحهٔ عمود بر t که از p می‌گذرد عقب می‌برد؛ اگر همهٔ مسیر جلوتر از p باشد، خالی می‌شود */
function trimBack(segs: Seg[], p: P, t: P): Seg[] {
  const along = (q: P) => (q.x - p.x) * t.x + (q.y - p.y) * t.y;
  let i = segs.length - 1;
  while (i >= 0 && along(segs[i].a) > 0) i--;
  if (i < 0) return [];
  const s = segs[i];
  if (along(s.b) <= 0) return segs;
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 50; n++) {
    const m = (lo + hi) / 2;
    if (along(at(s, m)) <= 0) lo = m;
    else hi = m;
  }
  return [...segs.slice(0, i), split(s, hi)[0]];
}

export interface SeamResult {
  path: Seg[];
  /** منحنی‌ای که شعاعش از جای دوخت کوچک‌تر است و لبهٔ برش را می‌شکند */
  tight: boolean;
}

export function seamPath(edges: Edge[], seam: Seam): SeamResult {
  const width = (k: Edge["kind"]): number =>
    k === "neck" || k === "armhole" ? seam.curve : k === "fold" ? 0 : seam.main;

  // زاپاس لبه: امتداد پهلوها زیر لبه، قرینهٔ پهلو نسبت به خط لبه، تا بعد از تا خوردن روی هم بنشیند.
  const flat: { s: Seg; d: number }[] = [];
  edges.forEach((e, i) => {
    if (e.kind !== "hem" || seam.hem <= 0) {
      e.segs.forEach((s) => flat.push({ s, d: e.kind === "hem" ? 0 : width(e.kind) }));
      return;
    }
    const s = e.segs[0];
    const prev = edges[i - 1];
    const next = edges[(i + 1) % edges.length];
    const fold = (dir: P): P => {
      const k = Math.abs(dir.y) > 0.2 ? dir.x / dir.y : 0;
      return pt(-k * seam.hem, seam.hem);
    };
    const tp = tangent(prev.segs[prev.segs.length - 1], 1);
    const tn = mul(tangent(next.segs[0], 0), -1);
    const a2 = add(s.a, fold(tp));
    const b2 = add(s.b, fold(tn));
    flat.push({ s: line(s.a, a2), d: width(prev.kind) }, { s: line(a2, b2), d: 0 }, { s: line(b2, s.b), d: width(next.kind) });
  });

  let tight = false;
  const runs: Run[] = flat.map(({ s, d }) => {
    if (s.k === "C" && d > 0) for (let i = 0; i <= 40; i++) if (1 + d * curvature(s, i / 40) < 0.05) tight = true;
    return { segs: offsetSeg(s, d), d, v: s.a, t0: tangent(s, 0), t1: tangent(s, 1) };
  });

  const n = runs.length;
  const join: P[][] = runs.map(() => []);
  for (let i = 0; i < n; i++) {
    const a = runs[i];
    const b = runs[(i + 1) % n];
    const cross = a.t1.x * b.t0.y - a.t1.y * b.t0.x;
    const ea = a.segs[a.segs.length - 1].b;
    const sb = b.segs[0].a;
    if (dist(ea, sb) < 1e-7) continue;
    if (Math.abs(cross) < 0.02) {
      // اتصال مماسی: گوشه‌ای نیست. ولی اگر ابتدای b از انتهای a عقب‌تر باشد، خطِ اتصال روی خودِ منحنی برمی‌گردد
      // و یک زائدهٔ رفت‌وبرگشتی می‌سازد؛ پس a تا تراز ابتدای b کوتاه می‌شود.
      if ((sb.x - ea.x) * a.t1.x + (sb.y - ea.y) * a.t1.y < -1e-6) a.segs = trimBack(a.segs, sb, a.t1);
      continue;
    }
    const x = meet(ea, a.t1, sb, b.t0);
    if (!x) continue;
    if (cross > 0) {
      // اگر محل برخورد پشتِ انتهای a یا جلوتر از ابتدای b باشد، امتداد دادن یک زائدهٔ رفت‌وبرگشتی می‌سازد؛ همان‌جا کوتاه می‌شود
      const la = a.segs[a.segs.length - 1];
      const lb = b.segs[0];
      const back = (x.x - ea.x) * a.t1.x + (x.y - ea.y) * a.t1.y;
      const ahead = (x.x - sb.x) * b.t0.x + (x.y - sb.y) * b.t0.y;
      let cut = false;
      if (back < -1e-9 && la.k === "L" && dist(la.a, ea) > -back) {
        a.segs[a.segs.length - 1] = line(la.a, x);
        cut = true;
      }
      if (ahead > 1e-9 && lb.k === "L" && dist(sb, lb.b) > ahead) {
        b.segs[0] = line(x, lb.b);
        cut = true;
      }
      if (!cut && dist(x, b.v) <= MITER * Math.max(a.d, b.d, 0.01)) join[i] = [x];
      continue; // گوشهٔ خیلی تیز: پخ
    }
    // گوشهٔ تو رفته
    if (a.segs.length === 1 && a.segs[0].k === "L") a.segs = [line(a.segs[0].a, x)];
    else a.segs = trimEnd(a.segs, sb, b.t0);
    if (b.segs.length === 1 && b.segs[0].k === "L") b.segs = [line(a.segs[a.segs.length - 1].b, b.segs[0].b)];
  }

  const path: Seg[] = [];
  const push = (s: Seg) => {
    if (s.k === "C" || dist(s.a, s.b) > 1e-7) path.push(s);
  };
  for (let i = 0; i < n; i++) {
    runs[i].segs.forEach(push);
    let cur = runs[i].segs[runs[i].segs.length - 1].b;
    for (const x of join[i]) {
      push(line(cur, x));
      cur = x;
    }
    push(line(cur, runs[(i + 1) % n].segs[0].a));
  }
  return { path, tight };
}

export const seamActive = (s: Seam): boolean => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);
