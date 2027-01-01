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

/** کوتاه کردن ابتدای مسیر تا خط (p, dir)؛ قرینهٔ trimEnd برای ابتدای تکهٔ بعدی */
function trimStart(segs: Seg[], p: P, dir: P): Seg[] {
  const side = (q: P) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
  for (let i = 0; i < Math.min(segs.length, 4); i++) {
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
    return [split(s, lo)[1], ...segs.slice(i + 1)];
  }
  return segs;
}

/**
 * پاک‌سازی موضعی خط برش: پیوندهای آفستِ تکه‌های کوتاه‌تر از جای دوخت (مثل پنس سرشانهٔ ۱ میلی‌متری) گاهی یک حلقهٔ
 * ریز یا سیخ رفت‌وبرگشتی می‌سازند. خط برش ساده هرگز خودش را قطع نمی‌کند؛ پس اگر دو پاره‌خط نزدیک به هم (تا ۸ تکه فاصله)
 * هم را قطع کنند، حلقهٔ بینشان حذف می‌شود؛ و دو پاره‌خط پشت سر هم که بیش از ۱۷۰ درجه برمی‌گردند یکی می‌شوند.
 */
function cleanPath(path: Seg[]): Seg[] {
  let out = path.slice();
  const cross = (p: P, q: P, r: P) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let guard = 0; guard < 200; guard++) {
    let changed = false;
    outer: for (let i = 0; i < out.length; i++) {
      const a = out[i];
      if (a.k !== "L") continue;
      for (let j = i + 2; j < Math.min(out.length, i + 9); j++) {
        const b = out[j];
        if (b.k !== "L") continue;
        const d1 = cross(a.a, a.b, b.a);
        const d2 = cross(a.a, a.b, b.b);
        const d3 = cross(b.a, b.b, a.a);
        const d4 = cross(b.a, b.b, a.b);
        if (d1 * d2 < 0 && d3 * d4 < 0) {
          const t = d3 / (d3 - d4);
          const x = pt(a.a.x + (a.b.x - a.a.x) * t, a.a.y + (a.b.y - a.a.y) * t);
          out = [...out.slice(0, i), line(a.a, x), line(x, b.b), ...out.slice(j + 1)];
          changed = true;
          break outer;
        }
      }
    }
    if (!changed) {
      for (let i = 0; i + 1 < out.length; i++) {
        const a = out[i];
        const b = out[i + 1];
        if (a.k !== "L" || b.k !== "L") continue;
        const ux = a.b.x - a.a.x, uy = a.b.y - a.a.y, vx = b.b.x - b.a.x, vy = b.b.y - b.a.y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (lu < 1e-9 || lv < 1e-9 || (ux * vx + uy * vy) / (lu * lv) >= -0.985) continue;
        out = dist(a.a, b.b) > 1e-7 ? [...out.slice(0, i), line(a.a, b.b), ...out.slice(i + 2)] : [...out.slice(0, i), ...out.slice(i + 2)];
        changed = true;
        break;
      }
    }
    if (!changed) {
      // پاره‌خطی که ابتدای منحنی بعدی یا انتهای منحنی قبلی را دوباره می‌پیماید (گوشه‌ای که زیر بغل داخل پهنای پشت است)
      const ud = (p: P, q: P) => { const l = dist(p, q); return l > 1e-12 ? pt((q.x - p.x) / l, (q.y - p.y) / l) : pt(0, 0); };
      for (let i = 0; i + 1 < out.length && !changed; i++) {
        const a = out[i];
        const b = out[i + 1];
        if (a.k === "L" && b.k === "C") {
          const u = ud(a.a, a.b);
          const t0 = tangent(b, 0);
          const len = dist(a.a, a.b);
          const proj = (q: P) => (q.x - b.a.x) * t0.x + (q.y - b.a.y) * t0.y;
          if (u.x * t0.x + u.y * t0.y < -0.985 && proj(b.b) > len) {
            let lo = 0;
            let hi = 1;
            for (let n = 0; n < 50; n++) {
              const m = (lo + hi) / 2;
              if (proj(at(b, m)) < len) lo = m;
              else hi = m;
            }
            const rest = split(b, hi)[1];
            out = [...out.slice(0, i), ...(dist(a.a, rest.a) > 1e-7 ? [line(a.a, rest.a)] : []), rest, ...out.slice(i + 2)];
            changed = true;
          }
        } else if (a.k === "C" && b.k === "L") {
          const u = ud(b.a, b.b);
          const t1 = tangent(a, 1);
          const len = dist(b.a, b.b);
          const back = (q: P) => (a.b.x - q.x) * t1.x + (a.b.y - q.y) * t1.y;
          if (u.x * t1.x + u.y * t1.y < -0.985 && back(a.a) > len) {
            let lo = 0;
            let hi = 1;
            for (let n = 0; n < 50; n++) {
              const m = (lo + hi) / 2;
              if (back(at(a, m)) > len) lo = m;
              else hi = m;
            }
            const head = split(a, lo)[0];
            out = [...out.slice(0, i), head, ...(dist(head.b, b.b) > 1e-7 ? [line(head.b, b.b)] : []), ...out.slice(i + 2)];
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }
  return out;
}

export interface SeamResult {
  path: Seg[];
  /** منحنی‌ای که شعاعش از جای دوخت کوچک‌تر است و لبهٔ برش را می‌شکند */
  tight: boolean;
}

export function seamPath(input: Edge[], seam: Seam): SeamResult {
  // تکه‌های صفرطول (مثلاً وقتی لبهٔ برش درست روی خط باسن است) جهت ندارند و آفستشان یک سیخ رفت‌وبرگشتی می‌سازد
  const edges = input
    .map((e) => ({ ...e, segs: e.segs.filter((s) => dist(s.a, s.b) > 1e-6 || (s.k === "C" && (dist(s.a, s.c1) > 1e-6 || dist(s.a, s.c2) > 1e-6))) }))
    .filter((e) => e.segs.length > 0);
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
    if (dist(ea, sb) < 1e-7 || Math.abs(cross) < 0.02) continue; // اتصال مماس: گوشه‌ای وجود ندارد
    const x = meet(ea, a.t1, sb, b.t0);
    if (!x) continue;
    if (cross > 0) {
      // اگر محل برخورد پشتِ انتهای a یا جلوتر از ابتدای b باشد، امتداد دادن یک زائدهٔ رفت‌وبرگشتی می‌سازد؛ همان‌جا کوتاه می‌شود
      const la = a.segs[a.segs.length - 1];
      const lb = b.segs[0];
      const back = (x.x - ea.x) * a.t1.x + (x.y - ea.y) * a.t1.y;
      const ahead = (x.x - sb.x) * b.t0.x + (x.y - sb.y) * b.t0.y;
      let cut = false;
      if (back < -1e-9) {
        if (la.k === "L" && dist(la.a, ea) > -back) {
          a.segs[a.segs.length - 1] = line(la.a, x);
          cut = true;
        } else {
          // انتهای منحنی از خط تکهٔ بعد گذشته (مثلاً پهلوی بازشونده روی لبهٔ پایین): همان‌جا بریده می‌شود
          const t = trimEnd(a.segs, sb, b.t0);
          if (t !== a.segs) {
            a.segs = t;
            cut = true;
          }
        }
      }
      if (ahead > 1e-9) {
        if (lb.k === "L" && dist(sb, lb.b) > ahead) {
          b.segs[0] = line(x, lb.b);
          cut = true;
        } else {
          const t = trimStart(b.segs, ea, a.t1);
          if (t !== b.segs) {
            b.segs = t;
            cut = true;
          }
        }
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
  return { path: cleanPath(path), tight };
}

export const seamActive = (s: Seam): boolean => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);
