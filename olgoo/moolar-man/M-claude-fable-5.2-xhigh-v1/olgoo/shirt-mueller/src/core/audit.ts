/**
 * ممیزی هندسی: همهٔ عددها از خودِ قطعه‌های رسم‌شده اندازه‌گیری می‌شود (نه از فرمول‌های موتور)،
 * و فقط «هدف»ها از ورودی‌ها می‌آیند.
 */
import { type P, type Seg, flatten, pathBox, pathLen, xAtY } from "./bezier";
import { type Draft, type PieceDef, edgeOf, outline } from "./draft";
import { FITS } from "./fields";
import { fa } from "./format";
import type { Scene } from "./scene";

export type Level = "ok" | "warn" | "bad" | "info";
export interface AuditRow {
  id: string;
  label: string;
  value: string;
  target: string;
  level: Level;
  note?: string;
}

/** شمار تقاطع‌های واقعی یک مسیر بسته با خودش */
export function selfCross(segs: Seg[], step = 0.5): number {
  const p = flatten(segs, step);
  if (p.length > 1 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) < 1e-6) p.pop();
  const n = p.length;
  let hits = 0;
  const bx = p.map((a, i) => {
    const b = p[(i + 1) % n];
    return [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
  });
  for (let i = 0; i < n; i++) {
    const a = p[i];
    const b = p[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const A = bx[i];
      const B = bx[j];
      if (A[1] < B[0] || B[1] < A[0] || A[3] < B[2] || B[3] < A[2]) continue;
      const c = p[j];
      const e = p[(j + 1) % n];
      const r = { x: b.x - a.x, y: b.y - a.y };
      const s = { x: e.x - c.x, y: e.y - c.y };
      const det = r.x * s.y - r.y * s.x;
      if (Math.abs(det) < 1e-12) continue;
      const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / det;
      const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / det;
      if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) hits++;
    }
  }
  return hits;
}
/** بزرگ‌ترین شکاف میان سر و ته تکه‌های پیاپی دور قطعه */
export function maxGap(segs: Seg[]): number {
  let g = 0;
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i].b;
    const b = segs[(i + 1) % segs.length].a;
    g = Math.max(g, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return g;
}

export interface Meas {
  bw: number; sw: number; cw: number; halfEase: number;
  chest: number; waist: number; hip: number;
  neckBody: number; standNeck: number; standTab: number; standTop: number; collarSeam: number;
  armhole: number; armFront: number; cap: number;
  sleeveW: number; capH: number; wf: number; wb: number;
  pairs: { id: string; label: string; a: number; b: number }[];
  sleeveHem: number; pleats: number; cuff: number;
  gaps: { piece: string; gap: number }[];
  cross: { piece: string; n: number }[];
}
const abs = Math.abs;

