/**
 * لایهٔ audit: کنترل‌ها مستقیماً از هندسهٔ رسم‌شده اندازه می‌گیرند (برخورد خط افقی با لبه‌ها، طول واقعی منحنی‌ها)،
 * نه از متغیرهای فرمول. سطح «bad» خروجی PDF/SVG را می‌بندد.
 */
import { type P, type Seg, arcLen, at, pathLen } from "./bezier";
import { type Draft, type PieceGeom, type PieceId, PIECE_IDS, outline, sampleSegs } from "./draft";
import { FIGURE_FA, FIT_FA } from "./fields";
import { fa } from "./format";
import { seamPath } from "./seam";
import { PIECE_FA } from "./scene";

export type Level = "ok" | "warn" | "bad";
export interface AuditRow { id: string; label: string; value: string; target: string; level: Level; note?: string; num?: number }

// ——— اندازه‌گیری مستقل ———
/** همهٔ xهایی که خط افقی y لبهٔ بستهٔ قطعه را قطع می‌کند */
export function hitsAtY(segs: Seg[], y: number): number[] {
  const pts = sampleSegs(segs, 0.1);
  const xs: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  return xs.sort((p, q) => p - q);
}
const edge = (g: PieceGeom, id: string): Seg[] => g.edges.find((e) => e.id === id)?.segs ?? [];
const mark = (g: PieceGeom, id: string) => g.marks.find((m) => m.id === id);
const extremeX = (segs: Seg[], f: (a: number, b: number) => number): number => sampleSegs(segs, 0.05).reduce((m, p) => f(m, p.x), f(Infinity, -Infinity) === Infinity ? Infinity : -Infinity);
const minX = (segs: Seg[]) => sampleSegs(segs, 0.05).reduce((m, p) => Math.min(m, p.x), Infinity);
const maxX = (segs: Seg[]) => sampleSegs(segs, 0.05).reduce((m, p) => Math.max(m, p.x), -Infinity);
void extremeX;
/** طول زنجیره از ابتدا تا جایی که x به حد می‌رسد */
function lenUntilX(segs: Seg[], xLim: number): number {
  const pts = sampleSegs(segs, 0.02);
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (b.x >= xLim) {
      const t = (xLim - a.x) / (b.x - a.x || 1);
      return L + Math.hypot(b.x - a.x, b.y - a.y) * Math.max(0, Math.min(1, t));
    }
    L += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return L;
}
/** طول زنجیره از ابتدا تا نزدیک‌ترین نقطه به q */
function lenUntilPoint(segs: Seg[], q: P): number {
  const pts = sampleSegs(segs, 0.02);
  let best = Infinity;
  let bestL = 0;
  let L = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    const d = Math.hypot(pts[i].x - q.x, pts[i].y - q.y);
    if (d < best) { best = d; bestL = L; }
  }
  return bestL;
}
/** تقاطع خود-به-خود یک خط بسته (نمونه‌برداری شده) */
export function selfCross(segs: Seg[], step = 0.4): boolean {
  const pts = sampleSegs(segs, step).filter((p, i, a) => i === 0 || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 1e-6);
  const n = pts.length - 1;
  const ccw = (a: P, b: P, c: P) => (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const bx0 = Math.min(a.x, b.x), bx1 = Math.max(a.x, b.x), by0 = Math.min(a.y, b.y), by1 = Math.max(a.y, b.y);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = pts[j];
      const d = pts[j + 1];
      if (Math.max(c.x, d.x) < bx0 || Math.min(c.x, d.x) > bx1 || Math.max(c.y, d.y) < by0 || Math.min(c.y, d.y) > by1) continue;
      const d1 = ccw(a, b, c), d2 = ccw(a, b, d), d3 = ccw(c, d, a), d4 = ccw(c, d, b);
      if (((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))) return true;
    }
  }
  return false;
}

