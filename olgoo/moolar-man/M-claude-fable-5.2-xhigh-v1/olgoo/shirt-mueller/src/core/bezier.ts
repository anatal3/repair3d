/**
 * هندسهٔ پایه: خط و بزیهٔ مکعبی.
 * واحد همه‌جا سانتی‌متر است و هیچ گرد کردن میانی انجام نمی‌شود؛
 * گرد کردن فقط هنگام نمایش عدد (format.ts) رخ می‌دهد.
 */
export interface P {
  x: number;
  y: number;
}
export type Seg = { k: "L"; a: P; b: P } | { k: "C"; a: P; c1: P; c2: P; b: P };

export const pt = (x: number, y: number): P => ({ x, y });
export const add = (a: P, b: P, s = 1): P => ({ x: a.x + b.x * s, y: a.y + b.y * s });
export const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: P, s: number): P => ({ x: a.x * s, y: a.y * s });
export const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const dist = (a: P, b: P): number => Math.hypot(a.x - b.x, a.y - b.y);
export const unit = (a: P): P => {
  const l = Math.hypot(a.x, a.y);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};
export const rotate = (p: P, c: P, ang: number): P => {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};

export const line = (a: P, b: P): Seg => ({ k: "L", a, b });
export const cubic = (a: P, c1: P, c2: P, b: P): Seg => ({ k: "C", a, c1, c2, b });

export const mapSeg = (s: Seg, f: (p: P) => P): Seg =>
  s.k === "L" ? line(f(s.a), f(s.b)) : cubic(f(s.a), f(s.c1), f(s.c2), f(s.b));
export const reverse = (s: Seg): Seg => (s.k === "L" ? line(s.b, s.a) : cubic(s.b, s.c2, s.c1, s.a));

export function at(s: Seg, t: number): P {
  if (s.k === "L") return lerp(s.a, s.b, t);
  const m = 1 - t;
  const b0 = m * m * m;
  const b1 = 3 * m * m * t;
  const b2 = 3 * m * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * s.a.x + b1 * s.c1.x + b2 * s.c2.x + b3 * s.b.x,
    y: b0 * s.a.y + b1 * s.c1.y + b2 * s.c2.y + b3 * s.b.y,
  };
}

export function d1(s: Seg, t: number): P {
  if (s.k === "L") return sub(s.b, s.a);
  const m = 1 - t;
  const p = 3 * m * m;
  const q = 6 * m * t;
  const r = 3 * t * t;
  return {
    x: p * (s.c1.x - s.a.x) + q * (s.c2.x - s.c1.x) + r * (s.b.x - s.c2.x),
    y: p * (s.c1.y - s.a.y) + q * (s.c2.y - s.c1.y) + r * (s.b.y - s.c2.y),
  };
}

export function d2(s: Seg, t: number): P {
  if (s.k === "L") return { x: 0, y: 0 };
  const m = 1 - t;
  return {
    x: 6 * m * (s.c2.x - 2 * s.c1.x + s.a.x) + 6 * t * (s.b.x - 2 * s.c2.x + s.c1.x),
    y: 6 * m * (s.c2.y - 2 * s.c1.y + s.a.y) + 6 * t * (s.b.y - 2 * s.c2.y + s.c1.y),
  };
}

/** بردار یکّهٔ مماس؛ برای نقطهٔ کنترلِ منطبق بر سر منحنی، از نقطهٔ بعدی کمک می‌گیرد. */
export function tangent(s: Seg, t: number): P {
  const d = d1(s, t);
  if (Math.hypot(d.x, d.y) > 1e-9) return unit(d);
  const e = 1e-4;
  return unit(sub(at(s, Math.min(1, t + e)), at(s, Math.max(0, t - e))));
}

/** انحنای علامت‌دار در پارامتر t */
export function curvature(s: Seg, t: number): number {
  if (s.k === "L") return 0;
  const a = d1(s, t);
  const b = d2(s, t);
  const v = Math.hypot(a.x, a.y);
  return v > 1e-9 ? (a.x * b.y - a.y * b.x) / (v * v * v) : 0;
}

