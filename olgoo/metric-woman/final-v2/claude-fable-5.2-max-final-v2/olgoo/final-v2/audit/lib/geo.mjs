/**
 * اندازه‌گیری مستقل از روی هندسهٔ کشیده‌شده.
 * این فایل هیچ چیزی از کد برنامه import نمی‌کند: منحنی‌ها را خودش به چندخطی می‌شکند، خودش می‌چرخاند و خودش تقاطع می‌گیرد.
 * ورودی: scene.items همان فهرست رسمی است که صفحه، SVG و PDF از رویش کشیده می‌شوند (واحد mm).
 */
export const TOL_CM = 0.05; // نیم میلی‌متر

export const ptOn = (s, t) => {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  const a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
  return { x: a * s.a.x + b * s.c1.x + c * s.c2.x + d * s.b.x, y: a * s.a.y + b * s.c1.y + c * s.c2.y + d * s.b.y };
};
/** چندخطی یک مسیر؛ نقطه‌های تکراری حذف می‌شوند */
export function poly(segs, nC = 64, dedupe = 1e-9) {
  const out = [];
  for (const s of segs) {
    const n = s.k === "L" ? 1 : nC;
    for (let i = 0; i <= n; i++) {
      const p = ptOn(s, i / n);
      const l = out[out.length - 1];
      if (!l || Math.hypot(l.x - p.x, l.y - p.y) > dedupe) out.push(p);
    }
  }
  return out;
}
export const polyLen = (p) => {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
  return n;
};
export const pathLen = (segs) => polyLen(poly(segs, 400));
export const rot = (p, c, a) => {
  const s = Math.sin(a), k = Math.cos(a), dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
};
const finite = (segs) => segs.every((s) => [s.a, s.b, s.c1, s.c2].every((p) => !p || (Number.isFinite(p.x) && Number.isFinite(p.y))));

/** تقاطع واقعی دو پاره‌خط: هر دو سرِ هر کدام باید با حاشیهٔ margin در دو طرف دیگری باشند (تماس و هم‌خطی شمرده نمی‌شود) */
function properCross(a, b, c, d, margin) {
  const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(d.x - c.x, d.y - c.y);
  if (l1 < 1e-12 || l2 < 1e-12) return false;
  const o = (p, q, r, l) => ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / l;
  const d1 = o(a, b, c, l1), d2 = o(a, b, d, l1), d3 = o(c, d, a, l2), d4 = o(c, d, b, l2);
  return ((d1 > margin && d2 < -margin) || (d1 < -margin && d2 > margin)) && ((d3 > margin && d4 < -margin) || (d3 < -margin && d4 > margin));
}
/**
 * شمار تقاطع‌های واقعی میان یال‌ها. edges: [{a,b,g,i}]؛ دو یال پشت‌سرهم از یک گروه (|i−j|≤1 یا دو سر مسیر بسته) مقایسه نمی‌شوند.
 */
export function countCrossings(edges, margin = 1e-6, closedGroups = new Set()) {
  const E = edges.map((e) => ({ ...e, x0: Math.min(e.a.x, e.b.x), x1: Math.max(e.a.x, e.b.x), y0: Math.min(e.a.y, e.b.y), y1: Math.max(e.a.y, e.b.y) }));
  E.sort((p, q) => p.x0 - q.x0);
  const size = {};
  for (const e of E) size[e.g] = Math.max(size[e.g] ?? 0, e.i + 1);
  let n = 0;
  let first = null;
  for (let i = 0; i < E.length; i++) {
    const p = E[i];
    for (let j = i + 1; j < E.length && E[j].x0 <= p.x1; j++) {
      const q = E[j];
      if (q.y0 > p.y1 || q.y1 < p.y0) continue;
      if (p.g === q.g) {
        const k = Math.abs(p.i - q.i);
        if (k <= 1 || (closedGroups.has(p.g) && k === size[p.g] - 1)) continue;
      }
      if (properCross(p.a, p.b, q.a, q.b, margin)) {
        n++;
        if (!first) first = { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 };
      }
    }
  }
  return { n, first };
}
const edgesOf = (pts, g, closed) => {
  const out = [];
  for (let i = 1; i < pts.length; i++) out.push({ a: pts[i - 1], b: pts[i], g, i: i - 1 });
  if (closed && pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) > 1e-9) out.push({ a: pts[pts.length - 1], b: pts[0], g, i: pts.length - 1 });
  return out;
};