export interface Measured {
  cbRef: number; Bw: number; Sw: number; Cw: number; halfChest: number; chest: number; waist: number; hip: number; dartAtWaist: number; pleatIntake: number;
  neckBody: number; standSeam: number; standTop: number; collarNeck: number; capB: number; capF: number; armB: number; armF: number;
  sideB: number; sideF: number; sideFL: number; shY: number; shF: number; yokeY: number; yokeB: number; ulF: number; ulB: number; hem: number; pleats: number; cuffAttach: number; cuffOver: number;
  slit: number; under: number;
}
export function measure(d: Draft): Measured {
  const { back, yoke, frontR, frontL, sleeve, stand, collar, cuff, under } = d.pieces;
  const v = d.v;
  const pleatM = mark(back, "") ?? back.marks.find((m) => m.kind === "pleat");
  const cbRef = pleatM ? pleatM.segs[0].a.x : minX(edge(back, "cbB"));
  const pleatIntake = cbRef - minX(edge(back, "cbB"));
  const backArm = [...edge(yoke, "armY"), ...edge(back, "armB")];
  const frontArm = edge(frontR, "armF");
  const cf = mark(frontR, "cf")!.segs[0];
  const cfX = cf.a.x;
  const Bw = minX(backArm) - cbRef;
  const Sw = maxX(frontArm) - minX(backArm);
  const Cw = cfX - maxX(frontArm);
  const bo = outline(back);
  const fo = outline(frontR);
  const widthB = (y: number) => { const h = hitsAtY(bo, y); return h[h.length - 1] - cbRef; };
  const widthF = (y: number) => { const h = hitsAtY(fo, y); return cfX - h[0]; };
  const dart = back.marks.find((m) => m.kind === "dart");
  const dartAt = (y: number) => { if (!dart) return 0; const h = hitsAtY(dart.segs, y); return h.length >= 2 ? h[h.length - 1] - h[0] : 0; };
  const halfChest = widthB(v.ySd) + widthF(v.ySd);
  const waistHalf = widthB(v.yW) - dartAt(v.yW) + widthF(v.yW);
  const hipHalf = widthB(v.yHip) + widthF(v.yHip);
  const neckBody = pathLen(edge(yoke, "neckY")) + lenUntilX(edge(frontR, "neckF"), cfX);
  const stNeck = edge(stand, "stNeck");
  const stCB = [...stNeck].reverse().map((s) => (s.k === "L" ? { ...s, a: s.b, b: s.a } : { k: "C" as const, a: s.b, c1: s.c2, c2: s.c1, b: s.a }));
  const cfm = mark(stand, "cf")!.segs[0];
  const standSeam = lenUntilPoint(stCB, cfm.a);
  const standTop = lenUntilPoint(edge(stand, "stTop"), cfm.b);
  const collarNeck = pathLen(edge(collar, "colNeck"));
  const cap = edge(sleeve, "cap");
  const pleatMarks = sleeve.marks.filter((m) => m.kind === "pleat");
  const pleats = pleatMarks.reduce((s, m) => s + Math.abs(m.segs[1].a.x - m.segs[0].a.x), 0);
  const overN = mark(cuff, "cuffOverNotch")!.segs[0].a.x - minX(outline(cuff));
  const slitM = sleeve.marks.find((m) => m.kind === "slit")!.segs[0];
  return {
    cbRef, Bw, Sw, Cw, halfChest, chest: 2 * halfChest, waist: 2 * waistHalf, hip: 2 * hipHalf, dartAtWaist: dartAt(v.yW), pleatIntake,
    neckBody, standSeam, standTop, collarNeck, capB: arcLen(cap[0]), capF: arcLen(cap[1]), armB: pathLen(backArm), armF: pathLen(frontArm),
    sideB: pathLen(edge(back, "sideB")), sideF: pathLen(edge(frontR, "sideF")), sideFL: pathLen(edge(frontL, "sideF")),
    shY: pathLen(edge(yoke, "shY")), shF: pathLen(edge(frontR, "shF")), yokeY: pathLen(edge(yoke, "yokeSeamY")), yokeB: pathLen(edge(back, "yokeSeamB")),
    ulF: pathLen(edge(sleeve, "ulF")), ulB: pathLen(edge(sleeve, "ulB")), hem: pathLen(edge(sleeve, "hemS")), pleats, cuffAttach: pathLen(edge(cuff, "cuffAttach")), cuffOver: overN,
    slit: Math.hypot(slitM.b.x - slitM.a.x, slitM.b.y - slitM.a.y), under: Math.abs(at(edge(under, "und")[0], 0).y),
  };
}