export function measureDraft(d: Draft): Meas {
  const get = (id: string): PieceDef => {
    const p = d.pieces.find((x) => x.id === id);
    if (!p) throw new Error(`قطعهٔ ${id} ساخته نشده است`);
    return p;
  };
  const back = get("back");
  const yoke = get("yoke");
  const fr = get("frontR");
  const fl = get("frontL");
  const sl = get("sleeve");
  const stand = get("stand");
  const collar = get("collar");
  const cuff = get("cuff");
  const L = (p: PieceDef, id: string) => pathLen(edgeOf(p, id));
  const { sd, waistY, hipY } = d.calc;

  // عرض‌ها: فاصلهٔ خط وسط تا نزدیک‌ترین نقطهٔ حلقه
  const xCB = pathBox(edgeOf(back, "cb")).x0;
  const xCF = pathBox(edgeOf(fr, "neck")).x1;
  const bw = Math.min(pathBox(edgeOf(back, "armhole")).x0, pathBox(edgeOf(yoke, "armhole")).x0) - xCB;
  const cw = xCF - pathBox(edgeOf(fr, "armhole")).x1;
  const eps = 1e-7;
  const at = (p: PieceDef, y: number) => xAtY(edgeOf(p, "side"), y) ?? NaN;
  const half = (y: number) => at(back, y) - xCB + (xCF - at(fr, y));
  const sw = at(back, sd + eps) - xCB - bw + (xCF - at(fr, sd + eps) - cw);

  const pleatLines = sl.lines.filter((l) => l.style === "pleat");
  const pleats = pleatLines.reduce((n, l) => n + abs(l.segs[1].a.x - l.segs[0].a.x), 0);
  const capBox = pathBox(edgeOf(sl, "cap"));
  const capSegs = edgeOf(sl, "cap");
  const crownX = capSegs.map((s) => [s.a, s.b]).flat().reduce((m: P, q: P) => (q.y < m.y ? q : m)).x;

  const pairs = [
    { id: "shoulder", label: "سرشانه: یوک با جلو", a: L(yoke, "shoulder"), b: L(fr, "shoulder") },
    { id: "yokeSeam", label: "درز یوک: یوک با پشت", a: L(yoke, "yoke"), b: L(back, "yoke") },
    { id: "side", label: "درز پهلو: پشت با جلو", a: L(back, "side"), b: L(fr, "side") },
    { id: "sleeveSeam", label: "درز زیر آستین: جلو با پشت", a: L(sl, "seamF"), b: L(sl, "seamB") },
    { id: "frontsSide", label: "پهلوی جلوی چپ با راست", a: L(fl, "side"), b: L(fr, "side") },
    { id: "frontsShoulder", label: "سرشانهٔ جلوی چپ با راست", a: L(fl, "shoulder"), b: L(fr, "shoulder") },
    { id: "frontsArm", label: "حلقهٔ جلوی چپ با راست", a: L(fl, "armhole"), b: L(fr, "armhole") },
    { id: "frontsNeck", label: "یقهٔ جلوی چپ با راست", a: L(fl, "neck"), b: L(fr, "neck") },
    { id: "collar", label: "برگردان با لبهٔ بالای پایه", a: L(collar, "standSeam"), b: L(stand, "top") },
  ];
  const cfLine = fl.lines.find((l) => l.style === "cf");
  for (const id of ["plkL", "plkR"]) {
    const s = d.pieces.find((x) => x.id === id);
    if (s && cfLine) {
      const b = pathBox(outline(s));
      pairs.push({ id, label: `${s.name} با وسط جلو`, a: b.y1 - b.y0, b: pathLen(cfLine.segs) });
    }
  }

  return {
    bw, sw, cw, halfEase: bw + sw + cw - d.M.chest / 2,
    chest: 2 * half(sd + eps), waist: 2 * half(waistY), hip: 2 * half(hipY),
    neckBody: 2 * (L(yoke, "neck") + L(fr, "neck")),
    standNeck: L(stand, "neck"), standTab: L(stand, "neckTab"), standTop: L(stand, "top"), collarSeam: L(collar, "standSeam"),
    armhole: L(back, "armhole") + L(yoke, "armhole") + L(fr, "armhole"), armFront: L(fr, "armhole"),
    cap: L(sl, "cap"),
    sleeveW: capBox.x1 - capBox.x0, capH: capBox.y1 - capBox.y0, wf: capBox.x1 - crownX, wb: crownX - capBox.x0,
    pairs,
    sleeveHem: L(sl, "hem"), pleats, cuff: L(cuff, "sleeveEdge"),
    gaps: d.pieces.map((p) => ({ piece: p.name, gap: maxGap(outline(p)) })),
    cross: d.pieces.map((p) => ({ piece: p.name, n: selfCross(outline(p)) })),
  };
}

