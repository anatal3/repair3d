/**
 * جای دوخت: آفست موازی منحنی‌ها.
 * آفستِ یک بزیهٔ مکعبی خودش بزیه نیست؛ پس هر قطعه با هرمیتِ مشتقِ دقیق آفست
 *   Q(t) = B(t) + d·n(t)   و   Q'(t) = B'(t)·(1 + d·κ(t))
 * تقریب زده و آن‌قدر نصف می‌شود که خطا زیر ۰٫۰۱ میلی‌متر برود.
 */
import {
  type P, type Seg, add, at, cubic, curvature, d1, dist, lerp, line, meet, mul, pt, split, tangent,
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
  isLine: boolean;
  d: number;
  /** نقطهٔ واقعی درز در ابتدای این تکه */
  v: P;
  t0: P;
  t1: P;
}

/** کوتاه کردن انتهای مسیر تا خط (p, dir) */
function trimEnd(segs: Seg[], p: P, dir: P): Seg[] {
  const side = (q: P) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
  for (let i = segs.length - 1; i >= Math.max(0, segs.length - 6); i--) {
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
    return [...segs.slice(0, i), split(s, (lo + hi) / 2)[0]];
  }
  return segs;
}

/** کوتاه کردن ابتدای مسیر از خط (p, dir) */
function trimStart(segs: Seg[], p: P, dir: P): Seg[] {
  const side = (q: P) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
  for (let i = 0; i < Math.min(segs.length, 6); i++) {
    const s = segs[i];
    const a = side(s.a);
    const b = side(s.b);
    if (b === 0 || a * b > 0) continue;
    let lo = 0;
    let hi = 1;
    for (let n = 0; n < 50; n++) {
      const m = (lo + hi) / 2;
      if (side(at(s, m)) * b > 0) hi = m;
      else lo = m;
    }
    return [split(s, (lo + hi) / 2)[1], ...segs.slice(i + 1)];
  }
  return segs;
}