/** خط برش: بسته بودن، تقاطع با خودش، زائدهٔ رفت‌وبرگشتی (چرخش بیش از ۱۷۰ درجه)، و اینکه خط دوخت بیرون از آن نیفتد */
export function cutLineCheck(segs, stitchSegs) {
  const res = { open: 0, cross: 0, spur: 0, outside: 0, where: null };
  if (!segs.length || !finite(segs)) return { ...res, open: 1 };
  for (let i = 0; i < segs.length; i++) {
    const nx = segs[(i + 1) % segs.length];
    if (Math.hypot(segs[i].b.x - nx.a.x, segs[i].b.y - nx.a.y) > 1e-4) res.open++;
  }
  // رأس‌های نزدیک‌تر از یک میکرون یکی حساب می‌شوند تا پلهٔ نادیدنی زائده را پنهان نکند
  const pts = poly(segs, 10, 1e-3);
  if (pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-3) pts.pop();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n], c = pts[i], q = pts[(i + 1) % n];
    const ux = c.x - p.x, uy = c.y - p.y, vx = q.x - c.x, vy = q.y - c.y;
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu <= 0 || lv <= 0) continue;
    if ((ux * vx + uy * vy) / (lu * lv) < -0.9848) {
      res.spur++;
      res.where ??= { x: c.x, y: c.y, kind: "spur" };
    }
  }
  const cr = countCrossings(edgesOf(pts, "cut", true), 1e-6, new Set(["cut"]));
  res.cross = cr.n;
  if (cr.first) res.where ??= { ...cr.first, kind: "cross" };
  // خط دوخت باید درون خط برش یا روی آن باشد
  if (stitchSegs?.length) {
    const inside = (q) => {
      let w = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = pts[i], b = pts[j];
        if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) w = !w;
      }
      return w;
    };
    const near = (q) => {
      let best = Infinity;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = pts[j], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
        if (best < 0.02) return best;
      }
      return best;
    };
    for (const s of stitchSegs) {
      for (const q of poly([s], 6)) {
        if (!inside(q) && near(q) > 0.02) {
          res.outside++;
          res.where ??= { x: q.x, y: q.y, kind: "outside" };
        }
      }
    }
  }
  return res;
}

const isLine = (it) => it.segs.length === 1 && it.segs[0].k === "L";
const sel = (items, piece, layer, step, strokes) =>
  items.filter((it) => it.t === "path" && it.piece === piece && (!layer || it.layer === layer) && (!step || it.step === step) && (!strokes || strokes.includes(it.stroke)));
const OUT = ["main", "stitch"];
/** سرِ حلقه که به خط سرشانه چسبیده است (نه بر اساس y: پنس خیلی بزرگ ترتیب را برعکس می‌کند) */
const tipFirst = (pts, shoulder) => {
  const ends = shoulder.flatMap((it) => [it.segs[0].a, it.segs[0].b]);
  if (!ends.length) return pts[0].y <= pts[pts.length - 1].y;
  const d = (p) => Math.min(...ends.map((e) => Math.hypot(e.x - p.x, e.y - p.y)));
  return d(pts[0]) <= d(pts[pts.length - 1]);
};
/** x مسیر در تراز y (اولین برخورد)؛ اگر مسیر به این تراز نرسد NaN */
const xAt = (segs, y) => {
  const p = poly(segs, 64);
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
  }
  return NaN;
};

/**
 * همهٔ اندازه‌های مستقل یک الگو. M و E فقط به‌عنوان «هدف» (اندازهٔ بدن) استفاده می‌شوند، نه برای بازسازی هندسه.
 * خروجی بر حسب سانتی‌متر.
 */
