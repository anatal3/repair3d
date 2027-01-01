/**
 * ممیزی هندسی: همه‌چیز از روی قطعه‌های رسم‌شده اندازه گرفته می‌شود، نه از فرمول‌ها.
 * هدف‌ها از D.target می‌آیند؛ مقدار «اندازه» فقط از لبه‌ها و نشانه‌های قطعه است.
 */
import { type P, type Seg, pathLen } from "./bezier";
import type { Draft, PieceDraft, PieceId } from "./draft";
import { FIT_RANGE } from "./fields";
import { fa } from "./format";
import { type CutResult, cutLine, flatten, pointInPoly, selfIntersections } from "./seam";

export type Level = "ok" | "warn" | "bad";
export interface AuditRow {
  id: string;
  title: string;
  measured: number | null;
  target: number | null;
  tol: number | null;
  level: Level;
  note: string;
}

const piece = (d: Draft, id: PieceId) => d.pieces.find((p) => p.id === id);
const edge = (p: PieceDraft | undefined, name: string): Seg[] => p?.edges.find((e) => e.name === name)?.segs ?? [];
const len = (p: PieceDraft | undefined, name: string) => pathLen(edge(p, name));

/** محل‌های تقاطع افقی با خط خالص */
export function xsAtY(p: PieceDraft, y: number): number[] {
  const poly = p.edges.flatMap((e) => flatten(e.segs, 0.1));
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((a.y - y) * (b.y - y) < 0 || (a.y === y && b.y !== y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  return xs.sort((m, n) => m - n);
}
function markXs(p: PieceDraft, kind: string, y: number, label?: string): number[] {
  const out: number[] = [];
  for (const m of p.marks) {
    if (m.kind !== kind || (label && m.label !== label)) continue;
    for (const s of m.segs) {
      if ((s.a.y - y) * (s.b.y - y) <= 0 && s.a.y !== s.b.y) out.push(s.a.x + ((y - s.a.y) / (s.b.y - s.a.y)) * (s.b.x - s.a.x));
    }
  }
  return out.sort((a, b) => a - b);
}
const pleatMarkX = (p: PieceDraft) => p.marks.find((m) => m.kind === "pleat")?.segs[0].a.x ?? null;

/** نصف دور تمام‌شده در تراز y: پشت (بدون پنس و پیلی) + جلو تا CF */
export function halfGirthAt(d: Draft, y: number): number {
  const back = piece(d, "back")!;
  const front = piece(d, "frontR")!;
  const bx = xsAtY(back, y);
  let bw = bx[bx.length - 1] - bx[0];
  const pm = pleatMarkX(back);
  if (pm !== null) bw = bx[bx.length - 1] - pm;
  const dx = markXs(back, "dart", y);
  if (dx.length >= 2) bw -= dx[dx.length - 1] - dx[0];
  const fx = xsAtY(front, y);
  const cf = markXs(front, "guide", y, "CF");
  const fw = (cf.length ? cf[0] : fx[fx.length - 1]) - fx[0];
  return bw + fw;
}

export function measureFrame(d: Draft) {
  const back = piece(d, "back")!;
  const front = piece(d, "frontR")!;
  const armB = flatten(edge(back, "حلقه پشت"), 0.05).filter((q) => q.y > d.levels.yokeY + 0.5);
  const armF = flatten(edge(front, "حلقه جلو"), 0.05);
  const pbx = Math.min(...armB.map((q) => q.x));
  const pfx = Math.max(...armF.map((q) => q.x));
  const y = d.levels.chestY - 0.01;
  const cf = markXs(front, "guide", y, "CF")[0];
  const bx = xsAtY(back, y);
  const pm = pleatMarkX(back);
  const cb = pm ?? bx[0];
  return { Bw: pbx - cb, Sw: pfx - pbx, Cw: cf - pfx };
}

export function auditDraft(d: Draft, cuts?: Record<string, CutResult>): AuditRow[] {
  const rows: AuditRow[] = [];
  const T = d.target;
  const add = (id: string, title: string, measured: number, target: number, tol: number, note = "", warnOnly = false) => {
    const ok = Math.abs(measured - target) <= tol;
    rows.push({ id, title, measured, target, tol, level: ok ? "ok" : warnOnly ? "warn" : "bad", note });
  };
  const L = d.levels;
  const f = measureFrame(d);
  add("ease", "(Bw + Sw + Cw) − Cg/2", f.Bw + f.Sw + f.Cw - T.Cg / 2, T.halfEase, 0.1, `Bw ${fa(f.Bw, 2)} + Sw ${fa(f.Sw, 2)} + Cw ${fa(f.Cw, 2)}`);
  const [lo, hi] = FIT_RANGE[d.S.fit];
  rows.push({ id: "easeRange", title: "آزادی نصفه در بازهٔ فرم", measured: T.halfEase, target: null, tol: null, level: T.halfEase >= lo - 1e-9 && T.halfEase <= hi + 1e-9 ? "ok" : "warn", note: `بازهٔ سند ${fa(lo)}–${fa(hi)}` });
  add("chest", "دور تمام‌شدهٔ سینه", 2 * halfGirthAt(d, L.chestY + 0.01), T.chest, 0.1);
  add("waist", "دور تمام‌شدهٔ کمر", 2 * halfGirthAt(d, L.waistY), T.waist, 0.1, "پنس و پیلی بسته حساب شده‌اند");
  const hip = 2 * halfGirthAt(d, L.hipY);
  add("hip", "دور تمام‌شدهٔ باسن", hip, T.hip, 0.1);
  rows.push({ id: "hipMin", title: "آزادی باسن ≥ ۸ سانت روی کل دور", measured: hip - T.Hg, target: 8, tol: null, level: hip - T.Hg >= 8 - 1e-6 ? "ok" : "bad", note: "کف حل‌شده؛ ۱۶ سانت سند برای پیراهن تأیید نشد" });

  const yoke = piece(d, "yoke");
  const frontR = piece(d, "frontR");
  const frontL = piece(d, "frontL");
  const back = piece(d, "back");
  const neckline = 2 * (len(yoke, "یقه پشت") + len(frontR, "یقه جلو"));
  add("neck", "دور خط یقهٔ تنه", neckline, T.neckline, 0.2);
  const stand = piece(d, "stand");
  const standSeam = edge(stand, "درز پایه به تنه");
  const standLen = pathLen(standSeam.slice(1));
  add("standSeam", "درز پایه یقه = نصف خط یقهٔ تنه", standLen, neckline / 2, 0.2);
  add("collarSeam", "درز برگردان = لبهٔ بالای پایه", len(piece(d, "collar"), "درز برگردان به پایه"), len(stand, "لبهٔ بالای پایه"), 0.2);
  add("shoulder", "شانهٔ یوک = شانهٔ جلو", len(yoke, "شانه یوک"), len(frontR, "شانه جلو"), 0.05);
  add("sideSeam", "پهلوی پشت = پهلوی جلو", len(back, "پهلو پشت"), len(frontR, "پهلو جلو"), 0.1);
  add("frontLR", "پهلوی جلوی چپ = راست", len(frontL, "پهلو جلو"), len(frontR, "پهلو جلو"), 0.05);
  const pm = back ? pleatMarkX(back) : null;
  const yokeSeamBack = len(back, "درز یوک") - (pm !== null ? pm - (back!.edges[0].segs[0].a.x) : 0);
  add("yokeSeam", "درز یوک پشت (بدون پیلی) = یوک", yokeSeamBack, len(yoke, "درز یوک"), 0.1);
  const sleeve = piece(d, "sleeve");
  const armB = len(yoke, "حلقه یوک") + len(back, "حلقه پشت");
  const armF = len(frontR, "حلقه جلو");
  const capF = len(sleeve, "کاپ جلو");
  const capB = len(sleeve, "کاپ پشت");
  add("cap", "کاپ = حلقه + خورد", capF + capB, armB + armF + T.capEase, 0.2, `حلقه ${fa(armB + armF, 2)}، خورد ${fa(T.capEase, 2)}`);
  add("capF", "کاپ جلو = حلقهٔ جلو + نصف خورد", capF, armF + T.capEase / 2, 0.15);
  add("capB", "کاپ پشت = حلقهٔ پشت + نصف خورد", capB, armB + T.capEase / 2, 0.15);
  add("underarm", "درز زیر آستین جلو = پشت", len(sleeve, "درز زیر آستین جلو"), len(sleeve, "درز زیر آستین پشت"), 0.1);
  // مچ: طول درز مچ − هم‌پوشانی = دهانهٔ آستین − پیلی‌ها (پیلی از نشانه‌ها اندازه می‌شود)
  let pleats = 0;
  for (const m of sleeve?.marks ?? []) if (m.kind === "pleat" && m.segs.length === 2) pleats += Math.hypot(m.segs[1].a.x - m.segs[0].a.x, m.segs[1].a.y - m.segs[0].a.y);
  const cuff = piece(d, "cuff");
  const cuffSeam = len(cuff, "درز مچ به آستین");
  const overlapX = cuff?.marks.find((m) => m.kind === "notch")?.segs[0].a.x ?? 0;
  add("cuff", "مچ − هم‌پوشانی = دهانهٔ آستین − پیلی‌ها", cuffSeam - overlapX, len(sleeve, "دهانهٔ آستین") - pleats, 0.1, `پیلی‌ها ${fa(pleats, 2)}`);
  const bicep = sleeve ? (() => { const xs = xsAtY(sleeve, sleeve.edges[0].segs[0].b.y - 0.01); return xs[xs.length - 1] - xs[0]; })() : 0;
  rows.push({ id: "bicep", title: "پهنای آستین ≥ دور بازو + ۳", measured: bicep, target: T.Bg + 3, tol: null, level: bicep >= T.Bg + 3 ? "ok" : "warn", note: "حداقل فرضی" });
  const nb = (frontR?.marks ?? []).filter((m) => m.kind === "button").length;
  const nh = (frontL?.marks ?? []).filter((m) => m.kind === "hole").length;
  rows.push({ id: "buttons", title: "تعداد دکمه = جادکمه", measured: nb, target: nh, tol: 0, level: nb === nh && nb >= 4 ? "ok" : "bad", note: "" });

  // تقاطع خط‌ها: خط خالص و خط برش
  let bad = 0;
  let outside = 0;
  const notes: string[] = [];
  for (const p of d.pieces) {
    const c = cuts?.[p.id] ?? cutLine(p, d.S);
    const net = c.net;
    const si = selfIntersections(net).length;
    const sc = d.S.seamOn ? selfIntersections(c.poly).length : 0;
    if (si + sc) {
      bad += si + sc;
      notes.push(p.name);
    }
    if (d.S.seamOn) {
      for (const e of p.edges) {
        if (e.kind === "fold") continue;
        for (const q of flatten(e.segs, 1).slice(1, -1)) if (!pointInPoly(q as P, c.poly)) outside++;
      }
    }
  }
  rows.push({ id: "cross", title: "بدون تقاطع خط (خالص و برش)", measured: bad, target: 0, tol: 0, level: bad === 0 ? "ok" : "bad", note: notes.join("، ") });
  if (d.S.seamOn) rows.push({ id: "inside", title: "خط خالص درون خط برش", measured: outside, target: 0, tol: 0, level: outside === 0 ? "ok" : "bad", note: "" });
  for (const w of d.warnings) rows.push({ id: "w", title: w, measured: null, target: null, tol: null, level: "warn", note: "" });
  return rows;
}

export const MUSLIN = [
  "نمونهٔ متقال با همین الگو و جای دوخت دوخته شود.",
  "خط سینه و کمر روی بدن افقی بماند؛ چین مورب یعنی بالانس یا شیب شانه.",
  "یقه بدون فشار بسته شود؛ دو انگشت زیر پایه جا شود.",
  "بازو را بالا ببرید؛ کشیدگی پهلو یعنی کاپ بلند یا حلقه تنگ.",
  "مچ از روی دست بسته رد نشود و ساعت زیرش جا شود.",
];
