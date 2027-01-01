/** Independent geometry used by the audit; no production geometry functions are imported. */
export interface Point { x: number; y: number }
export type Curve = { k: 'L'; a: Point; b: Point } | { k: 'C'; a: Point; c1: Point; c2: Point; b: Point };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function evaluate(s: Curve, t: number): Point {
  if (s.k === 'L') return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const u = 1 - t;
  return { x: u ** 3 * s.a.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t ** 3 * s.b.x, y: u ** 3 * s.a.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t ** 3 * s.b.y };
}
export function flatten(segs: Curve[], n = 40): Point[] {
  const out: Point[] = [];
  for (const s of segs) for (let j = 0; j < (s.k === 'L' ? 1 : n); j++) out.push(evaluate(s, j / (s.k === 'L' ? 1 : n)));
  if (segs.length) out.push(segs[segs.length - 1].b);
  return out;
}
export function length(segs: Curve[]): number {
  let result = 0;
  for (const s of segs) {
    if (s.k === 'L') { result += distance(s.a, s.b); continue; }
    const speed = (t: number) => {
      const u = 1 - t;
      return Math.hypot(3 * u * u * (s.c1.x - s.a.x) + 6 * u * t * (s.c2.x - s.c1.x) + 3 * t * t * (s.b.x - s.c2.x), 3 * u * u * (s.c1.y - s.a.y) + 6 * u * t * (s.c2.y - s.c1.y) + 3 * t * t * (s.b.y - s.c2.y));
    };
    const simpson = (a: number, b: number, fa: number, fm: number, fb: number, tolerance: number, depth: number): number => {
      const m = (a + b) / 2, fl = speed((a + m) / 2), fr = speed((m + b) / 2);
      const l = (m - a) * (fa + 4 * fl + fm) / 6, r = (b - m) * (fm + 4 * fr + fb) / 6;
      return depth === 0 || Math.abs(l + r - (b - a) * (fa + 4 * fm + fb) / 6) < tolerance ? l + r : simpson(a, m, fa, fl, fm, tolerance / 2, depth - 1) + simpson(m, b, fm, fr, fb, tolerance / 2, depth - 1);
    };
    result += simpson(0, 1, speed(0), speed(0.5), speed(1), 1e-10, 14);
  }
  return result;
}
export function turnBack(segs: Curve[]): number {
  let worst = 0;
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1], b = segs[i];
    const u = { x: a.b.x - a.a.x, y: a.b.y - a.a.y }, v = { x: b.b.x - b.a.x, y: b.b.y - b.a.y };
    const l = Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
    if (a.k === 'L' && b.k === 'L' && l > 1e-10 && (u.x * v.x + u.y * v.y) / l < -0.999999) worst = Math.max(worst, Math.min(Math.hypot(u.x, u.y), Math.hypot(v.x, v.y)));
  }
  return worst;
}
export function crossings(input: Point[]): Point[] {
  const p = input.slice();
  if (p.length > 1 && distance(p[0], p[p.length - 1]) < 1e-8) p.pop();
  const out: Point[] = [];
  const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    for (let j = i + 2; j < p.length; j++) {
      if (i === 0 && j === p.length - 1) continue;
      const c = p[j], d = p[(j + 1) % p.length];
      if (Math.max(a.x, b.x) + 1e-9 < Math.min(c.x, d.x) || Math.max(c.x, d.x) + 1e-9 < Math.min(a.x, b.x) || Math.max(a.y, b.y) + 1e-9 < Math.min(c.y, d.y) || Math.max(c.y, d.y) + 1e-9 < Math.min(a.y, b.y)) continue;
      const det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
      if (Math.abs(det) < 1e-12) continue;
      const t = cross(a, c, d) / det, u = cross(c, a, b) / det;
      if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
  }
  return out;
}
export function closedChest(C: Point, BP: Point, theta: number): Point {
  const c = Math.cos(theta), s = Math.sin(theta), x = C.x - BP.x, y = C.y - BP.y;
  return { x: BP.x + x * c + y * s, y: BP.y - x * s + y * c };
}
export function rng(seed: number) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