export function measureScene(scene, M, E) {
  const items = scene.items;
  const r = { nan: 0, notes: [] };
  for (const it of items) {
    if (it.t === "path" && !finite(it.segs)) r.nan++;
    if (it.t !== "path" && !(Number.isFinite(it.p.x) && Number.isFinite(it.p.y))) r.nan++;
  }
  const xs = (list) => list.flatMap((it) => it.segs.flatMap((s) => [s.a.x, s.b.x]));

  // ——— جلو: کارور با پنس بسته ———
  {
    const arm = sel(items, "front", "outline", "f5", OUT)[0];
    const xCF = Math.max(...xs(sel(items, "front", null, "f1", null)));
    if (arm && Number.isFinite(xCF)) {
      let pts = poly(arm.segs, 400);
      const shLines = sel(items, "front", "outline", "f3", OUT).filter(isLine);
      if (!tipFirst(pts, shLines)) pts.reverse(); // از سرشانه به زیر بغل
      const yUnder = pts[pts.length - 1].y;
      const sgn = Math.sign(pts[Math.floor(pts.length / 2)].x - xCF) || 1;
      const w = (p) => (sgn * (p.x - xCF)) / 10;
      const legs = sel(items, "front", "darts", "f3", ["dart"]).filter(isLine);
      let ang = 0;
      let BP = null;
      if (legs.length >= 2) {
        BP = legs[0].segs[0].b;
        const tops = legs.slice(0, 2).map((l) => l.segs[0].a).sort((p, q) => w(p) - w(q));
        const v1 = { x: tops[0].x - BP.x, y: tops[0].y - BP.y }; // ساق نزدیک‌تر به وسط جلو
        const v2 = { x: tops[1].x - BP.x, y: tops[1].y - BP.y }; // ساق سمت حلقه
        ang = Math.atan2(v2.x * v1.y - v2.y * v1.x, v2.x * v1.x + v2.y * v1.y);
        pts = pts.map((p) => rot(p, BP, ang));
      }
      let min = Infinity;
      let at = 0;
      pts.forEach((p, i) => {
        if (w(p) < min) {
          min = w(p);
          at = i / (pts.length - 1);
        }
      });
      r.front = { narrow: min, at, tip: w(pts[0]), under: w(pts[pts.length - 1]), target: M.chest / 2, dartDeg: (Math.abs(ang) * 180) / Math.PI, len: polyLen(pts) / 10 };
      r.front.yUnder = yUnder;
      const bpDot = items.find((it) => it.t === "dot" && it.piece === "front" && it.step === "f1");
      r.front.bp = bpDot ? w(bpDot.p) : NaN;
      r.front.yBP = bpDot ? bpDot.p.y : NaN;
      r.front.cls = r.front.under < r.front.target - TOL_CM ? "underInside" : r.front.tip < r.front.target - TOL_CM ? "tipInside" : "feasible";
      // نوک پنس باید درون قطعه بماند: ساق‌های پنس سینه نباید خط دور جلو را قطع کنند
      const legEdges = legs.slice(0, 2).map((l, g) => ({ a: l.segs[0].a, b: l.segs[0].b, g: `leg${g}`, i: 0 }));
      const rim = [];
      sel(items, "front", "outline", null, OUT).forEach((it, g) => rim.push(...edgesOf(poly(it.segs, 24), g, false)));
      r.front.dartCross = legEdges.length ? countCrossings([...legEdges, ...rim]).n - countCrossings(rim).n : 0;
      r.front.miss = r.front.narrow - r.front.target;
      // برای دستهٔ «سرِ شانه درون خط»: حلقه نباید از خودِ سرِ شانه تورفته‌تر شود، و پس از رسیدن به خط کارور نباید دوباره به درون برگردد
      r.front.dip = r.front.tip - min;
      const reach = pts.findIndex((p) => w(p) >= r.front.target - TOL_CM);
      r.front.reentry = reach < 0 ? 0 : Math.max(0, r.front.target - Math.min(...pts.slice(reach).map(w)));
      // طول سرشانهٔ جلو (دو تکهٔ دو طرف پنس)
      const sh = shLines;
      r.front.shoulder = sh.reduce((n, it) => n + Math.hypot(it.segs[0].b.x - it.segs[0].a.x, it.segs[0].b.y - it.segs[0].a.y), 0) / 10;
      if (sh.length && BP) {
        const H = sh[0].segs[0].a;
        r.front.sbp = Math.hypot(BP.x - H.x, BP.y - H.y) / 10;
      }
    } else r.notes.push("front armhole not found");
  }

  // ——— پشت: حلقه نسبت به خط پهنای پشت ———
  {
    const arm = sel(items, "back", "outline", "b5", OUT)[0];
    const xCB = Math.min(...xs(sel(items, "back", null, "b1", null)));
    const guide = sel(items, "back", "guide", "b4", null).filter(isLine)[0];
    if (arm && guide && Number.isFinite(xCB)) {
      const pts = poly(arm.segs, 400);
      if (!tipFirst(pts, sel(items, "back", "outline", "b3", OUT).filter(isLine))) pts.reverse();
      const w = (p) => (p.x - xCB) / 10;
      const line = Math.max(w(guide.segs[0].a), w(guide.segs[0].b));
      let min = Infinity;
      for (const p of pts) min = Math.min(min, w(p));
      r.back = { narrow: min, line, body: M.back / 2, tip: w(pts[0]), under: w(pts[pts.length - 1]), len: polyLen(pts) / 10 };
      r.back.cls = r.back.under < line - TOL_CM ? "underInside" : r.back.tip < line - TOL_CM ? "tipInside" : "feasible";
      r.back.short = line - min; // مثبت یعنی حلقه از خط پهنای پشت تو رفته
      r.back.dip = r.back.tip - min;
      const reach = pts.findIndex((p) => w(p) >= line - TOL_CM);
      r.back.reentry = reach < 0 ? 0 : Math.max(0, line - Math.min(...pts.slice(reach).map(w)));
      r.back.yUnder = pts[pts.length - 1].y;
      const sh = sel(items, "back", "outline", "b3", OUT).filter(isLine);
      r.back.shoulder = sh.reduce((n, it) => n + Math.hypot(it.segs[0].b.x - it.segs[0].a.x, it.segs[0].b.y - it.segs[0].a.y), 0) / 10;
      // قراردادهای اندازه (برای راهنمای فیلدها)
      const yN = sh.length ? sh[0].segs[0].a.y : NaN;
      const neck = sel(items, "back", "outline", "b2", OUT)[0];
      const yNape = neck ? neck.segs[0].a.y : NaN;
      const lvl = (layer, step) => {
        const it = sel(items, "back", layer, step, null).filter((q) => isLine(q) && Math.abs(q.segs[0].a.y - q.segs[0].b.y) < 1e-9)[0];
        return it ? it.segs[0].a.y : NaN;
      };
      const yW = lvl("waist", "b1");
      const hip = Math.max(...sel(items, "back", "guide", "b1", null).filter((q) => isLine(q) && Math.abs(q.segs[0].a.y - q.segs[0].b.y) < 1e-9).map((q) => q.segs[0].a.y));
      r.back.yWaist = yW;
      r.back.yHip = hip;
      r.conv = { blFromSideNeck: (yW - yN) / 10, blFromNape: (yW - yNape) / 10, shirtFromSideNeck: (lvl("shirt", "b8") - yN) / 10, dressFromSideNeck: (lvl("dress", "b8") - yN) / 10, whVertical: (hip - yW) / 10 };
    } else r.notes.push("back armhole not found");
  }

  // ——— آستین: طول کاپ در برابر حلقه ———
  {
    const cb = sel(items, "sleeve", "outline", "s2", OUT)[0];
    const cf = sel(items, "sleeve", "outline", "s3", OUT)[0];
    if (cb && cf && r.front && r.back) {
      const lb = pathLen(cb.segs) / 10, lf = pathLen(cf.segs) / 10;
      const ah = r.front.len + r.back.len;
      r.sleeve = { capB: lb, capF: lf, ah, ease: lb + lf - ah, target: E.cap, miss: lb + lf - ah - E.cap, missB: lb - r.back.len - 0.6 * E.cap, missF: lf - r.front.len - 0.4 * E.cap };
      const all = [...poly(cb.segs, 64), ...poly(cf.segs, 64)];
      const top = Math.min(...all.map((p) => p.y));
      const under = Math.max(...all.map((p) => p.y));
      const wr = sel(items, "sleeve", "outline", "s5", OUT).filter((q) => isLine(q) && Math.abs(q.segs[0].a.y - q.segs[0].b.y) < 1e-9)[0];
      r.sleeve.capH = (under - top) / 10;
      r.sleeve.len = wr ? (wr.segs[0].a.y - top) / 10 : NaN;
    } else r.notes.push("sleeve cap not found");
  }

  // ——— دورها: از تقاطع واقعی خط پهلو، خط وسط و ساق‌های پنس کمر در هر تراز ———
  if (r.front && r.back) {
    const xC = { back: Math.min(...xs(sel(items, "back", null, "b1", null))), front: Math.max(...xs(sel(items, "front", null, "f1", null))) };
    const width = (piece, side, dart, y) => {
      const far = (it) => Math.abs(it.segs[0].a.x - xC[piece]);
      const sides = sel(items, piece, "outline", side, OUT).sort((p, q) => far(q) - far(p));
      if (!sides.length) return NaN;
      const xs_ = xAt(sides[0].segs, y);
      let xc = xC[piece];
      if (sides[1]) {
        const v = xAt(sides[1].segs, y);
        if (Number.isFinite(v)) xc = v;
      }
      const legs = sel(items, piece, "darts", dart, ["dart"]);
      let gap = 0;
      if (legs.length >= 2) {
        const a = xAt(legs[0].segs, y), b = xAt(legs[1].segs, y);
        if (Number.isFinite(a) && Number.isFinite(b)) gap = Math.abs(a - b);
      }
      return (Math.abs(xs_ - xc) - gap) / 10;
    };
    const girth = (y) => 2 * (width("back", "b6", "b7", y) + width("front", "f6", "f7", y));
    r.girth = {
      bust: girth(r.back.yUnder), bustTarget: M.bust + E.eb, waist: girth(r.back.yWaist), waistTarget: M.waist + E.ew,
      hip: girth(r.back.yHip), hipTarget: M.hip + E.eh, bpEase: girth(r.front.yBP) - M.bust,
    };
  }

  // ——— خط دور هر قطعه: تقاطع با خودش ———
  r.outlineCross = {};
  for (const piece of ["back", "front", "sleeve"]) {
    const edges = [];
    sel(items, piece, "outline", null, OUT).forEach((it, g) => edges.push(...edgesOf(poly(it.segs, 24), g, false)));
    // نوکِ تاخوردهٔ پنس سرشانه هم بخشی از لبهٔ واقعی قطعه است (در لایهٔ پنس‌ها کشیده می‌شود)
    items.filter((it) => it.t === "path" && it.piece === piece && it.layer === "darts" && (it.step === "b3" || it.step === "f3") && it.segs.length === 2)
      .forEach((it, g) => edges.push(...edgesOf(poly(it.segs, 1), `peak${g}`, false)));
    r.outlineCross[piece] = countCrossings(edges).n;
  }

  // ——— خط برش با جای دوخت ———
  r.cut = {};
  for (const piece of ["back", "front", "sleeve"]) {
    const cut = items.filter((it) => it.t === "path" && it.piece === piece && it.stroke === "cut");
    if (!cut.length) continue;
    const stitch = sel(items, piece, "outline", null, OUT).flatMap((it) => it.segs);
    r.cut[piece] = cutLineCheck(cut.flatMap((it) => it.segs), stitch);
  }
  return r;
}

