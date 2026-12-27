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
var rotate = (p, c, ang) => {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};
var line = (a, b) => ({ k: "L", a, b });
var cubic = (a, c1, c2, b) => ({ k: "C", a, c1, c2, b });
var mapSeg = (s, f) => s.k === "L" ? line(f(s.a), f(s.b)) : cubic(f(s.a), f(s.c1), f(s.c2), f(s.b));
var reverse = (s) => s.k === "L" ? line(s.b, s.a) : cubic(s.b, s.c2, s.c1, s.a);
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
var GL_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
var GL_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
function arcLen(s, t0 = 0, t1 = 1) {
  if (s.k === "L") return dist(s.a, s.b) * (t1 - t0);
  const N = 8;
  const h = (t1 - t0) / N;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const mid = t0 + h * (i + 0.5);
    for (let j = 0; j < 5; j++) {
      const v = d1(s, mid + h / 2 * GL_X[j]);
      sum += GL_W[j] * Math.hypot(v.x, v.y);
    }
  }
  return sum * h / 2;
}
var pathLen = (segs) => segs.reduce((n, s) => n + arcLen(s), 0);
function atLength(segs, d) {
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
function tAtY(s, y) {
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
function xAtY(segs, y) {
  for (const s of segs) {
    const t = tAtY(s, y);
    if (t !== null) return at(s, t).x;
  }
  return null;
}
function cutAtY(segs, y) {
  const out = [];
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
function meet(p, u, q, v) {
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((q.x - p.x) * v.y - (q.y - p.y) * v.x) / det;
  return add(p, u, t);
}
var emptyBox = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
var grow = (b, p) => {
  b.x0 = Math.min(b.x0, p.x);
  b.y0 = Math.min(b.y0, p.y);
  b.x1 = Math.max(b.x1, p.x);
  b.y1 = Math.max(b.y1, p.y);
  return b;
};
function segBox(s, b = emptyBox()) {
  grow(b, s.a);
  grow(b, s.b);
  if (s.k === "C") {
    ["x", "y"].forEach((k) => {
      const a = -s.a[k] + 3 * s.c1[k] - 3 * s.c2[k] + s.b[k];
      const m = 2 * (s.a[k] - 2 * s.c1[k] + s.c2[k]);
      const c = s.c1[k] - s.a[k];
      const roots = [];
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
var pathBox = (segs, b = emptyBox()) => {
  segs.forEach((s) => segBox(s, b));
  return b;
};
export {
  add,
  arcLen,
  at,
  atLength,
  cubic,
  curvature,
  cutAtY,
  d1,
  d2,
  dist,
  emptyBox,
  grow,
  lerp,
  line,
  mapSeg,
  meet,
  mul,
  pathBox,
  pathLen,
  pt,
  reverse,
  rotate,
  segBox,
  split,
  sub,
  tAtY,
  tangent,
  unit,
  xAtY
};
