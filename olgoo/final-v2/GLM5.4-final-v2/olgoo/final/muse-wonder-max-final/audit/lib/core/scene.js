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
var mapSeg = (s, f) => s.k === "L" ? line(f(s.a), f(s.b)) : cubic(f(s.a), f(s.c1), f(s.c2), f(s.b));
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

// src/core/draft.ts
var SIDE_K1 = 0.2;
var SIDE_K2 = 0.36;
var SIDE_C = (() => {
  let c = 0;
  for (let i = 1; i < 4e3; i++) {
    const t = i / 4e3;
    const m = 1 - t;
    const dy = 3 * m * m * SIDE_K1 + 6 * m * t * (1 - SIDE_K2 - SIDE_K1) + 3 * t * t * SIDE_K2;
    c = Math.max(c, 6 * t * m / dy);
  }
  return c;
})();
var cbGap = (b, y) => xAtY(b.cbSegs, y) ?? 0;
function xOnLeg(top, apex, y) {
  if (y >= apex.y) return apex.x;
  return apex.x + (top.x - apex.x) * (apex.y - y) / (apex.y - top.y);
}

// src/core/format.ts
var FA = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
var LRM = "\u200E";
var faDigits = (s) => String(s).replace(/[0-9]/g, (d) => FA[+d]);
function fa(n, digits = 1) {
  if (!Number.isFinite(n)) return "\u2014";
  const r = Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n;
  const s = faDigits(Math.abs(r).toFixed(digits)).replace(".", "\u066B");
  return r < 0 ? `${LRM}\u2212${s}` : s;
}
var dateFmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });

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

