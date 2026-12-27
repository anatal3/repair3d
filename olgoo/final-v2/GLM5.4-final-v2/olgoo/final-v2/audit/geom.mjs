/**
 * هندسهٔ مستقل آزمون‌ها. هیچ تابعی از خود برنامه (bezier.ts و مانند آن) این‌جا وارد نشده است:
 * منحنی‌ها این‌جا با فرمول برنشتاین به چندضلعی شکسته می‌شوند و همهٔ اندازه‌ها از روی همان چندضلعی گرفته می‌شوند.
 */

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** چرخش p به اندازهٔ a رادیان حول c (y رو به پایین) */
export const rot = (p, c, a) => {
  const s = Math.sin(a);
  const k = Math.cos(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};
/** زاویهٔ علامت‌داری که p را با چرخش حول c روی q می‌نشاند */
export const signedAngle = (p, q, c) =>
  Math.atan2((p.x - c.x) * (q.y - c.y) - (p.y - c.y) * (q.x - c.x), (p.x - c.x) * (q.x - c.x) + (p.y - c.y) * (q.y - c.y));

/** هر قطعه (خط یا بزیه) به یک چندضلعی؛ خروجی: آرایه‌ای از چندضلعی‌ها با مختصات [x, y] */
export function segPolys(segs, n = 48) {
  const out = [];
  for (const s of segs) {
    if (!s) continue;
    if (s.k === "L") {
      out.push([
        [s.a.x, s.a.y],
        [s.b.x, s.b.y],
      ]);
      continue;
    }
    const p = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const m = 1 - t;
      const b0 = m * m * m;
      const b1 = 3 * m * m * t;
      const b2 = 3 * m * t * t;
      const b3 = t * t * t;
      p.push([b0 * s.a.x + b1 * s.c1.x + b2 * s.c2.x + b3 * s.b.x, b0 * s.a.y + b1 * s.c1.y + b2 * s.c2.y + b3 * s.b.y]);
    }
    out.push(p);
  }
  return out;
}
export const allFinite = (segs) =>
  (segs || []).every((s) => [s.a, s.b, s.c1, s.c2].every((p) => !p || (Number.isFinite(p.x) && Number.isFinite(p.y))));

/** طول مسیر با جمع وترهای یک چندضلعی متراکم */
export function polyLen(segs, n = 600) {
  let L = 0;
  for (const p of segPolys(segs, n)) for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return L;
}
/** کمینهٔ x روی مسیر (و y جای آن) */
export function minX(segs, n = 96) {
  let x = Infinity;
  let y = 0;
  for (const p of segPolys(segs, n))
    for (const q of p)
      if (q[0] < x) {
        x = q[0];
        y = q[1];
      }
  return { x, y };
}

/** تقاطع واقعی (نه تماس) دو پاره‌خط */
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function proper(a, b, c, d, e) {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}
/**
 * خط دور بسته: تعداد تقاطعهای واقعی پارهخطهای ناهمسایه و پارهخطهای همپوشان که خلاف هم رفتهاند.
 * @param segs مسیر بسته (قطعههای پیوسته)
 * @param tol بزرگترین انحراف مجاز در «پیوستن دو سر» (همان واحد ورودی)
 */