const f2 = (n: number) => fa(n, 2);
export function auditDraft(d: Draft): AuditRow[] {
  const rows: AuditRow[] = [];
  const add = (r: AuditRow) => rows.push(r);
  const v = d.v;
  const B = d.inp.body;
  for (const e of d.errors) add({ id: `err-${rows.length}`, label: "خطای ترسیم", value: "—", target: "—", level: "bad", note: e });
  let m: Measured;
  try { m = measure(d); } catch {
    add({ id: "measure", label: "اندازه‌گیری هندسه", value: "ناموفق", target: "—", level: "bad", note: "هندسه بسته یا معتبر نیست." });
    return rows;
  }
  const tol = (id: string, label: string, got: number, want: number, t: number, note?: string, hard = true) =>
    add({ id, label, value: f2(got), target: `${f2(want)} ± ${fa(t, 1)}`, level: Math.abs(got - want) <= t + 1e-9 ? "ok" : hard ? "bad" : "warn", note: Math.abs(got - want) <= t + 1e-9 ? undefined : note, num: got - want });

  add({ id: "table", label: "جدول سایز انتخابی", value: `${d.inp.table} · سایز ${fa(d.inp.size, 0)}`, target: "فقط یک جدول", level: "ok" });
  add({ id: "figure", label: "تیپ اندام (Cg − Wg)", value: `${FIGURE_FA[v.figure]} (${fa(B.cg - B.wg, 1)})`, target: "نرمال ۸–۱۰، توپر ۰–۶، شکم‌دار < ۰", level: v.figure === "between" ? "warn" : "ok", note: v.figure === "between" ? "اختلاف ۶ تا ۸ در سند تعریف نشده؛ فرمول‌های نرمال به کار رفت." : v.belly ? "اندام شکم‌دار: اضافهٔ کمر برای صاف ماندن سجاف به‌طور برابر روی دو درز پهلو رفت (نه ¼ روی CF سند)." : undefined });
  const he = m.Bw + m.Sw + m.Cw - B.cg / 2;
  tol("ease", "(Bw + Sw + Cw) − Cg/2 از هندسه", he, v.E, 0.1, "آزادی نصف سینه با هدف نمی‌خواند.");
  const range = d.inp.fit === "slim" ? [4, 6] : d.inp.fit === "regular" ? [6.5, 8.5] : [8.5, 9.5];
  add({ id: "easeRange", label: `بازهٔ آزادی ${FIT_FA[d.inp.fit]}`, value: f2(v.E), target: `${fa(range[0], 1)} تا ${fa(range[1], 1)} (و ۴ تا ۹ کلی)`, level: v.E >= 4 - 1e-9 && v.E <= 9 + 1e-9 ? (v.E >= range[0] - 1e-9 && v.E <= range[1] + 1e-9 ? "ok" : "warn") : "warn", note: v.E < 4 || v.E > 9 ? "بیرون از بازهٔ ۴ تا ۹ سند." : undefined });
  add({ id: "parts", label: "Bw / Sw / Cw اندازه‌گیری‌شده", value: `${f2(m.Bw)} / ${f2(m.Sw)} / ${f2(m.Cw)}`, target: `شاخهٔ Cg ${v.bwBranch}`, level: "ok", note: v.bwBranch === ">112" || Math.abs(B.cg - 112) <= 4 ? `آستانهٔ ۱۱۲: شاخهٔ دیگر Bw را ${f2(Math.abs(0.1 * B.cg + 10.5 - (0.2 * B.cg - 1)))} جابه‌جا می‌کرد؛ جمع Bw+Sw+Cw در هر دو شاخه = Cg/2.` : undefined });
  tol("partBw", "Bw رسم‌شده (مماس حلقهٔ پشت) = Bw فرمول", m.Bw, v.Bw, 0.1, "حلقهٔ پشت از خط عرض پشت بیرون زده است.");
  tol("partSw", "Sw رسم‌شده = Sw فرمول", m.Sw, v.Sw, 0.1, "حلقه بر خطوط راهنما مماس نیست.");
  tol("partCw", "Cw رسم‌شده = Cw فرمول", m.Cw, v.Cw, 0.1, "حلقهٔ جلو از خط عرض سینه بیرون زده است.");
  if (v.slopeAdjusted) add({ id: "fnw", label: "پهنای گردن جلو (اصلاح خودکار)", value: `+${fa(v.fnwExtra, 2)}`, target: "۰", level: "warn", note: "فرض: سرشانهٔ جلو باید دست‌کم ۱ سانت بیرون از خط عرض سینه بماند؛ با طول و شیب ثابت شانه، نقطهٔ گردن جلو به سمت پهلو رفت و گودی یقه دوباره حل شد. روی متقال بررسی شود." });
  tol("chest", "دور تمام‌شدهٔ سینه", m.chest, B.cg + 2 * v.E, 0.2, "دور سینه با هدف نمی‌خواند.");
  const waistTarget = 2 * v.Ww + v.waistUnmet;
  tol("waist", "دور تمام‌شدهٔ کمر", m.waist, waistTarget, 0.2, "دور کمر با هدف نمی‌خواند.");
  if (v.waistUnmet > 0.05) add({ id: "waistUnmet", label: "کمرگیری انجام‌نشده", value: f2(v.waistUnmet), target: "۰", level: "warn", note: "درز پهلو به سقف کمرگیری رسید. پنس پشت را روشن کن یا آزادی کمر را بیشتر کن." });
  tol("hip", "دور تمام‌شدهٔ باسن", m.hip, 2 * v.Wh, 0.2, "دور باسن با هدف نمی‌خواند.");
  const hipEase = m.hip / 2 - B.hg / 2;
  add({ id: "hipMin", label: "آزادی نصف باسن", value: f2(hipEase), target: `≥ ${f2(d.P.hipMinHalf)}`, level: hipEase >= d.P.hipMinHalf - 0.05 ? "ok" : "bad", note: hipEase >= d.P.hipMinHalf - 0.05 ? undefined : "آزادی باسن از حداقل کمتر است." });
  const frontWaist = m.waist / 4; // تقریب عرض جلو در کمر از نیم‌دور
  add({ id: "abw", label: "عرض شکم Abw = ¼Wg − ۰٫۷۵", value: f2(v.abw), target: v.abw < v.Cw ? "نادیده (Abw < Cw)" : `≤ عرض جلو در کمر ${f2(frontWaist)}`, level: v.abw < v.Cw || v.abw <= frontWaist ? "ok" : "warn" });
  tol("neck", "دوخت پایهٔ یقه در برابر نصف خط یقهٔ تنه", m.standSeam, m.neckBody / 1, 0.2, "اختلاف بیش از ۰٫۲؛ CB پایه جابه‌جا شود.");
  tol("neckTarget", "نصف خط یقهٔ تنه در برابر (دور گردن + آزادی)/۲", m.neckBody, v.neckTarget / 2, 0.2, "گودی یقه به هدف نرسید.", false);
  add({ id: "neckDepth", label: "گودی یقهٔ جلو (حل‌شده)", value: f2(v.frontDepth), target: "۶ تا ۱۱", level: v.frontDepth >= 6 && v.frontDepth <= 11 ? "ok" : "warn", note: v.frontDepth >= 6 && v.frontDepth <= 11 ? undefined : "گودی یقه غیرعادی است؛ پهنای گردن جلو یا آزادی یقه را بررسی کن." });
  tol("collar", "لبهٔ دوخت برگردان در برابر لبهٔ بالای پایه (CB تا CF)", m.collarNeck, m.standTop, 0.2, "برگردان و پایه هم‌طول نیستند.");
  tol("capB", "کاپ پشت = حلقهٔ پشت (یوک + پشت) + خورد پشت", m.capB, m.armB + (d.P.capEase * d.P.capBack) / 100, 0.1, "کاپ پشت با حلقه نمی‌خواند.");
  tol("capF", "کاپ جلو = حلقهٔ جلو + خورد جلو", m.capF, m.armF + (d.P.capEase * (100 - d.P.capBack)) / 100, 0.1, "کاپ جلو با حلقه نمی‌خواند.");
  add({ id: "capH", label: "ارتفاع کاپ = Ac/3 − k", value: `${f2(v.CH)} (Ac = ${f2(m.armB + m.armF)})`, target: `نسبت به Ac: ${fa((v.CH / v.Ac) * 100, 1)}٪`, level: v.CH > 5 && v.CH < 16 ? "ok" : "warn" });
  const bicep = v.Wb + v.Wf;
  add({ id: "bicep", label: "پهنای آستین در خط بازو در برابر دور بازو", value: f2(bicep), target: `≥ ${f2(B.bg + 4)}`, level: bicep >= B.bg + 4 ? "ok" : "warn", note: bicep >= B.bg + 4 ? undefined : "آزادی بازو کمتر از ۴ سانت است." });
  tol("side", "درز پهلو: پشت = جلوی راست", m.sideB, m.sideF, 0.1, "طول دو لبهٔ درز پهلو برابر نیست.");
  tol("sideL", "درز پهلو: پشت = جلوی چپ", m.sideB, m.sideFL, 0.1, "طول دو لبهٔ درز پهلو برابر نیست.");
  tol("shoulder", "درز شانه: یوک = جلو (پس از جابه‌جایی)", m.shY, m.shF, 0.1, "طول شانه برابر نیست.");
  tol("yokeSeam", "درز یوک: یوک = پشت − پیلی", m.yokeY, m.yokeB - m.pleatIntake, 0.1, "درز یوک برابر نیست.");
  tol("underarm", "درز زیر آستین: جلو = پشت", m.ulF, m.ulB, 0.1, "دو لبهٔ درز زیر آستین برابر نیستند.");
  tol("cuff", "مچ = دهانهٔ آستین − پیلی‌ها + هم‌پوشانی", m.cuffAttach, m.hem - m.pleats + m.cuffOver, 0.2, "طول مچ با دهانهٔ آستین نمی‌خواند.");
  tol("cuffWrist", "دور بستهٔ مچ = دور مچ + آزادی", m.cuffAttach - m.cuffOver, B.wrg + d.P.cuffEase, 0.1, "دور مچ اشتباه است.");
  tol("slit", "زیرپلاکت = طول چاک", m.under, m.slit, 0.05, "زیرپلاکت با چاک نمی‌خواند.");
  if (d.inp.placket === "separate") {
    const fl = edge(d.pieces.frontL, "edgeF");
    const bl = edge(d.pieces.bandL, "bandLR");
    tol("bandL", "سجاف جدا = لبهٔ جلوی چپ", pathLen(bl), pathLen(fl), 0.1, "طول سجاف با لبهٔ جلو برابر نیست.");
  }
  add({ id: "buttons", label: "دکمه‌های جلو", value: `${fa(v.buttons.length, 0)} عدد + ۱ پایهٔ یقه`, target: `اول ${fa(d.P.btnTop, 1)} زیر یقه، فاصله ${fa(d.P.btnGap, 1)}`, level: v.buttons.length >= 4 ? "ok" : "warn" });
  // اندازه‌های گروه دوم سند: مقایسه با فرمول
  if (B.bwlM !== null) add({ id: "bwlM", label: "Bwl اندازه‌گیری‌شده در برابر ¼Bh", value: f2(B.bwlM), target: f2(B.bh / 4), level: Math.abs(B.bwlM - B.bh / 4) <= 1.5 ? "ok" : "warn", note: "در ترسیم مقدار اندازه‌گیری‌شده به کار رفت." });
  if (B.sdM !== null) add({ id: "sdM", label: "Sd اندازه‌گیری‌شده در برابر Cg/10 + 12", value: f2(B.sdM), target: f2(B.cg / 10 + 12), level: Math.abs(B.sdM - (B.cg / 10 + 12)) <= 1.5 ? "ok" : "warn", note: "در ترسیم مقدار اندازه‌گیری‌شده به کار رفت." });
  if (B.bwM !== null) add({ id: "bwM", label: "Bw بدن در برابر فرمول خام", value: f2(B.bwM), target: f2(v.bwRaw), level: Math.abs(B.bwM - v.bwRaw) <= 1.5 ? "ok" : "warn", note: "فقط مقایسه؛ ترسیم از فرمول است." });
  // تقاطع: خط خالص و خط برش
  const crossed: PieceId[] = [];
  const cutCrossed: PieceId[] = [];
  const probe = d.inp.seam.on ? d.inp.seam : { on: true, main: 1, curve: 1, hem: 1 };
  let tight = false;
  for (const id of PIECE_IDS) {
    const g = d.pieces[id];
    if (!g.active) continue;
    if (selfCross(outline(g))) crossed.push(id);
    const sp = seamPath(g.edges, probe);
    if (sp.tight) tight = true;
    if (selfCross(sp.path)) cutCrossed.push(id);
  }
  add({ id: "cross", label: "تقاطع خط خالص", value: crossed.length ? crossed.map((k) => PIECE_FA[k]).join("، ") : "ندارد", target: "ندارد", level: crossed.length ? "bad" : "ok" });
  add({ id: "cutCross", label: `تقاطع خط برش (جای دوخت ${d.inp.seam.on ? "فعلی" : "آزمایشی ۱ سانت"})`, value: cutCrossed.length ? cutCrossed.map((k) => PIECE_FA[k]).join("، ") : "ندارد", target: "ندارد", level: cutCrossed.length ? "bad" : tight ? "warn" : "ok", note: tight ? "شعاع یک منحنی از جای دوخت کوچک‌تر است؛ لبهٔ برش گوشه‌دار شده است." : undefined });
  return rows;
}