/** نقص‌های سخت: الگویی که یکی از این‌ها را دارد نباید بریده شود */
export function hardDefects(m, M, S = {}) {
  const out = [];
  if (m.nan) out.push("nan");
  for (const p of ["back", "front", "sleeve"]) if (m.outlineCross[p]) out.push(`cross:${p}`);
  if (m.front) {
    if (Math.abs(m.front.shoulder - M.sh) > TOL_CM) out.push("shoulder:front");
    if (m.front.cls === "underInside") out.push("chest:underarm-inside");
    if (m.front.dartCross > 0) out.push("cross:bust-dart");
    if (m.front.cls === "feasible" && Math.abs(m.front.miss) > TOL_CM) out.push("chest:miss");
    if (m.front.cls === "tipInside" && (m.front.dip > TOL_CM || m.front.reentry > TOL_CM)) out.push("chest:dip");
  } else out.push("front:missing");
  if (m.back) {
    if (Math.abs(m.back.shoulder - M.sh) > TOL_CM) out.push("shoulder:back");
    if (m.back.cls === "underInside") out.push("backwidth:underarm-inside");
    if (m.back.cls === "feasible" && m.back.short > TOL_CM) out.push("backwidth:narrow");
    if (m.back.cls === "tipInside" && (m.back.dip > TOL_CM || m.back.reentry > TOL_CM)) out.push("backwidth:dip");
  } else out.push("back:missing");
  if (m.girth) {
    const g = m.girth;
    const off = (v, t) => Number.isFinite(v) && Math.abs(v - t) > TOL_CM;
    if (off(g.bust, g.bustTarget)) out.push("girth:bust");
    if (off(g.waist, g.waistTarget)) out.push("girth:waist");
    if (off(g.hip, g.hipTarget)) out.push("girth:hip");
    if (Number.isFinite(g.bpEase) && g.bpEase < 0) out.push("girth:bust-point");
  }
  if (S.fitArm && m.front && m.back && Math.abs(m.front.len + m.back.len - M.ah) > TOL_CM) out.push("fit:armhole");
  if (m.sleeve) {
    if (Math.abs(m.sleeve.miss) > TOL_CM) out.push("cap:length");
    if (!(m.sleeve.len - m.sleeve.capH > 0)) out.push("sleeve:no-underarm");
  } else out.push("sleeve:missing");
  for (const p of Object.keys(m.cut)) {
    const c = m.cut[p];
    if (c.open) out.push(`cut-open:${p}`);
    if (c.cross) out.push(`cut-cross:${p}`);
    if (c.spur) out.push(`cut-spur:${p}`);
    if (c.outside) out.push(`cut-inside-pattern:${p}`);
  }
  return out;
}