/** تقاطع دقیق دو قطعه (خط یا منحنی) در نزدیکی گوشهٔ تو رفته */
function segIntersect(s1: Seg, s2: Seg): { t1: number; t2: number; p: P } | null {
  const k1 = s1.k === "L" ? 1 : 24;
  const k2 = s2.k === "L" ? 1 : 24;
  const p1 = Array.from({ length: k1 + 1 }, (_, i) => at(s1, i / k1));
  const p2 = Array.from({ length: k2 + 1 }, (_, i) => at(s2, i / k2));
  for (let i = k1 - 1; i >= 0; i--) {
    for (let j = 0; j < k2; j++) {
      const a = p1[i];
      const b = p1[i + 1];
      const c = p2[j];
      const d = p2[j + 1];
      const rx = b.x - a.x;
      const ry = b.y - a.y;
      const sx = d.x - c.x;
      const sy = d.y - c.y;
      const det = rx * sy - ry * sx;
      if (Math.abs(det) < 1e-12) continue;
      const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / det;
      const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det;
      if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
        let t1 = Math.max(0, Math.min(1, (i + t) / k1));
        let t2 = Math.max(0, Math.min(1, (j + u) / k2));
        // اگر یکی منحنی و دیگری خط باشد، ریشه را دقیق روی منحنی پیدا می‌کنیم تا شکاف میکرونی نماند
        if (s1.k === "C" && s2.k === "L") {
          const dir = pt(s2.b.x - s2.a.x, s2.b.y - s2.a.y);
          const side = (q: P) => dir.x * (q.y - s2.a.y) - dir.y * (q.x - s2.a.x);
          let lo = i / k1;
          let hi = (i + 1) / k1;
          const sLo = side(at(s1, lo));
          const sHi = side(at(s1, hi));
          if (sLo * sHi <= 0) {
            for (let n = 0; n < 45; n++) {
              const m = (lo + hi) / 2;
              if (side(at(s1, m)) * sLo > 0) lo = m;
              else hi = m;
            }
            t1 = (lo + hi) / 2;
            const p = at(s1, t1);
            const len2 = dir.x * dir.x + dir.y * dir.y;
            t2 = len2 > 1e-12 ? Math.max(0, Math.min(1, ((p.x - s2.a.x) * dir.x + (p.y - s2.a.y) * dir.y) / len2)) : t2;
            return { t1, t2, p };
          }
        } else if (s1.k === "L" && s2.k === "C") {
          const dir = pt(s1.b.x - s1.a.x, s1.b.y - s1.a.y);
          const side = (q: P) => dir.x * (q.y - s1.a.y) - dir.y * (q.x - s1.a.x);
          let lo = j / k2;
          let hi = (j + 1) / k2;
          const sLo = side(at(s2, lo));
          const sHi = side(at(s2, hi));
          if (sLo * sHi <= 0) {
            for (let n = 0; n < 45; n++) {
              const m = (lo + hi) / 2;
              if (side(at(s2, m)) * sLo > 0) lo = m;
              else hi = m;
            }
            t2 = (lo + hi) / 2;
            const p = at(s2, t2);
            const len2 = dir.x * dir.x + dir.y * dir.y;
            t1 = len2 > 1e-12 ? Math.max(0, Math.min(1, ((p.x - s1.a.x) * dir.x + (p.y - s1.a.y) * dir.y) / len2)) : t1;
            return { t1, t2, p };
          }
        }
        return { t1, t2, p: at(s1, t1) };
      }
    }
  }
  return null;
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
  const active = flat.filter(({ s }) => s.k === "C" || dist(s.a, s.b) > 1e-7);
  for (const { s, d } of active) {
    if (s.k === "C" && d > 0) for (let i = 0; i <= 40; i++) if (1 + d * curvature(s, i / 40) < 0.05) tight = true;
  }

  const makeRuns = (items: { s: Seg; d: number }[]): Run[] =>
    items.map(({ s, d }) => ({
      segs: offsetSeg(s, d),
      isLine: s.k === "L",
      d,
      v: s.a,
      t0: tangent(s, 0),
      t1: tangent(s, 1),
    }));

  const applyJoins = (rs: Run[]): P[][] => {
    const n = rs.length;
    const join: P[][] = rs.map(() => []);
    for (let i = 0; i < n; i++) {
      const a = rs[i];
      const b = rs[(i + 1) % n];
      const cross = a.t1.x * b.t0.y - a.t1.y * b.t0.x;
      const ea = a.segs[a.segs.length - 1].b;
      const sb = b.segs[0].a;
      if (dist(ea, sb) < 1e-7) continue;

      // اتصال تقریباً مماس: اگر هم‌پوشانی عقب‌گرد داشت، در نقطهٔ میانی کوتاه شود تا زائده نسازد
      if (Math.abs(cross) < 1e-4) {
        const dot = (sb.x - ea.x) * a.t1.x + (sb.y - ea.y) * a.t1.y;
        if (dot < -1e-7) {
          const mid = lerp(ea, sb, 0.5);
          if (a.isLine) a.segs = [line(a.segs[0].a, mid)];
          else a.segs = trimEnd(a.segs, mid, pt(-a.t1.y, a.t1.x));
          const endA = a.segs[a.segs.length - 1].b;
          if (b.isLine) b.segs = [line(endA, b.segs[0].b)];
          else b.segs = trimStart(b.segs, endA, pt(-b.t0.y, b.t0.x));
        }
        continue;
      }

      // گوشهٔ تو رفته روی منحنی: ابتدا تقاطع مستقیم خود آفست‌ها را می‌گیریم
      if (cross < 0 && (!a.isLine || !b.isLine)) {
        let hit: { ia: number; ib: number; t1: number; t2: number; p: P } | null = null;
        outer: for (let ia = a.segs.length - 1; ia >= Math.max(0, a.segs.length - 6); ia--) {
          for (let ib = 0; ib < Math.min(b.segs.length, 6); ib++) {
            const h = segIntersect(a.segs[ia], b.segs[ib]);
            if (h) {
              hit = { ia, ib, ...h };
              break outer;
            }
          }
        }
        if (hit) {
          const left = split(a.segs[hit.ia], hit.t1)[0];
          const right = split(b.segs[hit.ib], hit.t2)[1];
          // هم‌تراز کردن سر مشترک برای جلوگیری از شکاف میکرونی
          const snapR: Seg = right.k === "L" ? line(left.b, right.b) : cubic(left.b, right.c1, right.c2, right.b);
          a.segs = [...a.segs.slice(0, hit.ia), left];
          b.segs = [snapR, ...b.segs.slice(hit.ib + 1)];
          continue;
        }
      }

      const x = meet(ea, a.t1, sb, b.t0);
      if (!x) continue;

      if (cross > 0) {
        const back = (x.x - ea.x) * a.t1.x + (x.y - ea.y) * a.t1.y;
        const ahead = (x.x - sb.x) * b.t0.x + (x.y - sb.y) * b.t0.y;
        const needsTrimA = back < -1e-7;
        const needsTrimB = ahead > 1e-7;
        if (needsTrimA || needsTrimB) {
          if (a.isLine) a.segs = [line(a.segs[0].a, x)];
          else if (needsTrimA) a.segs = trimEnd(a.segs, x, b.t0);
          if (b.isLine) b.segs = [line(x, b.segs[0].b)];
          else if (needsTrimB) b.segs = trimStart(b.segs, x, a.t1);
          continue;
        }
        if (dist(x, b.v) <= MITER * Math.max(a.d, b.d, 0.01)) {
          if (a.isLine && b.isLine) {
            a.segs = [line(a.segs[0].a, x)];
            b.segs = [line(x, b.segs[0].b)];
          } else {
            join[i] = [x];
          }
        }
        continue; // گوشهٔ خیلی تیز: پخ
      }

      // گوشهٔ تو رفته
      if (a.isLine) a.segs = [line(a.segs[0].a, x)];
      else a.segs = trimEnd(a.segs, sb, b.t0);
      const endA = a.segs[a.segs.length - 1].b;
      if (b.isLine) b.segs = [line(endA, b.segs[0].b)];
      else b.segs = trimStart(b.segs, ea, a.t1);
    }
    return join;
  };

  let runs = makeRuns(active);
  let join = applyJoins(runs);
  // اگر تکه‌ای بسیار کوتاه با آفست همسایه‌ها معکوس شد، حذف و گوشهٔ جدید دوباره وصل می‌شود
  for (let pass = 0; pass < 4; pass++) {
    const inv = runs.findIndex((r) => {
      if (!r.isLine) return false;
      const s = r.segs[0];
      return (s.b.x - s.a.x) * r.t0.x + (s.b.y - s.a.y) * r.t0.y < -1e-6;
    });
    if (inv < 0 || active.length <= 3) break;
    active.splice(inv, 1);
    runs = makeRuns(active);
    join = applyJoins(runs);
  }

  const path: Seg[] = [];
  const push = (s: Seg) => {
    if (s.k === "C" || dist(s.a, s.b) > 1e-6) path.push(s);
  };
  for (let i = 0; i < runs.length; i++) {
    runs[i].segs.forEach(push);
    let cur = runs[i].segs[runs[i].segs.length - 1].b;
    for (const x of join[i]) {
      push(line(cur, x));
      cur = x;
    }
    const nextStart = runs[(i + 1) % runs.length].segs[0].a;
    if (dist(cur, nextStart) > 1e-6) push(line(cur, nextStart));
  }
  return { path, tight };
}

export const seamActive = (s: Seam): boolean => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);