export function checkBody(d: Draft): { key: string; msg: string }[] {
  const B = d.inp.body;
  const out: { key: string; msg: string }[] = [];
  if (B.wg > B.cg + 25) out.push({ key: "wg", msg: "دور کمر بیش از ۲۵ سانت از سینه بزرگ‌تر است؛ بلوک شکم‌دار کامل لازم است." });
  if (B.hg < B.cg - 20) out.push({ key: "hg", msg: "دور باسن خیلی کوچک‌تر از سینه است." });
  if (B.neck < B.cg * 0.3 || B.neck > B.cg * 0.5) out.push({ key: "neck", msg: "دور گردن با دور سینه تناسب ندارد؛ دوباره اندازه بگیر." });
  if (d.inp.table === "A") out.push({ key: "neck", msg: "جدول A دور گردن، مچ و بازو ندارد؛ این سه فرض تناسبی‌اند و باید اندازه‌گیری شوند." });
  return out;
}

export const MUSLIN: { id: string; title: string; how: string }[] = [
  { id: "collar", title: "پایهٔ یقه", how: "دکمهٔ پایه را ببند؛ یک تا دو انگشت باید راحت زیر آن برود و پایه در پشت گردن نایستد یا نخوابد." },
  { id: "shoulder", title: "درز شانه و یوک", how: "درز شانه حدود ۲ سانت جلوتر از خط شانه بنشیند؛ یوک در پشت چین افقی یا کشیدگی نداشته باشد." },
  { id: "armhole", title: "حلقه و کاپ", how: "دست‌ها را جلو ببر و بالا بیاور؛ زیر بغل نبرد و پشت نکشد. چین مورب روی کاپ یعنی کاپ یا خورد را اصلاح کن." },
  { id: "chest", title: "سینه، کمر و باسن", how: "بنشین و بایست؛ دکمه‌ها باز نشوند و بین دکمه‌ها شکاف نیفتد. پهلوها عمود بمانند." },
  { id: "sleeve", title: "قد آستین و مچ", how: "با آرنج خمیده مچ روی استخوان مچ بماند و با دست صاف ۱ تا ۱٫۵ سانت از آستین کت بیرون بزند؛ ساعت زیر مچ جا شود." },
  { id: "length", title: "قد و دنباله", how: "پیراهن توی شلوار با بالا بردن دست بیرون نیاید؛ دکمهٔ آخر روی دنباله نیفتد." },
];
