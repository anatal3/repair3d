/**
 * لایهٔ مستقل جای دوخت. ورودی: لبه‌های خالص قطعه؛ خروجی: خط برش.
 * هیچ فرمولی از ترسیم در این‌جا تغییر نمی‌کند. لبهٔ «تا» جای دوخت صفر دارد.
 */
import { type P, type Seg, arcLen, at, line, pt } from "./bezier";
import type { EdgeKind, PieceDraft } from "./draft";
import type { Settings } from "./fields";

export function flatten(segs: Seg[], step = 0.2): P[] {
  const out: P[] = [];
  for (const s of segs) {
    const n = s.k === "L" ? 1 : Math.max(4, Math.ceil(arcLen(s) / step));
    for (let i = out.length ? 1 : 0; i <= n; i++) out.push(at(s, i / n));
  }
  return out;
}

export function polyArea(p: P[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[i];
    const r = p[(i + 1) % p.length];
    a += q.x * r.y - r.x * q.y;
  }
  return a / 2;
}

function segX(a: P, b: P, c: P, d: P): { t: number; u: number; p: P } | null {
  const r = pt(b.x - a.x, b.y - a.y);
  const s = pt(d.x - c.x, d.y - c.y);
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, p: pt(a.x + r.x * t, a.y + r.y * t) };
}
function lineX(a: P, b: P, c: P, d: P): P | null {
  const r = pt(b.x - a.x, b.y - a.y);
  const s = pt(d.x - c.x, d.y - c.y);
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  return pt(a.x + r.x * t, a.y + r.y * t);
}

export const allowanceFor = (S: Settings, piece: PieceDraft, kind: EdgeKind): number => {
  if (kind === "fold") return 0;
  if (kind === "hem") return S.seamHem;
  const small = ["stand", "collar", "cuff", "towerBig", "towerSmall", "placket", "pocket"].includes(piece.id);
  if (kind === "small" || small) return S.seamCollar;
  return S.seam;
};

function offsetPoly(pts: P[], d: number, sign: number): P[] {
  if (d === 0) return pts.map((q) => ({ ...q }));
  const n = pts.length;
  const out: P[] = [];
  const nrm = (a: P, b: P) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return pt((sign * dy) / l, (-sign * dx) / l);
  };
  for (let i = 0; i < n; i++) {
    const n1 = i > 0 ? nrm(pts[i - 1], pts[i]) : nrm(pts[0], pts[1]);
    const n2 = i < n - 1 ? nrm(pts[i], pts[i + 1]) : n1;
    let mx = n1.x + n2.x;
    let my = n1.y + n2.y;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
    const cos = Math.max(0.35, mx * n1.x + my * n1.y);
    out.push(pt(pts[i].x + (mx * d) / cos, pts[i].y + (my * d) / cos));
  }
  return out;
}

export interface CutResult {
  poly: P[];
  segs: Seg[];
  net: P[];
}

/** خط برش یک قطعه */
export function cutLine(piece: PieceDraft, S: Settings): CutResult {
  const edgesPts = piece.edges.map((e) => flatten(e.segs));
  const net = edgesPts.flatMap((p, i) => (i === 0 ? p : p.slice(1)));
  const sign = polyArea(net) > 0 ? 1 : -1;
  const ds = piece.edges.map((e) => (S.seamOn ? allowanceFor(S, piece, e.kind) : 0));
  const offs = edgesPts.map((p, i) => offsetPoly(p, ds[i], sign));
  const n = offs.length;
  // پیوند لبه‌ها: تقاطع دم و سر یا امتداد خط
  const start: number[] = offs.map(() => 0);
  const end: number[] = offs.map((o) => o.length - 1);
  const joinPt: (P | null)[] = offs.map(() => null);
  for (let i = 0; i < n; i++) {
    const A = offs[i];
    const j = (i + 1) % n;
    const Bp = offs[j];
    let found: { ia: number; ib: number; p: P } | null = null;
    const K = 40;
    for (let a = A.length - 2; a >= Math.max(0, A.length - 1 - K) && !found; a--) {
      for (let b = 0; b < Math.min(Bp.length - 1, K) && !found; b++) {
        if (a === A.length - 2 && b === 0 && ds[i] === 0 && ds[j] === 0) continue;
        const x = segX(A[a], A[a + 1], Bp[b], Bp[b + 1]);
        if (x) found = { ia: a, ib: b + 1, p: x.p };
      }
    }
    if (found) {
      end[i] = found.ia;
      start[j] = found.ib;
      joinPt[i] = found.p;
    } else {
      const a0 = A[A.length - 2];
      const a1 = A[A.length - 1];
      const b0 = Bp[0];
      const b1 = Bp[1];
      const x = lineX(a0, a1, b0, b1);
      const corner = edgesPts[i][edgesPts[i].length - 1];
      const lim = 4 * Math.max(ds[i], ds[j], 0.1);
      if (x && Math.hypot(x.x - corner.x, x.y - corner.y) <= lim) joinPt[i] = x;
    }
  }
  const poly: P[] = [];
  for (let i = 0; i < n; i++) {
    const A = offs[i];
    for (let k = start[i]; k <= end[i]; k++) poly.push(A[k]);
    const jp = joinPt[i];
    if (jp) poly.push(jp);
  }
  // حذف نقاط تکراری
  const clean: P[] = [];
  for (const q of poly) {
    const l = clean[clean.length - 1];
    if (!l || Math.hypot(l.x - q.x, l.y - q.y) > 1e-6) clean.push(q);
  }
  const segs: Seg[] = clean.map((q, i) => line(q, clean[(i + 1) % clean.length]));
  return { poly: clean, segs, net };
}

/** تقاطع خودی چندضلعی بسته (جفت‌های غیرهمسایه) */
export function selfIntersections(poly: P[], maxReport = 5): P[] {
  const n = poly.length;
  const hits: P[] = [];
  const bb = poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
  });
  for (let i = 0; i < n && hits.length < maxReport; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const A = bb[i];
      const B = bb[j];
      if (A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1]) continue;
      const x = segX(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n]);
      if (x && x.t > 1e-9 && x.t < 1 - 1e-9 && x.u > 1e-9 && x.u < 1 - 1e-9) {
        hits.push(x.p);
        if (hits.length >= maxReport) break;
      }
    }
  }
  return hits;
}

/** آیا همهٔ نقاط خط خالص داخل خط برش هستند (یا روی لبهٔ تا) */
export function pointInPoly(p: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