/** تقسیم دکاستلژو در t */
export function split(s: Seg, t: number): [Seg, Seg] {
  if (s.k === "L") {
    const m = lerp(s.a, s.b, t);
    return [line(s.a, m), line(m, s.b)];
  }
  const p01 = lerp(s.a, s.c1, t);
  const p12 = lerp(s.c1, s.c2, t);
  const p23 = lerp(s.c2, s.b, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const m = lerp(p012, p123, t);
  return [cubic(s.a, p01, p012, m), cubic(m, p123, p23, s.b)];
}

const GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];

/** طول کمان از t0 تا t1؛ گاوس-لژاندر ۵ نقطه‌ای روی ۸ زیربازه */
export function arcLen(s: Seg, t0 = 0, t1 = 1): number {
  if (s.k === "L") return dist(s.a, s.b) * (t1 - t0);
  const N = 8;
  const h = (t1 - t0) / N;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const mid = t0 + h * (i + 0.5);
    for (let j = 0; j < 5; j++) {
      const v = d1(s, mid + (h / 2) * GL_X[j]);
      sum += GL_W[j] * Math.hypot(v.x, v.y);
    }
  }
  return (sum * h) / 2;
}
export const pathLen = (segs: Seg[]): number => segs.reduce((n, s) => n + arcLen(s), 0);

/** نقطه و مماس در فاصلهٔ کمانی d از ابتدای مسیر */
export function atLength(segs: Seg[], d: number): { p: P; t: P } {
  let rest = d;
  for (let i = 0; i < segs.length; i++) {
    const L = arcLen(segs[i]);
    if (rest <= L || i === segs.length - 1) {
      let lo = 0;
      let hi = 1;
      for (let n = 0; n < 60; n++) {
        const m = (lo + hi) / 2;
        if (arcLen(segs[i], 0, m) < rest) lo = m;
        else hi = m;
      }
      const t = (lo + hi) / 2;
      return { p: at(segs[i], t), t: tangent(segs[i], t) };
    }
    rest -= L;
  }
  return { p: segs[0].a, t: pt(1, 0) };
}

