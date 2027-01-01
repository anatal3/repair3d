var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/draft.ts
var draft_exports = {};
__export(draft_exports, {
  DART_CAP: () => DART_CAP,
  NOTCH_BACK: () => NOTCH_BACK,
  NOTCH_FRONT: () => NOTCH_FRONT,
  TARGET_SLOPE: () => TARGET_SLOPE,
  buildBodice: () => buildBodice,
  buildDraft: () => buildDraft,
  buildSleeve: () => buildSleeve,
  cbGap: () => cbGap,
  dartFromTable: () => dartFromTable,
  fitArm: () => fitArm,
  flareCapFor: () => flareCapFor,
  lowSideSlope: () => lowSideSlope,
  minRadius: () => minRadius,
  sewnWidth: () => sewnWidth,
  waistGap: () => waistGap,
  xOnLeg: () => xOnLeg
});

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/bezier.ts
var bezier_exports = {};
__export(bezier_exports, {
  add: () => add,
  arcLen: () => arcLen,
  at: () => at,
  atLength: () => atLength,
  cubic: () => cubic,
  curvature: () => curvature,
  cutAtY: () => cutAtY,
  d1: () => d1,
  d2: () => d2,
  dist: () => dist,
  emptyBox: () => emptyBox,
  grow: () => grow,
  lerp: () => lerp,
  line: () => line,
  mapSeg: () => mapSeg,
  meet: () => meet,
  mul: () => mul,
  pathBox: () => pathBox,
  pathLen: () => pathLen,
  pt: () => pt,
  reverse: () => reverse,
  rotate: () => rotate,
  segBox: () => segBox,
  split: () => split,
  sub: () => sub,
  tAtY: () => tAtY,
  tangent: () => tangent,
  unit: () => unit,
  xAtY: () => xAtY
});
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
var mapSeg = (s, f2) => s.k === "L" ? line(f2(s.a), f2(s.b)) : cubic(f2(s.a), f2(s.c1), f2(s.c2), f2(s.b));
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
var pathLen = (segs) => segs.reduce((n2, s) => n2 + arcLen(s), 0);
function atLength(segs, d) {
  let rest = d;
  for (let i = 0; i < segs.length; i++) {
    const L = arcLen(segs[i]);
    if (rest <= L || i === segs.length - 1) {
      let lo = 0;
      let hi = 1;
      for (let n2 = 0; n2 < 60; n2++) {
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

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/draft.ts
var DART_TABLE = [
  [80, 5.8],
  [84, 6.4],
  [88, 7],
  [92, 7.6],
  [97, 8.2],
  [102, 8.8],
  [107, 9.4],
  [112, 10],
  [117, 10.6],
  [122, 11.2]
];
function dartFromTable(bust) {
  let i = 0;
  while (i < DART_TABLE.length - 2 && bust > DART_TABLE[i + 1][0]) i++;
  const [x0, y0] = DART_TABLE[i];
  const [x1, y1] = DART_TABLE[i + 1];
  return y0 + (bust - x0) * (y1 - y0) / (x1 - x0);
}
function dartPeak(neckEnd, k1, k2, apex) {
  const ax = unit(sub(apex, k1));
  const d = unit(sub(neckEnd, k1));
  const dot = d.x * ax.x + d.y * ax.y;
  const refl = pt(2 * dot * ax.x - d.x, 2 * dot * ax.y - d.y);
  const mid = lerp(k1, k2, 0.5);
  return meet(k1, refl, apex, sub(mid, apex)) ?? mid;
}
var NO_CB = { cbSeam: false, cbMax: 0 };
var TARGET_SLOPE = 17.5;
var DART_CAP = 4;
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
var lowSideSlope = (f2, wh) => Math.atan(Math.abs(f2) * SIDE_C / wh) * 180 / Math.PI;
var flareCapFor = (wh) => Math.tan(TARGET_SLOPE * Math.PI / 180) * wh / SIDE_C;
var cbGap = (b, y) => xAtY(b.cbSegs, y) ?? 0;
var dartTop = (D, bl, want) => Math.min(bl - 1, Math.max(D + 1, Math.min(want, bl - 3)));
function buildBodice(M, E, ed, opt = NO_CB) {
  const ref = M.hb === null ? M.bust : M.hb + 5;
  const cupExtra = M.hb === null ? 0 : M.bust - M.hb - 5;
  const D = ref / 5 + ed;
  const Qb = (M.bust + E.eb) / 4;
  const Qw = (M.waist + E.ew) / 4;
  const Qh = (M.hip + E.eh) / 4;
  const bl = M.bl;
  const hipY = bl + M.wh;
  const nw = M.neck / 5 - 0.2;
  const nd = E.nd;
  const fnd = M.neck / 5 - 0.5 + E.fd;
  const dyb = D / 5 - 0.7;
  const dyf = D / 5 + 0.3;
  const bw = Math.max(0, dartFromTable(ref) + 0.6 * cupExtra + E.bd);
  const diff = Qb - Qw;
  const wd = diff > 0 ? 0.55 * diff : 0;
  const shift = Math.max(-wd, Math.min(wd, E.dw / 2));
  let wdB = wd + shift;
  let wdF = wd - shift;
  let cb = 0;
  let princessNeeded = 0;
  const flareCap = flareCapFor(M.wh);
  const flare0 = Qh - (Qw + (wdB + wdF) / 2);
  if (opt.cbSeam && diff > 0 && flare0 > flareCap) {
    const need = 2 * (flare0 - flareCap);
    const room = Math.max(0, 2 * diff - (wdB + wdF));
    cb = Math.min(need, Math.max(0, opt.cbMax), room);
    if (cb < 0.01) cb = 0;
    let rest = need - cb;
    const capB = Math.max(0, DART_CAP - wdB);
    const capF = Math.max(0, DART_CAP - wdF);
    const give = Math.max(0, Math.min(rest, capB + capF, room - cb));
    let gB = give * 0.55;
    let gF = give * 0.45;
    if (gB > capB) {
      gF += gB - capB;
      gB = capB;
    } else if (gF > capF) {
      gB += gF - capF;
      gF = capF;
    }
    wdB += gB;
    wdF += gF;
    rest -= gB + gF;
    princessNeeded = rest > 0.01 ? rest : 0;
  }
  const dartExtra = wdB + wdF - 2 * wd;
  const Wpx = Qw + (cb + wdB + wdF) / 2;
  const side = Qb - Wpx;
  const flare = Qh - Wpx;
  const U = pt(Qb, D);
  const Wp = pt(Wpx, bl);
  const Hp = pt(Qh, hipY);
  const up = bl - D;
  const sideUp = cubic(U, add(U, pt(0, up * 0.42)), add(Wp, pt(0, -up * 0.3)), Wp);
  const sideLow = cubic(Wp, add(Wp, pt(0, M.wh * SIDE_K1)), add(Hp, pt(0, -M.wh * SIDE_K2)), Hp);
  const bottom = Math.max(hipY, M.shirt, M.dress);
  const cbSegs = cb > 0 ? [
    line(pt(0, nd), pt(0, D)),
    cubic(pt(0, D), pt(0, D + up * 0.5), pt(cb, bl - up * 0.5), pt(cb, bl)),
    cubic(pt(cb, bl), pt(cb, bl + (hipY - bl) * 0.5), pt(0, hipY - (hipY - bl) * 0.5), pt(0, hipY)),
    line(pt(0, hipY), pt(0, bottom))
  ] : [line(pt(0, nd), pt(0, bottom))];
  const Lb = M.sh + E.sd;
  const ub = pt(Math.sqrt(Math.max(0, 1 - (dyb / Lb) ** 2)), dyb / Lb);
  const N = pt(nw, 0);
  const Sb = add(N, ub, Lb);
  const k1 = add(N, ub, M.sh / 2);
  const k2 = add(N, ub, M.sh / 2 + E.sd);
  const downB = pt(-ub.y, ub.x);
  const apexB = add(lerp(k1, k2, 0.5), downB, 7);
  const neckB = cubic(pt(0, nd), pt(nw * 0.62, nd), add(N, downB, nd * 0.94), N);
  const Cb = pt(M.back / 2 + 0.5, D / 2);
  const armB = [
    cubic(Sb, add(Sb, downB, dist(Sb, Cb) * 0.36), add(Cb, pt(0, -D * 0.13)), Cb),
    cubic(Cb, add(Cb, pt(0, (D - Cb.y) * 0.56)), add(U, pt(-(U.x - Cb.x) * 0.62, 0)), U)
  ];
  const dartB = { x: (M.back / 2 + 0.5) / 2, w: wdB, top: dartTop(D, bl, D + 2), bot: bl + Math.min(14, M.wh - 3) };
  const uf = pt(Math.sqrt(Math.max(0, 1 - (dyf / M.sh) ** 2)), dyf / M.sh);
  const H = pt(nw, 0);
  const bpDx = M.bps / 2 - nw;
  const BP = pt(M.bps / 2, Math.sqrt(Math.max(1, M.sbp ** 2 - bpDx ** 2)));
  const K2 = add(H, uf, Math.min(5, M.sh * 0.36));
  const S0 = add(H, uf, M.sh);
  const theta = 2 * Math.asin(Math.min(0.6, bw / (2 * dist(K2, BP))));
  const K22 = rotate(K2, BP, theta);
  const S = rotate(S0, BP, theta);
  const downF = pt(-uf.y, uf.x);
  const neckF = cubic(pt(0, fnd), pt(nw * 0.6, fnd), add(H, downF, fnd * 0.5), H);
  const chestY = 0.74 * D;
  const chestGap = Math.max(0, xOnLeg(K22, BP, chestY) - xOnLeg(K2, BP, chestY));
  const Cf = pt(M.chest / 2 + chestGap, chestY);
  const inF = rotate(downF, pt(0, 0), theta);
  const armF = [
    cubic(S, add(S, inF, dist(S, Cf) * 0.4), add(Cf, pt(0, -Math.max(1, chestY - S.y) * 0.42)), Cf),
    cubic(Cf, add(Cf, pt(0, (D - chestY) * 0.6)), add(U, pt(-(U.x - Cf.x) * 0.6, 0)), U)
  ];
  const dartF = { x: BP.x, w: wdF, top: dartTop(D, bl, BP.y + 2.5), bot: bl + Math.min(12, M.wh - 3) };
  const armLenB = pathLen(armB);
  const armLenF = pathLen(armF);
  return {
    D,
    Qb,
    Qw,
    Qh,
    bl,
    hipY,
    nw,
    nd,
    fnd,
    dyb,
    dyf,
    bw,
    theta,
    side,
    wdB,
    wdF,
    cb,
    cbSegs,
    flare,
    flareCap,
    dartExtra,
    princessNeeded,
    chestY,
    chestGap,
    U,
    Wp,
    Hp,
    sideUp,
    sideLow,
    back: {
      neck: neckB,
      N,
      k1,
      k2,
      apex: apexB,
      peak: E.sd > 0 ? dartPeak(N, k1, k2, apexB) : k1,
      Sb,
      C: Cb,
      arm: armB,
      armLen: armLenB,
      neckLen: arcLen(neckB),
      dart: dartB
    },
    front: {
      neck: neckF,
      H,
      K: K2,
      K2: K22,
      S0,
      S,
      BP,
      peak: bw > 0 ? dartPeak(H, K2, K22, BP) : K2,
      C: Cf,
      arm: armF,
      armLen: armLenF,
      neckLen: arcLen(neckF),
      dart: dartF
    },
    AH: armLenB + armLenF
  };
}
function xOnLeg(top, apex, y) {
  if (y >= apex.y) return apex.x;
  return apex.x + (top.x - apex.x) * (apex.y - y) / (apex.y - top.y);
}
function waistGap(d, y, bl) {
  if (y <= d.top || y >= d.bot) return 0;
  return y <= bl ? d.w * (y - d.top) / (bl - d.top) : d.w * (d.bot - y) / (d.bot - bl);
}
function fitArm(M, E, S = NO_CB) {
  const base = (M.hb === null ? M.bust : M.hb + 5) / 5;
  const f2 = (ed2) => buildBodice(M, E, ed2, S).AH - M.ah;
  const min = Math.max(12, M.bl * 0.3) - base;
  const max = M.bl - 6 - base;
  const keep = (status, got2, br, n3) => ({
    status,
    ed: E.ed,
    target: M.ah,
    got: got2,
    bracket: br,
    iterations: n3
  });
  if (!(max > min)) return keep("invalid", NaN, [min, max], 0);
  const mid = Math.min(max, Math.max(min, E.ed));
  let step = 1;
  let lo = mid;
  let hi = mid;
  let flo = f2(lo);
  let fhi = flo;
  let n2 = 1;
  while (flo * fhi > 0 && (lo > min || hi < max)) {
    lo = Math.max(min, mid - step);
    hi = Math.min(max, mid + step);
    flo = f2(lo);
    fhi = f2(hi);
    step *= 2;
    n2 += 2;
  }
  if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return keep("invalid", NaN, [min, max], n2);
  if (flo * fhi > 0) return flo > 0 ? keep("low", flo + M.ah, [min, max], n2) : keep("high", fhi + M.ah, [min, max], n2);
  for (let i = 0; i < 100 && hi - lo > 1e-12; i++) {
    const m = (lo + hi) / 2;
    const fm = f2(m);
    n2++;
    if (flo * fm <= 0) {
      hi = m;
    } else {
      lo = m;
      flo = fm;
    }
  }
  const ed = (lo + hi) / 2;
  const got = f2(ed) + M.ah;
  return Math.abs(got - M.ah) < 1e-6 ? { status: "ok", ed, target: M.ah, got, bracket: [min, max], iterations: n2 } : keep("invalid", got, [min, max], n2);
}
function capBack(ax, h) {
  const f2 = (x, y) => pt(x * ax, h * (1 - y));
  const m = 1.636;
  const g = (dx) => f2(0.38 + dx, 0.45 + dx * m);
  return [cubic(f2(0, 0), f2(0.2, 0), g(-0.115), g(0)), cubic(g(0), g(0.165), f2(0.68, 1), f2(1, 1))];
}
function capFront(bx, h) {
  const f2 = (x, y) => pt(bx * (1 - x), h * (1 - y));
  const m = 1.783;
  const g = (dx) => f2(0.42 + dx, 0.45 + dx * m);
  return [cubic(f2(1, 1), f2(0.66, 1), g(0.16), g(0)), cubic(g(0), g(-0.12), f2(0.25, 0), f2(0, 0))];
}
function buildSleeve(M, E, b) {
  const W = M.arm + E.ea;
  const wrist = M.wrist + E.ec;
  const tB = b.back.armLen + 0.6 * E.cap;
  const tF = b.front.armLen + 0.4 * E.cap;
  const axFor = (h2) => {
    let lo2 = 0.05;
    let hi2 = Math.min(tB, W - 0.05);
    if (pathLen(capBack(hi2, h2)) < tB) return hi2;
    for (let i = 0; i < 60; i++) {
      const m = (lo2 + hi2) / 2;
      if (pathLen(capBack(m, h2)) < tB) lo2 = m;
      else hi2 = m;
    }
    return (lo2 + hi2) / 2;
  };
  const g = (h2) => pathLen(capFront(W - axFor(h2), h2)) - tF;
  let lo = 0.5;
  let hi = Math.min(tB, tF, M.sl - 8);
  const ok = W < tB + tF && hi > lo && g(lo) <= 0 && g(hi) >= 0;
  let h;
  let ax;
  if (ok) {
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (g(m) < 0) lo = m;
      else hi = m;
    }
    h = (lo + hi) / 2;
    ax = axFor(h);
  } else {
    h = Math.min(b.AH / 4, M.sl / 3);
    ax = W / 2;
  }
  const capB = capBack(ax, h);
  const capF = capFront(W - ax, h).map((s) => cubicShift(s, ax));
  const mid = W / 2;
  return {
    ok,
    W,
    h,
    a: ax - W / 2,
    wrist,
    len: M.sl,
    capB,
    capF,
    capLenB: pathLen(capB),
    capLenF: pathLen(capF),
    top: pt(ax, 0),
    Ub: pt(0, h),
    Uf: pt(W, h),
    Wb: pt(mid - wrist / 2, M.sl),
    Wf: pt(mid + wrist / 2, M.sl),
    elbowY: h + (M.sl - h) / 2 - 2
  };
}
var cubicShift = (s, dx) => s.k === "L" ? s : cubic(add(s.a, pt(dx, 0)), add(s.c1, pt(dx, 0)), add(s.c2, pt(dx, 0)), add(s.b, pt(dx, 0)));
var NOTCH_FRONT = [8];
var NOTCH_BACK = [8, 9.2];
function buildDraft(M, E, S) {
  const fit = S.fitArm ? fitArm(M, E, S) : { status: "off", ed: E.ed, target: M.ah, got: NaN, bracket: [NaN, NaN], iterations: 0 };
  const b = buildBodice(M, E, fit.ed, S);
  if (!S.fitArm) fit.got = b.AH;
  const s = buildSleeve(M, E, b);
  const lens = { shirt: M.shirt, dress: M.dress, hip: b.hipY, waist: b.bl };
  const cutY = Math.max(b.D + 4, lens[S.cut]);
  const bottom = Math.max(b.hipY, M.shirt, M.dress);
  const sideFull = [b.sideUp, b.sideLow];
  if (bottom > b.hipY + 1e-9) sideFull.push(line(b.Hp, pt(b.Hp.x, bottom)));
  const side = cutAtY(sideFull, cutY);
  const hemX = side[side.length - 1].b.x;
  const cbCut = cutAtY(b.cbSegs, cutY);
  const cbEnd = cbCut[cbCut.length - 1].b;
  const cbEdge = { kind: "side", segs: [...cbCut].reverse().map(reverse) };
  const body = (neck, a, k1, pk, k2, tip, arm, dart, centre) => [
    { kind: "neck", segs: [neck] },
    { kind: "shoulder", segs: dart ? [line(a, k1), line(k1, pk), line(pk, k2), line(k2, tip)] : [line(a, tip)] },
    { kind: "armhole", segs: arm },
    { kind: "side", segs: side },
    { kind: "hem", segs: [line(pt(hemX, cutY), centre ? cbEnd : pt(0, cutY))] },
    centre ?? { kind: "fold", segs: [line(pt(0, cutY), neck.a)] }
  ];
  const armNotch = (arm, ds) => {
    const rev = [...arm].reverse().map(reverse);
    return ds.filter((d) => d < pathLen(rev) - 2).map((d) => {
      const q = atLength(rev, d);
      return { p: q.p, n: pt(-q.t.y, q.t.x) };
    });
  };
  const capNotch = (cap, ds, flip) => ds.filter((d) => d < pathLen(cap) - 2).map((d) => {
    const q = atLength(cap, d);
    return { p: q.p, n: flip ? pt(-q.t.y, q.t.x) : pt(q.t.y, -q.t.x) };
  });
  const capFrev = [...s.capF].reverse().map(reverse);
  const maxSlope = lowSideSlope(b.flare, M.wh);
  return {
    M,
    E,
    S,
    fit,
    b,
    s,
    cutY,
    bottom,
    side,
    sideFull,
    maxSlope,
    cbCut,
    edges: {
      back: body(b.back.neck, b.back.N, b.back.k1, b.back.peak, b.back.k2, b.back.Sb, b.back.arm, E.sd > 0, b.cb > 0 ? cbEdge : void 0),
      front: body(b.front.neck, b.front.H, b.front.K, b.front.peak, b.front.K2, b.front.S, b.front.arm, b.bw > 0),
      sleeve: [
        { kind: "armhole", segs: [...s.capB, ...s.capF] },
        { kind: "side", segs: [line(s.Uf, s.Wf)] },
        { kind: "hem", segs: [line(s.Wf, s.Wb)] },
        { kind: "side", segs: [line(s.Wb, s.Ub)] }
      ]
    },
    notches: {
      back: armNotch(b.back.arm, NOTCH_BACK),
      front: armNotch(b.front.arm, NOTCH_FRONT),
      sleeve: [
        ...capNotch(s.capB, NOTCH_BACK, false),
        ...capNotch(capFrev, NOTCH_FRONT, true),
        { p: s.top, n: pt(0, -1) }
      ]
    }
  };
}
function sewnWidth(d, piece, y, withBustDart = false) {
  const { b } = d;
  const edge = xAtY(d.sideFull, y) ?? b.Qb;
  const wDart = piece === "back" ? b.back.dart : b.front.dart;
  const bust = withBustDart && piece === "front" ? xOnLeg(b.front.K2, b.front.BP, y) - xOnLeg(b.front.K, b.front.BP, y) : 0;
  return edge - (piece === "back" ? cbGap(b, y) : 0) - waistGap(wDart, y, b.bl) - bust;
}
function minRadius(segs) {
  let k = 0;
  for (const s of segs) for (let i = 0; i <= 60; i++) k = Math.max(k, Math.abs(curvature(s, i / 60)));
  return k > 0 ? 1 / k : Infinity;
}

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/scene.ts
var scene_exports = {};
__export(scene_exports, {
  GUIDE_COLOR: () => GUIDE_COLOR,
  INK: () => INK,
  LAYERS: () => LAYERS,
  PIECE_COLOR: () => PIECE_COLOR,
  PIECE_FA: () => PIECE_FA,
  STROKE_MM: () => STROKE_MM,
  TEXT_MM: () => TEXT_MM,
  buildScene: () => buildScene,
  colorOf: () => colorOf,
  grainHeads: () => grainHeads,
  toD: () => toD
});

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/format.ts
var format_exports = {};
__export(format_exports, {
  fa: () => fa,
  faDate: () => faDate,
  faDigits: () => faDigits,
  faRaw: () => faRaw,
  faSigned: () => faSigned,
  parseNum: () => parseNum
});
var FA = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
var LRM = "\u200E";
var faDigits = (s) => String(s).replace(/[0-9]/g, (d) => FA[+d]);
function fa(n2, digits = 1) {
  if (!Number.isFinite(n2)) return "\u2014";
  const r = Math.abs(n2) < 0.5 * 10 ** -digits ? 0 : n2;
  const s = faDigits(Math.abs(r).toFixed(digits)).replace(".", "\u066B");
  return r < 0 ? `${LRM}\u2212${s}` : s;
}
function faRaw(n2) {
  const s = faDigits(String(Math.abs(n2))).replace(".", "\u066B");
  return n2 < 0 ? `${LRM}\u2212${s}` : s;
}
var faSigned = (n2, digits = 1) => {
  const s = fa(n2, digits);
  return n2 > 0 && !/^[۰٫]+$/.test(s) ? `${LRM}+${s}` : s;
};
function parseNum(raw) {
  const s = raw.replace(/[\u200E\u200F\s]/g, "").replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[−–]/g, "-").replace(/[,٫،/]/g, ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n2 = Number(s);
  return Number.isFinite(n2) ? n2 : null;
}
var dateFmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });
var faDate = (ts) => {
  try {
    return dateFmt.format(ts).replace(/[\u200E\u200F]/g, "");
  } catch {
    return "";
  }
};

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/seam.ts
var seam_exports = {};
__export(seam_exports, {
  offsetSeg: () => offsetSeg,
  seamActive: () => seamActive,
  seamPath: () => seamPath
});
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
    for (let n2 = 0; n2 < 50; n2++) {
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
  const n2 = runs.length;
  const join = runs.map(() => []);
  for (let i = 0; i < n2; i++) {
    const a = runs[i];
    const b = runs[(i + 1) % n2];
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
  for (let i = 0; i < n2; i++) {
    runs[i].segs.forEach(push);
    let cur = runs[i].segs[runs[i].segs.length - 1].b;
    for (const x of join[i]) {
      push(line(cur, x));
      cur = x;
    }
    push(line(cur, runs[(i + 1) % n2].segs[0].a));
  }
  return { path, tight };
}
var seamActive = (s) => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/scene.ts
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
  const dot = (piece, step, p, n2, dx = 2.5, dy = -2.5) => {
    items.push({ t: "dot", id: `i${uid++}`, piece, layer: "points", step, p: place[piece](p) });
    text(piece, "points", step, p, fa(n2, 0), { dx, dy, prio: 4, align: dx < 0 ? "r" : dx > 0 ? "l" : "c" });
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

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/audit.ts
var audit_exports = {};
__export(audit_exports, {
  MUSLIN: () => MUSLIN,
  auditDraft: () => auditDraft,
  checkBody: () => checkBody
});
var TOL2 = 0.05;
var near = (a, b) => Math.abs(a - b) <= TOL2;
function auditDraft(d, scene) {
  const { M, E, b, s, fit } = d;
  const rows = [];
  const push = (r) => rows.push(r);
  const girth = (y) => 2 * sewnWidth(d, "back", y) + 2 * sewnWidth(d, "front", y);
  const gB = girth(b.D);
  push({ id: "gB", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0631\u0648\u06CC \u062E\u0637 \u062D\u0644\u0642\u0647", value: fa(gB, 2), target: fa(M.bust + E.eb, 2), level: near(gB, M.bust + E.eb) ? "ok" : "bad" });
  const gBP = girth(b.front.BP.y);
  const real = gBP - M.bust;
  push({
    id: "gBP",
    group: "\u062F\u0648\u0631\u0647\u0627",
    label: "\u062F\u0648\u0631 \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u062A\u0631\u0627\u0632 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647",
    value: fa(gBP, 2),
    target: `\u0628\u06CC\u0634 \u0627\u0632 ${fa(M.bust + 3, 1)}`,
    level: real >= 3 ? "ok" : real >= 0 ? "warn" : "bad",
    note: real >= 3 ? void 0 : `\u0622\u0632\u0627\u062F\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0648\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0641\u0642\u0637 ${fa(real)} \u0633\u0627\u0646\u062A \u0627\u0633\u062A. \u0622\u0632\u0627\u062F\u06CC \u0633\u06CC\u0646\u0647 \u06CC\u0627 \u0622\u0632\u0627\u062F\u06CC \u06A9\u0645\u0631 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646.`
  });
  const gW = 2 * (b.Wp.x - b.cb - b.wdB) + 2 * (b.Wp.x - b.wdF);
  const gWm = girth(b.bl);
  push({ id: "gW", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u06A9\u0645\u0631 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: fa(gWm, 2), target: fa(M.waist + E.ew, 2), level: near(gW, gWm) && near(gWm, M.waist + E.ew) ? "ok" : "bad" });
  const gH = girth(b.hipY);
  push({ id: "gH", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u0628\u0627\u0633\u0646", value: fa(gH, 2), target: fa(M.hip + E.eh, 2), level: near(gH, M.hip + E.eh) ? "ok" : "bad" });
  const neck = 2 * (b.back.neckLen + b.front.neckLen);
  push({
    id: "neck",
    group: "\u062F\u0648\u0631\u0647\u0627",
    label: "\u062F\u0648\u0631 \u06CC\u0642\u0647",
    value: fa(neck, 2),
    target: `\u0627\u0632 ${fa(M.neck, 1)} \u062A\u0627 ${fa(M.neck + 2, 1)}`,
    level: neck >= M.neck - 0.5 && neck <= M.neck + 2 ? "ok" : "warn",
    note: neck < M.neck - 0.5 ? "\u06CC\u0642\u0647 \u0627\u0632 \u062F\u0648\u0631 \u06AF\u0631\u062F\u0646 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A\u061B \u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." : neck > M.neck + 2 ? "\u06CC\u0642\u0647 \u0627\u0632 \u06AF\u0631\u062F\u0646 \u0628\u0627\u0632\u062A\u0631 \u0627\u0633\u062A. \u0627\u06AF\u0631 \u06CC\u0642\u0647\u0654 \u0628\u0627\u0632 \u0646\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u06CC\u060C \u06AF\u0648\u062F\u06CC \u0631\u0627 \u06A9\u0645 \u06A9\u0646." : void 0
  });
  if (fit.status === "ok") {
    const odd = fit.ed < 0 || fit.ed > 7;
    push({
      id: "fit",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0628\u0627 \u0628\u062F\u0646",
      value: `\u06AF\u0648\u062F\u06CC ${fa(fit.ed, 2)}`,
      target: `\u062D\u0644\u0642\u0647 ${fa(fit.target, 1)}`,
      level: odd ? "warn" : "ok",
      note: odd ? "\u0628\u0631\u0627\u06CC \u0631\u0633\u06CC\u062F\u0646 \u0628\u0647 \u0627\u06CC\u0646 \u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u060C \u06AF\u0648\u062F\u06CC \u063A\u06CC\u0631\u0639\u0627\u062F\u06CC \u0634\u062F. \u062F\u0648\u0631 \u062D\u0644\u0642\u0647 \u0631\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631." : void 0
    });
  } else if (fit.status !== "off") {
    push({
      id: "fit",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0628\u0627 \u0628\u062F\u0646",
      value: "\u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F",
      target: `\u062D\u0644\u0642\u0647 ${fa(fit.target, 1)}`,
      level: "bad",
      note: fit.status === "invalid" ? "\u062C\u0633\u062A\u200C\u0648\u062C\u0648 \u0647\u0645\u06AF\u0631\u0627 \u0646\u0634\u062F. \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u0648 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646. \u0627\u0644\u06AF\u0648 \u0628\u0627 \u06AF\u0648\u062F\u06CC \u062F\u0633\u062A\u06CC \u062E\u0648\u062F\u062A \u06A9\u0634\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A." : `${fit.status === "low" ? "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646" : "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646"} \u062D\u0644\u0642\u0647\u0654 \u0645\u0645\u06A9\u0646 \u0628\u0627 \u0627\u06CC\u0646 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 ${fa(fit.got)} \u0633\u0627\u0646\u062A \u0627\u0633\u062A \u0648 \u0628\u0647 ${fa(fit.target)} \u0646\u0645\u06CC\u200C\u0631\u0633\u062F. \u0627\u0644\u06AF\u0648 \u0628\u0627 \u06AF\u0648\u062F\u06CC \u062F\u0633\u062A\u06CC \u062E\u0648\u062F\u062A (${fa(fit.ed)}) \u06A9\u0634\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.`
    });
  }
  const gap = b.AH - M.ah;
  push({
    id: "ah",
    group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
    label: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u0654 \u0627\u0644\u06AF\u0648",
    value: fa(b.AH, 2),
    target: `\u0628\u062F\u0646 ${fa(M.ah, 1)}`,
    level: Math.abs(gap) <= 1 ? "ok" : "warn",
    note: Math.abs(gap) <= 1 ? void 0 : `\u062D\u0644\u0642\u0647\u0654 \u0627\u0644\u06AF\u0648 ${fa(Math.abs(gap))} \u0633\u0627\u0646\u062A ${gap < 0 ? "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631" : "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631"} \u0627\u0632 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u0627\u0633\u062A.`,
    action: Math.abs(gap) > 1 && fit.status === "off" ? "fitArm" : void 0
  });
  if (!s.ok) {
    push({
      id: "cap",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646",
      value: "\u062C\u0648\u0631 \u0646\u0634\u062F",
      target: fa(E.cap, 1),
      level: "bad",
      note: `\u067E\u0647\u0646\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646 (${fa(s.W)}) \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647\u0654 ${fa(b.AH)} \u0632\u06CC\u0627\u062F \u0627\u0633\u062A. \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646 \u06CC\u0627 \u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646. \u0627\u06CC\u0646 \u0622\u0633\u062A\u06CC\u0646 \u0631\u0627 \u0646\u0628\u064F\u0631.`
    });
  } else {
    const ease = s.capLenB + s.capLenF - b.AH;
    push({ id: "cap", group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646", value: fa(ease, 2), target: fa(E.cap, 2), level: near(ease, E.cap) ? "ok" : "bad" });
    const r = s.h / b.AH;
    push({
      id: "ratio",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0627\u067E \u0628\u0647 \u062D\u0644\u0642\u0647",
      value: `${fa(s.h, 1)} (${fa(r * 100, 0)}\u066A)`,
      target: "\u06F2\u06F2\u066A \u062A\u0627 \u06F3\u06F4\u066A",
      level: r >= 0.22 && r <= 0.34 ? "ok" : "warn",
      note: r < 0.22 ? `\u06A9\u0627\u067E \u06A9\u0648\u062A\u0627\u0647 \u0627\u0633\u062A \u0648 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u0686\u06CC\u0646 \u0645\u06CC\u200C\u0627\u0641\u062A\u062F. ${fit.status === "off" && M.ah > b.AH ? "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0631\u0627 \u0631\u0648\u0634\u0646 \u06A9\u0646 \u06CC\u0627 \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646." : "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646 \u06CC\u0627 \u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646."}` : r > 0.34 ? "\u06A9\u0627\u067E \u0628\u0644\u0646\u062F \u0627\u0633\u062A \u0648 \u062D\u0631\u06A9\u062A \u062F\u0633\u062A \u0631\u0627 \u0645\u062D\u062F\u0648\u062F \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." : void 0,
      action: r < 0.22 && fit.status === "off" && M.ah > b.AH ? "fitArm" : void 0
    });
  }
  const shB = Math.hypot(b.back.k1.x - b.back.N.x, b.back.k1.y - b.back.N.y) + Math.hypot(b.back.Sb.x - b.back.k2.x, b.back.Sb.y - b.back.k2.y);
  const shF = Math.hypot(b.front.K.x - b.front.H.x, b.front.K.y - b.front.H.y) + Math.hypot(b.front.S.x - b.front.K2.x, b.front.S.y - b.front.K2.y);
  push({ id: "sh", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u0633\u0631\u0634\u0627\u0646\u0647: \u067E\u0634\u062A \u0648 \u062C\u0644\u0648 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: `${fa(shB, 2)} \u0648 ${fa(shF, 2)}`, target: fa(M.sh, 2), level: near(shB, shF) ? "ok" : "bad" });
  const chest = 2 * (b.front.C.x - b.chestGap);
  push({ id: "chest", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: fa(chest, 2), target: fa(M.chest, 2), level: near(chest, M.chest) ? "ok" : "bad" });
  const ang = (ax, ay, bx, by) => Math.acos((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) * 180 / Math.PI;
  const tb = d1(b.back.arm[0], 0);
  const tf = d1(b.front.arm[0], 0);
  const true180 = ang(tb.x, tb.y, b.back.N.x - b.back.Sb.x, b.back.N.y - b.back.Sb.y) + ang(tf.x, tf.y, b.front.K2.x - b.front.S.x, b.front.K2.y - b.front.S.y);
  push({ id: "true", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u0635\u0627\u0641\u06CC \u062D\u0644\u0642\u0647 \u0631\u0648\u06CC \u062F\u0631\u0632 \u0633\u0631\u0634\u0627\u0646\u0647", value: `${fa(true180, 1)}\xB0`, target: "\u06F1\u06F8\u06F0\xB0", level: Math.abs(true180 - 180) < 2 ? "ok" : "warn" });
  const steep = d.maxSlope > 18;
  const cbOn = b.cb > 0.01;
  const left = b.princessNeeded > 0.01;
  const hasFlare = b.flare > 0;
  let slopeNote;
  if (b.flare < 0) {
    slopeNote = `\u0628\u0627\u0633\u0646 (${fa(M.hip + E.eh)}) \u0627\u0632 \u06A9\u0645\u0631 \u0627\u0644\u06AF\u0648 \u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A \u0648 \u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u0628\u0647 \u062F\u0627\u062E\u0644 \u0645\u06CC\u200C\u0631\u0648\u062F. \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u0627\u0633\u0646 \u0648 \u06A9\u0645\u0631 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646.`;
  } else if (d.S.cbSeam && left) {
    slopeNote = `\u062D\u062A\u06CC \u0628\u0627 ${cbOn ? `${fa(b.cb)} \u0633\u0627\u0646\u062A \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0648 ` : ""}\u067E\u0646\u0633\u200C\u0647\u0627\u06CC \u067E\u0631\u0634\u062F\u0647\u060C ${fa(b.princessNeeded)} \u0633\u0627\u0646\u062A \u06AF\u06CC\u0631 \u06A9\u0645\u0631 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0647\u061B \u0627\u0632 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u06CC\u0627 \u062F\u0648 \u067E\u0646\u0633 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646.`;
  } else if (steep) {
    slopeNote = `\u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646 ${fa(b.flare)} \u0633\u0627\u0646\u062A \u0628\u06CC\u0631\u0648\u0646 \u0645\u06CC\u200C\u0631\u0648\u062F. ${d.S.cbSeam ? "" : "\u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0627 \u0631\u0648\u0634\u0646 \u06A9\u0646 \u062A\u0627 \u0628\u062E\u0634\u06CC \u0627\u0632 \u0622\u0646 \u0628\u0647 \u0648\u0633\u0637 \u067E\u0634\u062A \u0628\u0631\u0648\u062F\u060C \u06CC\u0627 \u0627\u0632 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646. "}\u062F\u0631 \u067E\u0627\u0631\u0686\u0647\u0654 \u062E\u0634\u06A9 \u06CC\u06A9 \u062F\u0631\u0632 \u067E\u0647\u0644\u0648 \u0627\u06CC\u0646\u200C\u0642\u062F\u0631 \u06AF\u0634\u0627\u062F\u06CC \u0631\u0627 \u0646\u0645\u06CC\u200C\u06A9\u0634\u062F.`;
  } else if (cbOn) {
    slopeNote = `${fa(b.cb)} \u0633\u0627\u0646\u062A \u0627\u0632 \u06AF\u0634\u0627\u062F\u06CC \u067E\u0647\u0644\u0648 \u0628\u0647 \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0641\u062A${b.dartExtra > 0.01 ? ` \u0648 ${fa(b.dartExtra)} \u0633\u0627\u0646\u062A \u0647\u0645 \u0628\u0647 \u067E\u0646\u0633\u200C\u0647\u0627\u06CC \u06A9\u0645\u0631` : ""}. \u067E\u0634\u062A \u0631\u0627 \u062F\u0648 \u062A\u06A9\u0647 \u0628\u0628\u0631.`;
  }
  push({
    id: "slope",
    group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627",
    label: "\u062A\u0646\u062F\u062A\u0631\u06CC\u0646 \u0634\u06CC\u0628 \u067E\u0647\u0644\u0648",
    value: `${fa(d.maxSlope, 1)}\xB0`,
    target: "\u062A\u0627 \u06F1\u06F8\xB0",
    level: steep ? "warn" : "ok",
    note: slopeNote,
    action: steep && !cbOn && !d.S.cbSeam && hasFlare ? "enableCb" : void 0
  });
  if (seamActive(d.S.seam)) {
    const r = Math.min(minRadius([b.back.neck]), minRadius([b.front.neck]), minRadius(b.back.arm), minRadius(b.front.arm));
    push({
      id: "sa",
      group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627",
      label: "\u062A\u0646\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0645\u0646\u062D\u0646\u06CC \u0648 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A",
      value: `\u0634\u0639\u0627\u0639 ${fa(r)}`,
      target: `\u0628\u06CC\u0634 \u0627\u0632 ${fa(d.S.seam.curve)}`,
      level: scene.seamTight || r <= d.S.seam.curve ? "bad" : "ok",
      note: scene.seamTight || r <= d.S.seam.curve ? "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u06CC\u0642\u0647 \u0648 \u062D\u0644\u0642\u0647 \u0627\u0632 \u0634\u0639\u0627\u0639 \u0645\u0646\u062D\u0646\u06CC \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A \u0648 \u0644\u0628\u0647\u0654 \u0628\u0631\u0634 \u0645\u06CC\u200C\u0634\u06A9\u0646\u062F. \u0622\u0646 \u0631\u0627 \u06F1 \u0633\u0627\u0646\u062A \u06CC\u0627 \u06A9\u0645\u062A\u0631 \u06A9\u0646." : void 0
    });
  }
  return rows;
}
function checkBody(d) {
  const { M, E, b } = d;
  const out = [];
  const add2 = (c, key, msg) => c && out.push({ key, msg });
  add2(M.back > M.bust / 2, "back", "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u0627\u0632 \u0646\u0635\u0641 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.chest > M.bust / 2, "chest", "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0627\u0632 \u0646\u0635\u0641 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.bps > M.chest, "bps", "\u0641\u0627\u0635\u0644\u0647\u0654 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.sbp < M.bl * 0.5, "sbp", "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u0646\u0635\u0641 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u06A9\u0645\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.sbp + 5.5 > M.bl, "sbp", "\u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u06A9\u0645\u0631 \u0627\u0633\u062A\u061B \u067E\u0646\u0633 \u06A9\u0645\u0631 \u062C\u0644\u0648 \u06A9\u0648\u062A\u0627\u0647 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(M.wrist + E.ec > M.arm + E.ea, "wrist", "\u0645\u0686 \u0622\u0633\u062A\u06CC\u0646 \u0627\u0632 \u0628\u0627\u0632\u0648 \u067E\u0647\u0646\u200C\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.waist > M.hip + 10, "waist", "\u062F\u0648\u0631 \u06A9\u0645\u0631 \u062E\u06CC\u0644\u06CC \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u0628\u0627\u0633\u0646 \u0627\u0633\u062A.");
  add2(M.hb !== null && M.hb > M.bust, "hb", "\u062F\u0648\u0631 \u0628\u0627\u0644\u0627\u0633\u06CC\u0646\u0647 \u0627\u0632 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(b.back.C.x >= b.Qb - 2, "back", "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0647 \u067E\u0647\u0644\u0648 \u0645\u06CC\u200C\u0631\u0633\u062F \u0648 \u062C\u0627\u06CC\u06CC \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647 \u0646\u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(b.front.C.x >= b.Qb - 2, "chest", "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u0627 \u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0647 \u067E\u0647\u0644\u0648 \u0645\u06CC\u200C\u0631\u0633\u062F \u0648 \u062C\u0627\u06CC\u06CC \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647 \u0646\u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(b.D > b.bl - 4, "bl", "\u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0628\u0647 \u062E\u0637 \u06A9\u0645\u0631 \u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u0627\u0633\u062A \u0648 \u067E\u0646\u0633 \u06A9\u0645\u0631 \u062C\u0627 \u0646\u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F.");
  add2(M.dress < M.bl || M.shirt < M.bl, "dress", "\u06CC\u06A9\u06CC \u0627\u0632 \u0642\u062F\u0647\u0627 \u0627\u0632 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u06A9\u0648\u062A\u0627\u0647\u200C\u062A\u0631 \u0627\u0633\u062A.");
  return out;
}
var MUSLIN = [
  { id: "square", title: "\u0645\u0642\u06CC\u0627\u0633 \u0686\u0627\u067E", how: "\u0647\u0631 \u062F\u0648 \u0636\u0644\u0639 \u0645\u0631\u0628\u0639 \u06F1\u06F0\xD7\u06F1\u06F0 \u0631\u0627 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631. \u0627\u062E\u062A\u0644\u0627\u0641 \u0628\u06CC\u0634 \u0627\u0632 \u06F1 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u06CC\u0639\u0646\u06CC \u0686\u0627\u067E \u0631\u0648\u06CC \u06F1\u06F0\u06F0\u066A \u0646\u0628\u0648\u062F\u0647 \u0627\u0633\u062A." },
  { id: "depth", title: "\u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647: \u0633\u06CC\u0646\u0647 \xF7 \u06F5 + \u0622\u0632\u0627\u062F\u06CC", how: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u0654 \u062F\u0648\u062E\u062A\u0647 \u0631\u0627 \u0628\u0627 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u0628\u0633\u0646\u062C. \u0628\u0627\u0644\u0627 \u0622\u0648\u0631\u062F\u0646 \u062F\u0633\u062A \u062A\u0627 \u06F9\u06F0 \u062F\u0631\u062C\u0647 \u0646\u0628\u0627\u06CC\u062F \u062A\u0646\u0647 \u0631\u0627 \u0628\u0627\u0644\u0627 \u0628\u06A9\u0634\u062F." },
  { id: "dart", title: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u062C\u062F\u0648\u0644", how: "\u062C\u062F\u0648\u0644 \u0628\u0631\u0627\u06CC \u06A9\u0627\u067E B \u0627\u0633\u062A. \u0627\u06AF\u0631 \u0628\u0627\u0644\u0627\u06CC \u0633\u06CC\u0646\u0647 \u06CC\u0627 \u062C\u0644\u0648\u06CC \u062D\u0644\u0642\u0647 \u06A9\u06CC\u0633\u0647 \u0627\u0641\u062A\u0627\u062F\u060C \xAB\u0627\u0635\u0644\u0627\u062D \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647\xBB \u0631\u0627 \u06A9\u0645 \u06CC\u0627 \u0632\u06CC\u0627\u062F \u06A9\u0646." },
  { id: "bp", title: "\u062C\u0627\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0648 \u067E\u0627\u06CC\u0627\u0646 \u067E\u0646\u0633", how: "\u0646\u0648\u06A9 \u067E\u0646\u0633 \u062F\u0648\u062E\u062A\u0647 \u0628\u0627\u06CC\u062F \u06F2 \u062A\u0627 \u06F2\u066B\u06F5 \u0633\u0627\u0646\u062A \u0645\u0627\u0646\u062F\u0647 \u0628\u0647 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u062A\u0645\u0627\u0645 \u0634\u0648\u062F." },
  { id: "slope", title: "\u0627\u0641\u062A \u0633\u0631\u0634\u0627\u0646\u0647: \u062D\u0644\u0642\u0647 \xF7 \u06F5", how: "\u0686\u06CC\u0646 \u0645\u0648\u0631\u0628 \u0627\u0632 \u06AF\u0631\u062F\u0646 \u0628\u0647 \u0633\u0645\u062A \u0628\u0627\u0632\u0648 \u06CC\u0639\u0646\u06CC \u0634\u06CC\u0628 \u0634\u0627\u0646\u0647\u0654 \u0628\u062F\u0646 \u0628\u0627 \u0627\u0644\u06AF\u0648 \u0641\u0631\u0642 \u062F\u0627\u0631\u062F." },
  { id: "bustease", title: "\u0622\u0632\u0627\u062F\u06CC \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u062A\u0631\u0627\u0632 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", how: "\u067E\u0627\u0631\u0686\u0647 \u0631\u0648\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0646\u0628\u0627\u06CC\u062F \u0628\u06A9\u0634\u062F\u061B \u0639\u062F\u062F \u0622\u0646 \u062F\u0631 \u06A9\u0646\u062A\u0631\u0644 \u0646\u0647\u0627\u06CC\u06CC \u0647\u0633\u062A." },
  { id: "split", title: "\u062A\u0642\u0633\u06CC\u0645 \u06A9\u0627\u0647\u0634 \u06A9\u0645\u0631: \u06F4\u06F5\u066A \u067E\u0647\u0644\u0648 \u0648 \u06F5\u06F5\u066A \u067E\u0646\u0633", how: "\u0627\u06AF\u0631 \u067E\u0634\u062A \u06A9\u0645\u0631 \u06A9\u06CC\u0633\u0647 \u062F\u0627\u0631\u062F\u060C \xAB\u0627\u062E\u062A\u0644\u0627\u0641 \u067E\u0646\u0633 \u06A9\u0645\u0631\xBB \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." },
  { id: "hip", title: "\u0645\u0646\u062D\u0646\u06CC \u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646", how: "\u0645\u0648\u062C \u06CC\u0627 \u06A9\u0634\u06CC\u062F\u06AF\u06CC \u0631\u0648\u06CC \u0628\u0627\u0633\u0646 \u06CC\u0639\u0646\u06CC \u0628\u062E\u0634\u06CC \u0627\u0632 \u06AF\u0634\u0627\u062F\u06CC \u0628\u0627\u06CC\u062F \u0628\u0647 \u0648\u0633\u0637 \u067E\u0634\u062A \u06CC\u0627 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u0628\u0631\u0648\u062F." },
  { id: "balance", title: "\u062A\u0639\u0627\u062F\u0644 \u0642\u062F \u062C\u0644\u0648 \u0648 \u067E\u0634\u062A", how: "\u062E\u0637 \u06A9\u0645\u0631 \u0648 \u0644\u0628\u0647\u0654 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u0627\u06CC\u062F \u0627\u0641\u0642\u06CC \u0628\u0627\u06CC\u0633\u062A\u0646\u062F. \u0628\u0631\u0627\u06CC \u0633\u06CC\u0646\u0647\u0654 \u0628\u0631\u062C\u0633\u062A\u0647 \u0634\u0627\u06CC\u062F \u06F1 \u062A\u0627 \u06F1\u066B\u06F5 \u0633\u0627\u0646\u062A \u0642\u062F \u062C\u0644\u0648 \u0644\u0627\u0632\u0645 \u0628\u0627\u0634\u062F." },
  { id: "capease", title: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646 \u0648 \u062A\u0642\u0633\u06CC\u0645 \u06F6\u06F0 \u0628\u0647 \u06F4\u06F0", how: "\u062E\u0648\u0631\u062F \u0628\u0627\u06CC\u062F \u0628\u062F\u0648\u0646 \u0686\u06CC\u0646 \u062C\u0627 \u0628\u0631\u0648\u062F. \u067E\u0627\u0631\u0686\u0647\u0654 \u062E\u0634\u06A9 \u062E\u0648\u0631\u062F \u06A9\u0645\u062A\u0631\u06CC \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u062F." }
];

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/fields.ts
var fields_exports = {};
__export(fields_exports, {
  DEFAULT_E: () => DEFAULT_E,
  DEFAULT_M: () => DEFAULT_M,
  DEFAULT_S: () => DEFAULT_S,
  EASE_GROUPS: () => EASE_GROUPS,
  E_FIELDS: () => E_FIELDS,
  MEASURE_GROUPS: () => MEASURE_GROUPS,
  M_FIELDS: () => M_FIELDS,
  PRESETS: () => PRESETS,
  fieldProps: () => fieldProps
});
var MEASURE_GROUPS = [
  {
    title: "\u062F\u0648\u0631\u0647\u0627",
    fields: [
      { key: "bust", label: "\u062F\u0648\u0631 \u0633\u06CC\u0646\u0647", hint: "\u0628\u0631\u062C\u0633\u062A\u0647\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0633\u06CC\u0646\u0647", min: 60, max: 180 },
      { key: "waist", label: "\u062F\u0648\u0631 \u06A9\u0645\u0631", hint: "\u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u062A\u0646\u0647", min: 45, max: 180 },
      { key: "hip", label: "\u062F\u0648\u0631 \u0628\u0627\u0633\u0646", hint: "\u0628\u0631\u062C\u0633\u062A\u0647\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0628\u0627\u0633\u0646", min: 60, max: 200 },
      { key: "neck", label: "\u062F\u0648\u0631 \u06AF\u0631\u062F\u0646", hint: "\u067E\u0627\u06CC \u06AF\u0631\u062F\u0646", min: 28, max: 60 },
      { key: "ah", label: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647 \u0622\u0633\u062A\u06CC\u0646", hint: "\u0627\u0632 \u0633\u0631\u0634\u0627\u0646\u0647\u060C \u0632\u06CC\u0631 \u0628\u063A\u0644\u060C \u062A\u0627 \u0633\u0631\u0634\u0627\u0646\u0647", min: 28, max: 80 },
      { key: "arm", label: "\u062F\u0648\u0631 \u0628\u0627\u0632\u0648", hint: "\u067E\u0647\u0646\u200C\u062A\u0631\u06CC\u0646 \u062C\u0627\u06CC \u0628\u0627\u0632\u0648", min: 18, max: 65 },
      { key: "wrist", label: "\u062F\u0648\u0631 \u0645\u0686", hint: "\u0631\u0648\u06CC \u0627\u0633\u062A\u062E\u0648\u0627\u0646 \u0645\u0686", min: 11, max: 32 },
      { key: "hb", label: "\u062F\u0648\u0631 \u0628\u0627\u0644\u0627\u0633\u06CC\u0646\u0647", hint: "\u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644\u060C \u0628\u0627\u0644\u0627\u06CC \u0633\u06CC\u0646\u0647", min: 58, max: 170, optional: true }
    ]
  },
  {
    title: "\u067E\u0647\u0646\u0627\u0647\u0627",
    fields: [
      { key: "back", label: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A", hint: "\u062D\u0644\u0642\u0647 \u062A\u0627 \u062D\u0644\u0642\u0647\u060C \u0645\u06CC\u0627\u0646 \u06A9\u062A\u0641", min: 24, max: 60 },
      { key: "chest", label: "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648", hint: "\u062D\u0644\u0642\u0647 \u062A\u0627 \u062D\u0644\u0642\u0647 \u062F\u0631 \u062C\u0644\u0648", min: 22, max: 58 },
      { key: "bps", label: "\u0641\u0627\u0635\u0644\u0647 \u0633\u06CC\u0646\u0647", hint: "\u0646\u0648\u06A9 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", min: 12, max: 36 },
      { key: "sh", label: "\u0633\u0631\u0634\u0627\u0646\u0647", hint: "\u0627\u0632 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646 \u062A\u0627 \u0633\u0631 \u0628\u0627\u0632\u0648", min: 8, max: 20 }
    ]
  },
  {
    title: "\u0642\u062F\u0647\u0627",
    fields: [
      { key: "bl", label: "\u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647", hint: "\u067E\u0634\u062A \u06AF\u0631\u062F\u0646 \u062A\u0627 \u06A9\u0645\u0631", min: 30, max: 60 },
      { key: "sbp", label: "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", hint: "\u0627\u0632 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", min: 18, max: 48 },
      { key: "wh", label: "\u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646", hint: "\u0631\u0648\u06CC \u067E\u0647\u0644\u0648", min: 12, max: 36 },
      { key: "dress", label: "\u0642\u062F \u0644\u0628\u0627\u0633", hint: "\u0627\u0632 \u067E\u0634\u062A \u06AF\u0631\u062F\u0646", min: 40, max: 160 },
      { key: "shirt", label: "\u0642\u062F \u0634\u0648\u0645\u06CC\u0632", hint: "\u0627\u0632 \u067E\u0634\u062A \u06AF\u0631\u062F\u0646", min: 40, max: 160 },
      { key: "sl", label: "\u0642\u062F \u0622\u0633\u062A\u06CC\u0646", hint: "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0645\u0686", min: 20, max: 80 }
    ]
  }
];
var EASE_GROUPS = [
  {
    title: "\u0622\u0632\u0627\u062F\u06CC \u062F\u0648\u0631\u0647\u0627",
    fields: [
      { key: "eb", label: "\u0622\u0632\u0627\u062F\u06CC \u0633\u06CC\u0646\u0647", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 40 },
      { key: "ew", label: "\u0622\u0632\u0627\u062F\u06CC \u06A9\u0645\u0631", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u06A9\u0645\u0631 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 60 },
      { key: "eh", label: "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0633\u0646", hint: "\u0628\u0647 \u06A9\u0644 \u062F\u0648\u0631 \u0628\u0627\u0633\u0646 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 50 },
      { key: "ea", label: "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648", hint: "\u0628\u0647 \u062F\u0648\u0631 \u0628\u0627\u0632\u0648 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 25 },
      { key: "ec", label: "\u0622\u0632\u0627\u062F\u06CC \u0645\u0686", hint: "\u0628\u0647 \u062F\u0648\u0631 \u0645\u0686 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: 0, max: 25 }
    ]
  },
  {
    title: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
    fields: [
      { key: "ed", label: "\u06AF\u0648\u062F\u06CC \u0627\u0636\u0627\u0641\u0647\u0654 \u062D\u0644\u0642\u0647", hint: "\u0628\u0647 \xAB\u0633\u06CC\u0646\u0647 \xF7 \u06F5\xBB \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: -3, max: 14 },
      { key: "cap", label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646", hint: "\u0628\u0644\u0646\u062F\u062A\u0631 \u0628\u0648\u062F\u0646 \u06A9\u0627\u067E \u0627\u0632 \u062D\u0644\u0642\u0647", min: 0, max: 6 }
    ]
  },
  {
    title: "\u067E\u0646\u0633 \u0648 \u06CC\u0642\u0647",
    fields: [
      { key: "dw", label: "\u0627\u062E\u062A\u0644\u0627\u0641 \u067E\u0646\u0633 \u06A9\u0645\u0631", hint: "\u067E\u0646\u0633 \u067E\u0634\u062A \u0645\u0646\u0647\u0627\u06CC \u067E\u0646\u0633 \u062C\u0644\u0648", min: -4, max: 6 },
      { key: "sd", label: "\u067E\u0646\u0633 \u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u067E\u0634\u062A", hint: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u0631\u0648\u06CC \u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u067E\u0634\u062A", min: 0, max: 3 },
      { key: "bd", label: "\u0627\u0635\u0644\u0627\u062D \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647", hint: "\u06A9\u0645 \u06CC\u0627 \u0632\u06CC\u0627\u062F \u06A9\u0631\u062F\u0646 \u062F\u0647\u0627\u0646\u0647\u0654 \u062C\u062F\u0648\u0644", min: -4, max: 8 },
      { key: "nd", label: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u067E\u0634\u062A", hint: "\u0627\u0632 \u062E\u0637 \u067E\u0627\u06CC \u06AF\u0631\u062F\u0646", min: 0.5, max: 6 },
      { key: "fd", label: "\u06AF\u0648\u062F\u06CC \u0627\u0636\u0627\u0641\u0647\u0654 \u06CC\u0642\u0647\u0654 \u062C\u0644\u0648", hint: "\u0628\u0647 \xAB\u06AF\u0631\u062F\u0646 \xF7 \u06F5 \u2212 \u06F0\u066B\u06F5\xBB \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F", min: -2, max: 12 }
    ]
  }
];
var M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);
var E_FIELDS = EASE_GROUPS.flatMap((g) => g.fields);
var DEFAULT_M = {
  neck: 41,
  back: 39,
  chest: 36,
  bps: 23,
  ah: 49,
  sbp: 32,
  bust: 105,
  waist: 85,
  hip: 123,
  sh: 14,
  arm: 37,
  wrist: 19,
  wh: 27,
  bl: 44,
  shirt: 73,
  sl: 60,
  dress: 70,
  hb: null
};
var DEFAULT_E = {
  eb: 10,
  ew: 6,
  eh: 8,
  ed: 2.5,
  ea: 5,
  dw: 1,
  ec: 5,
  cap: 2,
  nd: 2,
  fd: 0,
  sd: 1.5,
  bd: 0
};
var DEFAULT_S = {
  fitArm: false,
  cbSeam: false,
  cbMax: 2,
  seam: { on: false, main: 1.5, curve: 1, hem: 3 },
  cut: "shirt"
};
var PRESETS = [
  { id: "block", label: "\u0645\u0627\u062F\u0631", note: "\u067E\u0627\u06CC\u0647\u0654 \u0647\u0645\u0647\u0654 \u0645\u062F\u0644\u200C\u0647\u0627", e: { ...DEFAULT_E } },
  { id: "fitted", label: "\u062C\u0630\u0628", note: "\u0645\u062C\u0644\u0633\u06CC \u0648 \u067E\u06CC\u0631\u0627\u0647\u0646 \u062A\u0646\u200C\u062E\u0648\u0631", e: { eb: 6, ew: 4, eh: 6, ed: 2, ea: 4, ec: 4, cap: 2.5 } },
  { id: "shirt", label: "\u0634\u0648\u0645\u06CC\u0632", note: "\u0631\u0627\u062D\u062A \u0648 \u0631\u0648\u0632\u0645\u0631\u0647", e: { eb: 12, ew: 12, eh: 8, ed: 2.5, ea: 6, ec: 6, cap: 1.5 } },
  { id: "coat", label: "\u0645\u0627\u0646\u062A\u0648", note: "\u0631\u0648\u06CC \u0644\u0628\u0627\u0633 \u062F\u06CC\u06AF\u0631", e: { eb: 16, ew: 16, eh: 12, ed: 3, ea: 8, ec: 8, cap: 2.5 } }
];
var fieldProps = ({ label, hint, min, max, optional }) => ({ label, hint, min, max, optional });

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/steps.ts
var steps_exports = {};
__export(steps_exports, {
  buildSteps: () => buildSteps
});
function buildSteps(d) {
  const { M, E, b, s, fit } = d;
  const cb = b.cb > 0.01;
  const adjusted = cb || b.dartExtra > 5e-3;
  const sideF = adjusted ? `${fa(b.Qb, 2)} \u2212 ${fa(b.Wp.x, 2)}` : `\u06F0\u066B\u06F4\u06F5 \xD7 (${fa(b.Qb, 2)} \u2212 ${fa(b.Qw, 2)})`;
  const refV = faRaw(M.hb === null ? M.bust : M.hb + 5);
  const ed = fa(fit.ed, 2);
  const st = [
    {
      id: "b1",
      piece: "back",
      title: "\u06A9\u0627\u062F\u0631 \u067E\u0634\u062A",
      body: cb ? "\u062E\u0637 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0627 \u0639\u0645\u0648\u062F \u0628\u06A9\u0634. \u0627\u0632 \u0628\u0627\u0644\u0627\u06CC \u0622\u0646 \u062E\u0637 \u062D\u0644\u0642\u0647\u060C \u062E\u0637 \u06A9\u0645\u0631 \u0648 \u062E\u0637 \u0628\u0627\u0633\u0646 \u0631\u0627 \u062C\u062F\u0627 \u06A9\u0646 \u0648 \u0647\u0631 \u06A9\u062F\u0627\u0645 \u0631\u0627 \u06AF\u0648\u0646\u06CC\u0627 \u0628\u06CC\u0631\u0648\u0646 \u0628\u0628\u0631. \u0627\u06CC\u0646 \u062E\u0637 \u0641\u0639\u0644\u0627\u064B \u0631\u0627\u0647\u0646\u0645\u0627 \u0627\u0633\u062A\u061B \u0634\u06A9\u0644 \u0646\u0647\u0627\u06CC\u06CC \u0648\u0633\u0637 \u067E\u0634\u062A \u062F\u0631 \u0645\u0631\u062D\u0644\u0647\u0654 \u067E\u0647\u0644\u0648 \u0645\u06CC\u200C\u0622\u06CC\u062F." : "\u062E\u0637 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0627 \u0639\u0645\u0648\u062F \u0628\u06A9\u0634. \u0627\u0632 \u0628\u0627\u0644\u0627\u06CC \u0622\u0646 \u062E\u0637 \u062D\u0644\u0642\u0647\u060C \u062E\u0637 \u06A9\u0645\u0631 \u0648 \u062E\u0637 \u0628\u0627\u0633\u0646 \u0631\u0627 \u062C\u062F\u0627 \u06A9\u0646 \u0648 \u0647\u0631 \u06A9\u062F\u0627\u0645 \u0631\u0627 \u06AF\u0648\u0646\u06CC\u0627 \u0628\u06CC\u0631\u0648\u0646 \u0628\u0628\u0631.",
      rows: [
        { k: "\u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647", f: `${refV} \xF7 \u06F5 + ${ed}`, v: fa(b.D, 2) },
        { k: "\u0631\u0628\u0639 \u0633\u06CC\u0646\u0647", f: `(${faRaw(M.bust)} + ${faRaw(E.eb)}) \xF7 \u06F4`, v: fa(b.Qb, 2) },
        { k: "\u0631\u0628\u0639 \u0628\u0627\u0633\u0646", f: `(${faRaw(M.hip)} + ${faRaw(E.eh)}) \xF7 \u06F4`, v: fa(b.Qh, 2) },
        { k: "\u062A\u0631\u0627\u0632 \u0628\u0627\u0633\u0646", f: `${faRaw(M.bl)} + ${faRaw(M.wh)}`, v: fa(b.hipY, 1) }
      ]
    },
    {
      id: "b2",
      piece: "back",
      title: "\u06CC\u0642\u0647\u0654 \u067E\u0634\u062A",
      body: "\u0639\u0631\u0636 \u06CC\u0642\u0647 \u0631\u0627 \u0627\u0632 \u062E\u0637 \u0648\u0633\u0637 \u0628\u06CC\u0631\u0648\u0646 \u0628\u0631\u0648 (\u0646\u0642\u0637\u0647\u0654 \u06F2) \u0648 \u06AF\u0648\u062F\u06CC \u0631\u0627 \u0631\u0648\u06CC \u062E\u0637 \u0648\u0633\u0637 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u06CC\u0627 (\u0646\u0642\u0637\u0647\u0654 \u06F1). \u0647\u0644\u0627\u0644 \u06CC\u0642\u0647 \u062F\u0631 \u0646\u0642\u0637\u0647\u0654 \u06F2 \u0628\u0647 \u0633\u0631\u0634\u0627\u0646\u0647 \u0639\u0645\u0648\u062F \u0645\u06CC\u200C\u0631\u0633\u062F \u062A\u0627 \u062F\u0631\u0632 \u06CC\u0642\u0647 \u0646\u0634\u06A9\u0646\u062F.",
      rows: [
        { k: "\u0639\u0631\u0636 \u06CC\u0642\u0647", f: `${faRaw(M.neck)} \xF7 \u06F5 \u2212 \u06F0\u066B\u06F2`, v: fa(b.nw, 2) },
        { k: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u067E\u0634\u062A", f: "\u0645\u0642\u062F\u0627\u0631 \u0645\u0633\u062A\u0642\u06CC\u0645", v: fa(b.nd, 2) },
        { k: "\u0637\u0648\u0644 \u0647\u0644\u0627\u0644", f: "\u0637\u0648\u0644 \u0645\u0646\u062D\u0646\u06CC", v: fa(b.back.neckLen, 2) }
      ]
    },
    {
      id: "b3",
      piece: "back",
      title: "\u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u067E\u0634\u062A \u0648 \u067E\u0646\u0633 \u0622\u0646",
      body: "\u0627\u0632 \u0646\u0642\u0637\u0647\u0654 \u06F2 \u062E\u0637 \u0633\u0631\u0634\u0627\u0646\u0647 \u0631\u0627 \u0628\u0627 \u0627\u0641\u062A \u062D\u0633\u0627\u0628\u200C\u0634\u062F\u0647 \u0628\u06A9\u0634. \u0637\u0648\u0644 \u0622\u0646 \u0628\u0647 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u0628\u0644\u0646\u062F\u062A\u0631 \u0627\u0633\u062A\u061B \u067E\u0646\u0633 \u0648\u0633\u0637 \u0633\u0631\u0634\u0627\u0646\u0647 \u0645\u06CC\u200C\u0646\u0634\u06CC\u0646\u062F \u0648 \u06F7 \u0633\u0627\u0646\u062A \u067E\u0627\u06CC\u06CC\u0646 \u0645\u06CC\u200C\u0631\u0648\u062F.",
      rows: [
        { k: "\u0627\u0641\u062A \u0633\u0631\u0634\u0627\u0646\u0647", f: `${fa(b.D, 2)} \xF7 \u06F5 \u2212 \u06F0\u066B\u06F7`, v: fa(b.dyb, 2) },
        { k: "\u0637\u0648\u0644 \u0631\u0648\u06CC \u0627\u0644\u06AF\u0648", f: `${faRaw(M.sh)} + ${faRaw(E.sd)}`, v: fa(M.sh + E.sd, 2) },
        { k: "\u0632\u0627\u0648\u06CC\u0647", f: "\u0622\u0631\u06A9\u200C\u0633\u06CC\u0646\u0648\u0633 \u0627\u0641\u062A \xF7 \u0637\u0648\u0644", v: `${fa(Math.asin(b.dyb / (M.sh + E.sd)) * 180 / Math.PI, 1)}\xB0` }
      ]
    },
    {
      id: "b4",
      piece: "back",
      title: "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A",
      body: "\u062F\u0631 \u0646\u06CC\u0645\u0647\u0654 \u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647\u060C \u0646\u0635\u0641 \u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u0631\u0627 \u0628\u0647\u200C\u0627\u0636\u0627\u0641\u0647\u0654 \u0646\u06CC\u0645 \u0633\u0627\u0646\u062A \u0628\u06CC\u0631\u0648\u0646 \u0628\u0631\u0648. \u0645\u0646\u062D\u0646\u06CC \u062D\u0644\u0642\u0647 \u062F\u0631 \u0646\u0642\u0637\u0647\u0654 \u06F6 \u0628\u0647 \u0627\u06CC\u0646 \u062E\u0637 \u0645\u0645\u0627\u0633 \u0645\u06CC\u200C\u0634\u0648\u062F.",
      rows: [{ k: "\u0646\u0642\u0637\u0647\u0654 \u06F6", f: `${faRaw(M.back)} \xF7 \u06F2 + \u06F0\u066B\u06F5`, v: fa(b.back.C.x, 2) }]
    },
    {
      id: "b5",
      piece: "back",
      title: "\u062D\u0644\u0642\u0647\u0654 \u067E\u0634\u062A",
      body: "\u0645\u0646\u062D\u0646\u06CC \u0627\u0632 \u0633\u0631 \u0634\u0627\u0646\u0647 (\u0646\u0642\u0637\u0647\u0654 \u06F5) \u0639\u0645\u0648\u062F \u0634\u0631\u0648\u0639 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0627\u0632 \u0646\u0642\u0637\u0647\u0654 \u06F6 \u0645\u06CC\u200C\u06AF\u0630\u0631\u062F \u0648 \u062F\u0631 \u0632\u06CC\u0631 \u0628\u063A\u0644 (\u0646\u0642\u0637\u0647\u0654 \u06F7) \u0627\u0641\u0642\u06CC \u0645\u06CC\u200C\u0646\u0634\u06CC\u0646\u062F. \u062F\u0648 \u0686\u0631\u062A \u067E\u0634\u062A \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u062C\u062F\u0627 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.",
      rows: [
        { k: "\u0637\u0648\u0644 \u062D\u0644\u0642\u0647\u0654 \u067E\u0634\u062A", f: "\u0637\u0648\u0644 \u0645\u0646\u062D\u0646\u06CC", v: fa(b.back.armLen, 2) },
        { k: "\u0686\u0631\u062A\u200C\u0647\u0627 \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644", f: "\u0631\u0648\u06CC \u0645\u0646\u062D\u0646\u06CC", v: "\u06F8\u066B\u06F0 \u0648 \u06F9\u066B\u06F2" }
      ]
    },
    {
      id: "b6",
      piece: "back",
      title: cb ? "\u067E\u0647\u0644\u0648 \u0648 \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A" : "\u067E\u0647\u0644\u0648\u06CC \u067E\u0634\u062A",
      body: cb ? "\u06F4\u06F5\u066A \u0627\u0632 \u06A9\u0627\u0647\u0634 \u06A9\u0645\u0631 \u0627\u0632 \u067E\u0647\u0644\u0648 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0628\u0627\u0642\u06CC \u0628\u0647 \u067E\u0646\u0633 \u0645\u06CC\u200C\u0631\u0648\u062F. \u0686\u0648\u0646 \u0628\u0627\u0633\u0646 \u062E\u06CC\u0644\u06CC \u06AF\u0634\u0627\u062F \u0627\u0633\u062A\u060C \u0628\u062E\u0634\u06CC \u0627\u0632 \u06AF\u0634\u0627\u062F\u06CC \u0628\u0647 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0641\u062A\u0647: \u0648\u0633\u0637 \u067E\u0634\u062A \u062F\u0631 \u06A9\u0645\u0631 \u062A\u0648 \u0645\u06CC\u200C\u0631\u0648\u062F \u0648 \u062A\u0627 \u0628\u0627\u0633\u0646 \u0628\u0631\u0645\u06CC\u200C\u06AF\u0631\u062F\u062F. \u067E\u0634\u062A \u0631\u0627 \u062F\u0648 \u062A\u06A9\u0647 \u0648 \u0642\u0631\u06CC\u0646\u0647 \u0628\u0628\u0631." : "\u06F4\u06F5\u066A \u0627\u0632 \u06A9\u0627\u0647\u0634 \u06A9\u0645\u0631 \u0627\u0632 \u067E\u0647\u0644\u0648 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0628\u0627\u0642\u06CC \u0628\u0647 \u067E\u0646\u0633 \u0645\u06CC\u200C\u0631\u0648\u062F. \u0627\u0632 \u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646 \u0645\u0646\u062D\u0646\u06CC \u0646\u0631\u0645 \u0627\u0633\u062A \u0648 \u062F\u0631 \u0647\u0631 \u062F\u0648 \u0633\u0631 \u0639\u0645\u0648\u062F \u0645\u06CC\u200C\u0645\u0627\u0646\u062F.",
      rows: [
        { k: "\u062A\u0648 \u0631\u0641\u062A\u0646 \u067E\u0647\u0644\u0648 \u062F\u0631 \u06A9\u0645\u0631", f: sideF, v: fa(b.side, 2) },
        ...cb ? [{ k: "\u062A\u0648 \u0631\u0641\u062A\u0646 \u0648\u0633\u0637 \u067E\u0634\u062A \u062F\u0631 \u06A9\u0645\u0631", f: `\u0628\u0631\u0627\u06CC \u0634\u06CC\u0628 \u067E\u0647\u0644\u0648 \u062A\u0627 ${fa(TARGET_SLOPE, 1)}\xB0 (\u0633\u0642\u0641 ${fa(d.S.cbMax, 1)})`, v: fa(b.cb, 2) }] : [],
        { k: "\u0628\u06CC\u0631\u0648\u0646 \u0631\u0641\u062A\u0646 \u062A\u0627 \u0628\u0627\u0633\u0646", f: `${fa(b.Qh, 2)} \u2212 ${fa(b.Wp.x, 2)}`, v: fa(b.flare, 2) },
        { k: "\u062A\u0646\u062F\u062A\u0631\u06CC\u0646 \u0634\u06CC\u0628", f: "\u0628\u06CC\u0634\u062A\u0631\u06CC\u0646 \u0632\u0627\u0648\u06CC\u0647 \u0627\u0632 \u062E\u0637 \u0639\u0645\u0648\u062F", v: `${fa(d.maxSlope, 1)}\xB0` },
        ...b.princessNeeded > 0.01 ? [{ k: "\u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647 \u0628\u0631\u0627\u06CC \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC", f: "\u062C\u0645\u0639 \u06AF\u06CC\u0631 \u06A9\u0645\u0631 \u06A9\u0647 \u062C\u0627 \u0646\u0634\u062F", v: fa(b.princessNeeded, 2) }] : []
      ]
    },
    {
      id: "b7",
      piece: "back",
      title: "\u067E\u0646\u0633 \u06A9\u0645\u0631 \u067E\u0634\u062A",
      body: "\u067E\u0646\u0633 \u0631\u0648\u06CC \u0648\u0633\u0637 \u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u0627\u0633\u062A. \u0646\u0648\u06A9 \u0628\u0627\u0644\u0627 \u06F2 \u0633\u0627\u0646\u062A \u0632\u06CC\u0631 \u062E\u0637 \u062D\u0644\u0642\u0647 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F.",
      rows: [
        { k: "\u062F\u0647\u0627\u0646\u0647 \u062F\u0631 \u06A9\u0645\u0631", f: `\u0633\u0647\u0645 \u067E\u0646\u0633 + ${faRaw(E.dw)} \xF7 \u06F2${b.dartExtra > 5e-3 ? " + \u06A9\u0645\u06A9 \u0628\u0647 \u0634\u06CC\u0628 \u067E\u0647\u0644\u0648" : ""}`, v: fa(b.wdB, 2) },
        { k: "\u0628\u0627\u0644\u0627\u06CC \u06A9\u0645\u0631", f: "\u062A\u0627 \u06F2 \u0633\u0627\u0646\u062A \u0632\u06CC\u0631 \u062E\u0637 \u062D\u0644\u0642\u0647", v: fa(b.bl - b.back.dart.top, 2) },
        { k: "\u067E\u0627\u06CC\u06CC\u0646 \u06A9\u0645\u0631", f: "\u0628\u0647 \u0633\u0645\u062A \u0628\u0627\u0633\u0646", v: fa(b.back.dart.bot - b.bl, 2) }
      ]
    },
    {
      id: "b8",
      piece: "back",
      title: "\u0642\u062F \u0648 \u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647\u0654 \u067E\u0634\u062A",
      body: "\u0642\u062F \u0644\u0628\u0627\u0633 \u0648 \u0642\u062F \u0634\u0648\u0645\u06CC\u0632 \u0631\u0627 \u0627\u0632 \u0628\u0627\u0644\u0627\u06CC \u062E\u0637 \u0648\u0633\u0637 \u062C\u062F\u0627 \u06A9\u0646. \u0644\u0628\u0647\u0654 \u0628\u0631\u0634 \u0631\u0648\u06CC \u0642\u062F\u06CC \u0627\u0633\u062A \u06A9\u0647 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC.",
      rows: [
        { k: "\u0642\u062F \u0644\u0628\u0627\u0633", f: "\u0627\u0632 \u0628\u0627\u0644\u0627\u06CC \u062E\u0637 \u0648\u0633\u0637", v: fa(M.dress, 1) },
        { k: "\u0642\u062F \u0634\u0648\u0645\u06CC\u0632", f: "\u0627\u0632 \u0628\u0627\u0644\u0627\u06CC \u062E\u0637 \u0648\u0633\u0637", v: fa(M.shirt, 1) },
        { k: "\u0644\u0628\u0647\u0654 \u0628\u0631\u0634", f: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0641\u0639\u0644\u06CC", v: fa(d.cutY, 1) }
      ]
    },
    {
      id: "f1",
      piece: "front",
      title: "\u06A9\u0627\u062F\u0631 \u062C\u0644\u0648 \u0648 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647",
      body: "\u06A9\u0627\u062F\u0631 \u062C\u0644\u0648 \u0645\u062B\u0644 \u067E\u0634\u062A \u0627\u0633\u062A \u0648 \u062E\u0637 \u0648\u0633\u0637 \u062C\u0644\u0648 \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0645\u06CC\u200C\u0627\u0641\u062A\u062F. \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 (\u0646\u0642\u0637\u0647\u0654 \u06F1\u06F0) \u0627\u0632 \u0641\u0627\u0635\u0644\u0647\u0654 \u0633\u06CC\u0646\u0647 \u0648 \u0642\u062F \u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0633\u06CC\u0646\u0647 \u067E\u06CC\u062F\u0627 \u0645\u06CC\u200C\u0634\u0648\u062F.",
      rows: [
        { k: "\u0627\u0632 \u062E\u0637 \u0648\u0633\u0637", f: `${faRaw(M.bps)} \xF7 \u06F2`, v: fa(b.front.BP.x, 2) },
        { k: "\u062A\u0631\u0627\u0632 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", f: `\u221A(${faRaw(M.sbp)}\xB2 \u2212 ${fa(b.front.BP.x - b.nw, 1)}\xB2)`, v: fa(b.front.BP.y, 2) }
      ]
    },
    {
      id: "f2",
      piece: "front",
      title: "\u06CC\u0642\u0647\u0654 \u062C\u0644\u0648",
      body: "\u0639\u0631\u0636 \u06CC\u0642\u0647 \u0645\u062B\u0644 \u067E\u0634\u062A \u0627\u0633\u062A \u0648 \u06AF\u0648\u062F\u06CC \u0627\u0632 \u062E\u0637 \u0648\u0633\u0637 \u067E\u0627\u06CC\u06CC\u0646 \u0645\u06CC\u200C\u0622\u06CC\u062F. \u0647\u0644\u0627\u0644 \u062F\u0631 \u0648\u0633\u0637 \u062C\u0644\u0648 \u0627\u0641\u0642\u06CC \u0648 \u062F\u0631 \u0633\u0631\u0634\u0627\u0646\u0647 \u0639\u0645\u0648\u062F \u0627\u0633\u062A.",
      rows: [
        { k: "\u0639\u0631\u0636 \u06CC\u0642\u0647", f: `${faRaw(M.neck)} \xF7 \u06F5 \u2212 \u06F0\u066B\u06F2`, v: fa(b.nw, 2) },
        { k: "\u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647\u0654 \u062C\u0644\u0648", f: `${faRaw(M.neck)} \xF7 \u06F5 \u2212 \u06F0\u066B\u06F5 ${E.fd ? `+ ${faRaw(E.fd)}` : ""}`, v: fa(b.fnd, 2) },
        { k: "\u0637\u0648\u0644 \u0647\u0644\u0627\u0644", f: "\u0637\u0648\u0644 \u0645\u0646\u062D\u0646\u06CC", v: fa(b.front.neckLen, 2) }
      ]
    },
    {
      id: "f3",
      piece: "front",
      title: "\u0633\u0631\u0634\u0627\u0646\u0647\u0654 \u062C\u0644\u0648 \u0648 \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647",
      body: "\u0633\u0631\u0634\u0627\u0646\u0647 \u0631\u0627 \u0627\u0648\u0644 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647 \u0628\u06A9\u0634 (\u062E\u0637\u200C\u0686\u06CC\u0646). \u067E\u0646\u0633 \u06F5 \u0633\u0627\u0646\u062A \u0645\u0627\u0646\u062F\u0647 \u0628\u0647 \u06CC\u0642\u0647 \u0628\u0627\u0632 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0628\u0642\u06CC\u0647\u0654 \u0633\u0631\u0634\u0627\u0646\u0647 \u062D\u0648\u0644 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0645\u06CC\u200C\u0686\u0631\u062E\u062F\u061B \u0628\u0631\u0627\u06CC \u0647\u0645\u06CC\u0646 \u062F\u0648 \u0633\u0627\u0642 \u067E\u0646\u0633 \u062F\u0642\u06CC\u0642\u0627\u064B \u0647\u0645\u200C\u0627\u0646\u062F\u0627\u0632\u0647\u200C\u0627\u0646\u062F.",
      rows: [
        { k: "\u0627\u0641\u062A \u0633\u0631\u0634\u0627\u0646\u0647", f: `${fa(b.D, 2)} \xF7 \u06F5 + \u06F0\u066B\u06F3`, v: fa(b.dyf, 2) },
        { k: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633", f: `\u062C\u062F\u0648\u0644 \u0645\u062A\u0631\u06CC\u06A9 ${E.bd ? faSigned(E.bd) : ""}`, v: fa(b.bw, 2) },
        { k: "\u0632\u0627\u0648\u06CC\u0647\u0654 \u0686\u0631\u062E\u0634", f: "\u06F2 \xD7 \u0622\u0631\u06A9\u200C\u0633\u06CC\u0646\u0648\u0633 (\u062F\u0647\u0627\u0646\u0647 \xF7 \u06F2 \u0633\u0627\u0642)", v: `${fa(b.theta * 180 / Math.PI, 2)}\xB0` }
      ]
    },
    {
      id: "f4",
      piece: "front",
      title: "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648",
      body: "\u06A9\u0627\u0631\u0648\u0631 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u067E\u0633 \u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u062F\u0631 \u0647\u0645\u0627\u0646 \u062A\u0631\u0627\u0632 \u0628\u0647 \u0646\u0635\u0641 \u06A9\u0627\u0631\u0648\u0631 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.",
      rows: [
        { k: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u062F\u0631 \u0627\u06CC\u0646 \u062A\u0631\u0627\u0632", f: "\u0641\u0627\u0635\u0644\u0647\u0654 \u062F\u0648 \u0633\u0627\u0642", v: fa(b.chestGap, 2) },
        { k: "\u0646\u0642\u0637\u0647\u0654 \u06F1\u06F6", f: `${faRaw(M.chest)} \xF7 \u06F2 + ${fa(b.chestGap, 2)}`, v: fa(b.front.C.x, 2) }
      ]
    },
    {
      id: "f5",
      piece: "front",
      title: "\u062D\u0644\u0642\u0647\u0654 \u062C\u0644\u0648",
      body: "\u0645\u0646\u062D\u0646\u06CC \u0627\u0632 \u0633\u0631 \u0634\u0627\u0646\u0647 \u0639\u0645\u0648\u062F \u0634\u0631\u0648\u0639 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0627\u0632 \u0646\u0642\u0637\u0647\u0654 \u06F1\u06F6 \u0645\u06CC\u200C\u06AF\u0630\u0631\u062F \u0648 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u0627\u0641\u0642\u06CC \u0645\u06CC\u200C\u0646\u0634\u06CC\u0646\u062F. \u062C\u0644\u0648 \u06CC\u06A9 \u0686\u0631\u062A \u062F\u0627\u0631\u062F \u062A\u0627 \u0628\u0627 \u067E\u0634\u062A \u0627\u0634\u062A\u0628\u0627\u0647 \u0646\u0634\u0648\u062F.",
      rows: [
        { k: "\u0637\u0648\u0644 \u062D\u0644\u0642\u0647\u0654 \u062C\u0644\u0648", f: "\u0637\u0648\u0644 \u0645\u0646\u062D\u0646\u06CC", v: fa(b.front.armLen, 2) },
        { k: "\u06A9\u0644 \u062D\u0644\u0642\u0647", f: `${fa(b.back.armLen, 2)} + ${fa(b.front.armLen, 2)}`, v: fa(b.AH, 2) },
        { k: "\u0686\u0631\u062A \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644", f: "\u0631\u0648\u06CC \u0645\u0646\u062D\u0646\u06CC", v: "\u06F8\u066B\u06F0" }
      ]
    },
    {
      id: "f6",
      piece: "front",
      title: "\u067E\u0647\u0644\u0648\u06CC \u062C\u0644\u0648",
      body: "\u067E\u0647\u0644\u0648\u06CC \u062C\u0644\u0648 \u0647\u0645\u0627\u0646 \u0645\u0646\u062D\u0646\u06CC \u067E\u0634\u062A \u0627\u0633\u062A\u060C \u067E\u0633 \u062F\u0648 \u062F\u0631\u0632 \u067E\u0647\u0644\u0648 \u0647\u0645\u200C\u0637\u0648\u0644\u200C\u0627\u0646\u062F.",
      rows: [{ k: "\u062A\u0648 \u0631\u0641\u062A\u0646 \u062F\u0631 \u06A9\u0645\u0631", f: sideF, v: fa(b.side, 2) }]
    },
    {
      id: "f7",
      piece: "front",
      title: "\u067E\u0646\u0633 \u06A9\u0645\u0631 \u062C\u0644\u0648",
      body: "\u067E\u0646\u0633 \u062F\u0642\u06CC\u0642\u0627\u064B \u0632\u06CC\u0631 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0627\u0633\u062A \u0648 \u0646\u0648\u06A9 \u0622\u0646 \u06F2\u066B\u06F5 \u0633\u0627\u0646\u062A \u067E\u0627\u06CC\u06CC\u0646\u200C\u062A\u0631 \u0645\u06CC\u200C\u0627\u06CC\u0633\u062A\u062F.",
      rows: [
        { k: "\u062F\u0647\u0627\u0646\u0647 \u062F\u0631 \u06A9\u0645\u0631", f: `\u0633\u0647\u0645 \u067E\u0646\u0633 \u2212 ${faRaw(E.dw)} \xF7 \u06F2${b.dartExtra > 5e-3 ? " + \u06A9\u0645\u06A9 \u0628\u0647 \u0634\u06CC\u0628 \u067E\u0647\u0644\u0648" : ""}`, v: fa(b.wdF, 2) },
        { k: "\u0628\u0627\u0644\u0627\u06CC \u06A9\u0645\u0631", f: "\u062A\u0627 \u06F2\u066B\u06F5 \u0633\u0627\u0646\u062A \u0632\u06CC\u0631 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", v: fa(b.bl - b.front.dart.top, 2) },
        { k: "\u067E\u0627\u06CC\u06CC\u0646 \u06A9\u0645\u0631", f: "\u0628\u0647 \u0633\u0645\u062A \u0628\u0627\u0633\u0646", v: fa(b.front.dart.bot - b.bl, 2) }
      ]
    },
    {
      id: "f8",
      piece: "front",
      title: "\u0642\u062F \u0648 \u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647\u0654 \u062C\u0644\u0648",
      body: "\u0642\u062F\u0647\u0627 \u0631\u0627 \u0647\u0645\u200C\u062A\u0631\u0627\u0632 \u067E\u0634\u062A \u062C\u062F\u0627 \u06A9\u0646 \u0648 \u0631\u0627\u0647\u200C\u067E\u0627\u0631\u0686\u0647 \u0631\u0627 \u0645\u0648\u0627\u0632\u06CC \u062E\u0637 \u0648\u0633\u0637 \u0628\u06A9\u0634.",
      rows: [{ k: "\u0644\u0628\u0647\u0654 \u0628\u0631\u0634", f: "\u0627\u0646\u062A\u062E\u0627\u0628 \u0641\u0639\u0644\u06CC", v: fa(d.cutY, 1) }]
    },
    {
      id: "s1",
      piece: "sleeve",
      title: "\u06A9\u0627\u062F\u0631 \u0622\u0633\u062A\u06CC\u0646",
      body: "\u067E\u0647\u0646\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646 \u0627\u0632 \u062F\u0648\u0631 \u0628\u0627\u0632\u0648 \u0645\u06CC\u200C\u0622\u06CC\u062F. \u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0627\u067E \u0641\u0631\u0645\u0648\u0644 \u062B\u0627\u0628\u062A \u0646\u062F\u0627\u0631\u062F: \u0628\u0631\u0646\u0627\u0645\u0647 \u0622\u0646 \u0631\u0627 \u0637\u0648\u0631\u06CC \u062D\u0644 \u0645\u06CC\u200C\u06A9\u0646\u062F \u06A9\u0647 \u0637\u0648\u0644 \u06A9\u0627\u067E \u0628\u0627 \u062D\u0644\u0642\u0647 \u062C\u0648\u0631 \u0634\u0648\u062F.",
      rows: [
        { k: "\u067E\u0647\u0646\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646", f: `${faRaw(M.arm)} + ${faRaw(E.ea)}`, v: fa(s.W, 2) },
        { k: "\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0627\u067E", f: "\u062D\u0644 \u0639\u062F\u062F\u06CC", v: fa(s.h, 2) },
        { k: "\u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0646\u0648\u06A9 \u06A9\u0627\u067E", f: "\u0628\u0647 \u0633\u0645\u062A \u062C\u0644\u0648", v: fa(s.a, 2) }
      ]
    },
    {
      id: "s2",
      piece: "sleeve",
      title: "\u06A9\u0627\u067E \u067E\u0634\u062A",
      body: "\u06A9\u0627\u067E \u067E\u0634\u062A \u0628\u0631\u0627\u0628\u0631 \u062D\u0644\u0642\u0647\u0654 \u067E\u0634\u062A \u0628\u0647\u200C\u0627\u0636\u0627\u0641\u0647\u0654 \u06F6\u06F0\u066A \u062E\u0648\u0631\u062F \u0627\u0633\u062A.",
      rows: [{ k: "\u06A9\u0627\u067E \u067E\u0634\u062A", f: `${fa(b.back.armLen, 2)} + \u06F0\u066B\u06F6 \xD7 ${faRaw(E.cap)}`, v: fa(s.capLenB, 2) }]
    },
    {
      id: "s3",
      piece: "sleeve",
      title: "\u06A9\u0627\u067E \u062C\u0644\u0648",
      body: "\u06A9\u0627\u067E \u062C\u0644\u0648 \u0628\u0631\u0627\u0628\u0631 \u062D\u0644\u0642\u0647\u0654 \u062C\u0644\u0648 \u0628\u0647\u200C\u0627\u0636\u0627\u0641\u0647\u0654 \u06F4\u06F0\u066A \u062E\u0648\u0631\u062F \u0627\u0633\u062A \u0648 \u067E\u0627\u06CC\u06CC\u0646\u0634 \u06AF\u0648\u062F\u062A\u0631 \u0627\u0632 \u067E\u0634\u062A \u0627\u0633\u062A.",
      rows: [{ k: "\u06A9\u0627\u067E \u062C\u0644\u0648", f: `${fa(b.front.armLen, 2)} + \u06F0\u066B\u06F4 \xD7 ${faRaw(E.cap)}`, v: fa(s.capLenF, 2) }]
    },
    {
      id: "s4",
      piece: "sleeve",
      title: "\u0686\u0631\u062A\u200C\u0647\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646",
      body: "\u0686\u0631\u062A\u200C\u0647\u0627 \u0628\u0627 \u0647\u0645\u0627\u0646 \u0641\u0627\u0635\u0644\u0647\u0654 \u062D\u0644\u0642\u0647 \u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u062C\u062F\u0627 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F. \u0632\u06CC\u0631 \u0686\u0631\u062A\u200C\u0647\u0627 \u0635\u0627\u0641 \u062F\u0648\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0647\u0645\u0647\u0654 \u062E\u0648\u0631\u062F \u0628\u0627\u0644\u0627\u06CC \u0686\u0631\u062A\u200C\u0647\u0627 \u067E\u062E\u0634 \u0645\u06CC\u200C\u0634\u0648\u062F.",
      rows: [
        { k: "\u067E\u0634\u062A", f: "\u062F\u0648 \u0686\u0631\u062A", v: "\u06F8\u066B\u06F0 \u0648 \u06F9\u066B\u06F2" },
        { k: "\u062C\u0644\u0648", f: "\u06CC\u06A9 \u0686\u0631\u062A", v: "\u06F8\u066B\u06F0" }
      ]
    },
    {
      id: "s5",
      piece: "sleeve",
      title: "\u062F\u0631\u0632 \u0632\u06CC\u0631 \u0622\u0633\u062A\u06CC\u0646 \u0648 \u0645\u0686",
      body: "\u0645\u0686 \u0648\u0633\u0637 \u067E\u0647\u0646\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646 \u0645\u06CC\u200C\u0646\u0634\u06CC\u0646\u062F\u060C \u067E\u0633 \u062F\u0648 \u062F\u0631\u0632 \u0632\u06CC\u0631 \u0622\u0633\u062A\u06CC\u0646 \u0647\u0645\u200C\u0637\u0648\u0644\u200C\u0627\u0646\u062F.",
      rows: [
        { k: "\u062F\u0648\u0631 \u0645\u0686 \u0627\u0644\u06AF\u0648", f: `${faRaw(M.wrist)} + ${faRaw(E.ec)}`, v: fa(s.wrist, 2) },
        { k: "\u0637\u0648\u0644 \u062F\u0631\u0632", f: "\u0627\u0632 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u062A\u0627 \u0645\u0686", v: fa(Math.hypot((s.W - s.wrist) / 2, s.len - s.h), 2) }
      ]
    }
  ];
  if (seamActive(d.S.seam)) {
    st.push({
      id: "x1",
      piece: "sleeve",
      title: "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A",
      body: "\u062E\u0637 \u067E\u0631\u0631\u0646\u06AF \u0644\u0628\u0647\u0654 \u0628\u0631\u0634 \u0627\u0633\u062A \u0648 \u062E\u0637\u200C\u0686\u06CC\u0646 \u062E\u0637 \u062F\u0648\u062E\u062A. \u0686\u0631\u062A\u200C\u0647\u0627 \u062F\u0627\u062E\u0644 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u0634\u06A9\u0627\u0641 \u0645\u06CC\u200C\u062E\u0648\u0631\u0646\u062F.",
      rows: [
        { k: "\u0633\u0631\u0634\u0627\u0646\u0647\u060C \u067E\u0647\u0644\u0648\u060C \u0632\u06CC\u0631 \u0622\u0633\u062A\u06CC\u0646", f: "", v: fa(d.S.seam.main, 1) },
        { k: "\u06CC\u0642\u0647 \u0648 \u062D\u0644\u0642\u0647", f: "", v: fa(d.S.seam.curve, 1) },
        { k: "\u0632\u0627\u067E\u0627\u0633 \u0644\u0628\u0647\u0654 \u067E\u0627\u06CC\u06CC\u0646 \u0648 \u0645\u0686", f: "", v: fa(d.S.seam.hem, 1) }
      ]
    });
  }
  return st;
}

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/pdf.ts
var pdf_exports = {};
__export(pdf_exports, {
  CUSTOM_LIMIT: () => CUSTOM_LIMIT,
  OVERLAP: () => OVERLAP,
  PAPER: () => PAPER,
  makePdf: () => makePdf,
  pageCount: () => pageCount,
  planTiles: () => planTiles,
  summaryPages: () => summaryPages,
  validSize: () => validSize
});

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/outline.ts
var outline_exports = {};
__export(outline_exports, {
  parseD: () => parseD,
  shape: () => shape,
  textWidth: () => textWidth,
  wrap: () => wrap
});

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/glyphs.ts
var GLYPHS = { "0": [568, "M517 -415L517 -299Q517 -188 488 -120Q459 -52 407 -21Q355 10 285 10Q215 10 162 -21Q109 -52 80 -120Q51 -188 51 -299L51 -415Q51 -526 80 -594Q109 -661 161 -691Q214 -721 284 -721Q354 -721 406 -691Q459 -661 488 -594Q517 -526 517 -415ZM399 -282L399 -433Q399 -540 370 -583Q340 -627 284 -627Q229 -627 199 -583Q169 -540 169 -433L169 -282Q169 -175 199 -129Q229 -84 285 -84Q341 -84 370 -129Q399 -175 399 -282Z"], "1": [568, "M375 -713L375 0L257 0L257 -574L83 -515L83 -612L361 -713Z"], "2": [568, "M530 -94L530 0L54 0L54 -81L285 -333Q342 -397 364 -437Q385 -477 385 -513Q385 -563 357 -595Q330 -627 278 -627Q219 -627 188 -590Q158 -553 158 -495L40 -495Q40 -557 68 -608Q97 -659 150 -690Q204 -721 280 -721Q387 -721 445 -668Q503 -615 503 -525Q503 -458 461 -394Q420 -330 356 -263L202 -94Z"], "3": [568, "M192 -317L192 -409L262 -409Q324 -409 354 -440Q384 -471 384 -519Q384 -569 357 -598Q330 -627 274 -627Q227 -627 195 -600Q164 -573 164 -526L45 -526Q45 -583 75 -626Q105 -670 156 -696Q208 -721 272 -721Q375 -721 438 -669Q502 -618 502 -519Q502 -476 474 -433Q446 -390 391 -365Q455 -343 484 -298Q513 -252 513 -199Q513 -132 481 -86Q450 -39 396 -15Q341 10 273 10Q212 10 159 -13Q105 -35 72 -80Q38 -125 38 -191L156 -191Q156 -144 189 -114Q222 -84 275 -84Q331 -84 363 -114Q395 -144 395 -199Q395 -261 359 -289Q323 -317 262 -317Z"], "4": [568, "M543 -253L543 -160L455 -160L455 0L337 0L337 -160L31 -160L27 -230L333 -711L455 -711L455 -253ZM149 -253L337 -253L337 -555L326 -536Z"], "5": [568, "M177 -331L83 -354L122 -711L505 -711L505 -611L220 -611L200 -437Q217 -447 247 -456Q276 -466 313 -466Q414 -466 471 -402Q528 -338 528 -228Q528 -162 502 -108Q477 -54 425 -22Q374 10 294 10Q235 10 183 -13Q132 -37 99 -82Q66 -126 62 -192L177 -192Q184 -140 214 -112Q245 -84 294 -84Q353 -84 381 -125Q410 -166 410 -231Q410 -292 378 -333Q346 -373 283 -373Q241 -373 218 -361Q196 -348 177 -331Z"], "6": [568, "M409 -715L424 -715L424 -619L416 -619Q340 -619 290 -592Q239 -564 211 -517Q183 -469 176 -410Q232 -471 325 -471Q394 -471 439 -438Q484 -404 506 -350Q528 -295 528 -233Q528 -165 500 -110Q473 -55 421 -22Q369 10 297 10Q221 10 167 -29Q113 -67 84 -130Q56 -193 56 -268L56 -317Q56 -398 77 -470Q97 -542 140 -597Q183 -652 250 -684Q316 -715 409 -715ZM174 -257Q174 -172 209 -128Q245 -84 295 -84Q349 -84 380 -125Q411 -167 411 -230Q411 -291 381 -334Q351 -377 294 -377Q252 -377 219 -354Q187 -330 174 -296Z"], "7": [568, "M526 -711L526 -646L242 0L118 0L401 -617L33 -617L33 -711Z"], "8": [568, "M519 -194Q519 -128 488 -83Q457 -37 404 -14Q351 10 285 10Q218 10 165 -14Q112 -37 81 -83Q50 -128 50 -194Q50 -253 82 -298Q113 -343 167 -367Q120 -390 93 -431Q66 -472 66 -524Q66 -587 94 -631Q123 -675 172 -698Q221 -721 284 -721Q348 -721 397 -698Q446 -675 474 -631Q502 -587 502 -524Q502 -472 475 -431Q448 -390 402 -367Q455 -343 487 -298Q519 -253 519 -194ZM385 -520Q385 -567 358 -597Q331 -627 284 -627Q238 -627 211 -598Q184 -569 184 -520Q184 -471 211 -441Q238 -412 285 -412Q331 -412 358 -441Q385 -471 385 -520ZM400 -200Q400 -253 368 -286Q336 -318 284 -318Q231 -318 199 -286Q168 -253 168 -200Q168 -145 200 -115Q231 -84 285 -84Q338 -84 369 -115Q400 -145 400 -200Z"], "9": [568, "M148 -93L158 -93Q241 -93 291 -120Q341 -146 365 -193Q388 -239 392 -299Q365 -270 329 -252Q292 -234 250 -234Q182 -234 136 -267Q91 -300 68 -355Q45 -409 45 -472Q45 -541 73 -597Q100 -653 152 -687Q204 -721 276 -721Q353 -721 405 -682Q457 -643 483 -578Q510 -512 510 -432L510 -391Q510 -312 492 -241Q474 -170 434 -115Q393 -59 326 -27Q258 4 159 4L148 4ZM162 -475Q162 -436 175 -402Q187 -367 212 -346Q238 -325 276 -325Q317 -325 348 -348Q378 -371 393 -404L393 -451Q393 -538 359 -582Q324 -627 275 -627Q239 -627 214 -606Q188 -585 175 -551Q162 -517 162 -475Z"], "\u0626": [714, "M192 -401Q175 -415 165 -431Q154 -447 154 -475Q154 -517 184 -545Q213 -572 251 -572Q270 -572 284 -568Q298 -564 313 -556L313 -503Q298 -511 284 -514Q271 -516 258 -516Q238 -516 221 -504Q204 -492 204 -468Q204 -454 218 -441Q231 -428 258 -432Q259 -432 260 -432Q261 -433 262 -433L330 -457L337 -405L147 -330L140 -381ZM342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u0626i": [312, "M104 -477Q87 -490 77 -506Q66 -522 66 -550Q66 -593 96 -620Q125 -648 164 -648Q182 -648 196 -644Q210 -640 225 -631L225 -579Q210 -587 197 -589Q183 -592 170 -592Q150 -592 133 -580Q116 -567 116 -544Q116 -530 130 -517Q143 -503 170 -507Q171 -507 172 -508Q173 -508 174 -509L242 -533L249 -481L59 -406L52 -457ZM90 0L-11 0L-11 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u0626m": [358, "M120 -422Q103 -436 93 -452Q82 -468 82 -496Q82 -538 112 -566Q141 -593 179 -593Q198 -593 212 -589Q226 -585 240 -577L241 -524Q226 -532 212 -535Q199 -537 186 -537Q166 -537 149 -525Q131 -513 131 -489Q132 -475 145 -462Q159 -449 186 -453Q187 -453 188 -453Q189 -454 190 -454L257 -478L265 -426L75 -351L67 -402ZM-11 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-11 0Z"], "\u0626f": [654, "M195 -359Q178 -372 168 -388Q157 -404 157 -432Q157 -475 187 -502Q216 -530 254 -530Q273 -530 287 -526Q301 -521 315 -513L316 -461Q301 -469 287 -471Q274 -474 261 -474Q241 -474 224 -461Q207 -449 207 -426Q207 -412 220 -398Q234 -385 261 -389Q262 -389 263 -390Q264 -390 265 -391L333 -415L340 -363L150 -288L143 -338ZM342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u0628": [885, "M457 67L535 146L457 224L379 146ZM536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0Z"], "\u0628i": [300, "M79 0L-10 0L-10 -112L79 -112Q122 -112 138 -138Q154 -164 154 -204Q154 -236 147 -274Q140 -312 133 -349L236 -375Q245 -333 250 -292Q255 -251 255 -214Q255 -152 239 -104Q222 -56 183 -28Q145 0 79 0ZM90 67L168 146L90 224L12 146Z"], "\u0628m": [347, "M-10 -112L47 -112Q105 -112 129 -135Q153 -159 153 -213Q153 -239 152 -262Q150 -286 148 -309L248 -321L256 -196Q261 -112 346 -112L356 -112L356 0L345 0Q293 0 260 -19Q226 -37 205 -70Q177 -35 135 -18Q93 0 47 0L-10 0ZM90 67L168 146L90 224L12 146Z"], "\u0628f": [935, "M458 67L536 146L458 224L380 146ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062A": [885, "M536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0ZM528 -504L603 -429L528 -354L454 -429ZM365 -504L440 -429L365 -354L290 -429Z"], "\u062Ai": [312, "M206 -599L281 -524L206 -449L131 -524ZM42 -599L118 -524L42 -449L-32 -524ZM90 0L-10 0L-10 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u062Am": [358, "M206 -555L281 -480L206 -405L131 -480ZM42 -555L118 -480L42 -405L-32 -480ZM-10 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-10 0Z"], "\u062Af": [935, "M533 -504L608 -429L533 -354L459 -429ZM370 -504L445 -429L370 -354L295 -429ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062B": [885, "M536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0ZM446 -591L518 -520L446 -449L375 -520ZM531 -467L602 -396L531 -325L459 -396ZM362 -467L434 -396L362 -325L291 -396Z"], "\u062Bi": [312, "M124 -708L195 -637L124 -565L53 -637ZM208 -584L280 -513L208 -441L137 -513ZM40 -584L111 -513L40 -441L-32 -513ZM90 0L-10 0L-10 -112L90 -112Q134 -112 150 -138Q166 -164 166 -204Q166 -236 159 -274Q152 -312 145 -349L248 -375Q257 -333 262 -292Q267 -251 267 -214Q267 -152 250 -104Q234 -56 195 -28Q156 0 90 0Z"], "\u062Bm": [358, "M124 -666L195 -595L124 -523L53 -595ZM208 -542L280 -471L208 -399L137 -471ZM40 -542L111 -471L40 -399L-32 -471ZM-10 -112L59 -112Q117 -112 141 -135Q165 -159 165 -213Q165 -239 163 -262Q162 -286 160 -309L259 -321L268 -196Q273 -112 358 -112L368 -112L368 0L357 0Q305 0 271 -19Q238 -37 217 -70Q189 -35 147 -18Q105 0 59 0L-10 0Z"], "\u062Bf": [935, "M450 -592L521 -521L450 -449L378 -521ZM534 -468L605 -396L534 -325L463 -396ZM366 -468L437 -396L366 -325L294 -396ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u062C": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319ZM406 -52L484 26L406 104L328 26Z"], "\u062Ci": [675, "M325 67L403 146L325 224L247 146ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Cm": [682, "M325 67L403 146L325 224L247 146ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Cf": [693, "M346 -31L424 47L346 125L268 47ZM45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u062D": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319Z"], "\u062Di": [675, "M-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Dm": [682, "M636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Df": [693, "M45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u062E": [680, "M288 -668L366 -590L288 -512L209 -590ZM625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319Z"], "\u062Ei": [675, "M294 -647L373 -569L294 -491L216 -569ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u062Em": [682, "M294 -647L373 -569L294 -491L216 -569ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u062Ef": [693, "M288 -668L366 -590L288 -512L209 -590ZM45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Z"], "\u0633": [1192, "M729 0Q701 0 680 -8Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 730 -112Q777 -112 793 -136Q810 -160 810 -208Q810 -219 808 -243Q807 -267 804 -296L904 -309L913 -193Q915 -158 931 -135Q947 -112 984 -112Q1020 -112 1033 -139Q1046 -166 1046 -203Q1046 -242 1038 -282Q1029 -322 1024 -342L1126 -370Q1136 -334 1142 -295Q1147 -255 1147 -216Q1147 -160 1132 -110Q1117 -61 1082 -31Q1046 0 985 0Q939 0 910 -19Q880 -38 861 -69Q835 -36 802 -18Q770 0 729 0Z"], "\u0633i": [794, "M331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q621 -112 635 -139Q648 -166 648 -203Q648 -242 639 -282Q631 -322 625 -342L728 -370Q737 -334 743 -295Q749 -255 749 -216Q749 -160 734 -110Q719 -61 683 -31Q647 0 586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Z"], "\u0633m": [844, "M586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q619 -112 634 -136Q649 -160 649 -206Q649 -224 647 -249Q646 -274 644 -305L743 -317L752 -193Q757 -112 839 -112L854 -112L854 0L840 0Q740 0 708 -68Q687 -37 659 -18Q631 0 586 0Z"], "\u0633f": [1242, "M342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 729 -112Q776 -112 793 -135Q810 -158 810 -206Q810 -218 808 -242Q806 -267 804 -296L903 -309L912 -193Q915 -158 931 -135Q947 -112 984 -112Q1047 -112 1047 -206Q1047 -224 1046 -249Q1044 -274 1042 -305L1141 -317L1150 -193Q1155 -112 1237 -112L1252 -112L1252 0L1238 0Q1138 0 1105 -68Q1085 -37 1057 -18Q1029 0 984 0Q938 0 909 -19Q880 -38 861 -69Q834 -36 802 -18Q770 0 729 0Q701 0 680 -7Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0634": [1192, "M833 -666L905 -595L833 -523L762 -595ZM918 -542L989 -471L918 -399L847 -471ZM750 -542L821 -471L750 -399L678 -471ZM729 0Q701 0 680 -8Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 730 -112Q777 -112 793 -136Q810 -160 810 -208Q810 -219 808 -243Q807 -267 804 -296L904 -309L913 -193Q915 -158 931 -135Q947 -112 984 -112Q1020 -112 1033 -139Q1046 -166 1046 -203Q1046 -242 1038 -282Q1029 -322 1024 -342L1126 -370Q1136 -334 1142 -295Q1147 -255 1147 -216Q1147 -160 1132 -110Q1117 -61 1082 -31Q1046 0 985 0Q939 0 910 -19Q880 -38 861 -69Q835 -36 802 -18Q770 0 729 0Z"], "\u0634i": [794, "M435 -666L506 -595L435 -523L364 -595ZM520 -542L591 -471L520 -399L448 -471ZM351 -542L422 -471L351 -399L279 -471ZM331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q621 -112 635 -139Q648 -166 648 -203Q648 -242 639 -282Q631 -322 625 -342L728 -370Q737 -334 743 -295Q749 -255 749 -216Q749 -160 734 -110Q719 -61 683 -31Q647 0 586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Z"], "\u0634m": [844, "M435 -666L506 -595L435 -523L364 -595ZM520 -542L591 -471L520 -399L448 -471ZM351 -542L422 -471L351 -399L279 -471ZM586 0Q541 0 511 -19Q482 -38 463 -69Q437 -36 404 -18Q371 0 331 0Q277 0 246 -18Q214 -36 194 -69Q169 -36 133 -18Q97 0 35 0L-10 0L-10 -112L36 -112Q95 -112 121 -131Q147 -149 147 -206Q147 -218 146 -243Q144 -267 142 -296L241 -309L250 -193Q252 -156 272 -134Q292 -112 332 -112Q378 -112 395 -135Q411 -158 411 -206Q411 -218 410 -242Q408 -267 406 -296L505 -309L514 -193Q517 -158 532 -135Q548 -112 585 -112Q619 -112 634 -136Q649 -160 649 -206Q649 -224 647 -249Q646 -274 644 -305L743 -317L752 -193Q757 -112 839 -112L854 -112L854 0L840 0Q740 0 708 -68Q687 -37 659 -18Q631 0 586 0Z"], "\u0634f": [1242, "M833 -666L905 -595L833 -523L762 -595ZM918 -542L989 -471L918 -399L847 -471ZM750 -542L821 -471L750 -399L678 -471ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q638 -157 662 -135Q687 -112 729 -112Q776 -112 793 -135Q810 -158 810 -206Q810 -218 808 -242Q806 -267 804 -296L903 -309L912 -193Q915 -158 931 -135Q947 -112 984 -112Q1047 -112 1047 -206Q1047 -224 1046 -249Q1044 -274 1042 -305L1141 -317L1150 -193Q1155 -112 1237 -112L1252 -112L1252 0L1238 0Q1138 0 1105 -68Q1085 -37 1057 -18Q1029 0 984 0Q938 0 909 -19Q880 -38 861 -69Q834 -36 802 -18Q770 0 729 0Q701 0 680 -7Q659 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0635": [1258, "M342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q634 -167 647 -148Q660 -128 675 -128Q753 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1214 -143 1169 -94Q1124 -44 1041 -22Q958 0 844 0L818 0Q759 0 717 -8Q675 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0635i": [842, "M258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -143 753 -94Q708 -44 625 -22Q542 0 428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0635m": [860, "M428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -196 790 -168Q783 -140 768 -119Q780 -116 800 -114Q820 -112 855 -112L870 -112L870 0L855 0Q795 0 755 -14Q715 -28 686 -50Q642 -27 575 -14Q509 0 428 0ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0635f": [1276, "M342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q635 -167 647 -148Q660 -129 675 -128Q752 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1213 -196 1206 -168Q1199 -140 1184 -119Q1197 -116 1217 -114Q1236 -112 1271 -112L1286 -112L1286 0L1272 0Q1211 0 1171 -14Q1131 -28 1102 -50Q1058 -27 991 -14Q925 0 844 0L818 0Q759 0 717 -8Q674 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0636": [1258, "M997 -655L1075 -577L997 -499L918 -577ZM342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q634 -167 647 -148Q660 -128 675 -128Q753 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1214 -143 1169 -94Q1124 -44 1041 -22Q958 0 844 0L818 0Q759 0 717 -8Q675 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0636i": [842, "M578 -655L656 -577L578 -499L500 -577ZM258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -143 753 -94Q708 -44 625 -22Q542 0 428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0636m": [860, "M578 -655L656 -577L578 -499L500 -577ZM428 0L402 0Q309 0 253 -17Q197 -35 168 -69Q140 -35 104 -18Q67 0 10 0L-10 0L-9 -112L10 -112Q74 -112 96 -136Q118 -160 118 -213Q118 -239 116 -262Q114 -285 113 -309L212 -321L220 -196Q223 -169 231 -149Q240 -130 258 -128Q336 -260 420 -337Q503 -415 598 -415Q656 -415 701 -390Q746 -365 772 -322Q797 -278 797 -223Q797 -196 790 -168Q783 -140 768 -119Q780 -116 800 -114Q820 -112 855 -112L870 -112L870 0L855 0Q795 0 755 -14Q715 -28 686 -50Q642 -27 575 -14Q509 0 428 0ZM602 -305Q544 -305 483 -252Q422 -199 366 -112L430 -112Q551 -112 622 -135Q693 -157 693 -216Q693 -255 667 -280Q642 -305 602 -305Z"], "\u0636f": [1276, "M997 -655L1075 -577L997 -499L918 -577ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L625 -196Q635 -167 647 -148Q660 -129 675 -128Q752 -260 836 -337Q920 -415 1014 -415Q1073 -415 1118 -390Q1163 -365 1188 -322Q1214 -278 1214 -223Q1213 -196 1206 -168Q1199 -140 1184 -119Q1197 -116 1217 -114Q1236 -112 1271 -112L1286 -112L1286 0L1272 0Q1211 0 1171 -14Q1131 -28 1102 -50Q1058 -27 991 -14Q925 0 844 0L818 0Q759 0 717 -8Q674 -15 643 -26Q639 57 604 119Q570 182 505 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141ZM1018 -305Q960 -305 900 -252Q839 -199 782 -112L846 -112Q967 -112 1038 -135Q1109 -157 1109 -216Q1109 -255 1084 -280Q1058 -305 1018 -305Z"], "\u0637": [751, "M161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 506 -415Q565 -415 611 -390Q656 -365 681 -322Q707 -279 707 -223Q706 -143 661 -94Q617 -44 534 -22Q451 0 337 0L43 0L43 -112ZM510 -305Q453 -305 392 -252Q332 -200 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0637i": [657, "M67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 412 -415Q471 -415 516 -390Q562 -365 587 -322Q612 -279 612 -223Q612 -143 568 -94Q523 -44 440 -22Q357 0 243 0L-10 0L-10 -112ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0637m": [675, "M414 -415Q472 -415 517 -390Q562 -365 587 -321Q612 -278 612 -223Q612 -196 605 -168Q597 -140 583 -119Q595 -116 615 -114Q635 -112 670 -112L685 -112L685 0L670 0Q610 0 569 -14Q528 -28 500 -50Q455 -27 389 -14Q324 0 243 0L-10 0L-10 -112L67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 414 -415ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0637f": [769, "M508 -415Q566 -415 611 -390Q656 -365 681 -321Q707 -278 707 -223Q706 -196 699 -168Q691 -140 677 -119Q689 -116 709 -114Q729 -112 764 -112L779 -112L779 0L765 0Q704 0 663 -14Q622 -28 593 -50Q548 -27 483 -14Q418 0 337 0L43 0L43 -112L161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 508 -415ZM510 -305Q453 -305 392 -252Q332 -199 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0638": [751, "M500 -655L578 -577L500 -499L421 -577ZM161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 506 -415Q565 -415 611 -390Q656 -365 681 -322Q707 -279 707 -223Q706 -143 661 -94Q617 -44 534 -22Q451 0 337 0L43 0L43 -112ZM510 -305Q453 -305 392 -252Q332 -200 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0638i": [657, "M407 -655L485 -577L407 -499L329 -577ZM67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 412 -415Q471 -415 516 -390Q562 -365 587 -322Q612 -279 612 -223Q612 -143 568 -94Q523 -44 440 -22Q357 0 243 0L-10 0L-10 -112ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0638m": [675, "M407 -655L485 -577L407 -499L329 -577ZM414 -415Q472 -415 517 -390Q562 -365 587 -321Q612 -278 612 -223Q612 -196 605 -168Q597 -140 583 -119Q595 -116 615 -114Q635 -112 670 -112L685 -112L685 0L670 0Q610 0 569 -14Q528 -28 500 -50Q455 -27 389 -14Q324 0 243 0L-10 0L-10 -112L67 -112Q76 -125 84 -139Q93 -152 102 -165L102 -678L206 -678L206 -302Q255 -357 305 -386Q355 -415 414 -415ZM416 -305Q359 -305 298 -252Q237 -199 181 -112L245 -112Q366 -112 437 -135Q508 -157 508 -216Q508 -255 482 -280Q457 -305 416 -305Z"], "\u0638f": [769, "M499 -655L577 -577L499 -499L421 -577ZM508 -415Q566 -415 611 -390Q656 -365 681 -321Q707 -278 707 -223Q706 -196 699 -168Q691 -140 677 -119Q689 -116 709 -114Q729 -112 764 -112L779 -112L779 0L765 0Q704 0 663 -14Q622 -28 593 -50Q548 -27 483 -14Q418 0 337 0L43 0L43 -112L161 -112Q169 -125 178 -139Q188 -152 195 -165L195 -678L300 -678L300 -302Q349 -357 399 -386Q450 -415 508 -415ZM510 -305Q453 -305 392 -252Q332 -199 275 -112L338 -112Q460 -112 531 -135Q602 -157 602 -216Q602 -255 576 -280Q551 -305 510 -305Z"], "\u0639": [629, "M536 -226L529 -120Q511 -121 499 -121Q488 -121 477 -121Q315 -121 230 -72Q146 -24 146 71Q146 127 174 162Q203 196 250 212Q296 228 350 228Q406 228 459 216Q512 205 557 187L586 290Q534 312 474 325Q415 337 356 337Q295 337 239 323Q183 308 139 276Q96 245 70 195Q45 145 45 75Q45 -4 82 -69Q119 -134 202 -180Q150 -240 150 -316Q150 -370 178 -415Q207 -459 254 -487Q300 -515 354 -515Q397 -515 442 -498Q486 -480 532 -449L492 -358Q457 -378 425 -391Q393 -403 361 -403Q319 -403 287 -378Q254 -353 254 -310Q254 -276 272 -254Q290 -231 307 -216Q354 -222 391 -225Q428 -229 465 -229Q484 -229 499 -228Q513 -227 536 -226Z"], "\u0639i": [527, "M121 -112Q103 -138 91 -175Q79 -212 79 -247Q79 -302 106 -347Q134 -392 181 -419Q227 -446 282 -446Q328 -446 371 -429Q415 -412 460 -380L420 -289Q385 -310 353 -322Q321 -334 290 -334Q263 -334 238 -323Q213 -312 198 -292Q182 -271 182 -243Q182 -214 196 -190Q209 -166 225 -151Q241 -136 249 -133Q255 -133 262 -135L482 -188L482 -76Q360 -39 253 -19Q146 0 42 0L-10 0L-10 -112Z"], "\u0639m": [572, "M304 -403Q342 -403 383 -397Q425 -391 461 -379Q497 -368 520 -350Q542 -332 542 -309Q542 -293 528 -269Q514 -245 493 -218Q472 -190 448 -165Q425 -140 406 -123Q434 -115 459 -114Q485 -112 506 -112L582 -112L582 0L506 0Q453 0 402 -13Q351 -25 304 -51Q272 -34 230 -23Q189 -11 146 -6Q104 0 67 0L-10 0L-10 -112L68 -112Q82 -112 106 -112Q130 -113 156 -115Q183 -118 202 -123Q183 -140 160 -166Q137 -191 115 -218Q94 -246 80 -270Q66 -294 66 -309Q66 -332 88 -350Q111 -368 147 -379Q183 -391 224 -397Q266 -403 304 -403ZM304 -300Q281 -300 247 -297Q212 -294 179 -284Q206 -252 235 -224Q264 -195 284 -178Q304 -160 304 -160Q304 -160 324 -178Q344 -195 374 -224Q403 -252 429 -284Q396 -294 362 -297Q327 -300 304 -300Z"], "\u0639f": [606, "M223 -145Q203 -164 178 -192Q152 -219 129 -249Q106 -278 91 -304Q76 -329 76 -344Q76 -368 98 -385Q121 -403 156 -415Q192 -427 234 -433Q275 -438 314 -438Q352 -438 394 -433Q435 -427 471 -415Q507 -403 530 -385Q552 -368 552 -344Q552 -329 537 -303Q522 -278 499 -248Q475 -219 449 -191Q423 -163 400 -142Q439 -123 485 -117Q530 -112 585 -112L616 -112L616 0L586 0Q538 0 494 -6Q450 -11 406 -28Q361 -45 309 -80Q239 -40 192 3Q146 45 146 92Q146 156 198 192Q249 228 341 228Q387 228 435 220Q483 212 524 199L549 305Q501 320 449 329Q396 337 342 337Q256 337 189 312Q122 286 83 231Q45 177 45 92Q45 46 62 11Q79 -25 106 -53Q134 -81 165 -103Q196 -125 223 -145ZM314 -335Q291 -335 257 -332Q222 -329 189 -319Q216 -288 245 -259Q273 -230 294 -213Q314 -195 314 -195Q314 -195 334 -213Q354 -230 384 -259Q413 -288 439 -319Q407 -329 372 -332Q337 -335 314 -335Z"], "\u063A": [629, "M340 -741L418 -663L340 -584L262 -663ZM536 -226L529 -120Q511 -121 499 -121Q488 -121 477 -121Q315 -121 230 -72Q146 -24 146 71Q146 127 174 162Q203 196 250 212Q296 228 350 228Q406 228 459 216Q512 205 557 187L586 290Q534 312 474 325Q415 337 356 337Q295 337 239 323Q183 308 139 276Q96 245 70 195Q45 145 45 75Q45 -4 82 -69Q119 -134 202 -180Q150 -240 150 -316Q150 -370 178 -415Q207 -459 254 -487Q300 -515 354 -515Q397 -515 442 -498Q486 -480 532 -449L492 -358Q457 -378 425 -391Q393 -403 361 -403Q319 -403 287 -378Q254 -353 254 -310Q254 -276 272 -254Q290 -231 307 -216Q354 -222 391 -225Q428 -229 465 -229Q484 -229 499 -228Q513 -227 536 -226Z"], "\u063Ai": [527, "M273 -677L352 -599L273 -521L195 -599ZM121 -112Q103 -138 91 -175Q79 -212 79 -247Q79 -302 106 -347Q134 -392 181 -419Q227 -446 282 -446Q328 -446 371 -429Q415 -412 460 -380L420 -289Q385 -310 353 -322Q321 -334 290 -334Q263 -334 238 -323Q213 -312 198 -292Q182 -271 182 -243Q182 -214 196 -190Q209 -166 225 -151Q241 -136 249 -133Q255 -133 262 -135L482 -188L482 -76Q360 -39 253 -19Q146 0 42 0L-10 0L-10 -112Z"], "\u063Am": [572, "M302 -639L380 -561L302 -483L224 -561ZM304 -403Q342 -403 383 -397Q425 -391 461 -379Q497 -368 520 -350Q542 -332 542 -309Q542 -293 528 -269Q514 -245 493 -218Q472 -190 448 -165Q425 -140 406 -123Q434 -115 459 -114Q485 -112 506 -112L582 -112L582 0L506 0Q453 0 402 -13Q351 -25 304 -51Q272 -34 230 -23Q189 -11 146 -6Q104 0 67 0L-10 0L-10 -112L68 -112Q82 -112 106 -112Q130 -113 156 -115Q183 -118 202 -123Q183 -140 160 -166Q137 -191 115 -218Q94 -246 80 -270Q66 -294 66 -309Q66 -332 88 -350Q111 -368 147 -379Q183 -391 224 -397Q266 -403 304 -403ZM304 -300Q281 -300 247 -297Q212 -294 179 -284Q206 -252 235 -224Q264 -195 284 -178Q304 -160 304 -160Q304 -160 324 -178Q344 -195 374 -224Q403 -252 429 -284Q396 -294 362 -297Q327 -300 304 -300Z"], "\u063Af": [606, "M312 -669L390 -591L312 -513L233 -591ZM223 -145Q203 -164 178 -192Q152 -219 129 -249Q106 -278 91 -304Q76 -329 76 -344Q76 -368 98 -385Q121 -403 156 -415Q192 -427 234 -433Q275 -438 314 -438Q352 -438 394 -433Q435 -427 471 -415Q507 -403 530 -385Q552 -368 552 -344Q552 -329 537 -303Q522 -278 499 -248Q475 -219 449 -191Q423 -163 400 -142Q439 -123 485 -117Q530 -112 585 -112L616 -112L616 0L586 0Q538 0 494 -6Q450 -11 406 -28Q361 -45 309 -80Q239 -40 192 3Q146 45 146 92Q146 156 198 192Q249 228 341 228Q387 228 435 220Q483 212 524 199L549 305Q501 320 449 329Q396 337 342 337Q256 337 189 312Q122 286 83 231Q45 177 45 92Q45 46 62 11Q79 -25 106 -53Q134 -81 165 -103Q196 -125 223 -145ZM314 -335Q291 -335 257 -332Q222 -329 189 -319Q216 -288 245 -259Q273 -230 294 -213Q314 -195 314 -195Q314 -195 334 -213Q354 -230 384 -259Q413 -288 439 -319Q407 -329 372 -332Q337 -335 314 -335Z"], "\u0641": [877, "M630 -764L708 -686L630 -608L552 -686ZM734 -192Q713 -187 691 -184Q668 -181 644 -181Q560 -181 514 -217Q469 -253 469 -327Q469 -376 490 -424Q510 -473 549 -505Q587 -537 641 -537Q692 -537 728 -511Q765 -486 788 -443Q811 -399 822 -346Q833 -292 833 -236Q833 -162 819 -115Q806 -68 776 -43Q747 -19 699 -9Q652 0 585 0L423 0Q303 0 219 -21Q134 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q216 -131 278 -121Q340 -112 423 -112L592 -112Q643 -112 674 -117Q706 -122 720 -139Q734 -156 734 -192ZM647 -282Q668 -282 688 -285Q709 -289 730 -294Q726 -324 716 -355Q706 -386 688 -407Q669 -428 640 -428Q614 -428 598 -413Q582 -397 574 -374Q566 -352 566 -331Q566 -301 588 -292Q610 -282 647 -282Z"], "\u0641i": [462, "M213 -761L291 -683L213 -605L135 -683ZM176 -112Q225 -112 257 -117Q288 -122 304 -140Q319 -157 319 -194Q276 -183 229 -183Q145 -183 99 -218Q54 -253 54 -327Q54 -376 74 -424Q95 -473 133 -505Q172 -537 226 -537Q277 -537 313 -511Q349 -486 373 -443Q396 -400 407 -346Q418 -292 418 -236Q418 -137 393 -86Q367 -35 313 -18Q258 0 170 0L-10 0L-10 -112ZM232 -283Q253 -283 274 -286Q294 -289 315 -294Q311 -324 301 -355Q291 -386 272 -407Q254 -429 225 -429Q199 -429 183 -413Q167 -397 159 -375Q151 -352 151 -331Q151 -301 173 -292Q195 -283 232 -283Z"], "\u0641m": [498, "M260 -652L338 -574L260 -496L182 -574ZM446 -241Q446 -205 433 -175Q419 -144 395 -113Q415 -112 431 -112Q447 -112 460 -112L507 -112L507 0L453 0Q419 0 366 -10Q313 -19 263 -37Q212 -19 158 -9Q104 0 67 0L-10 0L-10 -112L61 -112Q77 -112 94 -112Q110 -112 134 -114Q110 -145 97 -176Q84 -207 84 -242Q84 -275 99 -309Q114 -342 139 -369Q165 -396 197 -412Q229 -429 263 -429Q299 -429 332 -413Q364 -396 390 -369Q416 -342 431 -309Q446 -275 446 -241ZM264 -321Q247 -321 229 -308Q211 -296 198 -277Q186 -259 186 -240Q186 -219 198 -198Q210 -177 229 -160Q247 -143 265 -134Q295 -148 320 -178Q345 -209 345 -241Q345 -259 332 -277Q318 -296 300 -308Q281 -321 264 -321Z"], "\u0641f": [935, "M700 -652L778 -574L700 -496L622 -574ZM423 -112L464 -112Q472 -112 491 -112Q510 -112 532 -112Q554 -113 571 -114Q547 -145 534 -176Q521 -207 521 -242Q521 -275 536 -309Q551 -342 577 -369Q602 -396 634 -412Q667 -429 701 -429Q736 -429 769 -413Q802 -396 828 -369Q854 -342 868 -309Q883 -275 883 -241Q883 -205 870 -175Q857 -144 832 -113Q852 -112 868 -112Q884 -112 897 -112L944 -112L944 0L889 0Q856 0 803 -10Q750 -19 700 -37Q666 -24 621 -16Q577 -8 535 -4Q494 0 470 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112ZM701 -321Q684 -321 666 -308Q648 -296 635 -277Q623 -259 623 -240Q623 -219 635 -198Q647 -177 666 -160Q684 -143 702 -134Q732 -148 757 -178Q782 -209 782 -241Q782 -259 769 -277Q755 -296 737 -308Q718 -321 701 -321Z"], "\u0642": [703, "M536 -615L611 -541L536 -465L462 -541ZM373 -615L448 -541L373 -465L298 -541ZM343 216Q238 216 172 177Q106 137 76 71Q45 4 45 -77Q45 -131 57 -189Q68 -247 89 -303L185 -266Q169 -218 158 -170Q147 -122 147 -78Q147 -28 166 14Q184 55 227 80Q270 105 343 105Q456 105 506 64Q556 23 559 -53Q538 -47 515 -44Q493 -41 467 -41Q381 -41 336 -78Q291 -115 291 -192Q291 -228 302 -265Q313 -302 335 -333Q356 -364 389 -383Q421 -402 463 -402Q516 -402 553 -376Q590 -349 614 -304Q637 -259 647 -203Q658 -147 658 -89Q658 216 343 216ZM467 -147Q489 -147 510 -151Q531 -154 552 -159Q548 -189 538 -220Q528 -251 510 -273Q491 -294 462 -294Q437 -294 420 -278Q403 -262 395 -240Q387 -217 387 -196Q387 -167 409 -157Q431 -147 467 -147Z"], "\u0642i": [462, "M295 -750L370 -675L295 -599L221 -675ZM132 -750L207 -675L132 -599L57 -675ZM176 -112Q225 -112 257 -117Q288 -122 304 -140Q319 -157 319 -194Q276 -183 229 -183Q145 -183 99 -218Q54 -253 54 -327Q54 -376 74 -424Q95 -473 133 -505Q172 -537 226 -537Q277 -537 313 -511Q349 -486 373 -443Q396 -400 407 -346Q418 -292 418 -236Q418 -137 393 -86Q367 -35 313 -18Q258 0 170 0L-10 0L-10 -112ZM232 -283Q253 -283 274 -286Q294 -289 315 -294Q311 -324 301 -355Q291 -386 272 -407Q254 -429 225 -429Q199 -429 183 -413Q167 -397 159 -375Q151 -352 151 -331Q151 -301 173 -292Q195 -283 232 -283Z"], "\u0642m": [498, "M343 -643L418 -568L343 -493L269 -568ZM180 -643L255 -568L180 -493L105 -568ZM446 -241Q446 -205 433 -175Q419 -144 395 -113Q415 -112 431 -112Q447 -112 460 -112L507 -112L507 0L453 0Q419 0 366 -10Q313 -19 263 -37Q212 -19 158 -9Q104 0 67 0L-10 0L-10 -112L61 -112Q77 -112 94 -112Q110 -112 134 -114Q110 -145 97 -176Q84 -207 84 -242Q84 -275 99 -309Q114 -342 139 -369Q165 -396 197 -412Q229 -429 263 -429Q299 -429 332 -413Q364 -396 390 -369Q416 -342 431 -309Q446 -275 446 -241ZM264 -321Q247 -321 229 -308Q211 -296 198 -277Q186 -259 186 -240Q186 -219 198 -198Q210 -177 229 -160Q247 -143 265 -134Q295 -148 320 -178Q345 -209 345 -241Q345 -259 332 -277Q318 -296 300 -308Q281 -321 264 -321Z"], "\u0642f": [693, "M343 251Q238 251 172 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 166 49Q184 91 227 116Q270 141 343 141Q551 141 558 0L485 0Q390 0 340 -39Q291 -78 291 -161Q291 -197 302 -235Q313 -273 335 -306Q357 -339 389 -359Q422 -379 464 -379Q520 -379 562 -346Q604 -312 628 -252Q652 -192 655 -112L703 -112L703 0L655 0Q651 125 569 188Q486 251 343 251ZM480 -112L557 -112Q551 -183 530 -226Q508 -269 463 -269Q436 -269 420 -251Q404 -233 397 -209Q391 -185 391 -165Q391 -134 414 -123Q436 -112 480 -112ZM537 -591L612 -516L537 -440L463 -516ZM374 -591L449 -516L374 -440L299 -516Z"], "\u06A9": [886, "M546 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L546 -112Q633 -112 674 -126Q714 -141 714 -184Q714 -208 691 -235Q667 -262 631 -289Q595 -316 556 -343Q517 -369 484 -394Q466 -408 457 -428Q448 -448 448 -469Q448 -492 460 -512Q472 -533 497 -543L859 -690L859 -581L571 -464Q616 -435 659 -404Q703 -373 739 -338Q774 -304 795 -266Q816 -227 816 -182Q816 -80 748 -40Q679 0 546 0Z"], "\u06A9i": [449, "M134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u06A9m": [511, "M134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u06A9f": [947, "M546 0L422 0Q304 0 219 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -291Q148 -264 148 -239Q148 -186 181 -158Q215 -131 276 -121Q338 -112 422 -112L545 -112Q633 -112 673 -126Q713 -141 713 -184Q713 -208 690 -235Q667 -262 631 -289Q595 -316 555 -343Q516 -369 484 -394Q466 -408 457 -428Q447 -448 447 -469Q447 -493 459 -513Q471 -533 497 -543L859 -690L859 -581L571 -464Q630 -425 677 -390Q725 -354 759 -315Q794 -275 816 -222Q840 -164 866 -138Q891 -112 944 -112L957 -112L957 0L943 0Q887 0 848 -20Q810 -39 781 -83Q759 -54 730 -35Q701 -17 657 -9Q613 0 546 0Z"], "\u0643": [894, "M423 -112L498 -112Q576 -112 621 -119Q666 -127 686 -143Q707 -159 713 -185Q718 -210 718 -246L718 -678L822 -678L822 -248Q822 -178 808 -130Q793 -83 758 -54Q723 -25 661 -13Q599 0 503 0L423 0Q305 0 220 -21Q136 -41 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 181 -158Q215 -131 277 -121Q338 -112 423 -112ZM347 -318Q380 -311 425 -311Q454 -311 476 -316Q499 -321 499 -333Q499 -341 485 -345Q471 -349 451 -354Q431 -358 411 -366Q391 -374 377 -388Q364 -403 364 -427Q364 -458 381 -480Q399 -503 426 -517Q454 -532 483 -539Q513 -545 538 -546L542 -481Q523 -481 495 -474Q467 -467 445 -456Q423 -445 423 -431Q423 -424 435 -420Q448 -417 466 -412Q485 -408 504 -401Q523 -394 537 -380Q556 -363 556 -335Q556 -302 537 -284Q518 -265 488 -258Q458 -250 423 -250Q404 -250 385 -252Q365 -253 347 -256Z"], "\u0643i": [449, "M134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u0643m": [511, "M134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u0643f": [915, "M423 -112L498 -112Q576 -112 621 -119Q666 -127 686 -143Q707 -159 713 -185Q718 -210 718 -246L718 -678L822 -678L822 -248Q822 -203 827 -173Q832 -143 849 -127Q867 -112 906 -112L925 -112L925 0L907 0Q847 0 814 -18Q781 -36 764 -74Q717 -28 655 -14Q592 0 501 0L423 0Q305 0 220 -21Q136 -41 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 181 -158Q215 -131 277 -121Q338 -112 423 -112ZM347 -318Q380 -311 425 -311Q454 -311 476 -316Q499 -321 499 -333Q499 -341 485 -345Q471 -349 451 -354Q431 -358 411 -366Q391 -374 377 -388Q364 -403 364 -427Q364 -458 381 -480Q399 -503 426 -517Q454 -532 483 -539Q513 -545 538 -546L542 -481Q523 -481 495 -474Q467 -467 445 -456Q423 -445 423 -431Q423 -424 435 -420Q448 -417 466 -412Q485 -408 504 -401Q523 -394 537 -380Q556 -363 556 -335Q556 -302 537 -284Q518 -265 488 -258Q458 -250 423 -250Q404 -250 385 -252Q365 -253 347 -256Z"], "\u06AF": [886, "M472 -588L472 -651L854 -806L854 -744ZM546 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L546 -112Q633 -112 674 -126Q714 -141 714 -184Q714 -208 691 -235Q667 -262 631 -289Q595 -316 556 -343Q517 -369 484 -394Q466 -408 457 -428Q448 -448 448 -469Q448 -492 460 -512Q472 -533 497 -543L859 -690L859 -581L571 -464Q616 -435 659 -404Q703 -373 739 -338Q774 -304 795 -266Q816 -227 816 -182Q816 -80 748 -40Q679 0 546 0Z"], "\u06AFi": [449, "M35 -588L35 -651L417 -806L417 -744ZM134 -464Q179 -435 223 -404Q267 -373 302 -338Q337 -304 358 -266Q379 -227 379 -182Q379 -80 311 -40Q242 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -407 20 -427Q11 -448 11 -469Q11 -492 23 -512Q35 -533 60 -543L422 -690L422 -581Z"], "\u06AFm": [511, "M35 -588L35 -651L417 -806L417 -744ZM134 -464Q193 -425 240 -390Q288 -355 322 -315Q357 -275 379 -222Q403 -164 429 -138Q454 -112 507 -112L521 -112L521 0L507 0Q451 0 412 -20Q373 -39 344 -83Q322 -54 293 -35Q264 -17 220 -9Q177 0 109 0L-10 0L-10 -112L109 -112Q196 -112 237 -126Q277 -141 277 -184Q277 -208 254 -235Q230 -262 194 -289Q158 -316 119 -343Q80 -369 47 -394Q29 -408 20 -428Q11 -449 11 -470Q11 -493 23 -513Q35 -533 60 -543L422 -690L422 -581Z"], "\u06AFf": [947, "M472 -588L472 -651L854 -806L854 -744ZM546 0L422 0Q304 0 219 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -291Q148 -264 148 -239Q148 -186 181 -158Q215 -131 276 -121Q338 -112 422 -112L545 -112Q633 -112 673 -126Q713 -141 713 -184Q713 -208 690 -235Q667 -262 631 -289Q595 -316 555 -343Q516 -369 484 -394Q466 -408 457 -428Q447 -448 447 -469Q447 -493 459 -513Q471 -533 497 -543L859 -690L859 -581L571 -464Q630 -425 677 -390Q725 -354 759 -315Q794 -275 816 -222Q840 -164 866 -138Q891 -112 944 -112L957 -112L957 0L943 0Q887 0 848 -20Q810 -39 781 -83Q759 -54 730 -35Q701 -17 657 -9Q613 0 546 0Z"], "\u0644": [652, "M582 -67Q582 87 516 165Q451 242 316 242Q177 242 111 168Q45 95 45 -30Q45 -84 57 -141Q68 -199 89 -252L184 -215Q169 -170 158 -121Q146 -72 146 -28Q146 48 187 90Q227 132 316 132Q402 132 440 84Q478 37 478 -59L478 -678L582 -678Z"], "\u0644i": [295, "M-10 -112L29 -112Q85 -112 103 -141Q120 -170 120 -219L120 -678L224 -678L224 -214Q224 -108 177 -54Q131 0 29 0L-10 0Z"], "\u0644m": [318, "M120 -223L120 -678L224 -678L224 -222Q224 -171 242 -142Q261 -112 312 -112L328 -112L328 0L313 0Q260 0 227 -18Q195 -35 173 -69Q148 -36 118 -18Q88 0 27 0L-10 0L-10 -112L25 -112Q81 -112 100 -142Q120 -171 120 -223Z"], "\u0644f": [675, "M316 242Q177 242 111 168Q45 95 45 -30Q45 -84 57 -141Q68 -199 89 -252L184 -215Q169 -170 158 -121Q146 -72 146 -28Q146 48 187 90Q227 132 316 132Q402 132 440 84Q478 37 478 -59L478 -678L582 -678L582 -221Q582 -169 599 -141Q617 -112 670 -112L685 -112L685 0L671 0Q636 0 617 -7Q599 -15 580 -31Q576 102 511 172Q446 242 316 242Z"], "\u0645": [605, "M173 -166Q191 -226 218 -272Q245 -318 282 -345Q320 -372 372 -372Q427 -372 469 -345Q512 -319 536 -272Q561 -225 561 -163Q561 -115 543 -76Q526 -38 491 -15Q456 8 403 8Q375 8 345 -1Q316 -11 288 -23Q260 -35 237 -44Q214 -53 199 -53Q167 -53 157 -9Q147 36 147 130Q147 186 149 230Q152 274 155 311L49 311Q46 263 45 219Q43 175 43 132Q43 54 51 -10Q58 -73 86 -114Q113 -155 173 -166ZM460 -164Q460 -205 436 -234Q412 -264 374 -264Q347 -264 328 -247Q309 -229 296 -203Q283 -177 274 -148Q318 -128 352 -115Q385 -103 404 -103Q433 -103 447 -120Q460 -137 460 -164Z"], "\u0645i": [539, "M332 11Q282 11 240 -10Q197 -32 154 -70Q124 -38 95 -19Q66 0 12 0L-10 0L-10 -112L9 -112Q38 -112 59 -131Q81 -149 98 -179Q116 -208 134 -242Q152 -275 175 -304Q198 -334 230 -353Q261 -372 306 -372Q363 -372 406 -344Q448 -317 471 -271Q494 -226 494 -171Q494 -88 453 -39Q411 11 332 11ZM309 -264Q286 -264 268 -249Q250 -234 235 -211Q221 -188 210 -166Q225 -150 239 -139Q253 -128 267 -120Q303 -98 332 -98Q364 -98 379 -117Q394 -135 394 -166Q394 -208 371 -236Q349 -264 309 -264Z"], "\u0645m": [573, "M12 0L-10 0L-10 -112L9 -112Q38 -112 59 -131Q80 -149 98 -179Q116 -208 134 -242Q152 -275 175 -304Q198 -334 230 -353Q261 -372 306 -372Q385 -372 431 -323Q477 -275 491 -205Q500 -156 522 -134Q543 -112 570 -112L583 -112L583 0L570 0Q539 0 509 -13Q479 -27 460 -52Q438 -21 407 -5Q377 11 332 11Q282 11 240 -10Q197 -32 154 -70Q124 -38 95 -19Q66 0 12 0ZM309 -264Q286 -264 268 -249Q250 -234 235 -211Q221 -188 210 -166Q226 -150 241 -138Q256 -127 270 -119Q305 -98 332 -98Q364 -98 379 -117Q394 -135 394 -166Q394 -208 371 -236Q349 -264 309 -264Z"], "\u0645f": [639, "M557 -208Q563 -170 584 -141Q605 -112 636 -112L649 -112L649 0L636 0Q605 0 576 -14Q546 -27 527 -53Q509 -23 479 -8Q449 8 403 8Q375 8 345 -1Q315 -11 288 -23Q260 -35 237 -44Q214 -53 199 -53Q167 -53 157 -9Q147 36 147 130Q147 186 149 230Q152 274 155 311L49 311Q46 263 45 219Q43 175 43 132Q43 54 51 -10Q58 -73 86 -114Q113 -155 173 -166Q191 -226 218 -272Q245 -318 282 -345Q320 -372 372 -372Q444 -372 495 -326Q546 -281 557 -208ZM460 -164Q460 -205 436 -234Q412 -264 374 -264Q347 -264 328 -247Q309 -229 296 -203Q283 -177 274 -148Q318 -128 352 -115Q385 -103 404 -103Q433 -103 447 -120Q460 -137 460 -164Z"], "\u0646": [688, "M335 -435L414 -356L335 -278L257 -356ZM342 105Q418 105 461 81Q504 56 522 14Q540 -27 540 -76Q540 -131 523 -188Q507 -244 490 -287L594 -327Q619 -260 631 -199Q643 -139 643 -81Q643 8 610 75Q577 142 510 179Q444 216 342 216Q236 216 171 177Q106 137 76 71Q45 4 45 -77Q45 -131 57 -189Q68 -247 89 -303L185 -266Q169 -218 158 -169Q147 -121 147 -78Q147 -27 165 14Q183 56 226 81Q268 105 342 105Z"], "\u0646i": [291, "M69 0L-10 0L-10 -112L69 -112Q112 -112 128 -138Q144 -164 144 -204Q144 -236 137 -274Q130 -312 123 -349L227 -375Q235 -333 240 -292Q246 -251 246 -214Q246 -152 229 -104Q212 -56 174 -28Q135 0 69 0ZM127 -603L206 -524L127 -446L49 -524Z"], "\u0646m": [337, "M139 -309L238 -321L247 -196Q251 -112 336 -112L347 -112L347 0L335 0Q284 0 250 -19Q216 -37 195 -70Q167 -35 125 -18Q83 0 37 0L-10 0L-10 -112L37 -112Q95 -112 119 -135Q143 -159 143 -213Q143 -239 142 -262Q141 -286 139 -309ZM155 -559L233 -481L155 -403L77 -481Z"], "\u0646f": [727, "M336 -397L414 -319L336 -241L258 -319ZM342 141Q418 141 461 116Q504 91 522 50Q540 8 540 -41Q540 -96 523 -152Q507 -208 490 -251L594 -292L632 -175Q641 -146 661 -129Q681 -112 717 -112L736 -112L736 0L719 0Q691 0 674 -5Q657 -10 642 -23Q637 59 603 121Q569 183 504 217Q439 251 342 251Q236 251 171 212Q106 173 76 106Q45 40 45 -42Q45 -96 57 -154Q68 -211 89 -268L185 -230Q169 -183 158 -134Q147 -86 147 -42Q147 8 165 49Q183 91 226 116Q268 141 342 141Z"], "\u0647": [477, "M156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179Z"], "\u0647i": [700, "M249 -41Q206 -25 149 -13Q92 0 39 0L-10 0L-10 -112L32 -112Q57 -112 77 -113Q98 -114 121 -116Q95 -140 83 -173Q70 -205 70 -237Q70 -284 93 -322Q116 -360 156 -383Q196 -406 250 -406L295 -494Q415 -437 495 -389Q575 -342 615 -296Q656 -249 656 -192Q656 -100 600 -52Q543 -5 450 -5Q417 -5 379 -10Q341 -16 307 -25Q273 -33 249 -41ZM369 -114Q418 -107 454 -107Q500 -107 527 -126Q555 -145 555 -189Q555 -240 405 -323Q428 -287 428 -247Q428 -204 413 -172Q397 -140 369 -114ZM171 -238Q171 -209 195 -184Q219 -158 258 -144Q291 -156 315 -179Q339 -203 339 -233Q339 -270 315 -292Q292 -315 258 -315Q221 -315 196 -293Q171 -271 171 -238Z"], "\u0647m": [498, "M-10 0L-10 -112L83 -112L83 -122Q83 -171 92 -225Q102 -278 124 -324Q145 -370 180 -398Q215 -426 266 -426Q332 -426 369 -380Q406 -334 406 -263Q406 -218 389 -174Q371 -129 341 -93Q310 -56 271 -31Q232 -7 189 -1Q198 32 222 66Q245 101 278 124Q284 54 312 1Q340 -52 386 -82Q432 -112 492 -112L508 -112L508 0L491 0Q426 0 397 34Q369 68 369 145Q369 156 369 169Q370 181 371 194L299 262Q248 236 204 196Q161 155 132 104Q103 54 91 0ZM263 -318Q236 -318 218 -290Q200 -261 190 -216Q181 -170 181 -122L181 -111Q217 -113 247 -133Q277 -154 295 -187Q313 -220 313 -258Q313 -287 299 -303Q285 -318 263 -318Z"], "\u0647f": [526, "M519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u06CC": [714, "M342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u06CCi": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u06CCm": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u06CCf": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u064A": [714, "M436 307L511 382L436 458L361 382ZM272 307L348 382L272 458L198 382ZM342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u064Ai": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u064Am": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM166 71L241 146L166 221L92 146ZM3 71L78 146L3 221L-72 146Z"], "\u064Af": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251ZM437 313L512 388L437 463L362 388ZM273 313L349 388L273 463L199 388Z"], "\u067E": [885, "M542 56L613 127L542 199L470 127ZM373 56L444 127L373 199L301 127ZM457 180L528 251L457 323L386 251ZM536 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L537 -112Q588 -112 635 -117Q681 -122 710 -142Q739 -161 739 -204Q739 -233 732 -272Q726 -312 718 -349L822 -375Q831 -333 836 -291Q841 -248 841 -213Q841 -144 817 -102Q794 -59 752 -37Q711 -15 656 -8Q600 0 536 0Z"], "\u067Ei": [317, "M95 0L-11 0L-11 -112L95 -112Q139 -112 155 -138Q170 -164 170 -204Q170 -236 164 -274Q157 -312 149 -349L253 -375Q262 -333 267 -292Q272 -251 272 -214Q272 -152 255 -104Q239 -56 200 -28Q161 0 95 0ZM167 56L238 127L167 199L96 127ZM-1 56L70 127L-1 199L-73 127ZM83 180L154 251L83 323L11 251Z"], "\u067Em": [363, "M-11 -112L63 -112Q121 -112 145 -135Q169 -159 169 -213Q169 -239 168 -262Q167 -286 165 -309L264 -321L272 -196Q277 -112 362 -112L373 -112L373 0L361 0Q310 0 276 -19Q242 -37 221 -70Q193 -35 151 -18Q109 0 63 0L-11 0ZM167 56L238 127L167 199L96 127ZM-1 56L70 127L-1 199L-73 127ZM83 180L154 251L83 323L11 251Z"], "\u067Ef": [935, "M542 56L613 127L542 199L470 127ZM373 56L444 127L373 199L301 127ZM457 180L528 251L457 323L386 251ZM736 -309L835 -321L844 -196Q847 -153 868 -133Q889 -112 933 -112L944 -112L944 0L933 0Q877 0 841 -21Q805 -42 781 -83Q739 -39 676 -19Q612 0 504 0L423 0Q305 0 220 -21Q135 -42 90 -92Q45 -142 45 -231Q45 -270 53 -306Q62 -342 75 -375L169 -339Q161 -317 155 -290Q148 -263 148 -239Q148 -186 182 -158Q215 -131 277 -121Q339 -112 423 -112L504 -112Q617 -112 679 -132Q741 -151 741 -213Q741 -235 739 -261Q738 -287 736 -309Z"], "\u0686": [680, "M625 -319L625 -217Q531 -209 445 -186Q359 -163 292 -126Q225 -89 185 -40Q146 9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 186 -321Q164 -306 145 -281L126 -258L36 -302L50 -324Q85 -380 131 -413Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319ZM493 -87L563 -18L493 52L423 -18ZM328 -87L398 -18L328 52L258 -18ZM411 34L480 104L411 174L340 104Z"], "\u0686i": [675, "M410 56L481 127L410 199L338 127ZM241 56L313 127L241 199L169 127ZM325 180L396 251L325 323L254 251ZM-10 -112L73 -112Q144 -112 202 -127Q260 -142 320 -170Q381 -197 459 -234Q411 -252 367 -270Q323 -287 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293L636 -189Q595 -185 547 -164Q500 -144 427 -104Q364 -71 310 -48Q255 -24 199 -12Q142 0 72 0L-10 0Z"], "\u0686m": [682, "M410 56L481 127L410 199L338 127ZM241 56L313 127L241 199L169 127ZM325 180L396 251L325 323L254 251ZM636 -293L636 -190Q612 -188 584 -179Q555 -169 528 -157Q532 -128 569 -120Q606 -112 665 -112L691 -112L691 0L663 0Q567 0 516 -25Q464 -50 450 -117Q356 -66 266 -33Q175 0 72 0L-10 0L-10 -112L73 -112Q144 -112 202 -127Q259 -142 320 -170Q380 -197 459 -234Q411 -252 367 -270Q323 -288 291 -299Q258 -311 246 -311Q217 -311 195 -294Q173 -277 156 -255L138 -232L48 -276L62 -298Q95 -352 140 -386Q185 -420 246 -420Q271 -420 306 -408Q341 -396 382 -377Q423 -358 467 -340Q510 -321 553 -308Q597 -294 636 -293Z"], "\u0686f": [693, "M45 74Q45 -13 88 -83Q131 -153 210 -203Q289 -253 396 -279Q343 -302 298 -319Q253 -337 237 -337Q209 -337 185 -320Q162 -303 145 -281L126 -258L36 -302L50 -324Q83 -378 130 -412Q177 -446 238 -446Q263 -446 298 -434Q333 -421 373 -403Q413 -384 456 -365Q500 -347 542 -333Q585 -320 625 -319L625 -217Q599 -215 569 -211Q539 -208 516 -204Q517 -164 534 -144Q551 -124 584 -118Q617 -112 664 -112L703 -112L703 0L665 0Q589 0 537 -15Q485 -31 457 -71Q429 -110 427 -183Q290 -145 218 -77Q146 -9 146 70Q146 149 208 189Q270 229 380 229Q441 229 501 218Q561 206 611 184L640 288Q583 313 514 325Q446 337 378 337Q284 337 208 310Q133 283 89 225Q45 167 45 74ZM410 -45L471 17L410 78L349 17ZM264 -45L326 17L264 78L203 17ZM337 62L398 124L337 185L276 124Z"], "\u0622": [247, "M171 -745Q177 -742 184 -742Q194 -742 204 -749Q214 -756 229 -771L256 -795L306 -750L277 -722Q251 -698 232 -686Q212 -673 191 -673Q172 -673 146 -685L83 -714Q69 -720 60 -720Q40 -720 1 -681L-29 -651L-79 -696L-49 -728Q11 -790 51 -790Q64 -790 78 -785Q92 -781 108 -773ZM175 -614L175 0L71 0L71 -614Z"], "\u0622f": [269, "M103 -711Q94 -711 77 -699Q61 -688 45 -673Q30 -658 22 -650L-18 -687Q-5 -701 16 -720Q38 -740 61 -755Q83 -770 101 -770Q114 -770 133 -759Q153 -749 173 -738Q193 -727 208 -727Q217 -727 230 -736Q244 -745 257 -757Q271 -769 278 -776L318 -740Q306 -728 286 -710Q267 -693 247 -681Q227 -668 210 -668Q198 -668 177 -679Q156 -690 136 -701Q115 -711 103 -711ZM71 -614L175 -614L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -52Q71 -105 71 -214Z"], "\u0623": [247, "M73 -712Q57 -726 46 -742Q36 -758 36 -786Q36 -828 65 -856Q95 -883 133 -883Q151 -883 166 -879Q180 -875 194 -867L194 -814Q179 -822 166 -825Q152 -827 140 -827Q120 -827 102 -815Q85 -803 85 -779Q85 -765 99 -752Q112 -739 139 -743Q140 -743 141 -743Q143 -744 144 -744L211 -768L218 -716L28 -641L21 -692ZM175 -614L175 0L71 0L71 -614Z"], "\u0623f": [269, "M73 -712Q57 -726 46 -742Q36 -758 36 -786Q36 -828 65 -856Q95 -883 133 -883Q151 -883 166 -879Q180 -875 194 -867L194 -814Q179 -822 166 -825Q152 -827 140 -827Q120 -827 102 -815Q85 -803 85 -779Q85 -765 99 -752Q112 -739 139 -743Q140 -743 141 -743Q143 -744 144 -744L211 -768L218 -716L28 -641L21 -692ZM71 -614L175 -614L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -52Q71 -105 71 -214Z"], "\u0624": [455, "M172 -494Q155 -507 145 -523Q134 -540 134 -567Q134 -610 164 -637Q193 -665 231 -665Q250 -665 264 -661Q278 -657 292 -648L293 -596Q278 -604 264 -606Q251 -609 238 -609Q218 -609 201 -597Q184 -584 184 -561Q184 -547 198 -534Q211 -521 238 -524Q239 -524 240 -525Q241 -525 242 -526L310 -550L317 -498L127 -423L120 -474ZM411 -94Q411 60 326 147Q241 233 84 264L46 163Q153 143 220 99Q288 55 302 -10Q286 -5 267 -2Q248 1 232 1Q142 1 94 -38Q45 -77 45 -161Q45 -198 56 -237Q67 -275 90 -307Q112 -339 144 -359Q177 -378 219 -378Q268 -378 304 -354Q340 -331 364 -290Q387 -249 399 -198Q411 -148 411 -94ZM232 -110Q253 -110 273 -113Q293 -116 310 -121Q305 -183 283 -226Q262 -269 218 -269Q189 -269 174 -251Q158 -233 151 -208Q145 -184 145 -165Q145 -133 168 -122Q191 -110 232 -110Z"], "\u0624f": [449, "M172 -494Q155 -507 145 -523Q134 -540 134 -567Q134 -610 164 -637Q193 -665 231 -665Q250 -665 264 -661Q278 -657 292 -648L293 -596Q278 -604 264 -606Q251 -609 238 -609Q218 -609 201 -597Q184 -584 184 -561Q184 -547 198 -534Q211 -521 238 -524Q239 -524 240 -525Q241 -525 242 -526L310 -550L317 -498L127 -423L120 -474ZM218 -377Q274 -377 316 -344Q358 -311 382 -251Q406 -192 409 -112L458 -112L458 0L400 0Q386 64 350 117Q313 169 249 207Q184 245 84 264L46 163Q149 143 216 102Q283 62 301 0L237 0Q142 0 93 -39Q45 -78 45 -161Q45 -197 56 -235Q67 -273 89 -305Q111 -337 143 -357Q176 -377 218 -377ZM234 -112L310 -112Q305 -183 283 -225Q262 -267 217 -267Q189 -267 174 -250Q158 -232 151 -208Q145 -185 145 -165Q145 -134 167 -123Q190 -112 234 -112Z"], "\u0625": [247, "M70 222Q54 209 43 193Q33 177 33 149Q33 106 62 79Q92 51 130 51Q148 51 163 55Q177 60 191 68L191 120Q176 112 163 110Q149 107 137 107Q117 107 99 120Q82 132 82 155Q83 169 96 183Q109 196 136 192Q137 192 138 191Q140 191 141 190L208 167L215 218L25 293L18 243ZM176 -678L176 0L72 0L72 -678Z"], "\u0625f": [269, "M99 222Q83 209 72 193Q62 177 62 149Q62 106 91 79Q121 51 159 51Q177 51 191 55Q206 60 220 68L220 120Q205 112 192 110Q178 107 166 107Q146 107 128 120Q111 132 111 155Q111 169 125 183Q138 196 165 192Q166 192 167 191Q168 191 169 190L237 167L244 218L54 293L47 243ZM71 -678L175 -678L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -53Q71 -105 71 -215Z"], "\u0627": [247, "M175 -678L175 0L71 0L71 -678Z"], "\u0627f": [269, "M71 -678L175 -678L175 -220Q175 -159 196 -135Q217 -112 267 -112L279 -112L279 0L267 0Q167 0 119 -53Q71 -105 71 -215Z"], "\u0629": [477, "M156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179ZM307 -670L382 -596L307 -520L232 -596ZM144 -670L219 -596L144 -520L69 -596Z"], "\u0629f": [526, "M371 -707L446 -632L371 -556L297 -632ZM208 -707L283 -632L208 -556L133 -632ZM519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u062F": [489, "M165 -110Q245 -110 294 -130Q343 -150 343 -197Q343 -243 289 -295Q234 -348 136 -399L184 -498Q261 -459 320 -414Q378 -368 411 -315Q444 -262 444 -200Q444 -97 375 -49Q305 -1 172 -1Q137 -1 105 -4Q74 -7 45 -13L45 -125Q77 -118 108 -114Q139 -110 165 -110Z"], "\u062Ff": [537, "M325 -192Q325 -205 319 -225Q313 -245 307 -261L216 -464L310 -509L425 -240Q454 -173 473 -142Q493 -112 526 -112L547 -112L547 0L526 0Q470 0 440 -21Q410 -42 383 -80Q348 -40 296 -20Q244 0 167 0Q129 0 101 -4Q72 -7 45 -13L45 -125Q75 -118 104 -114Q133 -111 160 -111Q233 -111 279 -130Q325 -149 325 -192Z"], "\u0630": [489, "M182 -718L260 -640L182 -562L104 -640ZM165 -110Q245 -110 294 -130Q343 -150 343 -197Q343 -243 289 -295Q234 -348 136 -399L184 -498Q261 -459 320 -414Q378 -368 411 -315Q444 -262 444 -200Q444 -97 375 -49Q305 -1 172 -1Q137 -1 105 -4Q74 -7 45 -13L45 -125Q77 -118 108 -114Q139 -110 165 -110Z"], "\u0630f": [537, "M252 -724L330 -646L252 -568L174 -646ZM325 -192Q325 -205 319 -225Q313 -245 307 -261L216 -464L310 -509L425 -240Q454 -173 473 -142Q493 -112 526 -112L547 -112L547 0L526 0Q470 0 440 -21Q410 -42 383 -80Q348 -40 296 -20Q244 0 167 0Q129 0 101 -4Q72 -7 45 -13L45 -125Q75 -118 104 -114Q133 -111 160 -111Q233 -111 279 -130Q325 -149 325 -192Z"], "\u0631": [353, "M23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0631f": [392, "M388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u0632": [353, "M207 -531L285 -453L207 -375L129 -453ZM23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0632f": [392, "M207 -531L285 -453L207 -375L129 -453ZM388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u0648": [455, "M411 -94Q411 60 326 147Q241 233 84 264L46 163Q153 143 220 99Q288 55 302 -10Q286 -5 267 -2Q248 1 232 1Q142 1 94 -38Q45 -77 45 -161Q45 -198 56 -237Q67 -275 90 -307Q112 -339 144 -359Q177 -378 219 -378Q268 -378 304 -354Q340 -331 364 -290Q387 -249 399 -198Q411 -148 411 -94ZM232 -110Q253 -110 273 -113Q293 -116 310 -121Q305 -183 283 -226Q262 -269 218 -269Q189 -269 174 -251Q158 -233 151 -208Q145 -184 145 -165Q145 -133 168 -122Q191 -110 232 -110Z"], "\u0648f": [449, "M218 -377Q274 -377 316 -344Q358 -311 382 -251Q406 -192 409 -112L458 -112L458 0L400 0Q386 64 350 117Q313 169 249 207Q184 245 84 264L46 163Q149 143 216 102Q283 62 301 0L237 0Q142 0 93 -39Q45 -78 45 -161Q45 -197 56 -235Q67 -273 89 -305Q111 -337 143 -357Q176 -377 218 -377ZM234 -112L310 -112Q305 -183 283 -225Q262 -267 217 -267Q189 -267 174 -250Q158 -232 151 -208Q145 -185 145 -165Q145 -134 167 -123Q190 -112 234 -112Z"], "\u0698": [353, "M195 -622L267 -551L195 -479L124 -551ZM280 -498L351 -427L280 -355L208 -427ZM111 -498L183 -427L111 -355L40 -427ZM23 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292Q290 -241 299 -187Q309 -132 309 -82Q309 54 236 146Q163 237 23 264Z"], "\u0698f": [392, "M195 -622L267 -551L195 -479L124 -551ZM280 -498L351 -427L280 -355L208 -427ZM111 -498L183 -427L111 -355L40 -427ZM388 0Q360 0 339 -7Q317 -14 305 -23Q295 45 262 104Q229 164 171 205Q112 247 22 264L-15 164Q99 139 153 82Q207 25 207 -68Q207 -111 196 -161Q185 -210 168 -258L271 -292L299 -187Q309 -149 329 -131Q349 -112 383 -112L401 -112L401 0Z"], "\u06C0": [477, "M283 -843Q291 -843 306 -841Q321 -839 334 -833L324 -784Q301 -791 283 -791Q251 -791 232 -771Q213 -751 213 -730Q213 -720 217 -716Q220 -713 230 -713L276 -713Q305 -713 320 -698Q335 -683 335 -660Q335 -595 286 -562Q237 -529 164 -529Q136 -529 113 -534Q90 -539 71 -548L95 -597Q109 -590 125 -586Q142 -582 165 -582Q192 -582 220 -589Q248 -597 267 -612Q286 -627 286 -649Q286 -655 279 -657Q273 -660 264 -660L228 -660Q162 -660 162 -726Q162 -762 179 -788Q196 -814 224 -828Q252 -843 283 -843ZM156 -370L137 -387L202 -471Q264 -421 316 -374Q369 -327 400 -279Q432 -231 432 -177Q432 -96 378 -49Q324 -2 238 -2Q146 -2 95 -47Q44 -92 44 -161Q44 -220 75 -268Q105 -317 156 -370ZM331 -179Q331 -198 316 -220Q300 -242 278 -263Q255 -285 232 -303Q196 -269 171 -236Q146 -204 146 -172Q146 -146 169 -129Q192 -112 238 -112Q331 -112 331 -179Z"], "\u06C0f": [526, "M359 -854Q367 -854 382 -852Q396 -850 410 -845L399 -795Q376 -802 359 -802Q327 -802 308 -782Q289 -763 289 -741Q289 -731 292 -728Q295 -724 306 -724L352 -724Q381 -724 396 -709Q411 -694 411 -671Q411 -606 362 -573Q313 -541 240 -541Q212 -541 189 -545Q166 -550 147 -559L170 -608Q185 -601 201 -597Q218 -593 241 -593Q268 -593 296 -601Q324 -608 343 -624Q361 -639 361 -661Q361 -667 355 -669Q349 -671 340 -671L304 -671Q237 -671 237 -737Q237 -773 255 -799Q272 -825 300 -840Q328 -854 359 -854ZM519 0Q380 0 350 -120Q293 -68 220 -68Q145 -68 95 -108Q45 -149 45 -224Q45 -308 114 -363Q183 -418 298 -453L295 -477L391 -496L435 -190Q440 -153 461 -133Q481 -112 521 -112L536 -112L536 0ZM327 -253Q327 -267 324 -284L314 -352Q238 -325 193 -295Q148 -266 148 -229Q148 -203 168 -188Q188 -173 220 -173Q247 -173 271 -182Q295 -191 311 -209Q327 -227 327 -253Z"], "\u0649": [714, "M342 247Q236 247 171 207Q106 168 76 101Q45 35 45 -46Q45 -101 57 -158Q68 -216 89 -272L185 -235Q169 -188 158 -139Q147 -91 147 -47Q147 3 165 44Q183 86 226 111Q268 136 342 136Q413 136 465 119Q518 102 546 76Q575 50 575 25Q575 14 568 4Q561 -5 543 -5L464 -5Q401 -5 362 -36Q323 -67 323 -149Q323 -215 350 -272Q378 -329 429 -363Q479 -398 548 -398Q579 -398 610 -389Q642 -380 670 -360L635 -264Q612 -276 591 -281Q570 -286 549 -286Q491 -286 458 -247Q426 -207 426 -149Q426 -131 435 -124Q444 -116 465 -116L542 -116Q617 -116 644 -79Q672 -42 672 16Q672 77 634 130Q595 183 522 215Q448 247 342 247Z"], "\u0649f": [654, "M342 251Q235 251 170 212Q105 172 75 105Q45 38 45 -42Q45 -82 52 -129Q60 -177 79 -232L174 -197Q160 -151 154 -111Q148 -72 148 -41Q148 9 166 51Q184 92 226 116Q268 141 342 141Q417 141 467 124Q517 106 542 84Q567 61 567 44Q567 23 548 12Q530 0 489 0L415 0Q400 0 395 -9Q391 -19 386 -34L370 -93Q368 -101 370 -106Q372 -111 383 -111L664 -111L664 0L655 0Q660 13 662 22Q663 32 663 43Q663 94 627 142Q591 189 520 220Q448 251 342 251Z"], "\u0621": [419, "M164 -222Q164 -203 180 -181Q196 -158 225 -142Q258 -153 282 -159Q306 -166 327 -171Q349 -176 375 -180L375 -78Q309 -64 229 -35Q150 -6 57 43L41 -58Q63 -69 82 -78Q100 -87 127 -99Q98 -127 85 -157Q72 -187 72 -219Q72 -264 94 -301Q115 -338 151 -360Q187 -382 232 -382Q273 -382 303 -372Q333 -361 363 -338L331 -257Q306 -270 284 -276Q262 -283 239 -283Q209 -283 187 -265Q164 -246 164 -222Z"], "\u0640": [276, "M-10 -112L286 -112L286 0L-10 0Z"], "\u0644\u0627": [581, "M142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0627f": [608, "M298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0622": [581, "M103 -740Q94 -740 77 -728Q61 -716 45 -702Q30 -687 22 -679L-18 -715Q-5 -729 16 -749Q38 -769 61 -784Q83 -799 101 -799Q114 -799 133 -788Q153 -777 173 -766Q193 -755 208 -755Q217 -755 230 -765Q244 -774 257 -786Q271 -797 278 -805L318 -769Q306 -756 286 -739Q267 -722 247 -709Q227 -697 210 -697Q198 -697 177 -708Q156 -719 136 -729Q115 -740 103 -740ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0622f": [608, "M103 -740Q94 -740 77 -728Q61 -716 45 -702Q30 -687 22 -679L-18 -715Q-5 -729 16 -749Q38 -769 61 -784Q83 -799 101 -799Q114 -799 133 -788Q153 -777 173 -766Q193 -755 208 -755Q217 -755 230 -765Q244 -774 257 -786Q271 -797 278 -805L318 -769Q306 -756 286 -739Q267 -722 247 -709Q227 -697 210 -697Q198 -697 177 -708Q156 -719 136 -729Q115 -740 103 -740ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0623": [581, "M41 -731Q24 -745 14 -761Q3 -777 3 -805Q3 -847 33 -875Q63 -902 101 -902Q119 -902 133 -898Q147 -894 162 -886L162 -833Q147 -841 134 -844Q120 -846 107 -846Q87 -846 70 -834Q53 -822 53 -798Q53 -784 67 -771Q80 -758 107 -762Q108 -762 109 -762Q110 -763 111 -763L179 -787L186 -735L-4 -660L-11 -711ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0623f": [608, "M41 -731Q24 -745 14 -761Q3 -777 3 -805Q3 -847 33 -875Q63 -902 101 -902Q119 -902 133 -898Q147 -894 162 -886L162 -833Q147 -841 134 -844Q120 -846 107 -846Q87 -846 70 -834Q53 -822 53 -798Q53 -784 67 -771Q80 -758 107 -762Q108 -762 109 -762Q110 -763 111 -763L179 -787L186 -735L-4 -660L-11 -711ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u0644\u0625": [581, "M131 223Q114 209 104 193Q93 177 93 149Q93 107 123 79Q152 52 190 52Q209 52 223 56Q237 60 251 68L252 121Q237 113 223 110Q210 108 197 108Q177 108 160 120Q143 132 143 156Q143 170 156 183Q170 196 197 192Q198 192 199 192Q200 191 201 191L269 167L276 219L86 294L79 243ZM142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q182 -106 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Q347 -145 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -319Q510 -220 481 -157Q451 -95 400 -61Q349 -26 282 -13Q216 0 142 0Z"], "\u0644\u0625f": [608, "M131 223Q114 209 104 193Q93 177 93 149Q93 107 123 79Q152 52 190 52Q209 52 223 56Q237 60 251 68L252 121Q237 113 223 110Q210 108 197 108Q177 108 160 120Q143 132 143 156Q143 170 156 183Q170 196 197 192Q198 192 199 192Q200 191 201 191L269 167L276 219L86 294L79 243ZM298 -127Q348 -144 377 -188Q406 -232 406 -323L406 -678L510 -678L510 -297Q510 -243 518 -201Q525 -159 545 -135Q564 -112 600 -112L618 -112L618 0L599 0Q535 0 498 -30Q461 -60 443 -111Q399 -56 321 -28Q242 0 142 0Q119 0 96 -1Q73 -3 49 -5L49 -111Q80 -109 105 -108Q130 -106 151 -106Q167 -106 178 -107Q190 -107 198 -108Q198 -108 193 -138Q188 -167 176 -219Q165 -270 147 -335Q129 -401 105 -473Q81 -546 49 -617L145 -660Q176 -585 201 -510Q226 -434 244 -366Q262 -297 274 -244Q286 -190 292 -159Q298 -127 298 -127Z"], "\u06F0": [433, "M62 -233Q62 -276 82 -312Q103 -347 138 -367Q173 -388 216 -388Q259 -388 294 -367Q330 -347 350 -312Q371 -276 371 -233Q371 -190 350 -155Q330 -120 294 -99Q259 -79 216 -79Q173 -79 138 -99Q103 -120 82 -155Q62 -190 62 -233ZM150 -233Q150 -206 169 -187Q188 -169 216 -169Q244 -169 263 -187Q282 -206 282 -233Q282 -261 263 -280Q244 -298 216 -298Q188 -298 169 -280Q150 -261 150 -233Z"], "\u06F1": [299, "M230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L137 -661Q190 -543 210 -407Q230 -271 230 -104Z"], "\u06F2": [534, "M485 -652Q487 -633 488 -612Q489 -592 489 -572Q489 -506 472 -455Q456 -404 416 -375Q376 -346 307 -346Q290 -346 266 -348Q242 -350 217 -356Q226 -288 228 -225Q230 -163 230 -104L230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L136 -661Q149 -628 159 -603Q169 -579 181 -546Q201 -495 226 -475Q251 -456 304 -456Q354 -456 372 -486Q391 -516 391 -556Q391 -580 388 -601Q386 -623 382 -643Z"], "\u06F3": [669, "M477 -346Q444 -346 413 -358Q383 -371 366 -397Q349 -372 320 -359Q291 -346 267 -346Q255 -346 243 -346Q231 -347 218 -351Q223 -301 226 -261Q228 -220 229 -183Q230 -146 230 -104L230 0L124 0L124 -105Q124 -273 106 -399Q87 -525 39 -625L136 -661Q152 -621 163 -591Q174 -561 190 -522Q201 -496 216 -476Q230 -457 262 -456Q294 -456 307 -478Q320 -500 320 -556L321 -623L412 -627L415 -565Q417 -500 431 -478Q444 -456 474 -456Q495 -456 507 -471Q518 -486 522 -509Q527 -533 527 -558Q527 -581 524 -603Q521 -626 518 -643L621 -652Q625 -613 625 -572Q625 -513 612 -461Q598 -409 566 -377Q533 -346 477 -346Z"], "\u06F4": [582, "M406 -551Q359 -551 333 -516Q307 -481 307 -438Q307 -417 340 -406Q373 -395 417 -395Q449 -395 481 -401Q514 -408 539 -420L553 -315Q516 -300 480 -294Q444 -289 414 -289Q359 -289 305 -305Q252 -321 217 -351Q226 -280 228 -216Q230 -152 230 -102L230 0L124 0L124 -104Q124 -271 106 -398Q87 -525 38 -625L137 -661L179 -545Q196 -499 204 -484Q211 -469 221 -461Q222 -512 244 -556Q266 -601 306 -628Q346 -656 401 -656Q450 -656 480 -641Q510 -627 532 -610L498 -520Q477 -533 456 -542Q435 -551 406 -551Z"], "\u06F5": [601, "M301 -67Q287 -33 258 -17Q230 0 194 0Q122 0 84 -46Q46 -91 46 -175Q46 -234 70 -297Q94 -359 134 -423Q173 -487 220 -550L191 -579L255 -665Q366 -566 431 -479Q497 -392 526 -316Q555 -240 555 -175Q555 -92 518 -46Q481 0 409 0Q376 0 345 -17Q315 -33 301 -67ZM148 -175Q148 -145 162 -127Q176 -109 197 -109Q224 -109 239 -134Q253 -159 264 -216L335 -216Q345 -158 361 -134Q377 -109 405 -109Q428 -109 440 -126Q452 -144 452 -175Q452 -248 409 -325Q366 -402 298 -475Q227 -383 188 -308Q148 -234 148 -175Z"], "\u06F6": [498, "M216 -277Q138 -293 94 -333Q50 -374 50 -438Q50 -495 75 -545Q101 -594 147 -625Q194 -655 258 -655Q298 -655 330 -643Q361 -630 389 -609L355 -516Q335 -527 313 -538Q291 -548 263 -548Q235 -548 210 -533Q185 -519 169 -496Q153 -473 153 -446Q153 -417 195 -396Q237 -375 302 -369Q303 -369 305 -370Q308 -371 309 -372Q344 -394 371 -411Q398 -429 436 -448L464 -346Q365 -290 288 -200Q211 -111 144 17L49 -22Q85 -99 129 -162Q173 -225 216 -277Z"], "\u06F7": [600, "M249 0Q229 -129 191 -245Q154 -362 111 -455Q67 -549 30 -609L126 -662Q154 -610 188 -538Q221 -465 251 -381Q281 -297 300 -211Q317 -293 348 -377Q378 -462 412 -536Q445 -610 474 -662L570 -609Q533 -549 489 -455Q446 -362 408 -245Q371 -129 351 0Z"], "\u06F8": [600, "M249 -638L351 -638Q371 -509 408 -393Q446 -276 489 -183Q533 -89 570 -29L474 23Q445 -28 412 -103Q378 -177 348 -261Q317 -346 300 -427Q281 -342 251 -258Q221 -173 188 -101Q154 -28 126 23L30 -29Q67 -89 111 -183Q154 -277 191 -393Q229 -510 249 -638Z"], "\u06F9": [491, "M233 -286Q175 -286 132 -299Q89 -313 66 -348Q42 -383 42 -446Q42 -481 53 -518Q65 -555 87 -587Q109 -619 142 -638Q174 -658 217 -658Q290 -658 331 -618Q372 -579 390 -508Q408 -437 410 -342Q411 -313 412 -270Q413 -227 414 -179Q415 -131 416 -84Q417 -38 419 0L313 0Q313 -49 311 -105Q310 -161 309 -211Q309 -262 308 -294Q291 -291 271 -288Q250 -286 233 -286ZM229 -393Q248 -393 270 -395Q292 -398 305 -402Q303 -441 294 -475Q285 -509 267 -530Q248 -551 216 -551Q188 -551 171 -533Q155 -514 148 -490Q141 -465 141 -446Q141 -417 160 -405Q179 -393 229 -393Z"], "A": [663, "M527 0L469 -167L194 -167L137 0L8 0L276 -711L387 -711L656 0ZM228 -264L436 -264L332 -565Z"], "B": [631, "M333 0L72 0L72 -711L313 -711Q431 -711 497 -665Q563 -618 563 -519Q563 -470 537 -430Q511 -391 459 -370Q521 -354 551 -308Q581 -263 581 -207Q581 -105 515 -53Q450 0 333 0ZM313 -613L195 -613L195 -411L315 -411Q375 -411 408 -437Q440 -463 440 -512Q440 -566 410 -590Q379 -613 313 -613ZM458 -208Q458 -260 430 -291Q402 -321 339 -321L195 -321L195 -97L333 -97Q396 -97 427 -128Q458 -158 458 -208Z"], "C": [653, "M492 -231L614 -231Q608 -162 575 -107Q542 -52 482 -21Q422 10 336 10Q248 10 184 -31Q120 -73 85 -148Q50 -224 50 -326L50 -385Q50 -487 85 -563Q121 -638 186 -679Q251 -721 340 -721Q425 -721 484 -689Q542 -658 575 -603Q608 -548 615 -477L493 -477Q485 -545 451 -584Q417 -623 340 -623Q257 -623 215 -561Q173 -499 173 -386L173 -326Q173 -218 212 -153Q250 -88 336 -88Q415 -88 449 -125Q484 -162 492 -231Z"], "D": [653, "M279 0L72 0L72 -711L283 -711Q378 -711 450 -669Q521 -627 562 -552Q603 -476 603 -374L603 -336Q603 -234 562 -159Q522 -83 449 -42Q376 0 279 0ZM283 -613L195 -613L195 -97L279 -97Q378 -97 429 -161Q479 -225 479 -336L479 -375Q479 -490 429 -552Q378 -613 283 -613Z"], "E": [565, "M538 -97L538 0L72 0L72 -711L535 -711L535 -613L195 -613L195 -414L488 -414L488 -318L195 -318L195 -97Z"], "F": [551, "M485 -400L485 -303L195 -303L195 0L72 0L72 -711L525 -711L525 -613L195 -613L195 -400Z"], "G": [681, "M618 -363L618 -92Q603 -72 571 -48Q540 -24 487 -7Q434 10 355 10Q266 10 198 -30Q129 -70 91 -147Q52 -223 52 -331L52 -380Q52 -488 88 -564Q123 -640 189 -680Q255 -721 345 -721Q433 -721 490 -692Q548 -663 579 -611Q610 -560 618 -494L498 -494Q489 -550 455 -587Q421 -624 347 -624Q262 -624 219 -560Q176 -497 176 -381L176 -331Q176 -214 225 -151Q273 -87 360 -87Q423 -87 453 -102Q483 -117 496 -131L496 -272L348 -272L348 -363Z"], "H": [709, "M195 -711L195 -414L514 -414L514 -711L636 -711L636 0L514 0L514 -317L195 -317L195 0L72 0L72 -711Z"], "I": [283, "M203 -711L203 0L81 0L81 -711Z"], "J": [556, "M365 -213L365 -711L487 -711L487 -213Q487 -143 457 -93Q426 -43 374 -17Q322 10 255 10Q188 10 135 -13Q83 -36 53 -83Q23 -131 23 -204L146 -204Q146 -141 176 -114Q206 -87 255 -87Q303 -87 334 -120Q365 -152 365 -213Z"], "K": [632, "M490 0L276 -308L195 -221L195 0L72 0L72 -711L195 -711L195 -374L266 -461L473 -711L622 -711L357 -396L636 0Z"], "L": [540, "M518 -97L518 0L72 0L72 -711L195 -711L195 -97Z"], "M": [875, "M72 -711L231 -711L437 -163L642 -711L802 -711L802 0L679 0L679 -236L691 -553L480 0L393 0L182 -553L194 -236L194 0L72 0Z"], "N": [709, "M636 -711L636 0L514 0L195 -509L195 0L72 0L72 -711L195 -711L515 -201L515 -711Z"], "O": [689, "M639 -375L639 -336Q639 -229 602 -151Q565 -74 499 -32Q433 10 345 10Q258 10 192 -32Q125 -74 87 -151Q49 -229 49 -336L49 -375Q49 -482 87 -560Q125 -637 191 -679Q257 -721 344 -721Q432 -721 499 -679Q565 -637 602 -560Q639 -482 639 -375ZM517 -336L517 -376Q517 -495 471 -558Q426 -621 344 -621Q264 -621 218 -558Q172 -495 172 -376L172 -336Q172 -217 219 -153Q265 -90 345 -90Q427 -90 472 -153Q517 -217 517 -336Z"], "P": [638, "M342 -265L195 -265L195 0L72 0L72 -711L342 -711Q425 -711 482 -682Q540 -653 571 -602Q601 -551 601 -485Q601 -382 533 -324Q466 -265 342 -265ZM342 -613L195 -613L195 -362L342 -362Q415 -362 446 -397Q478 -431 478 -484Q478 -518 464 -548Q450 -577 420 -595Q391 -613 342 -613Z"], "Q": [689, "M637 -375L637 -336Q637 -235 604 -161Q572 -86 514 -43L636 54L556 124L406 3Q376 10 343 10Q256 10 189 -32Q123 -74 85 -151Q47 -229 47 -336L47 -375Q47 -482 84 -560Q122 -637 188 -679Q255 -721 342 -721Q430 -721 497 -679Q563 -637 600 -560Q637 -482 637 -375ZM514 -336L514 -376Q514 -495 469 -558Q424 -621 342 -621Q262 -621 216 -558Q170 -495 170 -376L170 -336Q170 -217 216 -153Q263 -90 343 -90Q425 -90 469 -153Q514 -217 514 -336Z"], "R": [629, "M478 0L334 -274L195 -274L195 0L72 0L72 -711L324 -711Q445 -711 512 -656Q580 -602 580 -497Q580 -425 545 -376Q510 -328 449 -303L609 -6L609 0ZM324 -613L195 -613L195 -372L326 -372Q392 -372 425 -406Q458 -439 458 -491Q458 -547 425 -580Q393 -613 324 -613Z"], "S": [605, "M446 -183Q446 -212 434 -233Q421 -254 388 -272Q355 -290 293 -309Q226 -329 173 -357Q120 -385 89 -426Q59 -467 59 -525Q59 -583 91 -626Q123 -670 180 -696Q237 -721 312 -721Q392 -721 449 -691Q506 -662 537 -613Q568 -563 568 -504L446 -504Q446 -556 413 -590Q379 -625 311 -625Q245 -625 213 -596Q181 -567 181 -525Q181 -485 219 -458Q256 -432 334 -409Q453 -374 511 -322Q569 -270 569 -184Q569 -124 538 -81Q506 -37 449 -14Q393 10 316 10Q265 10 215 -4Q166 -18 125 -46Q84 -74 61 -116Q37 -158 37 -215L159 -215Q159 -169 180 -141Q201 -112 237 -99Q272 -86 316 -86Q380 -86 413 -113Q446 -140 446 -183Z"], "T": [609, "M588 -711L588 -613L365 -613L365 0L243 0L243 -613L22 -613L22 -711Z"], "U": [654, "M471 -711L593 -711L593 -236Q593 -155 558 -100Q523 -45 463 -18Q403 10 328 10Q251 10 191 -18Q131 -45 97 -100Q63 -155 63 -236L63 -711L185 -711L185 -236Q185 -159 223 -123Q262 -87 328 -87Q394 -87 433 -123Q471 -159 471 -236Z"], "V": [646, "M143 -711L322 -150L503 -711L638 -711L383 0L262 0L8 -711Z"], "W": [880, "M145 -711L256 -181L392 -711L495 -711L630 -180L740 -711L862 -711L698 0L579 0L444 -515L307 0L188 0L23 -711Z"], "X": [631, "M166 -711L316 -452L467 -711L608 -711L394 -359L614 0L471 0L316 -264L162 0L19 0L239 -359L24 -711Z"], "Y": [611, "M140 -711L305 -372L470 -711L606 -711L367 -262L367 0L243 0L243 -262L4 -711Z"], "Z": [603, "M569 -97L569 0L39 0L39 -78L410 -613L42 -613L42 -711L558 -711L558 -635L188 -97Z"], "a": [539, "M376 0Q367 -20 362 -52Q339 -27 304 -9Q269 10 221 10Q169 10 128 -11Q88 -31 65 -67Q42 -103 42 -147Q42 -231 105 -276Q167 -321 283 -321L358 -321L358 -358Q358 -400 335 -425Q313 -450 265 -450Q222 -450 197 -429Q171 -408 171 -376L54 -376Q54 -418 81 -455Q107 -492 156 -515Q205 -538 271 -538Q331 -538 377 -518Q423 -498 450 -458Q477 -417 477 -357L477 -122Q477 -50 497 -8L497 0ZM244 -83Q286 -83 316 -104Q346 -124 358 -148L358 -249L292 -249Q226 -249 193 -225Q160 -201 160 -159Q160 -126 182 -105Q204 -83 244 -83Z"], "b": [562, "M523 -269L523 -259Q523 -181 500 -120Q477 -60 431 -25Q386 10 318 10Q270 10 234 -8Q198 -26 173 -59L167 0L61 0L61 -750L179 -750L179 -476Q203 -506 238 -522Q272 -538 317 -538Q385 -538 431 -504Q477 -470 500 -409Q523 -349 523 -269ZM406 -259L406 -269Q406 -316 395 -356Q384 -396 359 -419Q333 -443 288 -443Q246 -443 219 -424Q193 -405 179 -374L179 -155Q193 -124 220 -104Q247 -85 289 -85Q333 -85 359 -108Q384 -131 395 -171Q406 -210 406 -259Z"], "c": [522, "M276 -84Q320 -84 350 -109Q380 -134 382 -175L493 -175Q491 -123 462 -81Q433 -40 385 -15Q336 10 278 10Q197 10 144 -26Q91 -62 64 -122Q38 -183 38 -255L38 -272Q38 -346 64 -406Q91 -466 144 -502Q197 -538 277 -538Q341 -538 389 -513Q437 -488 464 -443Q491 -398 493 -339L382 -339Q380 -383 352 -414Q324 -444 276 -444Q229 -444 202 -419Q176 -395 166 -355Q156 -316 156 -272L156 -255Q156 -212 166 -173Q176 -133 202 -109Q229 -84 276 -84Z"], "d": [563, "M39 -258L39 -269Q39 -349 64 -410Q89 -470 135 -504Q182 -538 247 -538Q291 -538 324 -522Q358 -507 383 -478L383 -750L501 -750L501 0L394 0L388 -57Q363 -25 327 -8Q292 10 246 10Q182 10 135 -25Q89 -60 64 -121Q39 -181 39 -258ZM157 -269L157 -258Q157 -210 169 -171Q181 -132 207 -109Q233 -85 275 -85Q315 -85 342 -104Q368 -122 383 -152L383 -377Q368 -407 342 -425Q316 -443 276 -443Q234 -443 208 -420Q181 -396 169 -356Q157 -317 157 -269Z"], "e": [536, "M293 10Q215 10 158 -24Q101 -58 70 -115Q40 -173 40 -246L40 -266Q40 -349 71 -410Q102 -471 156 -505Q211 -538 279 -538Q355 -538 405 -505Q455 -472 480 -414Q505 -355 505 -279L505 -229L158 -229Q163 -166 200 -125Q237 -83 300 -83Q343 -83 376 -101Q409 -118 434 -149L496 -89Q470 -51 420 -21Q371 10 293 10ZM279 -444Q229 -444 199 -409Q169 -375 161 -313L389 -313L389 -323Q388 -354 376 -382Q365 -410 342 -427Q318 -444 279 -444Z"], "f": [353, "M220 0L102 0L102 -442L21 -442L21 -528L102 -528L102 -579Q102 -667 151 -714Q201 -760 286 -760Q304 -760 321 -758Q338 -755 354 -751L351 -661Q332 -665 305 -665Q265 -665 242 -643Q220 -621 220 -579L220 -528L329 -528L329 -442L220 -442Z"], "g": [567, "M40 -258L40 -269Q40 -349 66 -410Q91 -470 139 -504Q186 -538 251 -538Q300 -538 335 -521Q370 -505 394 -475L399 -528L506 -528L506 -15Q506 57 476 106Q445 156 391 182Q337 208 266 208Q235 208 198 200Q162 191 127 172Q93 152 70 121L125 52Q153 85 188 101Q222 117 259 117Q319 117 354 83Q388 50 388 -12L388 -50Q363 -21 329 -6Q295 10 250 10Q186 10 139 -25Q91 -60 66 -121Q40 -181 40 -258ZM158 -269L158 -258Q158 -210 171 -171Q184 -132 210 -109Q237 -85 280 -85Q321 -85 347 -103Q373 -120 388 -149L388 -381Q373 -410 347 -427Q321 -443 281 -443Q238 -443 211 -420Q184 -396 171 -356Q158 -317 158 -269Z"], "h": [556, "M177 -750L177 -467Q204 -500 241 -519Q279 -538 325 -538Q403 -538 450 -493Q497 -447 497 -339L497 0L379 0L379 -340Q379 -397 354 -420Q330 -443 285 -443Q246 -443 219 -425Q192 -407 177 -377L177 0L60 0L60 -750Z"], "i": [255, "M61 -667Q61 -694 78 -712Q96 -729 128 -729Q159 -729 177 -712Q195 -694 195 -667Q195 -641 177 -623Q159 -605 128 -605Q96 -605 78 -623Q61 -641 61 -667ZM187 -528L187 0L68 0L68 -528Z"], "j": [251, "M56 -667Q56 -694 74 -712Q92 -729 124 -729Q155 -729 173 -712Q191 -694 191 -667Q191 -641 173 -623Q155 -605 124 -605Q92 -605 74 -623Q56 -641 56 -667ZM66 -528L185 -528L185 46Q185 127 143 170Q102 213 23 213Q-11 213 -42 205L-41 113Q-21 118 2 118Q34 118 50 101Q66 84 66 46Z"], "k": [521, "M391 0L233 -228L179 -173L179 0L61 0L61 -750L179 -750L179 -316L216 -362L365 -528L507 -528L309 -309L527 0Z"], "l": [255, "M187 -750L187 0L68 0L68 -750Z"], "m": [871, "M282 -443Q243 -443 217 -426Q192 -409 178 -380L178 0L61 0L61 -528L171 -528L175 -469Q202 -501 240 -520Q279 -538 330 -538Q379 -538 417 -518Q455 -499 475 -455Q500 -493 542 -515Q583 -538 638 -538Q718 -538 764 -493Q811 -447 811 -342L811 0L692 0L692 -342Q692 -402 667 -423Q642 -443 598 -443Q557 -443 531 -421Q504 -399 494 -365Q494 -359 494 -352L494 0L376 0L376 -342Q376 -399 351 -421Q325 -443 282 -443Z"], "n": [557, "M285 -443Q248 -443 220 -425Q193 -406 177 -375L177 0L60 0L60 -528L170 -528L174 -465Q202 -500 241 -519Q281 -538 329 -538Q406 -538 451 -494Q497 -449 497 -341L497 0L379 0L379 -342Q379 -398 355 -421Q331 -443 285 -443Z"], "o": [567, "M38 -258L38 -270Q38 -346 67 -407Q96 -468 151 -503Q206 -538 283 -538Q361 -538 416 -503Q471 -468 500 -407Q529 -346 529 -270L529 -258Q529 -182 500 -121Q471 -61 416 -25Q361 10 284 10Q207 10 152 -25Q97 -61 67 -121Q38 -182 38 -258ZM156 -270L156 -258Q156 -210 169 -171Q183 -131 211 -108Q239 -84 284 -84Q328 -84 356 -108Q384 -131 398 -171Q412 -210 412 -258L412 -270Q412 -316 398 -356Q385 -396 356 -420Q328 -444 283 -444Q239 -444 211 -420Q183 -396 169 -356Q156 -316 156 -270Z"], "p": [562, "M523 -269L523 -259Q523 -182 499 -121Q476 -61 430 -25Q384 10 318 10Q273 10 238 -6Q204 -21 179 -49L179 203L61 203L61 -528L169 -528L174 -473Q200 -504 235 -521Q271 -538 317 -538Q384 -538 430 -504Q476 -471 499 -410Q523 -350 523 -269ZM405 -259L405 -269Q405 -317 393 -357Q381 -396 354 -420Q328 -443 285 -443Q245 -443 219 -426Q193 -409 179 -380L179 -147Q193 -119 219 -102Q245 -84 286 -84Q329 -84 355 -108Q381 -132 393 -172Q405 -211 405 -259Z"], "q": [566, "M39 -259L39 -269Q39 -350 63 -410Q88 -471 135 -504Q181 -538 248 -538Q294 -538 329 -521Q364 -504 389 -474L396 -528L501 -528L501 203L382 203L382 -47Q357 -20 324 -5Q290 10 247 10Q181 10 135 -25Q88 -60 63 -121Q39 -182 39 -259ZM157 -269L157 -259Q157 -211 169 -171Q181 -131 208 -108Q234 -84 276 -84Q315 -84 341 -101Q367 -118 382 -146L382 -384Q367 -412 341 -428Q315 -444 277 -444Q234 -444 208 -421Q181 -397 169 -357Q157 -317 157 -269Z"], "r": [354, "M340 -532L339 -422Q316 -426 292 -426Q248 -426 220 -409Q192 -391 179 -360L179 0L61 0L61 -528L173 -528L177 -466Q196 -500 227 -519Q257 -538 298 -538Q309 -538 322 -536Q334 -534 340 -532Z"], "s": [515, "M357 -143Q357 -161 348 -175Q339 -189 315 -201Q290 -213 242 -223Q158 -241 105 -277Q53 -313 53 -379Q53 -422 78 -458Q103 -494 148 -516Q194 -538 257 -538Q323 -538 371 -516Q418 -494 444 -456Q469 -418 469 -371L352 -371Q352 -402 328 -427Q304 -451 257 -451Q212 -451 190 -431Q168 -411 168 -384Q168 -357 190 -341Q213 -325 277 -311Q368 -292 420 -256Q472 -221 472 -149Q472 -103 446 -67Q419 -31 371 -10Q323 10 258 10Q186 10 136 -16Q87 -42 61 -82Q36 -123 36 -166L149 -166Q151 -133 168 -114Q184 -94 209 -86Q233 -77 260 -77Q307 -77 332 -96Q357 -115 357 -143Z"], "t": [333, "M303 -528L303 -442L208 -442L208 -146Q208 -109 224 -98Q240 -87 265 -87Q277 -87 289 -88Q300 -90 307 -91L307 -1Q292 3 273 6Q254 10 229 10Q168 10 129 -24Q91 -57 91 -139L91 -442L5 -442L5 -528L91 -528L91 -658L208 -658L208 -528Z"], "u": [556, "M385 0L382 -54Q358 -24 321 -7Q284 10 233 10Q155 10 106 -36Q58 -82 58 -187L58 -528L176 -528L176 -186Q176 -128 201 -107Q227 -85 262 -85Q308 -85 336 -103Q364 -120 378 -149L378 -528L497 -528L497 0Z"], "v": [496, "M133 -528L249 -147L362 -528L484 -528L300 0L195 0L11 -528Z"], "w": [742, "M132 -528L217 -161L326 -528L414 -528L524 -158L608 -528L723 -528L580 0L482 0L370 -368L258 0L160 0L17 -528Z"], "x": [503, "M150 -528L251 -353L354 -528L483 -528L323 -269L489 0L360 0L252 -183L145 0L15 0L181 -269L21 -528Z"], "y": [490, "M133 -528L248 -167L357 -528L483 -528L271 81Q262 107 244 138Q226 169 193 191Q161 213 108 213Q92 213 78 211Q63 208 51 205L50 115Q56 116 63 116Q70 117 74 117Q118 117 140 100Q163 84 176 45L193 -1L6 -528Z"], "z": [503, "M469 -94L469 0L40 0L40 -76L310 -435L45 -435L45 -528L458 -528L458 -455L187 -94Z"], " ": [260, ""], ".": [286, "M67 -74Q67 -105 90 -127Q112 -148 143 -148Q175 -148 197 -127Q219 -105 219 -74Q219 -43 197 -21Q174 0 143 0Q111 0 89 -21Q67 -42 67 -74Z"], ",": [224, "M171 -113L170 -29Q170 21 146 73Q121 125 80 160L17 124Q37 90 52 56Q66 21 66 -25L66 -113Z"], ":": [286, "M67 -362Q67 -394 90 -415Q112 -437 143 -437Q175 -437 197 -415Q219 -394 219 -362Q219 -331 197 -309Q174 -288 143 -288Q111 -288 89 -309Q67 -330 67 -362ZM67 -75Q67 -106 90 -127Q112 -149 143 -149Q175 -149 197 -127Q219 -106 219 -75Q219 -43 197 -22Q174 0 143 0Q111 0 89 -22Q67 -43 67 -75Z"], ";": [240, "M55 -490Q55 -521 77 -543Q100 -564 131 -564Q163 -564 185 -543Q207 -521 207 -490Q207 -459 184 -438Q162 -416 131 -416Q99 -416 77 -437Q55 -458 55 -490ZM179 -113L179 -29Q179 21 154 73Q129 125 88 160L25 124Q45 90 60 56Q75 21 75 -25L75 -113Z"], "\u061B": [286, "M229 -499Q197 -470 178 -440Q158 -410 156 -369Q188 -366 203 -348Q217 -331 217 -299Q217 -265 198 -246Q180 -226 146 -226Q103 -226 83 -250Q63 -273 63 -313Q63 -385 96 -440Q128 -496 181 -537ZM67 -74Q67 -105 90 -127Q112 -148 143 -148Q175 -148 197 -127Q219 -105 219 -74Q219 -43 197 -21Q174 0 143 0Q111 0 89 -21Q67 -42 67 -74Z"], "\u060C": [286, "M229 -272Q197 -244 178 -214Q158 -184 156 -143Q188 -140 203 -122Q217 -104 217 -73Q217 -39 198 -20Q180 0 146 0Q103 0 83 -24Q63 -47 63 -87Q63 -159 96 -214Q128 -270 181 -311Z"], "\u061F": [431, "M42 -498Q42 -551 69 -591Q96 -631 140 -654Q185 -676 236 -676Q275 -676 316 -661Q357 -646 393 -613L345 -524Q320 -546 292 -556Q265 -565 240 -565Q202 -565 174 -546Q147 -527 147 -496Q147 -474 161 -457Q176 -439 197 -421Q218 -403 239 -379Q260 -355 275 -322Q289 -289 289 -240L289 -225L186 -225L186 -240Q186 -283 171 -309Q156 -335 135 -353Q114 -370 92 -388Q71 -405 56 -431Q42 -456 42 -498ZM161 -75Q161 -106 183 -127Q206 -149 237 -149Q269 -149 291 -127Q313 -106 313 -75Q313 -43 291 -22Q269 0 237 0Q205 0 183 -22Q161 -43 161 -75Z"], "?": [486, "M281 -209L172 -209Q172 -255 180 -286Q187 -317 204 -342Q221 -368 250 -396Q284 -428 307 -457Q331 -485 331 -528Q331 -574 308 -599Q285 -624 241 -624Q205 -624 176 -603Q147 -581 146 -533L29 -533Q30 -595 58 -637Q86 -678 134 -699Q182 -721 241 -721Q339 -721 394 -671Q449 -621 449 -532Q449 -489 432 -454Q415 -419 387 -389Q360 -359 328 -330Q301 -305 291 -276Q281 -247 281 -209ZM162 -57Q162 -84 180 -102Q198 -120 229 -120Q261 -120 279 -102Q297 -84 297 -57Q297 -31 279 -12Q261 6 229 6Q198 6 180 -12Q162 -31 162 -57Z"], "!": [282, "M83 -680L201 -680L190 -225L95 -225ZM65 -75Q65 -106 88 -127Q110 -149 141 -149Q173 -149 195 -127Q217 -106 217 -75Q217 -43 195 -22Q173 0 141 0Q109 0 87 -22Q65 -43 65 -75Z"], "(": [347, "M168 -289Q168 -200 186 -114Q204 -28 240 41Q275 110 329 151L305 218Q250 191 206 140Q162 89 130 22Q98 -46 81 -125Q64 -204 64 -288Q64 -372 81 -451Q98 -530 130 -598Q162 -666 206 -717Q250 -768 305 -795L329 -728Q275 -688 240 -619Q204 -549 186 -464Q168 -378 168 -289Z"], ")": [347, "M179 -289Q179 -378 161 -464Q143 -549 107 -619Q72 -688 19 -728L42 -795Q97 -768 141 -717Q186 -666 217 -598Q249 -531 266 -452Q283 -373 283 -289Q283 -205 266 -125Q249 -46 217 21Q186 89 141 140Q97 191 42 218L19 151Q72 110 107 41Q143 -28 161 -114Q179 -200 179 -289Z"], "[": [271, "M263 -729L183 -729L183 68L263 68L263 159L73 159L73 -820L263 -820Z"], "]": [271, "M5 -820L195 -820L195 159L5 159L5 68L86 68L86 -729L5 -729Z"], "\xAB": [461, "M229 -40L172 14Q108 -60 77 -118Q45 -177 45 -231Q45 -287 77 -345Q108 -403 172 -477L229 -422Q186 -360 164 -316Q142 -272 142 -231Q142 -191 164 -147Q186 -103 229 -40ZM411 -40L354 14Q290 -60 258 -118Q226 -176 226 -231Q226 -287 258 -345Q290 -403 354 -477L411 -422Q367 -360 345 -316Q323 -272 323 -231Q323 -191 345 -147Q367 -103 411 -40Z"], "\xBB": [461, "M231 -40Q275 -103 297 -147Q319 -191 319 -231Q319 -272 297 -316Q275 -360 231 -422L289 -477Q353 -403 384 -345Q415 -287 415 -231Q415 -177 384 -118Q353 -60 289 14ZM50 -40Q94 -103 115 -147Q137 -191 137 -231Q137 -272 115 -316Q94 -360 50 -422L107 -477Q171 -403 203 -345Q235 -287 235 -231Q235 -176 203 -118Q171 -60 107 14Z"], "-": [474, "M411 -208L63 -208L63 -299L411 -299Z"], "\u2013": [657, "M593 -208L64 -208L64 -298L593 -298Z"], "\u2014": [781, "M717 -208L64 -208L64 -298L717 -298Z"], "_": [448, "M446 0L446 92L1 92L1 0Z"], "/": [390, "M92 61L0 61L277 -711L369 -711Z"], "\\": [417, "M306 61L9 -711L126 -711L423 61Z"], "+": [543, "M318 -208L318 -26L226 -26L226 -208L63 -208L63 -300L226 -300L226 -468L318 -468L318 -300L480 -300L480 -208Z"], "\u2212": [474, "M411 -208L63 -208L63 -299L411 -299Z"], "\xD7": [513, "M191 -251L62 -384L126 -450L256 -317L387 -450L451 -384L321 -251L452 -119L387 -52L256 -186L125 -52L61 -119Z"], "\xF7": [576, "M224 -424Q224 -452 243 -471Q263 -491 290 -491Q317 -491 336 -471Q355 -452 355 -424Q355 -397 336 -378Q317 -359 290 -359Q263 -359 243 -378Q224 -397 224 -424ZM63 -209L63 -301L513 -301L513 -209ZM224 -83Q224 -110 243 -130Q263 -149 290 -149Q317 -149 336 -130Q355 -110 355 -83Q355 -57 336 -37Q317 -18 290 -18Q263 -18 243 -37Q224 -56 224 -83Z"], "=": [556, "M492 -303L70 -303L70 -393L492 -393ZM492 -111L70 -111L70 -200L492 -200Z"], "\xB1": [536, "M492 -439L492 -343L324 -343L324 -153L220 -153L220 -343L45 -343L45 -439L220 -439L220 -624L324 -624L324 -439ZM476 -95L476 0L60 0L60 -95Z"], "\xB0": [382, "M63 -590Q63 -626 81 -656Q98 -686 127 -703Q157 -721 192 -721Q227 -721 256 -703Q285 -686 302 -656Q319 -626 319 -590Q319 -555 302 -525Q285 -496 256 -479Q227 -461 192 -461Q157 -461 127 -479Q98 -496 81 -525Q63 -555 63 -590ZM129 -590Q129 -563 148 -546Q167 -528 192 -528Q218 -528 235 -546Q253 -563 253 -590Q253 -618 235 -636Q218 -654 192 -654Q167 -654 148 -636Q129 -618 129 -590Z"], "%": [736, "M49 -537L49 -574Q49 -615 66 -648Q84 -681 118 -701Q151 -721 199 -721Q271 -721 311 -678Q350 -635 350 -574L350 -537Q350 -497 332 -464Q315 -431 281 -411Q248 -391 200 -391Q152 -391 118 -411Q84 -431 66 -464Q49 -497 49 -537ZM130 -574L130 -537Q130 -507 147 -484Q165 -460 200 -460Q234 -460 251 -484Q268 -507 268 -537L268 -574Q268 -604 251 -628Q234 -651 199 -651Q165 -651 147 -628Q130 -604 130 -574ZM571 -609L224 -54L164 -88L511 -644ZM392 -136L392 -174Q392 -214 409 -248Q427 -281 461 -301Q495 -321 542 -321Q615 -321 654 -278Q692 -234 692 -174L692 -136Q692 -76 654 -33Q615 10 543 10Q495 10 461 -10Q427 -30 409 -63Q392 -96 392 -136ZM474 -174L474 -136Q474 -106 492 -83Q510 -60 543 -60Q581 -60 596 -83Q611 -106 611 -136L611 -174Q611 -205 594 -228Q577 -251 542 -251Q508 -251 491 -228Q474 -205 474 -174Z"], "\u066A": [509, "M361 -657L446 -618L149 9L64 -30ZM67 -555Q67 -586 90 -609Q112 -632 144 -632Q175 -632 198 -609Q220 -586 220 -555Q220 -523 198 -501Q175 -478 144 -478Q112 -478 90 -500Q67 -522 67 -555ZM293 -98Q293 -130 315 -152Q338 -175 369 -175Q401 -175 423 -152Q446 -130 446 -98Q446 -67 423 -44Q401 -21 369 -21Q338 -21 315 -43Q293 -65 293 -98Z"], "\u066B": [433, "M303 -360L381 -322L107 231L27 192Z"], "\u066C": [268, "M86 -12L86 -104L183 -104L183 -23Q183 20 167 58Q151 96 128 126Q104 156 80 176L30 136Q53 104 70 68Q86 32 86 -12Z"], "*": [443, "M63 -341L165 -476L14 -520L40 -600L190 -542L183 -711L268 -711L260 -539L408 -596L434 -515L280 -470L380 -339L311 -289L221 -431L132 -293Z"], "#": [603, "M119 0L156 -200L42 -200L42 -276L170 -276L199 -432L79 -432L79 -508L212 -508L250 -711L330 -711L292 -508L403 -508L440 -711L521 -711L483 -508L587 -508L587 -432L469 -432L440 -276L550 -276L550 -200L426 -200L390 0L310 0L346 -200L236 -200L199 0ZM250 -276L360 -276L389 -432L279 -432Z"], "&": [641, "M497 0L455 -49Q416 -19 370 -5Q323 10 272 10Q201 10 149 -16Q98 -42 70 -87Q42 -133 42 -191Q42 -254 79 -297Q116 -339 174 -381Q141 -424 121 -462Q102 -500 102 -542Q102 -625 152 -673Q203 -721 288 -721Q342 -721 381 -699Q420 -677 442 -642Q463 -606 463 -563Q463 -513 436 -476Q409 -438 367 -408L318 -372L458 -206Q473 -234 481 -267Q489 -301 489 -338L591 -338Q591 -276 576 -221Q561 -167 528 -123L633 0ZM211 -544Q211 -520 225 -494Q238 -468 261 -440L305 -469Q335 -490 349 -510Q362 -529 362 -559Q362 -585 342 -606Q323 -627 287 -627Q250 -627 230 -603Q211 -578 211 -544ZM160 -195Q160 -148 190 -116Q220 -83 276 -83Q338 -83 391 -124L233 -310L218 -299Q179 -268 169 -241Q160 -213 160 -195Z"], "@": [897, "M851 -254Q849 -207 837 -160Q825 -113 800 -74Q775 -36 737 -13Q698 10 644 10Q601 10 570 -10Q540 -30 526 -66Q501 -29 467 -10Q434 10 396 10Q325 10 288 -50Q251 -110 260 -208Q269 -292 300 -354Q332 -416 379 -449Q426 -483 480 -483Q536 -483 567 -468Q598 -452 626 -431L602 -154Q598 -114 606 -94Q614 -73 629 -65Q644 -58 658 -58Q693 -58 719 -84Q744 -110 759 -154Q773 -198 775 -252Q780 -367 750 -450Q719 -533 649 -578Q580 -624 470 -624Q369 -624 295 -573Q221 -522 179 -434Q137 -345 132 -230Q124 -50 204 49Q285 148 438 148Q480 148 525 138Q569 128 599 113L618 178Q583 200 532 210Q481 221 436 221Q309 221 220 168Q131 114 87 13Q42 -87 48 -230Q52 -330 84 -415Q115 -500 170 -563Q226 -625 302 -660Q378 -695 472 -695Q599 -695 685 -640Q771 -585 814 -487Q856 -388 851 -254ZM354 -208Q348 -141 366 -105Q385 -69 424 -69Q446 -69 472 -89Q498 -109 516 -160L538 -400Q527 -404 515 -406Q503 -409 489 -409Q434 -409 399 -358Q364 -307 354 -208Z"], '"': [319, "M132 -750L132 -683L115 -496L47 -496L47 -750ZM278 -750L278 -683L261 -496L193 -496L193 -750Z"], "'": [167, "M129 -750L129 -687L117 -499L40 -499L41 -679L41 -750Z"], "<": [509, "M442 -422L151 -309L442 -197L442 -82L30 -263L30 -356L442 -537Z"], ">": [520, "M62 -196L365 -311L62 -424L62 -538L483 -356L483 -264L62 -82Z"], "|": [249, "M164 -711L164 132L85 132L85 -711Z"], "\xB7": [283, "M70 -348Q70 -375 89 -394Q107 -413 139 -413Q171 -413 190 -394Q208 -375 208 -348Q208 -321 190 -303Q171 -284 139 -284Q107 -284 89 -303Q70 -321 70 -348Z"], "\u2022": [350, "M67 -356L67 -375Q67 -421 96 -451Q125 -480 175 -480Q226 -480 255 -450Q284 -421 284 -375L284 -356Q284 -311 255 -282Q226 -253 176 -253Q125 -253 96 -282Q67 -311 67 -356Z"], "\u2264": [509, "M442 -437L151 -338L442 -240L442 -141L30 -299L30 -378L442 -537ZM445 -90L445 0L30 0L30 -90Z"], "\u2265": [520, "M62 -245L365 -346L62 -445L62 -543L483 -385L483 -305L62 -146ZM477 -90L477 0L61 0L61 -90Z"], "\u2248": [571, "M50 -339L50 -443Q73 -467 105 -481Q138 -496 169 -496Q208 -497 233 -486Q257 -476 288 -460Q316 -445 339 -436Q362 -426 398 -426Q430 -426 459 -443Q488 -459 511 -488L512 -385Q489 -360 460 -346Q432 -333 400 -333Q364 -333 342 -342Q319 -352 290 -366Q259 -382 235 -392Q210 -403 171 -402Q140 -402 106 -385Q73 -369 50 -339ZM50 -135L49 -239Q72 -263 104 -277Q135 -292 167 -292Q206 -292 230 -282Q254 -271 285 -256Q314 -241 337 -232Q360 -222 396 -222Q428 -222 458 -239Q488 -255 511 -284L511 -181Q488 -156 459 -142Q430 -128 398 -128Q362 -128 339 -137Q316 -147 288 -162Q257 -177 232 -188Q208 -199 169 -198Q137 -198 105 -181Q73 -165 50 -135Z"], "\u2026": [708, "M71 -74Q71 -105 93 -127Q115 -148 146 -148Q178 -148 200 -127Q222 -105 222 -74Q222 -43 200 -21Q178 0 146 0Q115 0 93 -21Q71 -42 71 -74ZM293 -74Q293 -105 316 -127Q338 -148 369 -148Q401 -148 423 -127Q445 -105 445 -74Q445 -43 423 -21Q400 0 369 0Q337 0 315 -21Q293 -42 293 -74ZM509 -74Q509 -105 531 -127Q553 -148 584 -148Q616 -148 638 -127Q660 -105 660 -74Q660 -43 638 -21Q616 0 584 0Q553 0 531 -21Q509 -42 509 -74Z"] };

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/outline.ts
var DUAL = new Set("\u0626\u0628\u062A\u062B\u062C\u062D\u062E\u0633\u0634\u0635\u0636\u0637\u0638\u0639\u063A\u0641\u0642\u06A9\u0643\u06AF\u0644\u0645\u0646\u0647\u06CC\u064A\u067E\u0686");
var RIGHT = new Set("\u0622\u0623\u0624\u0625\u0627\u0629\u062F\u0630\u0631\u0632\u0648\u0698\u06C0\u0649");
var MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "\xAB": "\xBB", "\xBB": "\xAB", "<": ">", ">": "<" };
var ZWNJ = "\u200C";
var TOKEN = /\u200E?[−+-]?[0-9۰-۹٠-٩]+(?:[.,٫٬:/][0-9۰-۹٠-٩]+)*[°%٪]?|[A-Za-z][A-Za-z0-9 .\-:/_&@+]*[A-Za-z0-9]|[A-Za-z]|\u200E|[^A-Za-z0-9۰-۹٠-٩\u200E]+/g;
var clean = (s) => s.replace(/ه\u0654/g, "\u06C0").replace(/[\u064B-\u065F\u0670\u200F\u2066-\u2069]/g, "").replace(/\s/g, " ").replace(/[٠-٩]/g, (d) => "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"[d.charCodeAt(0) - 1632]);
var put = (key) => GLYPHS[key] ?? GLYPHS["\xB7"];
function shapeRtl(run) {
  const out = [];
  const c = [...run];
  const joinsNext = (i) => {
    const a = c[i];
    const b = c[i + 1];
    return a !== void 0 && b !== void 0 && (DUAL.has(a) || a === "\u0640") && (DUAL.has(b) || RIGHT.has(b) || b === "\u0640");
  };
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === ZWNJ || ch === "\u200D") continue;
    const prev = i > 0 && joinsNext(i - 1);
    if (ch === "\u0644" && "\u0627\u0622\u0623\u0625".includes(c[i + 1] ?? "\u061F")) {
      out.push(put(ch + c[i + 1] + (prev ? "f" : "")));
      i++;
      continue;
    }
    if (DUAL.has(ch)) {
      const next = joinsNext(i);
      out.push(put(ch + (prev && next ? "m" : next ? "i" : prev ? "f" : "")));
    } else if (RIGHT.has(ch)) out.push(put(ch + (prev ? "f" : "")));
    else out.push(put(MIRROR[ch] ?? ch));
  }
  return out;
}
var cache = /* @__PURE__ */ new Map();
function shape(text) {
  const hit = cache.get(text);
  if (hit) return hit;
  const tokens = clean(text).match(TOKEN) ?? [];
  const placed = [];
  let right = 0;
  for (const t of tokens) {
    if (/^[\u200E−+-]*[A-Za-z0-9۰-۹]/.test(t)) {
      const gs = [...t].filter((q) => q !== "\u200E").map(put);
      const w2 = gs.reduce((n2, g) => n2 + g[0], 0);
      let x = right + w2;
      for (const g of gs) {
        placed.push({ g, right: x - g[0] });
        x -= g[0];
      }
      right += w2;
    } else {
      for (const g of shapeRtl(t.replace(/\u200E/g, ""))) {
        placed.push({ g, right });
        right += g[0];
      }
    }
  }
  const w = right;
  const res = { w, glyphs: placed.filter((p) => p.g[1]).map((p) => ({ d: p.g[1], x: w - p.right - p.g[0] })) };
  if (cache.size > 4e3) cache.clear();
  cache.set(text, res);
  return res;
}
var textWidth = (text, size) => shape(text).w * size / 1e3;
function wrap(text, size, max) {
  const lines = [];
  let cur = "";
  for (const w of text.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, size) > max) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}
var parsed = /* @__PURE__ */ new Map();
function parseD(d) {
  const hit = parsed.get(d);
  if (hit) return hit;
  const out = [];
  for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) out.push({ c: m[1], a: m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [] });
  parsed.set(d, out);
  return out;
}

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/svg.ts
var svg_exports = {};
__export(svg_exports, {
  sceneToSvg: () => sceneToSvg,
  textBox: () => textBox,
  textColor: () => textColor
});
var f = (n2) => String(Math.round(n2 * 1e3) / 1e3);
var esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var textColor = (it) => it.t === "text" && it.layer === "outline" ? INK : it.t === "text" && (it.layer === "guide" || it.layer === "waist" || it.layer === "dress" || it.layer === "shirt") ? "#4A5868" : it.t === "text" ? colorOf({ piece: it.piece }) : GUIDE_COLOR;
function textBox(it, b) {
  const h = TEXT_MM[it.size];
  const w = textWidth(it.text, h);
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -w : -w / 2;
  const pts = [[x0, -h], [x0 + w, h * 0.35]];
  const r = it.rot * Math.PI / 180;
  for (const [x, y] of [pts[0], pts[1], [pts[0][0], pts[1][1]], [pts[1][0], pts[0][1]]]) {
    const X = it.p.x + x * Math.cos(r) - y * Math.sin(r);
    const Y = it.p.y + x * Math.sin(r) + y * Math.cos(r);
    b.x0 = Math.min(b.x0, X);
    b.x1 = Math.max(b.x1, X);
    b.y0 = Math.min(b.y0, Y);
    b.y1 = Math.max(b.y1, Y);
  }
  return b;
}
function textSvg(it, mode) {
  const size = TEXT_MM[it.size];
  const col = textColor(it);
  const rot = it.rot ? ` rotate(${it.rot})` : "";
  if (mode === "live") {
    const anchor = it.align === "l" ? "end" : it.align === "r" ? "start" : "middle";
    return `<text transform="translate(${f(it.p.x)} ${f(it.p.y)})${rot}" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="${size}" fill="${col}" text-anchor="${anchor}" direction="rtl" unicode-bidi="embed">${esc(it.text)}</text>`;
  }
  const s = shape(it.text);
  const k = size / 1e3;
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -s.w : -s.w / 2;
  let d = "";
  for (const g of s.glyphs) {
    for (const c of parseD(g.d)) d += c.c + c.a.map((v, i) => f((i % 2 ? v : v + g.x + x0) * k)).join(" ");
  }
  return `<path transform="translate(${f(it.p.x)} ${f(it.p.y)})${rot}" fill="${col}" stroke="none" d="${d}"><title>${esc(it.text)}</title></path>`;
}
function itemSvg(it, mode) {
  if (it.t === "text") return mode === "none" ? "" : textSvg(it, mode);
  if (it.t === "dot") return `<circle cx="${f(it.p.x)}" cy="${f(it.p.y)}" r="0.8" fill="${colorOf(it)}" stroke="none"/>`;
  const st = STROKE_MM[it.stroke];
  const col = colorOf(it);
  const dash = st.dash ? ` stroke-dasharray="${st.dash.join(" ")}"` : "";
  let out = `<path d="${toD(it.segs)}" fill="none" stroke="${col}" stroke-width="${st.w}"${dash} stroke-linecap="round" stroke-linejoin="round"/>`;
  if (it.stroke === "grain") {
    for (const h of grainHeads(it, 4)) out += `<polyline points="${h.map((p) => `${f(p.x)},${f(p.y)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="${st.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}
function sceneToSvg(scene, o) {
  const items = scene.items.filter((it) => o.layers.has(it.layer) && o.pieces.includes(it.piece));
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const it of items) {
    if (it.t === "text") {
      if (o.text !== "none") textBox(it, b);
    } else {
      const src = it.t === "path" ? it.segs.flatMap((s) => s.k === "L" ? [s.a, s.b] : [s.a, s.c1, s.c2, s.b]) : [it.p];
      for (const p of src) {
        b.x0 = Math.min(b.x0, p.x);
        b.x1 = Math.max(b.x1, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.y1 = Math.max(b.y1, p.y);
      }
    }
  }
  const pad = 10;
  const w = b.x1 - b.x0 + pad * 2;
  const h = b.y1 - b.y0 + pad * 2;
  const all = [{ id: "outline", label: "\u062E\u0637 \u0627\u0644\u06AF\u0648" }, ...LAYERS];
  const names = { back: "back", front: "front", sleeve: "sleeve" };
  const groups = all.filter((l) => o.layers.has(l.id)).map((l) => {
    const inner = o.pieces.map((p) => {
      const body = items.filter((it) => it.layer === l.id && it.piece === p).map((it) => itemSvg(it, o.text)).join("\n");
      return body.trim() ? `<g id="${l.id}-${names[p]}">
${body}
</g>` : "";
    }).filter(Boolean).join("\n");
    return inner ? `<g id="layer-${l.id}" inkscape:groupmode="layer" inkscape:label="${esc(l.label)}">
${inner}
</g>` : "";
  }).filter(Boolean).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" version="1.1" width="${f(w)}mm" height="${f(h)}mm" viewBox="${f(b.x0 - pad)} ${f(b.y0 - pad)} ${f(w)} ${f(h)}">
<title>${esc(o.title)}</title>
<desc>1 user unit = 1 mm. Import at 96 DPI / millimetres.</desc>
${groups}
</svg>
`;
}

// ../_repo/olgoo/metric-pattern-maker-custom-print-new-v2/src/export/pdf.ts
var K = 72 / 25.4;
var n = (v) => String(Math.round(v * 1e3) / 1e3);
var Canvas = class {
  out = [];
  raw(s) {
    this.out.push(s);
  }
  rgb(hex, op) {
    const v = [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255));
    this.out.push(`${v.join(" ")} ${op}`);
  }
  stroke(hex, w, dash) {
    this.rgb(hex, "RG");
    this.out.push(`${n(w)} w [${dash ? dash.join(" ") : ""}] 0 d`);
  }
  fill(hex) {
    this.rgb(hex, "rg");
  }
  line(x0, y0, x1, y1) {
    this.out.push(`${n(x0)} ${n(y0)} m ${n(x1)} ${n(y1)} l S`);
  }
  rect(x, y, w, h, op = "S") {
    this.out.push(`${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${op}`);
  }
  segs(segs) {
    let lx = NaN;
    let ly = NaN;
    for (const s of segs) {
      if (!(Math.abs(s.a.x - lx) < 1e-6 && Math.abs(s.a.y - ly) < 1e-6)) this.out.push(`${n(s.a.x)} ${n(s.a.y)} m`);
      this.out.push(
        s.k === "L" ? `${n(s.b.x)} ${n(s.b.y)} l` : `${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)} c`
      );
      lx = s.b.x;
      ly = s.b.y;
    }
    this.out.push("S");
  }
  text(x, y, txt, size, align = "r", color = INK, rot = 0, bold = false) {
    const s = shape(txt);
    const k = size / 1e3;
    const x0 = Math.round(align === "l" ? 0 : align === "r" ? -s.w : -s.w / 2);
    const r = rot * Math.PI / 180;
    const c = k * Math.cos(r);
    const q = k * Math.sin(r);
    const e = (v) => String(Math.round(v * 1e6) / 1e6);
    this.out.push(`q ${e(c)} ${e(q)} ${e(-q)} ${e(c)} ${n(x)} ${n(y)} cm`);
    this.fill(color);
    if (bold) this.stroke(color, 35);
    const i = Math.round;
    for (const g of s.glyphs) {
      const ox = g.x + x0;
      let cx = 0;
      let cy = 0;
      for (const m of parseD(g.d)) {
        const a = m.a;
        if (m.c === "M" || m.c === "L") {
          this.out.push(`${a[0] + ox} ${a[1]} ${m.c === "M" ? "m" : "l"}`);
          [cx, cy] = a;
        } else if (m.c === "Q") {
          const [qx, qy, ex, ey] = a;
          this.out.push(
            `${i(cx + 2 / 3 * (qx - cx)) + ox} ${i(cy + 2 / 3 * (qy - cy))} ${i(ex + 2 / 3 * (qx - ex)) + ox} ${i(ey + 2 / 3 * (qy - ey))} ${ex + ox} ${ey} c`
          );
          cx = ex;
          cy = ey;
        } else if (m.c === "C") {
          this.out.push(`${a[0] + ox} ${a[1]} ${a[2] + ox} ${a[3]} ${a[4] + ox} ${a[5]} c`);
          cx = a[4];
          cy = a[5];
        } else this.out.push("h");
      }
      this.out.push(bold ? "B" : "f");
    }
    this.out.push("Q");
  }
  toString() {
    return this.out.join("\n");
  }
};
var enc = new TextEncoder();
async function deflate(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}
var PdfFile = class {
  objs = [];
  reserve() {
    this.objs.push(null);
    return this.objs.length;
  }
  set(id, body) {
    this.objs[id - 1] = [enc.encode(body)];
  }
  async stream(id, dict, content) {
    const rawBytes = enc.encode(content);
    const z = await deflate(rawBytes);
    const data = z ?? rawBytes;
    this.objs[id - 1] = [
      enc.encode(`<< ${dict} /Length ${data.length}${z ? " /Filter /FlateDecode" : ""} >>
stream
`),
      data,
      enc.encode("\nendstream")
    ];
  }
  build(root, info) {
    const parts = [enc.encode("%PDF-1.5\n%\xE2\xE3\n")];
    let pos = parts[0].length;
    const offs = [];
    const push = (b) => {
      parts.push(b);
      pos += b.length;
    };
    this.objs.forEach((o, i) => {
      offs.push(pos);
      push(enc.encode(`${i + 1} 0 obj
`));
      (o ?? [enc.encode("null")]).forEach(push);
      push(enc.encode("\nendobj\n"));
    });
    const xref = pos;
    push(enc.encode(
      `xref
0 ${this.objs.length + 1}
0000000000 65535 f 
${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n 
`).join("")}trailer
<< /Size ${this.objs.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>
startxref
${xref}
%%EOF
`
    ));
    const out = new Uint8Array(pos);
    let p = 0;
    for (const b of parts) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
};
var utf16 = (s) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;
var PAPER = { A4: [210, 297], A3: [297, 420] };
var CUSTOM_LIMIT = { short: 148, long: 210, max: 5e3 };
var validSize = (w, h) => Math.min(w, h) >= CUSTOM_LIMIT.short && Math.max(w, h) >= CUSTOM_LIMIT.long && Math.max(w, h) <= CUSTOM_LIMIT.max;
function paperSize(paper) {
  if (typeof paper === "string") return PAPER[paper];
  if (!validSize(paper.w, paper.h)) throw new RangeError("\u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u06A9\u0627\u063A\u0630 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A");
  return [paper.w, paper.h];
}
var OVERLAP = 15;
var MARGIN = 10;
var STRIP = 9;
var SUMMARY_PAGES = 3;
var oneFirstPage = (pw, ph) => pw >= 210 && ph >= 275;
var summaryPages = (paper) => SUMMARY_PAGES + (oneFirstPage(...paperSize(paper)) ? 0 : 1);
var printable = (scene, piece, layers) => scene.items.filter((it) => it.piece === piece && layers.has(it.layer));
function planTiles(scene, pieces, layers, paper) {
  let page = summaryPages(paper);
  return pieces.map((piece) => {
    const items = printable(scene, piece, layers);
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const pts = [];
    const boxes = [];
    for (const it of items) {
      if (it.t === "text") {
        const b2 = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        boxes.push(textBox(it, b2));
        box.x0 = Math.min(box.x0, b2.x0);
        box.x1 = Math.max(box.x1, b2.x1);
        box.y0 = Math.min(box.y0, b2.y0);
        box.y1 = Math.max(box.y1, b2.y1);
      } else if (it.t === "path") {
        for (const s of it.segs) {
          const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
          const k = Math.max(8, Math.ceil(len / 3));
          for (let i = 0; i <= k; i++) pts.push(at(s, i / k));
        }
      } else pts.push(it.p);
    }
    for (const p of pts) {
      box.x0 = Math.min(box.x0, p.x - 1);
      box.x1 = Math.max(box.x1, p.x + 1);
      box.y0 = Math.min(box.y0, p.y - 1);
      box.y1 = Math.max(box.y1, p.y + 1);
    }
    const W = box.x1 - box.x0;
    const H = box.y1 - box.y0;
    const layout = (pw, ph) => {
      const w = pw - 2 * MARGIN;
      const h = ph - 2 * MARGIN - STRIP;
      return {
        pw,
        ph,
        w,
        h,
        cols: Math.max(1, Math.ceil((W - OVERLAP) / (w - OVERLAP))),
        rows: Math.max(1, Math.ceil((H - OVERLAP) / (h - OVERLAP)))
      };
    };
    const [a, b] = paperSize(paper);
    const v = layout(a, b);
    const l = typeof paper === "string" ? layout(b, a) : v;
    const best = l.cols * l.rows < v.cols * v.rows ? l : v;
    const sx = best.w - OVERLAP;
    const sy = best.h - OVERLAP;
    const ox = box.x0 - (best.cols * sx + OVERLAP - W) / 2;
    const oy = box.y0 - (best.rows * sy + OVERLAP - H) / 2;
    const tiles = [];
    for (let row = 0; row < best.rows; row++) {
      for (let col = 0; col < best.cols; col++) {
        const x0 = ox + col * sx + (col ? OVERLAP / 2 : 0);
        const x1 = ox + (col + 1) * sx + (col < best.cols - 1 ? OVERLAP / 2 : OVERLAP);
        const y0 = oy + row * sy + (row ? OVERLAP / 2 : 0);
        const y1 = oy + (row + 1) * sy + (row < best.rows - 1 ? OVERLAP / 2 : OVERLAP);
        const used = pts.some((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) || boxes.some((t) => t.x1 >= x0 && t.x0 <= x1 && t.y1 >= y0 && t.y0 <= y1);
        tiles.push({ col, row, page: used ? ++page : 0 });
      }
    }
    return { piece, box, ...best, ox, oy, tiles };
  });
}
var pageCount = (plans, paper) => summaryPages(paper) + plans.reduce((c, p) => c + p.tiles.filter((t) => t.page).length, 0);
function drawItems(c, items) {
  c.raw("1 J 1 j");
  for (const it of items) {
    if (it.t === "text") c.text(it.p.x, it.p.y, it.text, TEXT_MM[it.size], it.align, textColor(it), it.rot);
    else if (it.t === "dot") {
      c.stroke(colorOf(it), 1.5);
      c.line(it.p.x, it.p.y, it.p.x, it.p.y);
    } else {
      const st = STROKE_MM[it.stroke];
      c.stroke(colorOf(it), st.w, st.dash);
      c.segs(it.segs);
      if (it.stroke === "grain") for (const h of grainHeads(it, 4)) c.raw(`${n(h[0].x)} ${n(h[0].y)} m ${n(h[1].x)} ${n(h[1].y)} l ${n(h[2].x)} ${n(h[2].y)} l S`);
    }
  }
}
function crossMark(c, x, y) {
  c.stroke(INK, 0.2);
  c.line(x - 4, y, x + 4, y);
  c.line(x, y - 4, x, y + 4);
  const k = 2 * 0.5523;
  c.raw(`${n(x + 2)} ${n(y)} m ${n(x + 2)} ${n(y + k)} ${n(x + k)} ${n(y + 2)} ${n(x)} ${n(y + 2)} c ${n(x - k)} ${n(y + 2)} ${n(x - 2)} ${n(y + k)} ${n(x - 2)} ${n(y)} c ${n(x - 2)} ${n(y - k)} ${n(x - k)} ${n(y - 2)} ${n(x)} ${n(y - 2)} c ${n(x + k)} ${n(y - 2)} ${n(x + 2)} ${n(y - k)} ${n(x + 2)} ${n(y)} c S`);
}
var GREY = "#5B6877";
var RULE = "#C9D1D8";
var TAPE = "#FFCB2E";
async function makePdf(o) {
  const plans = planTiles(o.scene, o.pieces, o.layers, o.paper);
  const total = pageCount(plans, o.paper);
  const pdf = new PdfFile();
  const root = pdf.reserve();
  const pagesId = pdf.reserve();
  const info = pdf.reserve();
  const kids = [];
  const addPage = async (pw2, ph2, content, xobj) => {
    const page = pdf.reserve();
    const body = pdf.reserve();
    await pdf.stream(body, "", `q
${K.toFixed(8)} 0 0 ${(-K).toFixed(8)} 0 ${(ph2 * K).toFixed(5)} cm
${content}
Q`);
    pdf.set(page, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${(pw2 * K).toFixed(4)} ${(ph2 * K).toFixed(4)}] /Resources << /ProcSet [/PDF]${xobj ? ` /XObject << /P ${xobj} 0 R >>` : ""} >> /Contents ${body} 0 R >>`);
    kids.push(page);
  };
  const [pw, ph] = paperSize(o.paper);
  const summary = summaryPages(o.paper);
  const split2 = !oneFirstPage(pw, ph);
  let X = 0;
  let R = 195;
  let L = 15;
  const origin = (x) => {
    X = x;
    R = X + 195;
    L = X + 15;
  };
  const roomy = pw >= 210 && ph >= 297;
  const flowX = roomy ? (pw - 210) / 2 : 0;
  const flowH = roomy ? ph : 297;
  const addFlow = async (content, bottom) => {
    if (roomy) return addPage(pw, ph, content);
    const s = Math.min(1, pw / 210, ph / (bottom + 8));
    await addPage(pw, ph, `q ${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${n((pw - 210 * s) / 2)} 0 cm
${content}
Q`);
  };
  const { M, E, S } = o.draft;
  const head = (c, title, page) => {
    c.fill(TAPE);
    c.rect(L, 12, 180, 6, "f");
    c.stroke(INK, 0.2);
    for (let i = 0; i <= 180; i++) c.line(L + i, 12, L + i, 12 + (i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6));
    c.text(R, 28, title, 6.2, "r", INK, 0, true);
    const who = [o.title, o.client].filter(Boolean).join("\u060C ");
    c.text(R, 34.5, who, 3.6, "r", GREY);
    c.text(L, 28, o.date, 3.6, "l", GREY);
    c.text(L, 34.5, `\u0628\u0631\u06AF ${fa(page, 0)} \u0627\u0632 ${fa(total, 0)}`, 3.6, "l", GREY);
  };
  const table = (c, x, w, y, title, rows) => {
    c.text(x + w, y, title, 4.2, "r", INK, 0, true);
    let yy = y + 3;
    for (const [k, v] of rows) {
      c.stroke(RULE, 0.15);
      c.line(x, yy, x + w, yy);
      c.text(x + w, yy + 4.1, k, 3.3, "r");
      c.text(x, yy + 4.1, v, 3.4, "l", INK, 0, true);
      yy += 5.7;
    }
    c.line(x, yy, x + w, yy);
    return yy;
  };
  const drawTables = (c, page) => {
    head(c, "\u062E\u0644\u0627\u0635\u0647\u0654 \u0627\u0644\u06AF\u0648", page);
    const m = M_FIELDS.filter((f2) => M[f2.key] !== null).map((f2) => [f2.label, faRaw(M[f2.key])]);
    const e = E_FIELDS.map((f2) => [f2.label, faRaw(E[f2.key])]);
    const cutFa = { shirt: "\u0642\u062F \u0634\u0648\u0645\u06CC\u0632", dress: "\u0642\u062F \u0644\u0628\u0627\u0633", hip: "\u062E\u0637 \u0628\u0627\u0633\u0646", waist: "\u062E\u0637 \u06A9\u0645\u0631" }[S.cut];
    e.push(["\u06AF\u0648\u062F\u06CC \u0645\u0624\u062B\u0631 \u062D\u0644\u0642\u0647", fa(o.draft.fit.ed, 2)], ["\u0644\u0628\u0647\u0654 \u0628\u0631\u0634", `${cutFa} (${fa(o.draft.cutY, 1)})`]);
    if (S.seam.on) e.push(["\u062F\u0631\u0632\u0647\u0627 / \u0645\u0646\u062D\u0646\u06CC\u200C\u0647\u0627 / \u0632\u0627\u067E\u0627\u0633", `${faRaw(S.seam.main)} / ${faRaw(S.seam.curve)} / ${faRaw(S.seam.hem)}`]);
    else e.push(["\u062C\u0627\u06CC \u062F\u0648\u062E\u062A", "\u0646\u062F\u0627\u0631\u062F"]);
    const y1 = table(c, X + 109, 86, 44, "\u0627\u0646\u062F\u0627\u0632\u0647\u200C\u0647\u0627\u06CC \u0628\u062F\u0646 (\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631)", m);
    const y2 = table(c, L, 86, 44, "\u0622\u0632\u0627\u062F\u06CC\u200C\u0647\u0627 \u0648 \u062C\u0632\u0626\u06CC\u0627\u062A (\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631)", e);
    return Math.max(y1, y2);
  };
  const drawCalibration = (c, qx, qy, right, ty, width) => {
    c.stroke(INK, 0.35);
    c.rect(qx, qy, 100, 100);
    c.stroke(INK, 0.2);
    for (let i = 10; i < 100; i += 10) {
      const t = i === 50 ? 5 : 3;
      c.line(qx + i, qy, qx + i, qy + t);
      c.line(qx + i, qy + 100, qx + i, qy + 100 - t);
      c.line(qx, qy + i, qx + t, qy + i);
      c.line(qx + 100, qy + i, qx + 100 - t, qy + i);
    }
    c.text(qx + 50, qy + 48, "\u06F1\u06F0\u06F0 \xD7 \u06F1\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631", 5, "c", INK, 0, true);
    c.text(qx + 50, qy + 55, "\u0627\u0648\u0644 \u0627\u06CC\u0646 \u0645\u0631\u0628\u0639 \u0631\u0627 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631", 3.6, "c", GREY);
    c.text(right, ty, "\u067E\u06CC\u0634 \u0627\u0632 \u0686\u0627\u067E \u0647\u0645\u0647\u0654 \u0628\u0631\u06AF\u200C\u0647\u0627", 4.2, "r", INK, 0, true);
    let y = ty + 7;
    [
      "\u062F\u0631 \u067E\u0646\u062C\u0631\u0647\u0654 \u0686\u0627\u067E\u060C \u0645\u0642\u06CC\u0627\u0633 \u0631\u0627 \xAB\u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0648\u0627\u0642\u0639\u06CC\xBB \u06CC\u0627 \u06F1\u06F0\u06F0\u066A \u0628\u06AF\u0630\u0627\u0631. \u06AF\u0632\u06CC\u0646\u0647\u0654 \xAB\u062C\u0627 \u062F\u0627\u062F\u0646 \u062F\u0631 \u0635\u0641\u062D\u0647\xBB \u062E\u0627\u0645\u0648\u0634 \u0628\u0627\u0634\u062F.",
      "\u0627\u0648\u0644 \u0641\u0642\u0637 \u0647\u0645\u06CC\u0646 \u0628\u0631\u06AF \u0631\u0627 \u0686\u0627\u067E \u06A9\u0646. \u0647\u0631 \u062F\u0648 \u0636\u0644\u0639 \u0645\u0631\u0628\u0639 \u0628\u0627\u06CC\u062F \u06F1\u06F0\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u0628\u0627\u0634\u062F \u0648 \u062E\u0637\u0627\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u06F1 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u067E\u0630\u06CC\u0631\u0641\u062A\u0647 \u0646\u06CC\u0633\u062A.",
      `\u0628\u0639\u062F \u0628\u0631\u06AF\u200C\u0647\u0627 \u0631\u0627 \u0627\u0632 \u0631\u0648\u06CC \u0646\u0642\u0634\u0647\u0654 \u0628\u0631\u06AF ${fa(summary - 1, 0)} \u06A9\u0646\u0627\u0631 \u0647\u0645 \u0628\u0686\u06CC\u0646. \u0636\u0631\u0628\u062F\u0631\u0647\u0627\u06CC \u0628\u0631\u06AF\u200C\u0647\u0627\u06CC \u0647\u0645\u0633\u0627\u06CC\u0647 \u0628\u0627\u06CC\u062F \u0631\u0648\u06CC \u0647\u0645 \u0628\u06CC\u0641\u062A\u0646\u062F.`,
      S.seam.on ? "\u062E\u0637 \u067E\u0631\u0631\u0646\u06AF \u0644\u0628\u0647\u0654 \u0628\u0631\u0634 \u0648 \u062E\u0637\u200C\u0686\u06CC\u0646 \u062E\u0637 \u062F\u0648\u062E\u062A \u0627\u0633\u062A." : "\u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u0646\u062F\u0627\u0631\u062F. \u0647\u0646\u06AF\u0627\u0645 \u0628\u0631\u0634 \u067E\u0627\u0631\u0686\u0647 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
    ].forEach((t, i) => {
      const lines = wrap(t, 3.4, width);
      c.text(right, y, fa(i + 1, 0), 3.4, "r", INK, 0, true);
      lines.forEach((ln) => {
        c.text(right - 5, y, ln, 3.4, "r");
        y += 5.6;
      });
      y += 2;
    });
  };
  if (!split2) {
    const c = new Canvas();
    origin((pw - 210) / 2);
    drawTables(c, 1);
    drawCalibration(c, L, 164, R, 168, 66);
    await addPage(pw, ph, c.toString());
  } else {
    const c = new Canvas();
    c.text(pw - 10, 17, "\u06A9\u0627\u0644\u06CC\u0628\u0631\u0627\u0633\u06CC\u0648\u0646 \u0686\u0627\u067E", 5, "r", INK, 0, true);
    c.text(10, 17, `\u0628\u0631\u06AF ${fa(1, 0)} \u0627\u0632 ${fa(total, 0)}`, 3.6, "l", GREY);
    c.text(pw - 10, 24, [o.title, o.client].filter(Boolean).join("\u060C "), 3.4, "r", GREY);
    if (ph >= 210) {
      const right = Math.min(pw - 10, (pw + 140) / 2);
      drawCalibration(c, (pw - 100) / 2, 30, right, 140, right - Math.max(10, (pw - 140) / 2) - 5);
    } else drawCalibration(c, 10, 30, pw - 10, 36, pw - 130);
    await addPage(pw, ph, c.toString());
    const t = new Canvas();
    origin(flowX);
    const bottom = drawTables(t, 2);
    await addFlow(t.toString(), bottom);
  }
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "\u0646\u0642\u0634\u0647\u0654 \u0686\u06CC\u062F\u0646 \u0628\u0631\u06AF\u200C\u0647\u0627 \u0648 \u06A9\u0646\u062A\u0631\u0644 \u0646\u0647\u0627\u06CC\u06CC", summary - 1);
    const slot = 180 / plans.length;
    const scale = Math.min(...plans.map((p) => {
      const W = p.cols * (p.w - OVERLAP) + OVERLAP;
      const H = p.rows * (p.h - OVERLAP) + OVERLAP;
      return Math.min((slot - 8) / W, 84 / H);
    }));
    plans.forEach((p, i) => {
      const W = (p.cols * (p.w - OVERLAP) + OVERLAP) * scale;
      const cx = R - slot * (i + 0.5);
      const x0 = cx - W / 2;
      const y0 = 51;
      c.text(cx, 46, PIECE_FA[p.piece], 4.2, "c", INK, 0, true);
      const mx = (x) => x0 + (x - p.ox) * scale;
      const my = (y2) => y0 + (y2 - p.oy) * scale;
      const mapped = printable(o.scene, p.piece, o.layers).filter((it) => it.t === "path" && ["main", "stitch", "cut", "dart"].includes(it.stroke));
      for (const it of mapped) {
        if (it.t !== "path") continue;
        c.stroke(colorOf(it), it.stroke === "dart" ? 0.12 : 0.28);
        c.segs(it.segs.map((s) => {
          const q = (v) => ({ x: mx(v.x), y: my(v.y) });
          return s.k === "L" ? { k: "L", a: q(s.a), b: q(s.b) } : { k: "C", a: q(s.a), c1: q(s.c1), c2: q(s.c2), b: q(s.b) };
        }));
      }
      const sx = (p.w - OVERLAP) * scale;
      const sy = (p.h - OVERLAP) * scale;
      const ov = OVERLAP * scale / 2;
      for (const t of p.tiles) {
        const tx = x0 + t.col * sx + (t.col ? ov : 0);
        const ty = y0 + t.row * sy + (t.row ? ov : 0);
        const tw = x0 + (t.col + 1) * sx + (t.col < p.cols - 1 ? ov : 2 * ov) - tx;
        const th = y0 + (t.row + 1) * sy + (t.row < p.rows - 1 ? ov : 2 * ov) - ty;
        c.stroke(GREY, 0.2);
        c.rect(tx, ty, tw, th);
        if (t.page) c.text(tx + tw - 1.2, ty + 4.6, fa(t.page, 0), 4, "r", INK, 0, true);
        else c.text(tx + tw / 2, ty + th / 2, "\u062E\u0627\u0644\u06CC", 2.8, "c", GREY);
      }
    });
    let y = 150;
    c.text(R, y, "\u06A9\u0646\u062A\u0631\u0644 \u0646\u0647\u0627\u06CC\u06CC", 4.2, "r", INK, 0, true);
    c.text(X + 98, y, "\u0631\u0648\u06CC \u0627\u0644\u06AF\u0648", 3.1, "r", GREY);
    c.text(X + 62, y, "\u0647\u062F\u0641", 3.1, "r", GREY);
    y += 3;
    for (const r of o.audit) {
      c.stroke(RULE, 0.15);
      c.line(L, y, R, y);
      const col = r.level === "ok" ? "#0C7458" : r.level === "warn" ? "#8A5A00" : "#B3261E";
      c.text(R, y + 4, r.label, 3.2, "r");
      c.text(X + 98, y + 4, r.value, 3.2, "r", INK, 0, true);
      c.text(X + 62, y + 4, r.target, 3.2, "r");
      c.text(L, y + 4, r.level === "ok" ? "\u062F\u0631\u0633\u062A" : r.level === "warn" ? "\u0628\u0631\u0631\u0633\u06CC \u06A9\u0646" : "\u062E\u0637\u0627", 3.2, "l", col, 0, true);
      y += 5.6;
    }
    c.line(L, y, R, y);
    await addFlow(c.toString(), y);
  }
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "\u067E\u0631\u0648\u0648 \u0631\u0648\u06CC \u0645\u062A\u0642\u0627\u0644", summary);
    let y = 46;
    for (const m of MUSLIN) {
      c.stroke(INK, 0.35);
      c.rect(R - 5, y - 4, 5, 5);
      c.text(R - 9, y, m.title, 4, "r", INK, 0, true);
      y += 6;
      for (const ln of wrap(m.how, 3.4, 168)) {
        c.text(R - 9, y, ln, 3.4, "r", GREY);
        y += 5.4;
      }
      y += 5;
    }
    const warns = o.audit.filter((r) => r.note);
    if (warns.length && y < 235) {
      y += 2;
      c.text(R, y, "\u0647\u0634\u062F\u0627\u0631\u0647\u0627\u06CC \u0647\u0645\u06CC\u0646 \u0627\u0644\u06AF\u0648", 4.2, "r", INK, 0, true);
      y += 6.5;
      for (const r of warns) {
        for (const ln of wrap(`${r.label}: ${r.note}`, 3.4, 178)) {
          if (y > flowH - 12) break;
          c.text(R, y, ln, 3.4, "r");
          y += 5.4;
        }
        y += 1.5;
      }
    }
    await addFlow(c.toString(), y);
  }
  for (const p of plans) {
    const form = pdf.reserve();
    const c = new Canvas();
    drawItems(c, printable(o.scene, p.piece, o.layers));
    const b = p.box;
    await pdf.stream(form, `/Type /XObject /Subtype /Form /BBox [${n(b.x0 - 5)} ${n(b.y0 - 5)} ${n(b.x1 + 5)} ${n(b.y1 + 5)}] /Resources << /ProcSet [/PDF] >>`, c.toString());
    const sx = p.w - OVERLAP;
    const sy = p.h - OVERLAP;
    for (const t of p.tiles) {
      if (!t.page) continue;
      const g = new Canvas();
      const tx = p.ox + t.col * sx;
      const ty = p.oy + t.row * sy;
      g.raw("q");
      g.rect(MARGIN, MARGIN, p.w, p.h, "W n");
      g.raw(`1 0 0 1 ${n(MARGIN - tx)} ${n(MARGIN - ty)} cm`);
      g.raw("q /P Do Q");
      const vx = [];
      const hy = [];
      if (t.col > 0) vx.push(tx + OVERLAP / 2);
      if (t.col < p.cols - 1) vx.push(tx + sx + OVERLAP / 2);
      if (t.row > 0) hy.push(ty + OVERLAP / 2);
      if (t.row < p.rows - 1) hy.push(ty + sy + OVERLAP / 2);
      g.stroke(GREY, 0.12, [1, 1.5]);
      vx.forEach((x) => g.line(x, ty, x, ty + p.h));
      hy.forEach((y) => g.line(tx, y, tx + p.w, y));
      g.raw("[] 0 d");
      vx.forEach((x) => [0.3, 0.7].forEach((k) => crossMark(g, x, ty + p.h * k)));
      hy.forEach((y) => [0.3, 0.7].forEach((k) => crossMark(g, tx + p.w * k, y)));
      vx.forEach((x) => hy.forEach((y) => crossMark(g, x, y)));
      g.raw("Q");
      g.stroke(RULE, 0.2);
      g.rect(MARGIN, MARGIN, p.w, p.h);
      const by = p.ph - MARGIN - 2;
      g.text(p.pw - MARGIN, by, `\u0628\u0631\u06AF ${fa(t.page, 0)}`, 4.4, "r", INK, 0, true);
      const off = textWidth(`\u0628\u0631\u06AF ${fa(t.page, 0)}`, 4.4) + 5;
      const where = `${PIECE_FA[p.piece]}\u060C \u0631\u062F\u06CC\u0641 ${fa(t.row + 1, 0)} \u0627\u0632 ${fa(p.rows, 0)}\u060C \u0633\u062A\u0648\u0646 ${fa(t.col + 1, 0)} \u0627\u0632 ${fa(p.cols, 0)} \u0627\u0632 \u0686\u067E`;
      const size = Math.min(3.2, (p.pw - 2 * MARGIN - 53 - off) / textWidth(where, 1));
      g.text(p.pw - MARGIN - off, by, where, size, "r", GREY);
      g.stroke(INK, 0.25);
      g.line(MARGIN, by, MARGIN + 50, by);
      for (let i = 0; i <= 50; i += 10) g.line(MARGIN + i, by, MARGIN + i, by - (i % 50 === 0 ? 3 : 1.8));
      g.text(MARGIN + 25, by - 2.6, "\u06F5\u06F0 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631", 2.6, "c", INK);
      await addPage(p.pw, p.ph, g.toString(), form);
    }
  }
  pdf.set(root, `<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (fa) /ViewerPreferences << /PrintScaling /None /Direction /R2L >> >>`);
  pdf.set(pagesId, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`);
  pdf.set(info, `<< /Title ${utf16(o.title)} /Creator ${utf16("\u0627\u0644\u06AF\u0648\u06A9\u0634 \u0645\u062A\u0631\u06CC\u06A9")} >>`);
  return pdf.build(root, info);
}
export {
  audit_exports as audit,
  bezier_exports as bezier,
  draft_exports as draft,
  fields_exports as fields,
  format_exports as format,
  outline_exports as outline,
  pdf_exports as pdf,
  scene_exports as scene,
  seam_exports as seam,
  steps_exports as steps,
  svg_exports as svg
};