export function auditDraft(d: Draft, scene: Scene): AuditRow[] {
  const m = measureDraft(d);
  const { M, P, S, calc: c, aux } = d;
  const rows: AuditRow[] = [];
  const cm = (v: number, k = 1) => fa(v, k);
  const eq = (id: string, label: string, v: number, t: number, tol: number, note?: string, k = 1) =>
    rows.push({ id, label, value: cm(v, k), target: cm(t, k), level: abs(v - t) <= tol ? "ok" : "bad", note: abs(v - t) <= tol ? note : `اختلاف ${cm(v - t, 2)} بیش از ${cm(tol, 2)} است. ${note ?? ""}` });

  rows.push({ id: "figure", label: "تیپ اندام (سینه − کمر)", value: cm(M.chest - M.waist), target: d.fig.label, level: d.fig.id === "belly" ? "warn" : "info", note: d.fig.id === "belly" ? "بلوک رسمی اندام شکم‌دار مولر در دسترس نبود؛ این الگو با قید کمترین آزادی کمر و بلندی جلو جبران می‌کند (فرض). حتماً متقال بدوز." : undefined });

  // ۱) تراز سینه
  const fit = FITS.find((f) => f.id === S.fit)!;
  eq("ease", "(Bw+Sw+Cw) − Cg/2", m.halfEase, P.e, 0.1, `Bw ${cm(m.bw, 2)} + Sw ${cm(m.sw, 2)} + Cw ${cm(m.cw, 2)} از روی حلقه‌های رسم‌شده`, 2);
  if (P.e < fit.range[0] - 1e-9 || P.e > fit.range[1] + 1e-9)
    rows.push({ id: "easeRange", label: `بازهٔ آزادی فرم ${fit.label}`, value: cm(P.e), target: `${cm(fit.range[0])} تا ${cm(fit.range[1])}`, level: "warn", note: "آزادی انتخابی بیرون از بازهٔ این فرم در سند است." });
  eq("chest", "دور تمام‌شدهٔ سینه", m.chest, M.chest + 2 * P.e, 0.1);
  eq("waist", "دور تمام‌شدهٔ کمر", m.waist, c.target.waist, 0.1, `آزادی کمر ${cm(m.waist - M.waist)}`);
  if (m.waist - M.waist < 2 * P.minWaist - 0.05) rows.push({ id: "waistMin", label: "کمترین آزادی کمر", value: cm((m.waist - M.waist) / 2), target: `≥ ${cm(P.minWaist)}`, level: "bad" });
  eq("hip", "دور تمام‌شدهٔ باسن", m.hip, c.target.hip, 0.1, `آزادی نصفهٔ باسن ${cm((m.hip - M.hip) / 2)}`);
  const hipHalf = (m.hip - M.hip) / 2;
  rows.push({
    id: "hipMin", label: "آزادی نصفهٔ باسن", value: cm(hipHalf), target: `≥ ${cm(P.minHip)}`, level: hipHalf >= P.minHip - 0.05 ? "ok" : "bad",
    note: hipHalf < 8 ? "سند «دست‌کم ۸ روی نصف» می‌خواهد؛ این قید برای پیراهن تأیید نشد و با آزادی سینهٔ فرم‌های جذب و معمولی نمی‌خواند (گزارش، بخش تناقض‌ها)." : undefined,
  });

  // ۲) یقه
  eq("neckline", "خط یقهٔ تنه (دو طرف)", m.neckBody, M.neck + P.collarEase, 0.1, `دور گردن ${cm(M.neck)} + آزادی ${cm(P.collarEase)}؛ گودی یقهٔ جلو ${cm(c.neckDepth)}`);
  eq("stand", "دوخت پایهٔ یقه تا وسط جلو", m.standNeck, m.neckBody / 2, 0.2, `وسط پشت پایه ${cm(c.standShift, 2)} جابه‌جا شد تا طول برابر شود`, 2);
  eq("collar", "برگردان با لبهٔ بالای پایه", m.collarSeam, m.standTop, 0.1, undefined, 2);
  rows.push({ id: "tab", label: "زبانهٔ پایه با هم‌پوشانی سجاف", value: cm(m.standTab, 2), target: cm(P.ov, 2), level: abs(m.standTab - P.ov) <= 0.3 ? "ok" : "warn" });

  // ۳) آستین
  eq("cap", "کاپ آستین = حلقه + خورد", m.cap, m.armhole + P.capEase, 0.1, `حلقه ${cm(m.armhole, 2)} + خورد ${cm(P.capEase)}`, 2);
  const capTarget = m.armhole / 3 - P.capK;
  rows.push({
    id: "capH", label: "قد تاج آستین", value: cm(m.capH, 2), target: `Ac/3 − ${cm(P.capK)} = ${cm(capTarget, 2)}`, level: abs(m.capH - capTarget) < 0.05 ? (S.fit === "slim" ? "ok" : "info") : "warn",
    note: abs(m.capH - capTarget) >= 0.05 ? (c.capAuto ? `قد تاج خودکار کم شد تا پهنای آستین به دور بازو + ${cm(P.armEase)} برسد (تاج کوتاه‌تر = آستین پهن‌تر).` : "قد تاج به حد مجاز محدود شد.") : S.fit === "slim" ? undefined : "فرمول Ac/3 − 6 در سند فقط برای آستین تخت جذب آمده؛ برای این فرم تأیید نشده و مقدار کسر قابل ویرایش است (بازهٔ نقل‌شده ۳ تا ۶).",
  });
  const diag = (Math.hypot(m.wf, m.capH) + Math.hypot(m.wb, m.capH)) / 2;
  rows.push({ id: "diag", label: "عرض مورب آستین (میانگین)", value: cm(diag, 2), target: `½Ac − ۰٫۳ = ${cm(m.armhole / 2 - 0.3, 2)}`, level: abs(diag - (m.armhole / 2 - 0.3)) <= 1 ? "info" : "warn", note: "فقط مقایسه با فرمول نقل‌شده در فروم؛ پهنای آستین از برابری کاپ و حلقه حل می‌شود." });
  const armEase = m.sleeveW - M.arm;
  rows.push({ id: "bicep", label: "پهنای آستین در بازو", value: cm(m.sleeveW), target: `دور بازو ${cm(M.arm)} + دست‌کم ${cm(P.armEase)}`, level: armEase >= P.armEase - 0.05 ? "ok" : "warn", note: `آزادی بازو ${cm(armEase)}` });
  rows.push({ id: "asym", label: "آستین جلو باریک‌تر از پشت", value: `${cm(m.wf, 2)} / ${cm(m.wb, 2)}`, target: "جلو ≤ پشت", level: m.wf <= m.wb + 1e-6 ? "ok" : "warn" });
  eq("cuff", "مچ = دهانه − پیلی + پلاکت", m.cuff, m.sleeveHem - m.pleats + P.plkW, 0.1, `دهانه ${cm(m.sleeveHem, 2)} − پیلی ${cm(m.pleats)} + پلاکت ${cm(P.plkW)}`, 2);

  // ۴) درزهای جفت
  const worst = m.pairs.reduce((w, p) => (abs(p.a - p.b) > abs(w.a - w.b) ? p : w));
  for (const p of m.pairs) if (abs(p.a - p.b) > 0.05) rows.push({ id: `pair:${p.id}`, label: p.label, value: cm(p.a, 2), target: cm(p.b, 2), level: "bad" });
  rows.push({ id: "pairs", label: `برابری ${fa(m.pairs.length, 0)} درز جفت`, value: `بیشترین اختلاف ${cm(abs(worst.a - worst.b), 3)}`, target: "≤ ۰٫۰۵", level: abs(worst.a - worst.b) <= 0.05 ? "ok" : "bad" });

  // ۵) بسته بودن و تقاطع
  const gap = Math.max(...m.gaps.map((g) => g.gap));
  const crossNet = m.cross.filter((x) => x.n > 0);
  rows.push({ id: "closed", label: "بسته بودن دور قطعه‌ها", value: cm(gap, 4), target: "۰", level: gap < 1e-6 ? "ok" : "bad" });
  rows.push({ id: "cross", label: "تقاطع خط دوخت", value: crossNet.length ? crossNet.map((x) => x.piece).join("، ") : "ندارد", target: "ندارد", level: crossNet.length ? "bad" : "ok" });
  if (S.seam.on) {
    const bad = d.pieces.filter((p) => scene.cutPaths[p.id] && selfCross(scene.cutPaths[p.id], 5) > 0).map((p) => p.name);
    rows.push({ id: "crossCut", label: "تقاطع خط برش (با جای دوخت)", value: bad.length ? bad.join("، ") : "ندارد", target: "ندارد", level: bad.length ? "bad" : "ok" });
    if (scene.seamTight.length) rows.push({ id: "tight", label: "انحنای تندتر از جای دوخت", value: scene.seamTight.join("، "), target: "ندارد", level: "warn", note: "جای دوخت منحنی را کم کن." });
  }

  // ۶) یادداشت‌ها
  if (abs(M.chest - 112) <= 4)
    rows.push({ id: "t112", label: "مرز Cg = ۱۱۲", value: aux.branch === "le112" ? "شاخهٔ ≤ ۱۱۲" : aux.branch === "gt112" ? "شاخهٔ > ۱۱۲" : "هموارسازی", target: `Bw ${cm(aux.Bw, 2)}، Cw ${cm(aux.Cw, 2)}`, level: "info", note: "در مرز ۱۱۲ فرمول عرض پشت حدود ۰٫۳ بالا و عرض سینه همان‌قدر پایین می‌پرد؛ مجموع ثابت می‌ماند. گزینهٔ هموارسازی (فرض) در تنظیم‌ها هست." });
  rows.push({ id: "abw", label: "عرض شکم Abw", value: cm(aux.Abw, 2), target: `Cw خام ${cm(aux.Cw, 2)}`, level: "info", note: aux.Abw < aux.Cw ? "Abw کمتر از Cw است؛ طبق سند نادیده گرفته و برابر Cw شد." : "Abw بیشتر از Cw است؛ گشادی کمر با قید کمترین آزادی کمر تأمین می‌شود." });
  if (c.shExtAuto) rows.push({ id: "shExt", label: "سرشانه خودکار پهن شد", value: cm(c.shExt, 2), target: cm(P.shExt, 2), level: "warn", note: "تا حلقهٔ جلو به خط کارور مماس شود، بیرون‌زدگی سرشانه بیشتر از مقدار واردشده گرفته شد (فرض)." });
  if (abs(c.yokeY - P.yoke) > 1e-6) rows.push({ id: "yoke", label: "خط یوک جابه‌جا شد", value: cm(c.yokeY), target: cm(P.yoke), level: "warn", note: "یوک باید میان سرشانه و نقطهٔ حلقه بماند." });
  d.warnings.forEach((w, i) => rows.push({ id: `w${i}`, label: "هشدار ترسیم", value: "", target: "", level: "warn", note: w }));
  return rows;
}