/** پارامتر t برای y مشخص روی قطعه‌ای که y در آن یکنوا است؛ بیرون از قطعه: null */
export function tAtY(s: Seg, y: number): number | null {
  const up = s.b.y >= s.a.y;
  const lo0 = Math.min(s.a.y, s.b.y);
  const hi0 = Math.max(s.a.y, s.b.y);
  if (y < lo0 - 1e-9 || y > hi0 + 1e-9) return null;
  if (s.k === "L") return hi0 === lo0 ? 0 : (y - s.a.y) / (s.b.y - s.a.y);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (at(s, m).y < y === up) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
export function xAtY(segs: Seg[], y: number): number | null {
  for (const s of segs) {
    const t = tAtY(s, y);
    if (t !== null) return at(s, t).x;
  }
  return null;
}

/** بخش مسیر که بالاتر از y است (y در مسیر افزایشی است) */
export function cutAtY(segs: Seg[], y: number): Seg[] {
  const out: Seg[] = [];
  for (const s of segs) {
    if (s.b.y <= y + 1e-9) {
      out.push(s);
      continue;
    }
    const t = tAtY(s, y);
    if (t !== null && t > 1e-9) out.push(split(s, t)[0]);
    break;
  }
  return out;
}

/** تقاطع دو خط (نقطه + جهت)؛ موازی: null */
export function meet(p: P, u: P, q: P, v: P): P | null {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / det;
  return add(p, u, t);
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
export const grow = (b: Box, p: P): Box => {
  b.x0 = Math.min(b.x0, p.x);
  b.y0 = Math.min(b.y0, p.y);
  b.x1 = Math.max(b.x1, p.x);
  b.y1 = Math.max(b.y1, p.y);
  return b;
};
/** کادر واقعی منحنی از روی نقاط اکسترمم (نه پوش نقاط کنترل) */
export function segBox(s: Seg, b = emptyBox()): Box {
  grow(b, s.a);
  grow(b, s.b);
  if (s.k === "C") {
    (["x", "y"] as const).forEach((k) => {
      const a = -s.a[k] + 3 * s.c1[k] - 3 * s.c2[k] + s.b[k];
      const m = 2 * (s.a[k] - 2 * s.c1[k] + s.c2[k]);
      const c = s.c1[k] - s.a[k];
      const roots: number[] = [];
      if (Math.abs(a) < 1e-12) {
        if (Math.abs(m) > 1e-12) roots.push(-c / m);
      } else {
        const q = m * m - 4 * a * c;
        if (q >= 0) roots.push((-m + Math.sqrt(q)) / (2 * a), (-m - Math.sqrt(q)) / (2 * a));
      }
      roots.filter((t) => t > 0 && t < 1).forEach((t) => grow(b, at(s, t)));
    });
  }
  return b;
}
export const pathBox = (segs: Seg[], b = emptyBox()): Box => {
  segs.forEach((s) => segBox(s, b));
  return b;
};

// ————————————————— افزوده‌های پیراهن —————————————————
export const revPath = (segs: Seg[]): Seg[] => segs.map(reverse).reverse();
export const mapPath = (segs: Seg[], f: (p: P) => P): Seg[] => segs.map((s) => mapSeg(s, f));
/** قرینهٔ مسیر نسبت به خط عمودی x = xm؛ جهت مسیر برعکس می‌شود تا از همان خط ادامه پیدا کند */
export const mirrorX = (segs: Seg[], xm: number): Seg[] => revPath(mapPath(segs, (p) => pt(2 * xm - p.x, p.y)));
export const poly = (pts: P[], close = false): Seg[] => {
  const out: Seg[] = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push(line(pts[i], pts[i + 1]));
  if (close) out.push(line(pts[pts.length - 1], pts[0]));
  return out;
};
/** بزیهٔ درجه دو به شکل مکعبی */
export const quad = (a: P, c: P, b: P): Seg => cubic(a, lerp(a, c, 2 / 3), lerp(b, c, 2 / 3), b);
/** پارامتر t برای x مشخص روی قطعه‌ای که x در آن یکنوا است */
export function tAtX(s: Seg, x: number): number {
  const up = s.b.x >= s.a.x;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (at(s, m).x < x === up) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
/** مسیر را در نخستین برخورد با خط (p0, dir) دو تکه می‌کند؛ بدون برخورد: null */
export function splitPathAtLine(segs: Seg[], p0: P, dir: P): [Seg[], Seg[]] | null {
  const side = (q: P) => dir.x * (q.y - p0.y) - dir.y * (q.x - p0.x);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const N = s.k === "L" ? 1 : 32;
    let prev = side(at(s, 0));
    for (let j = 1; j <= N; j++) {
      const cur = side(at(s, j / N));
      if ((prev <= 0 && cur > 0) || (prev >= 0 && cur < 0)) {
        let lo = (j - 1) / N;
        let hi = j / N;
        for (let n = 0; n < 60; n++) {
          const m = (lo + hi) / 2;
          if (side(at(s, m)) * cur > 0) hi = m;
          else lo = m;
        }
        const t = (lo + hi) / 2;
        if (t < 1e-9) return [segs.slice(0, i), segs.slice(i)];
        if (t > 1 - 1e-9) return [segs.slice(0, i + 1), segs.slice(i + 1)];
        const [a, b] = split(s, t);
        return [[...segs.slice(0, i), a], [b, ...segs.slice(i + 1)]];
      }
      prev = cur;
    }
  }
  return null;
}
/** نمونه‌برداری مسیر به نقطه‌ها (برای کنترل تقاطع و کادر چاپ) */
export function flatten(segs: Seg[], step = 0.5): P[] {
  const out: P[] = [];
  segs.forEach((s, i) => {
    const n = s.k === "L" ? 1 : Math.max(6, Math.ceil(arcLen(s) / step));
    for (let j = i === 0 ? 0 : 1; j <= n; j++) out.push(at(s, j / n));
  });
  return out;
}
/** مساحت علامت‌دار؛ مثبت یعنی ساعت‌گرد روی صفحه (y رو به پایین) */
export function signedArea(segs: Seg[]): number {
  const p = flatten(segs, 1);
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return a / 2;
}
