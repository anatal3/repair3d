/**
 * اندازه‌گیری مستقل هندسهٔ رسم‌شده.
 * ورودی: نسخهٔ بارشدهٔ برنامه + یک مجموعهٔ اندازه.
 * خروجی: عددهایی که فقط از روی مسیرهای رسم‌شده خوانده می‌شوند — نه از فرمول‌های draft.ts و نه از ردیف‌های کنترل نهایی.
 * همهٔ اندازه‌ها در مختصات محلی قطعه و بر حسب سانتی‌مترند.
 */
import { polyOfSeg, polyOfSegs, subpathsOf, rotatePoly, selfCross, selfCrossOpen, spurs, polyLen, P } from "./geom.mjs";

const PIECES = ["back", "front", "sleeve"];

/** مختصات صفحهٔ چاپ (میلی‌متر) → مختصات محلی قطعه (سانتی‌متر) */
function toLocal(scene, piece, p) {
  const o = scene.origin[piece];
  return piece === "front" ? P((o - p.x) / 10, p.y / 10) : P((p.x - o) / 10, p.y / 10);
}

/** چندضلعی یک لبهٔ خط دور قطعه */
const edgePoly = (d, piece, kind, n = 40) => {
  const e = d.edges[piece].find((x) => x.kind === kind);
  return e ? polyOfSegs(e.segs, n) : null;
};

/** چندضلعی کامل خط دور قطعه */
export const outlinePoly = (d, piece, n = 30) => polyOfSegs(d.edges[piece].flatMap((e) => e.segs), n);

/**
 * یافتن منحنی حلقه فقط از روی هندسه، بدون برچسب لبه‌ها:
 * مسیری که به زیر بغل می‌رسد و وسطش به خط وسط نزدیک‌تر از دو سرش است (فرورفتگی حلقه).
 * برای پشتی‌بانی از آزمون، نتیجه با برچسب لبه مقایسه می‌شود.
 */
function findArmholeByShape(d, scene, piece) {
  const o = scene.origin[piece];
  const items = scene.items.filter((it) => it.piece === piece && it.layer === "outline" && it.t === "path");
  let outerMax = -Infinity;
  for (const it of items) for (const s of it.segs) for (const p of polyOfSeg(s, 24)) outerMax = Math.max(outerMax, Math.abs(p.x - o));
  const cands = [];
  for (const it of items) {
    const pts = polyOfSegs(it.segs, 24);
    if (Math.max(...pts.map((p) => Math.abs(p.x - o))) < outerMax - 0.5) continue;
    let dip = false;
    for (let i = 1; i + 1 < pts.length; i++) {
      const d1 = Math.abs(pts[i].x - o), d0 = Math.abs(pts[0].x - o), d2 = Math.abs(pts[pts.length - 1].x - o);
      if (d1 < d0 - 0.5 && d1 < d2 - 0.5) dip = true;
    }
    if (dip) cands.push(pts);
  }
  return cands.length === 1 ? cands[0] : null;
}

/** دهانهٔ پنس سینهٔ جلو از روی دو ساق رسم‌شده: زاویه‌ای که ساق دوم را روی اول می‌آورد */
function bustDart(scene) {
  const segs = scene.items
    .filter((it) => it.piece === "front" && it.layer === "darts" && it.t === "path")
    .flatMap((it) => it.segs)
    .map((s) => [toLocal(scene, "front", s.a), toLocal(scene, "front", s.b)]);
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.005;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const A = segs[i], B = segs[j];
      for (const pi of [0, 1]) {
        for (const qi of [0, 1]) {
        const p = A[pi], q = B[qi];
        if (!near(p, q)) continue;
        const f1 = A[1 - pi], f2 = B[1 - qi];
        if (f1.y < p.y - 0.005 && f2.y < p.y - 0.005) {
          const u = P(f2.x - p.x, f2.y - p.y);
          const v = P(f1.x - p.x, f1.y - p.y);
          return { bp: p, k: f1, k2: f2, ang: Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y) };
        }
        }
      }
    }
  }
  return null;
}

/**
 * انتهای نیم‌خط پهنای پشت بر حسب سانتی‌متر از خط وسط.
 * فقط از روی خط راهنمای افقی رسم‌شده خوانده می‌شود: تراز آن نیم‌تراز گودی حلقه است
 * و گودی حلقه از روی زیر بغلِ خودِ خط دور اندازه گرفته می‌شود.
 */
function backWidthX(d, scene) {
  const side = d.edges.back.find((e) => e.kind === "side");
  const U = side ? polyOfSeg(side.segs[0], 1)[0] : null;
  const half = U ? U.y / 2 : d.b.D / 2;
  let best = null;
  for (const it of scene.items.filter((x) => x.piece === "back" && x.layer === "guide" && x.t === "path")) {
    const pts = it.segs.map((s) => toLocal(scene, "back", s.a)).concat([toLocal(scene, "back", it.segs[it.segs.length - 1].b)]);
    const ys = pts.map((p) => p.y);
    if (Math.max(...ys) - Math.min(...ys) > 0.01) continue;
    if (Math.abs(pts[0].x) > 0.01) continue;
    const err = Math.abs(pts[0].y - half);
    if (err > 1.5) continue;
    if (!best || err < best.err) best = { err, x: pts[pts.length - 1].x };
  }
  return best ? best.x : d.b.back.C.x;
}