// src/core/scene.ts
var PIECE_FA = { back: "\u067E\u0634\u062A", front: "\u062C\u0644\u0648", sleeve: "\u0622\u0633\u062A\u06CC\u0646" };
var LAYERS = [
  { id: "guide", label: "\u0631\u0627\u0647\u0646\u0645\u0627" },
  { id: "points", label: "\u0646\u0642\u0627\u0637" },
  { id: "darts", label: "\u067E\u0646\u0633\u200C\u0647\u0627" },
  { id: "grain", label: "\u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647" },
  { id: "waist", label: "\u06A9\u0645\u0631" },
  { id: "dress", label: "\u0642\u062F \u0644\u0628\u0627\u0633" },
  { id: "shirt", label: "\u0642\u062F \u0634\u0648\u0645\u06CC\u0632" },
  { id: "formula", label: "\u0641\u0631\u0645\u0648\u0644\u200C\u0647\u0627" },
  { id: "seam", label: "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A" }
];
var TEXT_MM = { xl: 9, m: 3.6, s: 2.9 };
var STROKE_MM = {
  main: { w: 0.5 },
  stitch: { w: 0.3, dash: [3, 2] },
  dart: { w: 0.35 },
  guide: { w: 0.18, dash: [2, 1.6] },
  level: { w: 0.25, dash: [6, 2] },
  cut: { w: 0.5 },
  grain: { w: 0.35 },
  notch: { w: 0.45 }
};
var PIECE_COLOR = { back: "#1D5AA6", front: "#BC2F4A", sleeve: "#0C7458" };
var GUIDE_COLOR = "#6E7C8C";
var INK = "#17202E";
var colorOf = (it) => it.stroke === "guide" || it.stroke === "level" ? GUIDE_COLOR : it.stroke === "cut" ? INK : PIECE_COLOR[it.piece];
var GAP = 11;
function buildScene(d) {
  const { b, s, M, E } = d;
  const seamOn = seamActive(d.S.seam);
  const items = [];
  let uid = 0;
  const backW = Math.max(b.Qh, b.back.Sb.x, b.Qb);
  const FX = backW + GAP + Math.max(b.Qh, b.front.S.x, b.Qb);
  const sleeveX = FX + GAP;
  const place = {
    back: (p) => pt(p.x * 10, p.y * 10),
    front: (p) => pt((FX - p.x) * 10, p.y * 10),
    sleeve: (p) => pt((sleeveX + p.x) * 10, p.y * 10)
  };
  const path = (piece, layer, step, segs, stroke) => {
    if (segs.length) items.push({ t: "path", id: `i${uid++}`, piece, layer, step, segs: segs.map((q) => mapSeg(q, place[piece])), stroke });
  };
  const ln = (piece, layer, step, a, c, stroke) => path(piece, layer, step, [line(a, c)], stroke);
  const text = (piece, layer, step, p, txt, o = {}) => {
    const q = place[piece](p);
    items.push({
      t: "text",
      id: `i${uid++}`,
      piece,
      layer,
      step,
      p: pt(q.x + (o.dx ?? 0), q.y + (o.dy ?? 0)),
      a: q,
      text: txt,
      short: o.short,
      size: o.size ?? "s",
      align: o.align ?? "c",
      rot: o.rot ?? 0,
      prio: o.prio ?? 5
    });
  };
  const dot = (piece, step, p, n, dx = 2.5, dy = -2.5) => {
    items.push({ t: "dot", id: `i${uid++}`, piece, layer: "points", step, p: place[piece](p) });
    text(piece, "points", step, p, fa(n, 0), { dx, dy, prio: 4, align: dx < 0 ? "r" : dx > 0 ? "l" : "c" });
  };
  const outline = seamOn ? "stitch" : "main";
  const hemX = d.side[d.side.length - 1].b.x;
  const xSide = (y) => xAtY(d.sideFull, y) ?? b.Qh;
  const x0 = (piece, y) => piece === "back" ? cbGap(b, y) : 0;
  const cbOn = b.cb > 0.01;
  const DRESS = `\u0642\u062F \u0644\u0628\u0627\u0633 ${fa(M.dress, 0)}`;
  const SHIRT = `\u0642\u062F \u0634\u0648\u0645\u06CC\u0632 ${fa(M.shirt, 0)}`;
  const waistDart = (piece, step, w) => {
    if (w.w <= 0.01) return;
    const bot = Math.min(w.bot, Math.max(b.bl, d.cutY));
    const open = bot < w.bot ? w.w * (w.bot - bot) / (w.bot - b.bl) : 0;
    path(piece, "darts", step, [
      line(pt(w.x, w.top), pt(w.x - w.w / 2, b.bl)),
      line(pt(w.x - w.w / 2, b.bl), pt(w.x - open / 2, bot))
    ], "dart");
    path(piece, "darts", step, [
      line(pt(w.x, w.top), pt(w.x + w.w / 2, b.bl)),
      line(pt(w.x + w.w / 2, b.bl), pt(w.x + open / 2, bot))
    ], "dart");
    ln(piece, "guide", step, pt(w.x, w.top), pt(w.x, bot), "guide");
    text(piece, "formula", step, pt(w.x, b.bl), `\u067E\u0646\u0633 \u06A9\u0645\u0631 ${fa(w.w)}`, { short: fa(w.w), dy: -2.5, prio: 4 });
  };
  const lengths = (piece, step) => {
    const lab = piece === "back" ? { align: "r", dx: -3 } : { align: "l", dx: 3 };
    const lv = (layer, y, t, stroke, prio) => {
      ln(piece, layer, step, pt(x0(piece, y), y), pt(xSide(y), y), stroke);
      text(piece, layer, step, pt(0, y), t, { ...lab, dy: 1.2, size: "m", prio });
    };
    lv("shirt", M.shirt, SHIRT, "level", 2);
    lv("dress", M.dress, DRESS, "level", 2);
    ln(piece, "outline", step, pt(hemX, d.cutY), pt(x0(piece, d.cutY), d.cutY), outline);
    if (d.bottom > d.cutY + 0.01) {
      const rest = [];
      for (let i = 0; i <= 12; i++) {
        const y = d.cutY + (d.bottom - d.cutY) * i / 12;
        rest.push(pt(xSide(y), y));
      }
      path(piece, "guide", step, rest.slice(1).map((q, i) => line(rest[i], q)), "guide");
      ln(piece, "guide", step, pt(x0(piece, d.cutY), d.cutY), pt(0, d.bottom), "guide");
    }
  };
  const frame = (piece, step, yTop) => {
    const lab = piece === "back" ? { align: "r", dx: -3 } : { align: "l", dx: 3 };
    if (piece === "back" && cbOn) ln(piece, "guide", step, pt(0, yTop), pt(0, d.cutY), "guide");
    else ln(piece, "outline", step, pt(0, yTop), pt(0, d.cutY), outline);
    ln(piece, "guide", step, pt(0, 0), pt(0, yTop), "guide");
    ln(piece, "guide", step, pt(0, 0), pt(b.Qb, 0), "guide");
    ln(piece, "guide", step, pt(b.Qb, 0), pt(b.Qb, b.bl), "guide");
    ln(piece, "guide", step, pt(0, b.D), pt(b.Qb, b.D), "guide");
    text(piece, "guide", step, pt(0, b.D), `\u062E\u0637 \u062D\u0644\u0642\u0647 ${fa(b.D)}`, { ...lab, dy: 1.2, size: "m", prio: 3 });
    ln(piece, "waist", step, pt(x0(piece, b.bl), b.bl), pt(b.Wp.x, b.bl), "level");
    text(piece, "waist", step, pt(0, b.bl), `\u062E\u0637 \u06A9\u0645\u0631 ${fa(b.bl)}`, { ...lab, dy: 1.2, size: "m", prio: 2 });
    ln(piece, "guide", step, pt(x0(piece, b.hipY), b.hipY), pt(b.Qh, b.hipY), "guide");
    text(piece, "guide", step, pt(0, b.hipY), `\u062E\u0637 \u0628\u0627\u0633\u0646 ${fa(b.hipY)}`, { ...lab, dy: 1.2, size: "m", prio: 4 });
    text(piece, "formula", step, pt(b.Qb * 0.5, b.D), `(\u0633\u06CC\u0646\u0647 + \u0622\u0632\u0627\u062F\u06CC) \xF7 \u06F4 = ${fa(b.Qb, 2)}`, { short: fa(b.Qb, 2), dy: -2 });
    text(piece, "formula", step, pt(b.Qh * 0.5, b.hipY), `(\u0628\u0627\u0633\u0646 + \u0622\u0632\u0627\u062F\u06CC) \xF7 \u06F4 = ${fa(b.Qh, 2)}`, { short: fa(b.Qh, 2), dy: -2 });
  };
  const notch = (piece, step, q) => {
    const w = seamOn ? d.S.seam.curve : 0;
    if (w > 0.2) ln(piece, "seam", "x1", add(q.p, q.n, w), add(q.p, q.n, Math.max(0, w - 0.5)), "notch");
    else ln(piece, "outline", step, add(q.p, q.n, 0.35), add(q.p, q.n, -0.35), "notch");
  };
  const sideLabels = (piece, step) => {
    text(piece, "formula", step, pt((b.U.x + b.Wp.x) / 2 - 0.8, (b.D + b.bl) / 2), `\u067E\u0647\u0644\u0648 \u062A\u0648: ${fa(b.side)}`, { short: fa(b.side), align: piece === "back" ? "r" : "l" });
  };
  const B = b.back;
  frame("back", "b1", b.nd);
  dot("back", "b1", pt(0, b.D), 3, 2.5, 4);
  dot("back", "b1", pt(0, b.bl), 4, 2.5, 4);
  path("back", "outline", "b2", [B.neck], outline);
  dot("back", "b2", pt(0, b.nd), 1, 2.5, 4.5);
  dot("back", "b2", B.N, 2, 2, -2);
  text("back", "formula", "b2", pt(b.nw / 2, 0), `\u06AF\u0631\u062F\u0646 \xF7 \u06F5 \u2212 \u06F0\u066B\u06F2 = ${fa(b.nw)}`, { short: fa(b.nw), dy: -2 });
  if (E.sd > 0) {
    ln("back", "outline", "b3", B.N, B.k1, outline);
    ln("back", "outline", "b3", B.k2, B.Sb, outline);
    ln("back", "darts", "b3", B.k1, B.apex, "dart");
    ln("back", "darts", "b3", B.k2, B.apex, "dart");
    path("back", "darts", "b3", [line(B.k1, B.peak), line(B.peak, B.k2)], "dart");
    text("back", "formula", "b3", B.apex, `\u067E\u0646\u0633 \u0633\u0631\u0634\u0627\u0646\u0647 ${fa(E.sd)}`, { short: fa(E.sd), dy: 4.5 });
  } else ln("back", "outline", "b3", B.N, B.Sb, outline);
  dot("back", "b3", B.Sb, 5, 2.5, -2);
  text("back", "formula", "b3", pt(B.Sb.x, B.Sb.y), `\u0627\u0641\u062A: \u062D\u0644\u0642\u0647 \xF7 \u06F5 \u2212 \u06F0\u066B\u06F7 = ${fa(b.dyb)}`, { short: fa(b.dyb), dx: 5, dy: 4, align: "l" });
  ln("back", "guide", "b4", pt(0, B.C.y), B.C, "guide");
  dot("back", "b4", B.C, 6, -2.5, -2);
  text("back", "formula", "b4", pt(B.C.x / 2, B.C.y), `\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \xF7 \u06F2 + \u06F0\u066B\u06F5 = ${fa(B.C.x)}`, { short: fa(B.C.x), dy: -2 });
  path("back", "outline", "b5", B.arm, outline);
  dot("back", "b5", b.U, 7, 2.5, 1);
  text("back", "formula", "b5", pt(B.C.x + 1.4, (B.C.y + b.D) / 2), `\u062D\u0644\u0642\u0647\u0654 \u067E\u0634\u062A ${fa(B.armLen)}`, { short: fa(B.armLen), align: "l", dx: 8, dy: -6 });
  d.notches.back.forEach((q) => notch("back", "b5", q));
  path("back", "outline", "b6", d.side, outline);
  if (cbOn) {
    path("back", "outline", "b6", d.cbCut, outline);
    text("back", "formula", "b6", pt(b.cb, b.bl), `\u0648\u0633\u0637 \u067E\u0634\u062A \u062A\u0648 ${fa(b.cb, 2)}`, { short: fa(b.cb, 2), dx: 3, dy: 5.5, align: "l", prio: 3 });
  }
  dot("back", "b6", b.Wp, 8, 2.5, 1);
  if (d.cutY >= b.hipY) dot("back", "b6", b.Hp, 9, 2.5, 1);
  sideLabels("back", "b6");
  waistDart("back", "b7", B.dart);
  lengths("back", "b8");
  const gB = (B.dart.x + b.Wp.x) / 2 - 1.5;
  const gBot = Math.min(d.cutY - 5, b.bl + b.hipY - b.bl - 6);
  ln("back", "grain", "b8", pt(gB, b.D + 4), pt(gB, Math.max(b.D + 14, b.bl - 4)), "grain");
  const F = b.front;
  frame("front", "f1", b.fnd);
  dot("front", "f1", F.BP, 10, 2.5, 5);
  ln("front", "guide", "f1", pt(0, F.BP.y), F.BP, "guide");
  text("front", "formula", "f1", pt(F.BP.x / 2, F.BP.y), `\u0641\u0627\u0635\u0644\u0647 \u0633\u06CC\u0646\u0647 \xF7 \u06F2 = ${fa(F.BP.x)}`, { short: fa(F.BP.x), dy: -2 });
  path("front", "outline", "f2", [F.neck], outline);
  dot("front", "f2", pt(0, b.fnd), 11, -2.5, 4.5);
  dot("front", "f2", F.H, 12, -2, -2);
  text("front", "formula", "f2", pt(0, b.fnd / 2), `\u06AF\u0648\u062F\u06CC: \u06AF\u0631\u062F\u0646 \xF7 \u06F5 \u2212 \u06F0\u066B\u06F5 = ${fa(b.fnd)}`, { short: fa(b.fnd), dx: 3, align: "l" });
  if (b.bw > 0) {
    ln("front", "guide", "f3", F.K, F.S0, "guide");
    ln("front", "outline", "f3", F.H, F.K, outline);
    ln("front", "darts", "f3", F.K, F.BP, "dart");
    ln("front", "darts", "f3", F.K2, F.BP, "dart");
    ln("front", "outline", "f3", F.K2, F.S, outline);
    path("front", "darts", "f3", [line(F.K, F.peak), line(F.peak, F.K2)], "dart");
    const y = b.D * 0.42;
    text("front", "formula", "f3", pt((xOnLeg(F.K, F.BP, y) + xOnLeg(F.K2, F.BP, y)) / 2, y), `\u067E\u0646\u0633 \u0633\u06CC\u0646\u0647 ${fa(b.bw, 2)}`, { short: fa(b.bw), prio: 3 });
    dot("front", "f3", F.K, 13, 2, 4);
    dot("front", "f3", F.K2, 14, -2, 4);
  } else ln("front", "outline", "f3", F.H, F.S, outline);
  dot("front", "f3", F.S, 15, -2.5, -2);
  ln("front", "guide", "f4", pt(0, F.C.y), F.C, "guide");
  dot("front", "f4", F.C, 16, 2.5, -2);
  text("front", "formula", "f4", pt(F.C.x * 0.28, F.C.y), `\u06A9\u0627\u0631\u0648\u0631 \xF7 \u06F2 + \u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 = ${fa(F.C.x)}`, { short: fa(F.C.x), dy: -2 });
  path("front", "outline", "f5", F.arm, outline);
  dot("front", "f5", b.U, 17, -2.5, 1);
  text("front", "formula", "f5", pt(F.C.x + 1, (F.C.y + b.D) / 2), `\u062D\u0644\u0642\u0647\u0654 \u062C\u0644\u0648 ${fa(F.armLen)}`, { short: fa(F.armLen), align: "r", dx: -10, dy: -6 });
  d.notches.front.forEach((q) => notch("front", "f5", q));
  path("front", "outline", "f6", d.side, outline);
  dot("front", "f6", b.Wp, 18, -2.5, 1);
  if (d.cutY >= b.hipY) dot("front", "f6", b.Hp, 19, -2.5, 1);
  sideLabels("front", "f6");
  waistDart("front", "f7", F.dart);
  lengths("front", "f8");
  const gF = (F.dart.x + b.Wp.x) / 2 - 1;
  ln("front", "grain", "f8", pt(gF, b.D + 5), pt(gF, Math.max(b.D + 15, b.bl - 4)), "grain");
  ln("sleeve", "guide", "s1", pt(0, s.h), pt(s.W, s.h), "guide");
  ln("sleeve", "guide", "s1", pt(0, 0), pt(s.W, 0), "guide");
  ln("sleeve", "guide", "s1", pt(0, 0), pt(0, s.h), "guide");
  ln("sleeve", "guide", "s1", pt(s.W, 0), pt(s.W, s.h), "guide");
  ln("sleeve", "guide", "s1", s.top, pt(s.top.x, s.h), "guide");
  text("sleeve", "formula", "s1", pt(s.W * 0.3, s.h), `\u0628\u0627\u0632\u0648 + \u0622\u0632\u0627\u062F\u06CC = ${fa(s.W)}`, { short: fa(s.W), dy: 5 });
  text("sleeve", "formula", "s1", pt(s.top.x, s.h * 0.6), `\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0627\u067E ${fa(s.h)}`, { short: fa(s.h), dx: 2.5, align: "l", prio: 3 });
  dot("sleeve", "s1", s.Ub, 20, -2.5, 1);
  dot("sleeve", "s1", s.Uf, 21, 2.5, 1);
  dot("sleeve", "s1", s.top, 22, 0, -3.5);
  ln("sleeve", "guide", "s2", s.Ub, s.top, "guide");
  path("sleeve", "outline", "s2", s.capB, outline);
  text("sleeve", "formula", "s2", pt(s.top.x * 0.36, s.h * 0.35), `\u06A9\u0627\u067E \u067E\u0634\u062A ${fa(s.capLenB)}`, { short: fa(s.capLenB), dx: -8, dy: -4, align: "r" });
  ln("sleeve", "guide", "s3", s.top, s.Uf, "guide");
  path("sleeve", "outline", "s3", s.capF, outline);
  text("sleeve", "formula", "s3", pt(s.top.x + (s.W - s.top.x) * 0.66, s.h * 0.35), `\u06A9\u0627\u067E \u062C\u0644\u0648 ${fa(s.capLenF)}`, { short: fa(s.capLenF), dx: 8, dy: -4, align: "l" });
  d.notches.sleeve.forEach((q) => notch("sleeve", "s4", q));
  text("sleeve", "outline", "s4", pt(s.W * 0.13, s.h), "\u0633\u0645\u062A \u067E\u0634\u062A", { size: "m", dy: 11, prio: 3 });
  text("sleeve", "outline", "s4", pt(s.W * 0.87, s.h), "\u0633\u0645\u062A \u062C\u0644\u0648", { size: "m", dy: 11, prio: 3 });
  const xl = (y) => (s.W - s.wrist) / 2 * ((y - s.h) / (s.len - s.h));
  ln("sleeve", "guide", "s5", pt(xl(s.elbowY), s.elbowY), pt(s.W - xl(s.elbowY), s.elbowY), "guide");
  text("sleeve", "guide", "s5", pt(s.W * 0.36, s.elbowY), "\u062E\u0637 \u0622\u0631\u0646\u062C", { size: "m", dy: -2, prio: 4 });
  ln("sleeve", "outline", "s5", s.Uf, s.Wf, outline);
  ln("sleeve", "outline", "s5", s.Wf, s.Wb, outline);
  ln("sleeve", "outline", "s5", s.Wb, s.Ub, outline);
  text("sleeve", "formula", "s5", pt(s.W * 0.5, s.len), `\u0645\u0686 + \u0622\u0632\u0627\u062F\u06CC = ${fa(s.wrist)}`, { short: fa(s.wrist), dy: -2.5 });
  dot("sleeve", "s5", s.Wb, 23, -2.5, 1);
  dot("sleeve", "s5", s.Wf, 24, 2.5, 1);
  ln("sleeve", "grain", "s5", pt(s.W / 2, s.h + 4), pt(s.W / 2, s.len - 6), "grain");
  const note = seamOn ? "\u0628\u0627 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A" : "\u0628\u062F\u0648\u0646 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A";
  const ty = Math.min((b.bl + gBot) / 2, d.cutY - 6);
  const title = (piece, step, p, sub2) => {
    text(piece, "outline", step, p, PIECE_FA[piece], { size: "xl", prio: 0 });
    text(piece, "outline", step, p, sub2, { size: "m", dy: 9, prio: 1 });
    text(piece, "outline", step, p, note, { size: "m", dy: 15, prio: 3 });
  };
  const tx = (x) => x + (b.Wp.x - x) * 0.6;
  title("back", "b1", pt(tx(B.dart.x), ty > b.bl + 4 ? ty : b.D + 8), cbOn ? "\u06F2 \u0639\u062F\u062F\u060C \u0642\u0631\u06CC\u0646\u0647\u060C \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A" : "\u06F1 \u0639\u062F\u062F \u0631\u0648\u06CC \u062F\u0648\u0644\u0627");
  title("front", "f1", pt(tx(F.dart.x), ty > b.bl + 4 ? ty : b.D + 8), "\u06F1 \u0639\u062F\u062F \u0631\u0648\u06CC \u062F\u0648\u0644\u0627");
  title("sleeve", "s1", pt(s.W * 0.7, s.h + (s.len - s.h) * 0.22), "\u06F2 \u0639\u062F\u062F\u060C \u0642\u0631\u06CC\u0646\u0647");
  text("back", "outline", "b1", pt(0, b.D * 0.62), cbOn ? "\u0648\u0633\u0637 \u067E\u0634\u062A\u060C \u062F\u0631\u0632" : "\u0648\u0633\u0637 \u067E\u0634\u062A\u060C \u062F\u0648\u0644\u0627", { size: "m", dx: 4, rot: -90, prio: 3 });
  text("front", "outline", "f1", pt(0, b.D * 0.72), "\u0648\u0633\u0637 \u062C\u0644\u0648\u060C \u062F\u0648\u0644\u0627", { size: "m", dx: -4, rot: 90, prio: 3 });
  let seamTight = false;
  if (seamOn) {
    ["back", "front", "sleeve"].forEach((p) => {
      const r = seamPath(d.edges[p], d.S.seam);
      if (r.tight) seamTight = true;
      path(p, "seam", "x1", r.path, "cut");
    });
  }
  const box = (piece) => {
    const bx = emptyBox();
    for (const it of items) {
      if (piece && it.piece !== piece) continue;
      if (it.t === "path") pathBox(it.segs, bx);
      else grow(bx, it.t === "text" ? it.a : it.p);
    }
    return bx;
  };
  return { items, boxes: { back: box("back"), front: box("front"), sleeve: box("sleeve"), all: box(null) }, origin: { back: 0, front: FX * 10, sleeve: sleeveX * 10 }, seamTight };
}
function grainHeads(it, size) {
  const a = it.segs[0].a;
  const b = it.segs[0].b;
  return [
    [pt(a.x - size * 0.5, a.y + size), a, pt(a.x + size * 0.5, a.y + size)],
    [pt(b.x - size * 0.5, b.y - size), b, pt(b.x + size * 0.5, b.y - size)]
  ];
}
var n4 = (v) => String(Math.round(v * 1e4) / 1e4);
function toD(segs) {
  let d = "";
  let last = null;
  for (const s of segs) {
    if (!last || Math.hypot(last.x - s.a.x, last.y - s.a.y) > 1e-6) d += `M${n4(s.a.x)} ${n4(s.a.y)}`;
    d += s.k === "L" ? `L${n4(s.b.x)} ${n4(s.b.y)}` : `C${n4(s.c1.x)} ${n4(s.c1.y)} ${n4(s.c2.x)} ${n4(s.c2.y)} ${n4(s.b.x)} ${n4(s.b.y)}`;
    last = s.b;
  }
  return d;
}
export {
  GUIDE_COLOR,
  INK,
  LAYERS,
  PIECE_COLOR,
  PIECE_FA,
  STROKE_MM,
  TEXT_MM,
  buildScene,
  colorOf,
  grainHeads,
  toD
};