/**
 * کمبود جای دوخت (mm): بیشترین مقداری که خط برش از needMm (کوچک‌ترین جای دوختِ الگو) به خط دوخت نزدیک‌تر شده است.
 * عدد مثبت یعنی جایی از خط برش درون جای دوخت افتاده. خط وسطِ دولا (جای دوخت صفر) کنار گذاشته می‌شود.
 */
export function allowanceShortfall(scene, needMm) {
  const items = scene.items;
  const xs = (list) => list.flatMap((it) => it.segs.flatMap((s) => [s.a.x, s.b.x]));
  let worst = -Infinity;
  for (const piece of ["back", "front", "sleeve"]) {
    const cut = items.filter((it) => it.t === "path" && it.piece === piece && it.stroke === "cut").flatMap((it) => it.segs);
    if (!cut.length) continue;
    let foldX = null;
    if (piece === "front") foldX = Math.max(...xs(sel(items, "front", null, "f1", null)));
    if (piece === "back" && sel(items, "back", "outline", "b6", OUT).length < 2) foldX = Math.min(...xs(sel(items, "back", null, "b1", null)));
    const onFold = (p) => foldX !== null && Math.abs(p.x - foldX) < 1e-6;
    const st = [];
    for (const it of sel(items, piece, "outline", null, OUT)) {
      if (isLine(it) && onFold(it.segs[0].a) && onFold(it.segs[0].b)) continue; // خودِ خط دولا
      const p = poly(it.segs, 24);
      for (let i = 1; i < p.length; i++) st.push([p[i - 1], p[i]]);
    }
    for (const g of cut) {
      const n = g.k === "L" ? Math.max(1, Math.ceil(Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) / 5)) : 4;
      for (let i = 0; i <= n; i++) {
        const q = ptOn(g, i / n);
        if (onFold(q)) continue;
        let best = Infinity;
        for (const [a, b] of st) {
          const dx = b.x - a.x, dy = b.y - a.y;
          const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          const d2 = (q.x - a.x - t * dx) ** 2 + (q.y - a.y - t * dy) ** 2;
          if (d2 < best) best = d2;
        }
        worst = Math.max(worst, needMm - Math.sqrt(best));
      }
    }
  }
  return worst;
}