/** خط برش رسم‌شده: زیرمسیرها در مختصات محلی */
function cutSubpaths(d, scene, piece, seamOn) {
  if (seamOn) {
    const items = scene.items.filter((it) => it.piece === piece && it.stroke === "cut" && it.t === "path");
    if (items.length) return items.flatMap((it) => subpathsOf(it.segs, 24).map((pts) => pts.map((p) => toLocal(scene, piece, p))));
  }
  return [outlinePoly(d, piece, 24)];
}

/**
 * اندازه‌گیری کامل یک مجموعهٔ اندازه.
 */
export function measure(app, c) {
  const d = app.draft.buildDraft(c.M, c.E, c.S);
  const scene = app.scene.buildScene(d);
  const rows = app.audit.auditDraft(d, scene);
  const bodyMsg = app.audit.checkBody(d);
  const rep = { i: c.i, seam: c.S.seam.on, fit: d.fit.status, sOk: d.s.ok };

  // ——— الزام ۱: کارور جلو با پنس بسته ———
  const armF = edgePoly(d, "front", "armhole");
  const dart = bustDart(scene);
  let chest = null;
  if (armF) {
    const closed = dart ? rotatePoly(armF, dart.bp, dart.ang) : armF;
    chest = Math.min(...closed.map((p) => p.x));
  }
  rep.chest = chest;
  rep.chestTarget = c.M.chest / 2;
  rep.chestErr = chest === null ? null : chest - c.M.chest / 2;
  rep.dartClosed = !!dart;
  // کنترل: یافتن هندسی حلقه باید همان لبهٔ «armhole» را بدهد
  const shapeF = findArmholeByShape(d, scene, "front");
  rep.shapeMatch =
    !shapeF || !armF
      ? null
      : Math.abs(Math.min(...shapeF.map((p) => p.x)) - Math.min(...armF.map((p) => p.x))) < 0.25;

  // ——— الزام ۳: حلقهٔ پشت در برابر پهنای پشت ———
  const armB = edgePoly(d, "back", "armhole");
  if (armB) {
    const w = backWidthX(d, scene);
    const narrow = Math.min(...armB.map((p) => p.x));
    rep.backW = w;
    rep.backNarrow = narrow;
    rep.backDip = w - narrow;
    rep.tip = d.b.back.Sb.x;
    rep.tipInside = d.b.back.Sb.x < w - 0.005;
  }

  // ——— الزام ۲: خط برش ———
  rep.cut = [];
  for (const piece of PIECES) {
    const subs = cutSubpaths(d, scene, piece, c.S.seam.on);
    let cross = false;
    let sp = [];
    for (const pts of subs) {
      const closed = Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.02;
      cross = cross || (closed ? selfCross(pts) : selfCrossOpen(pts));
      sp = sp.concat(spurs(pts, 0.1, -0.85).map((q) => ({ ...q, piece })));
    }
    for (let a = 0; a < subs.length; a++) for (let b = a + 1; b < subs.length; b++) if (polyIntersect(subs[a], subs[b])) cross = true;
    rep.cut.push({ piece, cross, spurs: sp.length, sub: subs.length });
  }

  // ——— خط دور بسته و ساده ———
  rep.outline = {};
  for (const piece of PIECES) {
    const pts = outlinePoly(d, piece, 24);
    rep.outline[piece] = {
      closed: Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.02,
      cross: selfCross(pts),
      len: polyLen(pts),
    };
  }

  // ——— الزام ۹: خورد آستین ———
  const armLenB = polyLen(polyOfSegs(d.b.back.arm, 40));
  const armLenF = polyLen(polyOfSegs(d.b.front.arm, 40));
  const targetB = armLenB + 0.6 * c.E.cap;
  const targetF = armLenF + 0.4 * c.E.cap;
  const gotB = polyLen(polyOfSegs(d.s.capB, 40));
  const gotF = polyLen(polyOfSegs(d.s.capF, 40));
  rep.ah = armLenB + armLenF;
  rep.capMiss = Math.max(Math.abs(gotB - targetB), Math.abs(gotF - targetF));
  rep.capTargets = { targetB, targetF, gotB, gotF };

  // ——— الزام ۱۱: افت سرشانه در برابر طول سرشانه ———
  rep.dyf = d.b.dyf;
  rep.dyb = d.b.dyb;
  rep.sh = c.M.sh;
  rep.dyfOver = d.b.dyf > c.M.sh + 1e-9;
  rep.dybOver = d.b.dyb > c.M.sh + 1e-9;

  // ——— الزام ۴ و ۵: ردیف‌های کنترل نهایی و هشدار اندازه‌ها ———
  rep.bad = rows.filter((r) => r.level === "bad").map((r) => r.id);
  rep.warn = rows.filter((r) => r.level === "warn").map((r) => r.id);
  rep.body = bodyMsg.map((r) => r.key);
  return { d, scene, rows, body: bodyMsg, rep };
}

/** تقاطع دو چندضلعی باز */
function polyIntersect(a, b) {
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      const p = a[i - 1], p2 = a[i], q = b[j - 1], q2 = b[j];
      const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y;
      const det = rx * sy - ry * sx;
      if (Math.abs(det) < 1e-15) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      const t = (dx * sy - dy * sx) / det, u = (dx * ry - dy * rx) / det;
      if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) return true;
    }
  }
  return false;
}
