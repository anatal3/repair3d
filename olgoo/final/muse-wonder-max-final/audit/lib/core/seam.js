// src/core/bezier.ts
var pt = (x, y) => ({ x, y });
var add = (a, b, s = 1) => ({ x: a.x + b.x * s, y: a.y + b.y * s });
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
var mul = (a, s) => ({ x: a.x * s, y: a.y * s });
var lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
var dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var unit = (a) => {
  const l = Math.hypot(a.x, a.y);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
};
var line = (a, b) => ({ k: "L", a, b });
var cubic = (a, c1, c2, b) => ({ k: "C", a, c1, c2, b });
function at(s, t) {
  if (s.k === "L") return lerp(s.a, s.b, t);
  const m = 1 - t;
  const b0 = m * m * m;
  const b1 = 3 * m * m * t;
  const b2 = 3 * m * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * s.a.x + b1 * s.c1.x + b2 * s.c2.x + b3 * s.b.x,
    y: b0 * s.a.y + b1 * s.c1.y + b2 * s.c2.y + b3 * s.b.y
  };
}
function d1(s, t) {
  if (s.k === "L") return sub(s.b, s.a);
  const m = 1 - t;
  const p = 3 * m * m;
  const q = 6 * m * t;
  const r = 3 * t * t;
  return {
    x: p * (s.c1.x - s.a.x) + q * (s.c2.x - s.c1.x) + r * (s.b.x - s.c2.x),
    y: p * (s.c1.y - s.a.y) + q * (s.c2.y - s.c1.y) + r * (s.b.y - s.c2.y)
  };
}
function d2(s, t) {
  if (s.k === "L") return { x: 0, y: 0 };
  const m = 1 - t;
  return {
    x: 6 * m * (s.c2.x - 2 * s.c1.x + s.a.x) + 6 * t * (s.b.x - 2 * s.c2.x + s.c1.x),
    y: 6 * m * (s.c2.y - 2 * s.c1.y + s.a.y) + 6 * t * (s.b.y - 2 * s.c2.y + s.c1.y)
  };
}
function tangent(s, t) {
  const d = d1(s, t);
  if (Math.hypot(d.x, d.y) > 1e-9) return unit(d);
  const e = 1e-4;
  return unit(sub(at(s, Math.min(1, t + e)), at(s, Math.max(0, t - e))));
}
function curvature(s, t) {
  if (s.k === "L") return 0;
  const a = d1(s, t);
  const b = d2(s, t);
  const v = Math.hypot(a.x, a.y);
  return v > 1e-9 ? (a.x * b.y - a.y * b.x) / (v * v * v) : 0;
}
function split(s, t) {
  if (s.k === "L") {
    const m2 = lerp(s.a, s.b, t);
    return [line(s.a, m2), line(m2, s.b)];
  }
  const p01 = lerp(s.a, s.c1, t);
  const p12 = lerp(s.c1, s.c2, t);
  const p23 = lerp(s.c2, s.b, t);
  const p012 = lerp(p01, p12, t);
  const p123 = lerp(p12, p23, t);
  const m = lerp(p012, p123, t);
  return [cubic(s.a, p01, p012, m), cubic(m, p123, p23, s.b)];
}
function meet(p, u, q, v) {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / det;
  return add(p, u, t);
}

// src/core/seam.ts
var TOL = 1e-3;
var MITER = 2.4;
var outward = (t) => pt(t.y, -t.x);
var offPt = (s, t, d) => add(at(s, t), outward(tangent(s, t)), d);
function offsetSeg(s, d, depth = 0) {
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
function trimEnd(segs, p, dir) {
  const side = (q) => dir.x * (q.y - p.y) - dir.y * (q.x - p.x);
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
function seamPath(edges, seam) {
  const width = (k) => k === "neck" || k === "armhole" ? seam.curve : k === "fold" ? 0 : seam.main;
  const flat = [];
  edges.forEach((e, i) => {
    if (e.kind !== "hem" || seam.hem <= 0) {
      e.segs.forEach((s2) => flat.push({ s: s2, d: e.kind === "hem" ? 0 : width(e.kind) }));
      return;
    }
    const s = e.segs[0];
    const prev = edges[i - 1];
    const next = edges[(i + 1) % edges.length];
    const fold = (dir) => {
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
  const runs = flat.map(({ s, d }) => {
    if (s.k === "C" && d > 0) {
      for (let i = 0; i <= 40; i++) if (1 + d * curvature(s, i / 40) < 0.05) tight = true;
    }
    return { segs: offsetSeg(s, d), d, v: s.a, t0: tangent(s, 0), t1: tangent(s, 1) };
  });
  const n = runs.length;
  const join = runs.map(() => []);
  for (let i = 0; i < n; i++) {
    const a = runs[i];
    const b = runs[(i + 1) % n];
    const cross = a.t1.x * b.t0.y - a.t1.y * b.t0.x;
    const ea = a.segs[a.segs.length - 1].b;
    const sb = b.segs[0].a;
    if (dist(ea, sb) < 1e-7 || Math.abs(cross) < 0.02) continue;
    const x = meet(ea, a.t1, sb, b.t0);
    if (!x) continue;
    if (cross > 0) {
      if (dist(x, b.v) <= MITER * Math.max(a.d, b.d, 0.01)) join[i] = [x];
      continue;
    }
    if (a.segs.length === 1 && a.segs[0].k === "L") a.segs = [line(a.segs[0].a, x)];
    else a.segs = trimEnd(a.segs, sb, b.t0);
    if (b.segs.length === 1 && b.segs[0].k === "L") b.segs = [line(a.segs[a.segs.length - 1].b, b.segs[0].b)];
  }
  const path = [];
  const push = (s) => {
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
var seamActive = (s) => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);
export {
  offsetSeg,
  seamActive,
  seamPath
};
