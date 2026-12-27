/**
 * جای دوخت: آفست موازی منحنی‌ها.
 * آفستِ یک بزیهٔ مکعبی خودش بزیه نیست؛ پس هر قطعه با هرمیتِ مشتقِ دقیق آفست
 *   Q(t) = B(t) + d·n(t)   و   Q'(t) = B'(t)·(1 + d·κ(t))
 * تقریب زده و آن‌قدر نصف می‌شود که خطا زیر ۰٫۰۱ میلی‌متر برود.
 */
import {
  type P, type Seg, add, at, cubic, curvature, d1, dist, line, meet, mul, pt, split, sub, tangent, unit,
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
function trimEnd(segs: Seg[], p: P, dir: P, depth = 4): Seg[] {
  const side = (q: P) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
  for (let i = segs.length - 1; i >= Math.max(0, segs.length - depth); i--) {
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

/** کمان چندضلعی دور رأس v از from تا to؛ شعاع میان دو سر درون‌یابی می‌شود و وترها از آن تو نمی‌آیند */
function arcJoin(v: P, from: P, to: P): P[] {
  const r0 = dist(from, v);
  const r1 = dist(to, v);
  if (r0 < 1e-9 || r1 < 1e-9) return [];
  const a0 = Math.atan2(from.y - v.y, from.x - v.x);
  let da = Math.atan2(to.y - v.y, to.x - v.x) - a0;
  while (da <= -Math.PI) da += 2 * Math.PI;
  while (da > Math.PI) da -= 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 18)));
  const k = 1 / Math.cos(Math.abs(da) / n / 2);
  const out: P[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const r = (r0 + (r1 - r0) * t) * k;
    out.push(pt(v.x + r * Math.cos(a0 + da * t), v.y + r * Math.sin(a0 + da * t)));
  }
  return out;
}

export interface SeamResult {
  path: Seg[];
  /** منحنی‌ای که شعاعش از جای دوخت کوچک‌تر است و لبهٔ برش را می‌شکند */
  tight: boolean;
  /** نوع لبه‌هایی که منحنی‌شان برای جای دوخت تنگ است (یقه، حلقه، پهلو) */
  tightKinds: Edge["kind"][];
  /** خط برش پس از پاک‌سازی هنوز خودش را قطع می‌کند یا زائدهٔ رفت‌وبرگشتی دارد؛ چنین الگویی نباید خروجی بگیرد */
  broken: boolean;
}

// ————————————————— پاک‌سازی خط برش —————————————————
/*
 * آفستِ تکه‌به‌تکه وقتی یک تکه از جای دوختِ همسایه‌اش کوتاه‌تر است (زاپاس لبهٔ کم با درز پهن، پنس یک‌میلی‌متری،
 * گوشهٔ مچ آستین) تکهٔ وارونه می‌سازد. به‌جای وصله برای هر گوشه، مسیر نهایی یک‌بار پاک می‌شود:
 *   ۱) خط‌های هم‌راستای پشت‌سرهم که روی خودشان برمی‌گردند یکی می‌شوند (زائدهٔ رفت‌وبرگشتی)؛
 *   ۲) هر جا مسیر خودش را قطع کند، حلقهٔ کوتاه‌ترِ میان دو شاخه بریده می‌شود و دو شاخه در نقطهٔ برخورد به هم می‌رسند.
 */