export function outlineTests(segs, tol = 0.01) {
  const polys = segPolys(segs, 32);
  const E = [];
  polys.forEach((p, k) => {
    for (let i = 0; i < p.length - 1; i++) E.push({ a: p[i], b: p[i + 1], k });
  });
  const n = E.length;
  let crossings = 0;
  let overlaps = 0;
  const crossAt = [];
  for (let i = 0; i < n; i++) {
    const a = E[i];
    const bx0 = Math.min(a.a[0], a.b[0]);
    const bx1 = Math.max(a.a[0], a.b[0]);
    const by0 = Math.min(a.a[1], a.b[1]);
    const by1 = Math.max(a.a[1], a.b[1]);
    for (let j = i + 1; j < n; j++) {
      if (E[j].k - a.k <= 1) continue;
      if (i === 0 && j === n - 1) continue;
      const b = E[j];
      if (bx1 < Math.min(b.a[0], b.b[0]) || bx0 > Math.max(b.a[0], b.b[0]) || by1 < Math.min(b.a[1], b.b[1]) || by0 > Math.max(b.a[1], b.b[1])) continue;
      if (proper(a.a, a.b, b.a, b.b, 1e-9)) {
        crossings++;
        if (crossAt.length < 3) crossAt.push([(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2], [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]);
        continue;
      }
      // همپوشانی خلاف جهت: دو پارهخط روی یک خط، روبهروی هم، با اشتراک بلندتر از tol
      const ux = a.b[0] - a.a[0];
      const uy = a.b[1] - a.a[1];
      const vx = b.b[0] - b.a[0];
      const vy = b.b[1] - b.a[1];
      const la = Math.hypot(ux, uy);
      const lb = Math.hypot(vx, vy);
      if (la < 1e-9 || lb < 1e-9) continue;
      if (Math.abs(ux * vy - uy * vx) / (la * lb) > 1e-6) continue;
      const t0 = ((b.a[0] - a.a[0]) * ux + (b.a[1] - a.a[1]) * uy) / (la * la);
      const t1 = ((b.b[0] - a.a[0]) * ux + (b.b[1] - a.a[1]) * uy) / (la * la);
      const ov = Math.min(Math.max(t0, t1), 1) - Math.max(Math.min(t0, t1), 0);
      if ((ux * vx + uy * vy) / (la * lb) < -0.99 && ov * la > tol) {
        overlaps++;
        if (crossAt.length < 3) crossAt.push([(a.a[0] + a.b[0]) / 2, (a.a[1] + a.b[1]) / 2]);
      }
    }
  }
  // سر و ته مسیر
  const first = polys[0]?.[0];
  const last = polys[n ? E[n - 1].k : 0]?.at(-1);
  const gap = first && last ? Math.hypot(first[0] - last[0], first[1] - last[1]) : NaN;
  // برگشت‌های رفت‌وبرگشتی: زاویهٔ مماسِ پایان هر قطعه با مماسِ آغاز قطعهٔ بعد.
  // ادامهٔ مستقیم ۰ درجه است؛ گوشهٔ گونیا ۹۰ درجه؛ بیشتر از ۱۱۰ درجه یعنی مسیر روی خودش برگشته است (زائدهٔ رفت‌وبرگشتی).
  const tanEnd = (s) => (s.k === "L" ? [s.b.x - s.a.x, s.b.y - s.a.y] : [s.b.x - s.c2.x, s.b.y - s.c2.y]);
  const tanStart = (s) => (s.k === "L" ? [s.b.x - s.a.x, s.b.y - s.a.y] : [s.c1.x - s.a.x, s.c1.y - s.a.y]);
  const revs = [];
  let minAng = 180;
  for (let i = 0; i < segs.length - 1; i++) {
    const u = tanEnd(segs[i]);
    const w = tanStart(segs[i + 1]);
    const lu = Math.hypot(u[0], u[1]);
    const lw = Math.hypot(w[0], w[1]);
    if (lu < 1e-9 || lw < 1e-9) continue;
    const ang = (Math.acos(Math.min(1, Math.max(-1, (u[0] * w[0] + u[1] * w[1]) / (lu * lw)))) * 180) / Math.PI;
    minAng = Math.min(minAng, ang);
    if (ang > 110) revs.push({ i, ang });
  }
  return { crossings, overlaps, gap, spikes: revs.length, spikeAngles: revs.map((s) => s.ang), minAng, crossAt };
}

const tEnd = (s) => (s.k === "L" ? [s.b.x - s.a.x, s.b.y - s.a.y] : [s.b.x - s.c2.x, s.b.y - s.c2.y]);
const tStart = (s) => (s.k === "L" ? [s.b.x - s.a.x, s.b.y - s.a.y] : [s.c1.x - s.a.x, s.c1.y - s.a.y]);
const vecAng = (u, w) => {
  const lu = Math.hypot(u[0], u[1]);
  const lw = Math.hypot(w[0], w[1]);
  return lu < 1e-9 || lw < 1e-9 ? 0 : (Math.acos(Math.min(1, Math.max(-1, (u[0] * w[0] + u[1] * w[1]) / (lu * lw)))) * 180) / Math.PI;
};
/**
 * زواید واقعی خط برش: گوشهٔ تیزِ خط برش فقط وقتی درست است که خودِ خط دوخت هم در همان جا گوشهٔ تیز داشته باشد
 * (نوک تیزِ قطعه، مثل زیر بغل آستینِ جمع‌شونده) یا گوشهٔ عمدیِ زاپاس لبه. اگر خط دوخت در نزدیک‌ترین جا صاف باشد،
 * یا رأسِ برش از حدِ یک گوشهٔ میتری (۲٫۴۵ برابر جای دوخت) دورتر باشد، مسیر روی خودش برگشته است.
 * @param cut مسیر برش
 * @param edges قطعه‌های خط دوخت همان قطعه (همان مختصات)
 * @param dmax بزرگترین جای دوخت (همان واحد)
 */
export function realSpurs(cut, edges, dmax) {
  const corners = [];
  for (const segs of edges) {
    for (let j = 0; j < segs.length - 1; j++) corners.push({ q: segs[j].b, ang: vecAng(tEnd(segs[j]), tStart(segs[j + 1])) });
    // گوشهٔ بستنِ خط دور: آخرین قطعه به اولین قطعه می‌رسد
    if (segs.length > 1) corners.push({ q: segs[segs.length - 1].b, ang: vecAng(tEnd(segs[segs.length - 1]), tStart(segs[0])) });
  }
  const out = [];
  for (let i = 0; i < cut.length - 1; i++) {
    const ang = vecAng(tEnd(cut[i]), tStart(cut[i + 1]));
    if (ang <= 110) continue;
    const v = cut[i].b;
    let best = null;
    for (const c of corners) {
      const dd = Math.hypot(c.q.x - v.x, c.q.y - v.y);
      if (!best || dd < best.dd) best = { dd, ang: c.ang };
    }
    // عیب است اگر: خط دوخت آن‌جا صاف باشد (گوشه‌ای ندارد)، یا زاویهٔ گوشهٔ برش با گوشهٔ خط دوخت نخواند، یا از حد میتری دورتر باشد
    if (!best || best.ang < 25 || best.dd > 2.45 * dmax + 0.3)
      out.push({ x: v.x, y: v.y, ang, refAng: best?.ang, refDist: best?.dd });
  }
  return out;
}

/** فاصلهٔ هر رأس مسیر برش تا نزدیکترین نقطهٔ خط دوخت (نمونه‌برداری از منحنی‌های خط دوخت) */
export function farFrom(segs, ref, limit) {
  const pts = [];
  for (const p of segPolys(ref, 16)) for (const q of p) pts.push(q);
  const far = [];
  for (const s of segs || []) {
    for (const q of [s.a, s.b]) {
      let best = Infinity;
      for (const p of pts) {
        const dd = (p[0] - q.x) * (p[0] - q.x) + (p[1] - q.y) * (p[1] - q.y);
        if (dd < best) best = dd;
      }
      if (Math.sqrt(best) > limit) far.push({ x: q.x, y: q.y, d: Math.sqrt(best) });
    }
  }
  return far;
}
