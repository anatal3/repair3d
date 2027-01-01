// Independent evaluator: no imports from application geometry or audit modules.
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function point(s, t) {
  if (s.k === "L")
    return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const u = 1 - t;
  return {
    x:
      u * u * u * s.a.x +
      3 * u * u * t * s.c1.x +
      3 * u * t * t * s.c2.x +
      t * t * t * s.b.x,
    y:
      u * u * u * s.a.y +
      3 * u * u * t * s.c1.y +
      3 * u * t * t * s.c2.y +
      t * t * t * s.b.y,
  };
}
function speed(s, t) {
  const u = 1 - t;
  return Math.hypot(
    3 * u * u * (s.c1.x - s.a.x) +
      6 * u * t * (s.c2.x - s.c1.x) +
      3 * t * t * (s.b.x - s.c2.x),
    3 * u * u * (s.c1.y - s.a.y) +
      6 * u * t * (s.c2.y - s.c1.y) +
      3 * t * t * (s.b.y - s.c2.y),
  );
}
const cache = new WeakMap();
export function length(path) {
  let total = 0;
  for (const s of path) {
    if (cache.has(s)) {
      total += cache.get(s);
      continue;
    }
    let sum;
    if (s.k === "L") sum = distance(s.a, s.b);
    else {
      const n = 400;
      sum = speed(s, 0) + speed(s, 1);
      for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * speed(s, i / n);
      sum /= 3 * n;
    }
    cache.set(s, sum);
    total += sum;
  }
  return total;
}
export const edge = (p, id) => p.edges.find((e) => e.id === id)?.segs ?? [];
export const mark = (p, id) => p.marks.find((m) => m.id === id)?.segs ?? [];
export function poly(path, n = 100) {
  const out = [];
  for (const s of path) {
    const count = s.k === "L" ? 1 : n;
    for (let i = 0; i < count; i++) {
      const p = point(s, i / count);
      if (!out.length || distance(out.at(-1), p) > 1e-8) out.push(p);
    }
  }
  if (path.length) out.push(path.at(-1).b);
  return out;
}
export function widthAt(piece, y) {
  const pts = poly(piece.net, 300),
    xs = [];
  y += 0.000003;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y))
      xs.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y));
  }
  return Math.max(...xs) - Math.min(...xs);
}
export function crossing(path) {
  const pts = poly(path, 48);
  const turn = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = i + 2; j < pts.length - 1; j++) {
      if (i === 0 && j === pts.length - 2) continue;
      const a = pts[i],
        b = pts[i + 1],
        c = pts[j],
        d = pts[j + 1];
      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) - 1e-8 ||
        Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1e-8 ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) - 1e-8 ||
        Math.max(c.y, d.y) < Math.min(a.y, b.y) - 1e-8
      )
        continue;
      const turns = [
        turn(a, b, c),
        turn(a, b, d),
        turn(c, d, a),
        turn(c, d, b),
      ];
      if (turns[0] * turns[1] < -1e-12 && turns[2] * turns[3] < -1e-12)
        return true;
      if (turns.every((n) => Math.abs(n) < 1e-9)) {
        const k = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? "x" : "y";
        if (
          Math.min(Math.max(a[k], b[k]), Math.max(c[k], d[k])) -
            Math.max(Math.min(a[k], b[k]), Math.min(c[k], d[k])) >
          1e-6
        )
          return true;
      }
    }
  return false;
}
export function dense(path) {
  return path.flatMap((s) => {
    const count = Math.max(2, Math.ceil(length([s]) / 0.08));
    return Array.from({ length: count + 1 }, (_, i) => point(s, i / count));
  });
}
export const center = (path) => ({
  x: path.reduce((n, s) => n + (s.a.x + s.b.x) / 2, 0) / path.length,
  y: path.reduce((n, s) => n + (s.a.y + s.b.y) / 2, 0) / path.length,
});
export function bounds(path) {
  const points = poly(path, 80);
  return {
    x0: Math.min(...points.map((p) => p.x)),
    x1: Math.max(...points.map((p) => p.x)),
    y0: Math.min(...points.map((p) => p.y)),
    y1: Math.max(...points.map((p) => p.y)),
  };
}
export function along(path, p) {
  const points = poly(path, 700);
  let offset = 0,
    best = Infinity,
    answer = NaN;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      L = Math.hypot(dx, dy);
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (L * L || 1)),
    );
    const error = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (error < best) {
      best = error;
      answer = offset + t * L;
    }
    offset += L;
  }
  return answer;
}