interface Chord { a: P; b: P; s: number; t0: number; t1: number; len: number }
const CURVE_CHORDS = 10;
function chordsOf(segs: Seg[]): Chord[] {
  const out: Chord[] = [];
  segs.forEach((s, i) => {
    const k = s.k === "L" ? 1 : CURVE_CHORDS;
    let a = s.a;
    for (let j = 1; j <= k; j++) {
      const b = j === k ? s.b : at(s, j / k);
      out.push({ a, b, s: i, t0: (j - 1) / k, t1: j / k, len: dist(a, b) });
      a = b;
    }
  });
  return out;
}
interface Hit { i: number; j: number; t: number; u: number; p: P }
/** همهٔ تقاطع‌های واقعی میان وترهای غیرهمسایهٔ یک مسیر بسته */
function crossings(ch: Chord[]): Hit[] {
  const n = ch.length;
  const order = ch.map((_, i) => i).sort((p, q) => Math.min(ch[p].a.x, ch[p].b.x) - Math.min(ch[q].a.x, ch[q].b.x));
  const hits: Hit[] = [];
  for (let x = 0; x < n; x++) {
    const p = ch[order[x]];
    const px1 = Math.max(p.a.x, p.b.x);
    const py0 = Math.min(p.a.y, p.b.y);
    const py1 = Math.max(p.a.y, p.b.y);
    for (let y = x + 1; y < n; y++) {
      const q = ch[order[y]];
      if (Math.min(q.a.x, q.b.x) > px1) break;
      if (Math.min(q.a.y, q.b.y) > py1 || Math.max(q.a.y, q.b.y) < py0) continue;
      const i = Math.min(order[x], order[y]);
      const j = Math.max(order[x], order[y]);
      if (j - i <= 1 || (i === 0 && j === n - 1)) continue;
      const a = ch[i];
      const b = ch[j];
      const rx = a.b.x - a.a.x;
      const ry = a.b.y - a.a.y;
      const sx = b.b.x - b.a.x;
      const sy = b.b.y - b.a.y;
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-14) continue;
      const t = ((b.a.x - a.a.x) * sy - (b.a.y - a.a.y) * sx) / den;
      const u = ((b.a.x - a.a.x) * ry - (b.a.y - a.a.y) * rx) / den;
      if (t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) hits.push({ i, j, t, u, p: pt(a.a.x + rx * t, a.a.y + ry * t) });
    }
  }
  return hits;
}
const drop = (segs: Seg[]): Seg[] => segs.filter((s) => s.k === "C" || dist(s.a, s.b) > 1e-7);
function mergeBacktracks(path: Seg[]): Seg[] {
  let segs = drop(path);
  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    const out: Seg[] = [];
    for (const s of segs) {
      const prev = out[out.length - 1];
      if (prev && prev.k === "L" && s.k === "L" && dist(prev.b, s.a) < 1e-6) {
        const u = unit(sub(prev.b, prev.a));
        const v = unit(sub(s.b, s.a));
        if (Math.abs(u.x * v.y - u.y * v.x) < 1e-6 && u.x * v.x + u.y * v.y < 0) {
          out.pop();
          if (dist(prev.a, s.b) > 1e-7) out.push(line(prev.a, s.b));
          changed = true;
          continue;
        }
      }
      out.push(s);
    }
    segs = out;
    if (!changed) break;
  }
  return segs;
}
const head = (s: Seg, t: number, p: P): Seg => {
  const h = split(s, t)[0];
  return h.k === "L" ? line(h.a, p) : cubic(h.a, h.c1, h.c2, p);
};
const tail = (s: Seg, t: number, p: P): Seg => {
  const h = split(s, t)[1];
  return h.k === "L" ? line(p, h.b) : cubic(p, h.c1, h.c2, h.b);
};
export function cleanPath(path: Seg[]): Seg[] {
  let segs = mergeBacktracks(path);
  for (let n = 0; n < 80; n++) {
    const ch = chordsOf(segs);
    const hits = crossings(ch);
    if (!hits.length) break;
    const cum: number[] = [0];
    for (const c of ch) cum.push(cum[cum.length - 1] + c.len);
    const total = cum[ch.length];
    let best = hits[0];
    let bestLoop = Infinity;
    let bestFwd = true;
    for (const h of hits) {
      const fwd = cum[h.j] + ch[h.j].len * h.u - (cum[h.i] + ch[h.i].len * h.t);
      const loop = Math.min(fwd, total - fwd);
      if (loop < bestLoop) {
        best = h;
        bestLoop = loop;
        bestFwd = fwd <= total - fwd;
      }
    }
    const a = ch[best.i];
    const b = ch[best.j];
    const ta = a.t0 + (a.t1 - a.t0) * best.t;
    const tb = b.t0 + (b.t1 - b.t0) * best.u;
    if (bestFwd) segs = [...segs.slice(0, a.s), head(segs[a.s], ta, best.p), tail(segs[b.s], tb, best.p), ...segs.slice(b.s + 1)];
    else if (a.s === b.s) segs = [tail(head(segs[a.s], tb, best.p), ta / tb, best.p)];
    else segs = [tail(segs[a.s], ta, best.p), ...segs.slice(a.s + 1, b.s), head(segs[b.s], tb, best.p)];
    segs = mergeBacktracks(segs);
  }
  return segs;
}
/**
 * کنترل خط برش نهایی: شمار تقاطع با خودش و برگشت‌های تندتر از ۱۷۰ درجه.
 * رأس‌های نزدیک‌تر از یک میکرون یکی حساب می‌شوند تا یک پلهٔ نادیدنی، زائدهٔ رفت‌وبرگشتی را پنهان نکند.
 */