export const MUSLIN: { id: string; title: string; how: string }[] = [
  { id: "neck", title: "یقه دور گردن", how: "پایهٔ یقه را ببند. یک انگشت باید راحت میان یقه و گردن برود و یقه از پشت فاصله نگیرد." },
  { id: "shoulder", title: "سرشانه و یوک", how: "درز سرشانه باید کمی جلوتر از خط شانه بنشیند و سر آستین روی استخوان شانه باشد، نه روی بازو." },
  { id: "chest", title: "سینه و پشت", how: "دست‌ها را جلو بیاور و ضربدری کن. پشت نباید کش بیاید و دکمه‌های سینه نباید باز شوند." },
  { id: "armhole", title: "حلقه و تاج آستین", how: "دست را بالا ببر. اگر تنه زیاد بالا می‌آید، تاج آستین را کوتاه‌تر یا حلقه را کم‌عمق‌تر کن." },
  { id: "waist", title: "کمر، شکم و باسن", how: "بنشین. روی شکم و باسن نباید کشیدگی افقی بیفتد و دامن نباید از شلوار بیرون بیاید." },
  { id: "sleeve", title: "قد آستین و مچ", how: "آرنج را خم کن. مچ باید روی استخوان مچ بماند و با دکمهٔ بسته از دست رد نشود." },
  { id: "front", title: "سجاف و دکمه‌ها", how: "جادکمه سمت چپِ پوشنده و دکمه سمت راست است. وسط جلوی دو طرف باید روی هم بیفتد." },
];
