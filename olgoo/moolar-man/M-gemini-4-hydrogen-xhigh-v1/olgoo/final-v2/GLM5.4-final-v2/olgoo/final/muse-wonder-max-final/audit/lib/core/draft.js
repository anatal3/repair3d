// src/core/bezier.ts
var pt = (x, y) => ({ x, y });
var add = (a, b, s = 1) => ({ x: a.x + b.x * s, y: a.y + b.y * s });
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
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

// src/core/draft.ts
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
var lowSideSlope = (f, wh) => Math.atan(Math.abs(f) * SIDE_C / wh) * 180 / Math.PI;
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
  const K = add(H, uf, Math.min(5, M.sh * 0.36));
  const S0 = add(H, uf, M.sh);
  const theta = 2 * Math.asin(Math.min(0.6, bw / (2 * dist(K, BP))));
  const K2 = rotate(K, BP, theta);
  const S = rotate(S0, BP, theta);
  const downF = pt(-uf.y, uf.x);
  const neckF = cubic(pt(0, fnd), pt(nw * 0.6, fnd), add(H, downF, fnd * 0.5), H);
  const chestY = 0.74 * D;
  const chestGap = Math.max(0, xOnLeg(K2, BP, chestY) - xOnLeg(K, BP, chestY));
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
      K,
      K2,
      S0,
      S,
      BP,
      peak: bw > 0 ? dartPeak(H, K, K2, BP) : K,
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
  const f = (ed2) => buildBodice(M, E, ed2, S).AH - M.ah;
  const min = Math.max(12, M.bl * 0.3) - base;
  const max = M.bl - 6 - base;
  const keep = (status, got2, br, n2) => ({
    status,
    ed: E.ed,
    target: M.ah,
    got: got2,
    bracket: br,
    iterations: n2
  });
  if (!(max > min)) return keep("invalid", NaN, [min, max], 0);
  const mid = Math.min(max, Math.max(min, E.ed));
  let step = 1;
  let lo = mid;
  let hi = mid;
  let flo = f(lo);
  let fhi = flo;
  let n = 1;
  while (flo * fhi > 0 && (lo > min || hi < max)) {
    lo = Math.max(min, mid - step);
    hi = Math.min(max, mid + step);
    flo = f(lo);
    fhi = f(hi);
    step *= 2;
    n += 2;
  }
  if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return keep("invalid", NaN, [min, max], n);
  if (flo * fhi > 0) return flo > 0 ? keep("low", flo + M.ah, [min, max], n) : keep("high", fhi + M.ah, [min, max], n);
  for (let i = 0; i < 100 && hi - lo > 1e-12; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    n++;
    if (flo * fm <= 0) {
      hi = m;
    } else {
      lo = m;
      flo = fm;
    }
  }
  const ed = (lo + hi) / 2;
  const got = f(ed) + M.ah;
  return Math.abs(got - M.ah) < 1e-6 ? { status: "ok", ed, target: M.ah, got, bracket: [min, max], iterations: n } : keep("invalid", got, [min, max], n);
}
function capBack(ax, h) {
  const f = (x, y) => pt(x * ax, h * (1 - y));
  const m = 1.636;
  const g = (dx) => f(0.38 + dx, 0.45 + dx * m);
  return [cubic(f(0, 0), f(0.2, 0), g(-0.115), g(0)), cubic(g(0), g(0.165), f(0.68, 1), f(1, 1))];
}
function capFront(bx, h) {
  const f = (x, y) => pt(bx * (1 - x), h * (1 - y));
  const m = 1.783;
  const g = (dx) => f(0.42 + dx, 0.45 + dx * m);
  return [cubic(f(1, 1), f(0.66, 1), g(0.16), g(0)), cubic(g(0), g(-0.12), f(0.25, 0), f(0, 0))];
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
export {
  DART_CAP,
  NOTCH_BACK,
  NOTCH_FRONT,
  TARGET_SLOPE,
  buildBodice,
  buildDraft,
  buildSleeve,
  cbGap,
  dartFromTable,
  fitArm,
  flareCapFor,
  lowSideSlope,
  minRadius,
  sewnWidth,
  waistGap,
  xOnLeg
};
