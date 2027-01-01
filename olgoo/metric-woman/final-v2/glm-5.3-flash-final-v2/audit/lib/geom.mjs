/**
 * ریاضی مستقل برای اندازه‌گیری هندسهٔ رسم‌شده.
 * هیچ چیزی از src/core ایمپورت نمی‌شود؛ همهٔ فرمول‌ها این‌جا از نو نوشته شده‌اند
 * تا اندازه‌گیری‌ها به فرمول‌های خود برنامه وابسته نباشند.
 * واحد: سانتی‌متر (مثل هستهٔ برنامه) مگر این‌که برعکس گفته شود.
 */

export const P = (x, y) => ({ x, y });

/** نقطهٔ روی بزیهٔ مکعبی یا خط — پیاده‌سازی مستقل */
export function bez(a, c1, c2, b, t) {
  const m = 1 - t;
  const w0 = m * m * m, w1 = 3 * m * m * t, w2 = 3 * m * t * t, w3 = t * t * t;
  return P(
    w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
    w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
  );
}

/** یک قطعه (خط یا بزیهٔ برنامه) را به چندضلعی مستقل تبدیل می‌کند */
export function polyOfSeg(s, n = 40) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(s.k === "L" ? P(s.a.x + (s.b.x - s.a.x) * t, s.a.y + (s.b.y - s.a.y) * t) : bez(s.a, s.c1, s.c2, s.b, t));
  }
  return out;
}

/** قطعه‌های ناپیوسته را به چند زیرمسیر جدا می‌شکند (جای «m» در PDF) */
export function subpathsOf(segs, n = 40) {
  const out = [];
  let cur = [];
  for (const s of segs) {
    const p = polyOfSeg(s, n);
    if (cur.length && Math.hypot(cur[cur.length - 1].x - p[0].x, cur[cur.length - 1].y - p[0].y) > 0.02) {
      out.push(cur);
      cur = [];
    }
    if (!cur.length) cur.push(p[0]);
    cur.push(...p.slice(1));
  }
  if (cur.length) out.push(cur);
  return out;
}

export function polyOfSegs(segs, n = 40) {
  const out = [];
  for (const s of segs) {
    const p = polyOfSeg(s, n);
    if (out.length) p.shift();
    out.push(...p);
  }
  return out;
}

/** طول چندضلعی */
export function polyLen(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}

/** چرخش نقطه حول مرکز */
export function rot(p, c, ang) {
  const s = Math.sin(ang), k = Math.cos(ang);
  const dx = p.x - c.x, dy = p.y - c.y;
  return P(c.x + dx * k - dy * s, c.y + dx * s + dy * k);
}

export function rotatePoly(pts, c, ang) {
  return pts.map((p) => rot(p, c, ang));
}

/**
 * تقاطع دو پاره‌خط (خروجی: true اگر فقط تماس نباشد و واقعاً قطع کنند).
 * پاره‌خط‌های همسایه که در سر مشترک می‌رسند تقاطع حساب نمی‌شوند.
 */
function segCross(p, p2, q, q2) {
  const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y;
  const det = rx * sy - ry * sx;
  if (Math.abs(det) < 1e-15) return false;
  const dx = q.x - p.x, dy = q.y - p.y;
  const t = (dx * sy - dy * sx) / det;
  const u = (dx * ry - dy * rx) / det;
  const e = 1e-7;
  return t > e && t < 1 - e && u > e && u < 1 - e;
}

/** آیا چندضلعیِ بسته خودش را قطع می‌کند؟ */
export function selfCross(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], a2 = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(a, a2, pts[j], pts[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** آیا چندضلعی باز خودش را قطع می‌کند؟ */
export function selfCrossOpen(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], a2 = pts[i + 1];
    for (let j = i + 2; j < n; j++) {
      if (segCross(a, a2, pts[j], pts[j + 1])) return true;
    }
  }
  return false;
}

/**
 * زائدهٔ رفت‌وبرگشتی: جایی که مسیر زیر می‌شود و برمی‌گردد.
 * دو قطعهٔ پشت سر هم که زاویه‌شان بیش از ۱۳۵ درجه بسته است و هر دو بلندتر از حدّ اند.
 */
export function spurs(pts, minLen = 0.15, cosLimit = -0.72) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const u = P(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const v = P(pts[i + 1] ? pts[i + 1].x - pts[i].x : 0, pts[i + 1] ? pts[i + 1].y - pts[i].y : 0);
    const lu = Math.hypot(u.x, u.y), lv = Math.hypot(v.x, v.y);
    if (lu < minLen || lv < minLen) continue;
    const c = (u.x * v.x + u.y * v.y) / (lu * lv);
    if (c < cosLimit) out.push({ i, angle: (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI, len: Math.min(lu, lv) });
  }
  return out;
}

/** کمترین x روی چندضلعی */
export const minX = (pts) => Math.min(...pts.map((p) => p.x));
/** بیشترین x */
export const maxX = (pts) => Math.max(...pts.map((p) => p.x));
export const minY = (pts) => Math.min(...pts.map((p) => p.y));
export const maxY = (pts) => Math.max(...pts.map((p) => p.y));

/** x چندضلعی در تراز y (میانگین تقاطع‌ها) */
export function xAtY(pts, y) {
  const xs = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if ((a.y <= y && b.y >= y) || (b.y <= y && a.y >= y)) {
      const d = b.y - a.y;
      xs.push(Math.abs(d) < 1e-12 ? (a.x + b.x) / 2 : a.x + ((b.x - a.x) * (y - a.y)) / d);
    }
  }
  return xs.length ? xs[xs.length > 1 && Math.abs(xs[0] - xs[xs.length - 1]) < 1e-9 ? 0 : Math.floor(xs.length / 2)] : null;
}

/** مولد شبه‌تصادفی با بذر ثابت */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