export function pathDefects(segs: Seg[]): { cross: number; spur: number } {
  const pts: P[] = [];
  for (const c of chordsOf(segs)) {
    if (!pts.length) pts.push(c.a);
    if (dist(pts[pts.length - 1], c.b) > 1e-4) pts.push(c.b);
  }
  if (pts.length > 2 && dist(pts[0], pts[pts.length - 1]) <= 1e-4) pts.pop();
  const n = pts.length;
  let spur = 0;
  for (let i = 0; i < n && n > 2; i++) {
    const p = pts[(i + n - 1) % n];
    const c = pts[i];
    const q = pts[(i + 1) % n];
    const lu = dist(p, c);
    const lv = dist(c, q);
    if (lu > 0 && lv > 0 && ((c.x - p.x) * (q.x - c.x) + (c.y - p.y) * (q.y - c.y)) / (lu * lv) < -0.9848) spur++;
  }
  return { cross: crossings(chordsOf(segs).filter((c) => c.len > 1e-6)).length, spur };
}

export function seamPath(edges: Edge[], seam: Seam): SeamResult {
  const width = (k: Edge["kind"]): number =>
    k === "neck" || k === "armhole" ? seam.curve : k === "fold" ? 0 : seam.main;

  // زاپاس لبه: امتداد پهلوها زیر لبه، قرینهٔ پهلو نسبت به خط لبه، تا بعد از تا خوردن روی هم بنشیند.
  const flat: { s: Seg; d: number; k: Edge["kind"] }[] = [];
  edges.forEach((e, i) => {
    if (e.kind !== "hem" || seam.hem <= 0) {
      e.segs.forEach((s) => flat.push({ s, d: e.kind === "hem" ? 0 : width(e.kind), k: e.kind }));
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
    flat.push({ s: line(s.a, a2), d: width(prev.kind), k: "hem" }, { s: line(a2, b2), d: 0, k: "hem" }, { s: line(b2, s.b), d: width(next.kind), k: "hem" });
  });

  const tightKinds = new Set<Edge["kind"]>();
  const runs: Run[] = flat.map(({ s, d, k }) => {
    if (s.k === "C" && d > 0) for (let i = 0; i <= 40; i++) if (1 + d * curvature(s, i / 40) < 0.05) tightKinds.add(k);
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
      if (back < -1e-9 && la.k === "L" && dist(la.a, ea) > -back) {
        a.segs[a.segs.length - 1] = line(la.a, x);
        cut = true;
      }
      if (ahead > 1e-9 && lb.k === "L" && dist(sb, lb.b) > ahead) {
        b.segs[0] = line(x, lb.b);
        cut = true;
      }
      if (!cut) {
        if (dist(x, b.v) <= MITER * Math.max(a.d, b.d, 0.01)) join[i] = [x];
        // گوشهٔ خیلی تیز: به‌جای پخِ صاف (که از میان جای دوخت می‌گذشت) کمانی دور رأس، تا جای دوخت هیچ‌جا کم نشود
        else join[i] = arcJoin(b.v, ea, sb);
      }
      continue;
    }
    // گوشهٔ تو رفته
    if (a.segs.length === 1 && a.segs[0].k === "L") a.segs = [line(a.segs[0].a, x)];
    else {
      const before = a.segs;
      a.segs = trimEnd(a.segs, sb, b.t0);
      // اگر آفستِ a اصلاً به خط آفستِ b نمی‌رسد (انتهای a درون نوار پهن‌ترِ جای دوختِ b مانده، مثل حلقه‌ای که به زیر بغل برمی‌گردد)،
      // در لبهٔ سرِ همان نوار بریده می‌شود؛ وگرنه خط برش از میان جای دوختِ b می‌گذشت
      if (a.segs === before && b.d > a.d) a.segs = trimEnd(a.segs, sb, unit(sub(sb, b.v)), a.segs.length);
    }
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
  const clean = cleanPath(path);
  const left = pathDefects(clean);
  return { path: clean, tight: tightKinds.size > 0, tightKinds: [...tightKinds], broken: left.cross > 0 || left.spur > 0 };
}

export const seamActive = (s: Seam): boolean => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);
