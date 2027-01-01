/**
 * A shirt-only engineering reconstruction based on the supplied Müller equations.
 * NOT a reproduction of the unavailable p.49 block. Curves are explicitly assumptions.
 * All coordinates are net sewing lines in cm. Seam allowance is not imported here.
 */
import { type P, type Seg, pt, line, cubic, pathLen, atLength, reverse, mapSeg, split, tAtY, pathBox } from "./bezier";
import { type Project, type Evidence, rawWidths, figureType } from "./fields";
export interface PieceDefinition { id: string; name: string; english: string; code: string; cut: number; fold: boolean; mirrored: boolean; interfacing: number; evidence: Evidence; note: string; markNote?: string }
export const PIECE_DEFINITIONS: PieceDefinition[] = [
  { id: "back", name: "پشت", english: "Back", code: "01", cut: 1, fold: true, mirrored: false, interfacing: 0, evidence: "assumption", note: "یک‌بار روی دولای بسته؛ بدون پیلی یا درز وسط پشت." },
  { id: "yoke", name: "یوک پشت", english: "Back yoke", code: "02", cut: 2, fold: true, mirrored: false, interfacing: 0, evidence: "document", note: "دو لایه روی دولای بسته؛ عمق یوک قابل ویرایش است." },
  { id: "front_left", name: "جلوی چپ", english: "Wearer left · buttonholes", code: "03", cut: 1, fold: false, mirrored: false, interfacing: 0, evidence: "assumption", note: "چپِ پوشنده؛ محل جادکمه روی CF. روکش سجاف جداگانه است." },
  { id: "front_right", name: "جلوی راست", english: "Wearer right · buttons", code: "04", cut: 1, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "راستِ پوشنده؛ قرینهٔ واقعی جلو، دکمه روی CF." },
  { id: "placket_left", name: "سجاف جادکمه", english: "Left placket facing", code: "05", cut: 1, fold: false, mirrored: false, interfacing: 1, evidence: "assumption", note: "روکش جدا به پهنای سه برابر سجاف؛ به لبهٔ موجود وصل و به داخل برمی‌گردد، عرض تنه اضافه نمی‌شود. بازتاب کامل هلال مرجع بازسازی نشده است." },
  { id: "placket_right", name: "سجاف دکمه", english: "Right placket facing", code: "06", cut: 1, fold: false, mirrored: false, interfacing: 1, evidence: "assumption", note: "روکش جدا با دو عرض سجاف؛ طول اتصال برابر لبهٔ جلوی راست." },
  { id: "sleeve", name: "آستین", english: "Asymmetric sleeve", code: "07", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "دو عدد قرینه؛ جلو تک‌چرت، پشت دوچرت. تاج و حلقه جدا اندازه‌گیری می‌شوند." },
  { id: "tower_placket", name: "پلاکت برجی", english: "Tower placket", code: "08", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "هندسهٔ اجرایی آزمایشی؛ خط اتصال با طول واقعی چاک تطبیق دارد. ابتدا نمونهٔ جدا بدوزید." },
  { id: "underplacket", name: "نوار زیرچاک", english: "Under placket", code: "09", cut: 2, fold: false, mirrored: true, interfacing: 0, evidence: "assumption", note: "دو نوار قرینه؛ خط تای وسط و خط اتصال چاک مشخص است." },
  { id: "cuff", name: "مچ", english: "Folded cuff", code: "10", cut: 2, fold: false, mirrored: true, interfacing: 2, evidence: "source", note: "دو عدد؛ هر قطعه از خط میانی تا می‌شود. لایی فقط در نیمهٔ مشخص‌شده. هم‌پوشانی از اتصال آستین جدا است." },
  { id: "collar_stand", name: "پایهٔ یقه", english: "Collar stand", code: "11", cut: 2, fold: true, mirrored: false, interfacing: 1, evidence: "assumption", note: "دو عدد روی دولای بسته، یک لایه لایی؛ طول اتصال با تغییر CB تنظیم می‌شود. نشان CF در چپِ پوشنده جادکمه و در راست دکمه است.", markNote: "CF: چپ جادکمه / راست دکمه" },
  { id: "collar", name: "برگردان یقه", english: "Collar fall", code: "12", cut: 2, fold: true, mirrored: false, interfacing: 1, evidence: "assumption", note: "دو عدد روی دولای بسته و یک لایه لایی. پهنا از منبع رسمی، شکل کامل نوک بازسازی مهندسی است." },
  { id: "pocket", name: "جیب سینه", english: "Chest pocket", code: "13", cut: 1, fold: false, mirrored: false, interfacing: 0, evidence: "assumption", note: "یک عدد روی جلوی چپ؛ محل نصب و ابعاد قابل بازبینی در پرو." },
];
export interface Guide { id: string; segs: Seg[]; label?: string }
export interface Notch { p: P; tangent: P; count: number; id: string }
export interface Mark { id: string; type: "button" | "buttonhole" | "pleat" | "slit" | "placement" | "fold"; segs: Seg[]; label?: string }
export interface PatternPiece extends PieceDefinition {
  outline: Seg[]; edges: Record<string, Seg[]>; guides: Guide[]; notches: Notch[]; marks: Mark[];
  grain: { a: P; b: P }; labelAt: P; foldX?: number; hem?: { path: Seg[]; direction: P };
  interfaceArea?: Seg[]; rotated?: boolean;
}
export interface Draft {
  project: Project; pieces: PatternPiece[]; refs: { chestY: number; waistY: number; hipY: number; raw: ReturnType<typeof rawWidths>; bw: number; sw: number; cw: number; abw: number; capHeight: number; cbCorrection: number; neckline: number; figure: string };
  targets: { chest: number; waist: number; hip: number; capEase: number; cuff: number; bicep: number }; errors: string[];
}
const rev = (segs: Seg[]) => [...segs].reverse().map(reverse);
const rect = (x: number, y: number, w: number, h: number) => [line(pt(x, y), pt(x + w, y)), line(pt(x + w, y), pt(x + w, y + h)), line(pt(x + w, y + h), pt(x, y + h)), line(pt(x, y + h), pt(x, y))];
function makePiece(id: string, outline: Seg[], extra: Partial<PatternPiece> = {}): PatternPiece {
  const def = PIECE_DEFINITIONS.find(d => d.id === id);
  if (!def) throw new Error(`Unknown piece ${id}`);
  const b = pathBox(outline);
  return { ...def, outline, edges: {}, guides: [], notches: [], marks: [], grain: { a: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.4), b: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.75) }, labelAt: pt((b.x0 + b.x1) / 2, b.y0 + (b.y1 - b.y0) * 0.35), ...extra };
}
function splitPathAtY(segs: Seg[], y: number): [Seg[], Seg[]] {
  const before: Seg[] = [], after: Seg[] = [];
  let done = false;
  for (const s of segs) {
    if (done) { after.push(s); continue; }
    if (s.b.y < y - 1e-9) { before.push(s); continue; }
    const t = tAtY(s, y);
    if (t !== null) { const [a, b] = split(s, t); before.push(a); after.push(b); done = true; }
    else after.push(s);
  }
  return [before, after];
}
function solveWidth(length: number, build: (width: number) => Seg[]): number {
  let lo = 0.001, hi = Math.max(2, length * 1.5);
  for (let i = 0; i < 65; i++) { const mid = (lo + hi) / 2; if (pathLen(build(mid)) < length) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function notch(path: Seg[], distance: number, id: string, count = 1): Notch {
  const q = atLength(path, Math.max(0, Math.min(pathLen(path), distance)));
  return { p: q.p, tangent: q.t, count, id };
}
function mirrorPiece(piece: PatternPiece, id: string): PatternPiece {
  const f = (p: P): P => pt(-p.x, p.y);
  const map = (path: Seg[]) => path.map(s => mapSeg(s, f));
  return { ...piece, ...PIECE_DEFINITIONS.find(d => d.id === id)!, outline: map(piece.outline), edges: Object.fromEntries(Object.entries(piece.edges).map(([k, v]) => [k, map(v)])), guides: piece.guides.map(g => ({ ...g, segs: map(g.segs) })), marks: piece.marks.filter(m => m.type !== "placement").map(m => ({ ...m, segs: map(m.segs) })), notches: piece.notches.map(n => ({ ...n, p: f(n.p), tangent: f(n.tangent) })), grain: { a: f(piece.grain.a), b: f(piece.grain.b) }, labelAt: f(piece.labelAt), hem: piece.hem ? { path: map(piece.hem.path), direction: piece.hem.direction } : undefined };
}
export function draftShirt(project: Project): Draft {
  const { m, p } = project;
  const errors: string[] = [];
  const raw = rawWidths(m.chest);
  const bwBase = m.measured_back_width > 0 ? m.measured_back_width / 2 : raw.back;
  const bw = bwBase + p.chest_half_ease * p.back_ease_share;
  const sw = raw.scye + p.chest_half_ease * p.scye_ease_share;
  const cw = m.chest / 2 + p.chest_half_ease - bw - sw;
  const sd = (m.measured_scye_depth > 0 ? m.measured_scye_depth : m.chest / 10 + 12) + p.scye_ease - p.scye_raise;
  const wy = m.back_waist_length, hy = wy + m.waist_to_hip, sideBottom = m.shirt_length - p.hem_drop;
  const balance = m.front_waist_length - m.back_waist_length;
  const delta = Math.max(0, m.waist - m.chest) * p.belly_share / 4;
  const qChest = (m.chest + 2 * p.chest_half_ease) / 4;
  const qWaist = (m.waist + p.waist_ease) / 4, qHip = (m.hip + p.hip_ease) / 4;
  const nw = m.neck_girth / 6, dx = Math.sqrt(Math.max(0.01, m.shoulder_length ** 2 - m.shoulder_drop ** 2));
  const bN = pt(nw, -p.shoulder_shift), bS = pt(nw + dx, m.shoulder_drop - p.shoulder_shift);
  const fN = pt(nw, p.shoulder_shift), fS = pt(nw + dx, m.shoulder_drop + p.shoulder_shift);
  const frontBottom = m.shirt_length + balance;
  const bCB = pt(0, m.back_neck_depth), fCF = pt(0, fN.y + m.front_neck_depth);
  const nf = p.neck_curve_factor;
  const bNeck: Seg[] = [cubic(bCB, pt(nw * nf, bCB.y), pt(nw, bN.y + (bCB.y - bN.y) * nf), bN)];
  const fNeck: Seg[] = [cubic(fCF, pt(nw * nf, fCF.y), pt(nw, fN.y + m.front_neck_depth * nf), fN)];
  const backU = pt(qChest - delta, sd), frontU = pt(qChest + delta, sd);
  const bPitch = pt(bw - p.armhole_back_shape, sd * 0.72);
  const fPitch = pt(cw - p.armhole_front_shape, sd - sw / 4);
  const bArm: Seg[] = [
    cubic(bS, pt(bS.x + 0.4, bS.y + (bPitch.y - bS.y) * 0.45), pt(bPitch.x - 0.5, bPitch.y - 3), bPitch),
    cubic(bPitch, pt(bPitch.x + 0.3, sd - 1), pt(backU.x - 2, sd), backU),
  ];
  const fArm: Seg[] = [
    cubic(fS, pt(fS.x - 0.4, fS.y + (fPitch.y - fS.y) * 0.45), pt(fPitch.x - 0.8, fPitch.y - 3), fPitch),
    cubic(fPitch, pt(fPitch.x + 1.5, sd), pt(frontU.x - 3, sd), frontU),
  ];
  const side = (offset: number): Seg[] => {
    const u = pt(qChest + offset, sd), w = pt(qWaist + offset, wy), h = pt(qHip + offset, hy), e = pt(qHip + offset, sideBottom);
    return [cubic(u, pt(u.x, sd + (wy - sd) / 3), pt(w.x, wy - (wy - sd) / 3), w), cubic(w, pt(w.x, wy + (hy - wy) / 3), pt(h.x, hy - (hy - wy) / 3), h), line(h, e)];
  };
  const bSide = side(-delta), fSide = side(delta);
  const bE = bSide[bSide.length - 1].b, fE = fSide[fSide.length - 1].b;
  const bHem: Seg[] = [cubic(bE, pt(bE.x * 0.75, sideBottom), pt(bE.x * 0.3, m.shirt_length), pt(0, m.shirt_length))];
  const fHem: Seg[] = [cubic(fE, pt(fE.x * 0.75, sideBottom), pt(fE.x * 0.3, frontBottom), pt(-p.overlap, frontBottom))];
  const [yokeArm, lowerArm] = splitPathAtY(bArm, p.yoke_depth);
  const cut = yokeArm.length ? yokeArm[yokeArm.length - 1].b : pt(bw, p.yoke_depth);
  const yokeSeam: Seg[] = [line(pt(0, p.yoke_depth), cut)];
  const bGuides: Guide[] = [
    { id: "chest", segs: [line(pt(0, sd), backU)], label: "خط سینه" },
    { id: "waist", segs: [line(pt(0, wy), pt(qWaist - delta, wy))], label: "خط کمر" },
    { id: "hip", segs: [line(pt(0, hy), pt(qHip - delta, hy))], label: "خط باسن" },
    { id: "bw", segs: [line(pt(0, sd), pt(bw, sd))] },
    { id: "scye_back", segs: [line(pt(bw, sd), backU)] },
    { id: "back_pitch", segs: [line(pt(bw, p.yoke_depth), pt(bw, sd))] },
  ];
  const b = makePiece("back", [...yokeSeam, ...lowerArm, ...bSide, ...bHem, line(pt(0, m.shirt_length), pt(0, p.yoke_depth))], {
    edges: { yoke: yokeSeam, armhole: lowerArm, side: bSide, hem: bHem, fold: [line(pt(0, m.shirt_length), pt(0, p.yoke_depth))] }, guides: bGuides, foldX: 0,
    hem: { path: bHem, direction: pt(0, 1) }, labelAt: pt(qChest * 0.48, sd + 10), grain: { a: pt(qChest * 0.46, wy - 4), b: pt(qChest * 0.46, hy + 3) },
    notches: [notch(yokeSeam, pathLen(yokeSeam) * 0.5, "yoke-mid"), notch(bSide, pathLen(bSide.slice(0, 1)), "waist"), notch(bSide, pathLen(bSide.slice(0, 2)), "hip")],
  });
  const y = makePiece("yoke", [...bNeck, line(bN, bS), ...yokeArm, ...rev(yokeSeam), line(pt(0, p.yoke_depth), bCB)], {
    edges: { neckline: bNeck, shoulder: [line(bN, bS)], armhole: yokeArm, yoke: rev(yokeSeam) }, foldX: 0,
    labelAt: pt(Math.min(cut.x * 0.45, 10), p.yoke_depth - 3.3), grain: { a: pt(cut.x * 0.75, p.yoke_depth - 4), b: pt(cut.x * 0.75, p.yoke_depth - 1) },
    notches: [notch(yokeSeam, pathLen(yokeSeam) * 0.5, "yoke-mid")],
  });
  const frontEdge: Seg[] = [line(pt(-p.overlap, frontBottom), pt(-p.overlap, fCF.y))];
  const fGuides: Guide[] = [
    { id: "chest", segs: [line(pt(0, sd), frontU)], label: "خط سینه" },
    { id: "waist", segs: [line(pt(0, wy), pt(qWaist + delta, wy))], label: "خط کمر" },
    { id: "hip", segs: [line(pt(0, hy), pt(qHip + delta, hy))], label: "خط باسن" },
    { id: "cw", segs: [line(pt(0, sd), pt(cw, sd))] },
    { id: "scye_front", segs: [line(pt(cw, sd), frontU)] },
    { id: "CF", segs: [line(fCF, pt(0, frontBottom))], label: "CF" },
    ...(Math.abs(balance) > 0.001 ? [{ id: "front_balance", segs: [line(pt(0, wy + balance), pt(qWaist + delta, wy))], label: "تعادل جلو؛ فرض" }] : []),
    { id: "front_pitch", segs: [line(pt(cw, fN.y), pt(cw, hy))] },
  ];
  const f = makePiece("front_left", [line(pt(-p.overlap, fCF.y), fCF), ...fNeck, line(fN, fS), ...fArm, ...fSide, ...fHem, ...frontEdge], {
    edges: { neckline: fNeck, shoulder: [line(fN, fS)], armhole: fArm, side: fSide, hem: fHem, placket_attach: frontEdge }, guides: fGuides,
    labelAt: pt(qChest * 0.48, sd + 10), grain: { a: pt(qChest * 0.5, wy - 4), b: pt(qChest * 0.5, hy + 3) }, hem: { path: fHem, direction: pt(0, 1) },
    notches: [notch(fSide, pathLen(fSide.slice(0, 1)), "waist"), notch(fSide, pathLen(fSide.slice(0, 2)), "hip")],
  });
  for (let by = fCF.y + p.first_button, i = 0; by <= m.shirt_length - 4; by += p.button_spacing, i++) f.marks.push({ id: `buttonhole-${i}`, type: "buttonhole", segs: [line(pt(-p.buttonhole_length / 2, by), pt(p.buttonhole_length / 2, by))] });
  if (project.pocketEnabled) {
    const px = p.pocket_cf_distance, py = sd + p.pocket_top_drop;
    f.marks.push({ id: "pocket-position", type: "placement", segs: [line(pt(px, py + 2), pt(px, py)), line(pt(px, py), pt(px + p.pocket_width, py)), line(pt(px + p.pocket_width, py), pt(px + p.pocket_width, py + 2))], label: "محل جیب · فرض" });
  }
  const fr = mirrorPiece(f, "front_right");
  fr.marks = fr.marks.filter(mark => mark.type !== "buttonhole");
  for (let by = fCF.y + p.first_button, i = 0; by <= m.shirt_length - 4; by += p.button_spacing, i++) fr.marks.push({ id: `button-${i}`, type: "button", segs: [line(pt(-0.22, by), pt(0.22, by)), line(pt(0, by - 0.22), pt(0, by + 0.22))] });
  const frontLen = pathLen(fArm), backLen = pathLen(bArm), ac = frontLen + backLen;
  const capHeight = ac / 3 - p.cap_subtract;
  const frontCap = (width: number): Seg[] => [cubic(pt(-width, capHeight), pt(-width, capHeight * p.cap_front_shape), pt(-width * 0.5, 0), pt(0, 0))];
  const backCap = (width: number): Seg[] => [cubic(pt(0, 0), pt(width * 0.5, 0), pt(width, capHeight * p.cap_back_shape), pt(width, capHeight))];
  const wf = solveWidth(frontLen + p.cap_ease * p.cap_front_ease_share, frontCap), wb = solveWidth(backLen + p.cap_ease * (1 - p.cap_front_ease_share), backCap);
  const fCap = frontCap(wf), bCap = backCap(wb);
  const opening = m.wrist_girth + p.cuff_ease + p.pleat_count * p.pleat_intake;
  const hemCentre = (wb - wf) / 2, sleeveBottom = m.sleeve_length - p.cuff_height;
  const sL = pt(hemCentre - opening / 2, sleeveBottom), sR = pt(hemCentre + opening / 2, sleeveBottom);
  const sRight = [line(pt(wb, capHeight), sR)], sLeft = [line(sL, pt(-wf, capHeight))];
  const sHem = [line(sR, sL)];
  const slitX = sR.x - p.slit_offset;
  const slit = [line(pt(slitX, sleeveBottom), pt(slitX, sleeveBottom - p.slit_length))];
  const sleeve = makePiece("sleeve", [...fCap, ...bCap, ...sRight, ...sHem, ...sLeft], {
    edges: { cap_front: fCap, cap_back: bCap, underarm_front: sLeft, underarm_back: sRight, opening: sHem, slit },
    labelAt: pt(0, capHeight + 11), grain: { a: pt(0, capHeight + 16), b: pt(0, sleeveBottom - 7) },
    guides: [{ id: "bicep", segs: [line(pt(-wf, capHeight), pt(wb, capHeight))], label: "خط بازو" }, { id: "elbow", segs: [line(pt(-wf * 0.8, sleeveBottom * 0.58), pt(wb * 0.8, sleeveBottom * 0.58))], label: "خط آرنج" }],
    marks: [{ id: "slit", type: "slit", segs: slit, label: "چاک" }],
    notches: [notch(fCap, p.front_notch_distance, "front", 1), notch(rev(bCap), p.back_notch_distance, "back", 2), notch(fCap, pathLen(fCap), "shoulder")],
  });
  for (let i = 0; i < p.pleat_count; i++) {
    const x = sL.x + 3 + i * (p.pleat_intake + 1.5);
    sleeve.marks.push({ id: `pleat-${i}`, type: "pleat", segs: [line(pt(x, sleeveBottom), pt(x, sleeveBottom - 4)), line(pt(x + p.pleat_intake, sleeveBottom), pt(x + p.pleat_intake, sleeveBottom - 4)), line(pt(x, sleeveBottom - 3), pt(x + p.pleat_intake, sleeveBottom - 3))] });
  }
  const fn = notch(fArm, frontLen - p.front_notch_distance, "front");
  f.notches.push(fn); fr.notches.push({ ...fn, p: pt(-fn.p.x, fn.p.y), tangent: pt(-fn.tangent.x, fn.tangent.y) });
  const bn = notch(bArm, backLen - p.back_notch_distance, "back", 2);
  (bn.p.y <= p.yoke_depth ? y : b).notches.push(bn);
  const cuffAttach = m.wrist_girth + p.cuff_ease, cuffLength = cuffAttach + p.cuff_overlap;
  const cuff = makePiece("cuff", rect(0, 0, cuffLength, 2 * p.cuff_height), {
    edges: { attach: [line(pt(0, 0), pt(cuffAttach, 0))] }, labelAt: pt(cuffLength / 2, p.cuff_height - 1.5),
    grain: { a: pt(3, p.cuff_height + 2), b: pt(cuffLength - 3, p.cuff_height + 2) },
    interfaceArea: rect(0, 0, cuffLength, p.cuff_height),
    marks: [{ id: "fold", type: "fold", segs: [line(pt(0, p.cuff_height), pt(cuffLength, p.cuff_height))], label: "خط تا" }, { id: "overlap", type: "fold", segs: [line(pt(cuffAttach, 0), pt(cuffAttach, p.cuff_height))] }, { id: "button", type: "button", segs: [line(pt(p.cuff_overlap / 2 - 0.2, p.cuff_height / 2), pt(p.cuff_overlap / 2 + 0.2, p.cuff_height / 2))] }, { id: "buttonhole", type: "buttonhole", segs: [line(pt(cuffLength - p.cuff_overlap / 2 - p.buttonhole_length / 2, p.cuff_height / 2), pt(cuffLength - p.cuff_overlap / 2 + p.buttonhole_length / 2, p.cuff_height / 2))] }],
    notches: [notch([line(pt(0, 0), pt(cuffAttach, 0))], cuffAttach / 2, "cuff-mid")],
  });
  const neckline = pathLen(bNeck) + pathLen(fNeck), cfX = neckline;
  const bottom = (cbx: number): Seg[] => {
    const span = cfX - cbx, a = pt(cbx, p.collar_roll), q = pt(cbx + span / 4, 0), z = pt(cfX, p.stand_front_rise);
    return [cubic(a, pt(cbx + span * 0.1, a.y), pt(cbx + span * 0.2, 0), q), cubic(q, pt(cbx + span * 0.55, 0), pt(cbx + span * 0.85, z.y), z)];
  };
  let cbLo = -neckline * 0.3, cbHi = neckline * 0.5;
  for (let i = 0; i < 65; i++) { const mid = (cbLo + cbHi) / 2; if (pathLen(bottom(mid)) > neckline) cbLo = mid; else cbHi = mid; }
  const cbx = (cbLo + cbHi) / 2, standBottom = bottom(cbx), standStart = standBottom[0].a, standEnd = standBottom[standBottom.length - 1].b;
  const topMap = (q: P): P => pt(q.x, q.y - (p.stand_height + (p.stand_front_height - p.stand_height) * ((q.x - cbx) / (cfX - cbx))));
  const standTop = standBottom.map(s => mapSeg(s, topMap)), topStart = standTop[0].a, topEnd = standTop[standTop.length - 1].b;
  const outerBottom = pt(cfX + p.overlap, standEnd.y), outerTop = pt(cfX + p.overlap, topEnd.y);
  const stand = makePiece("collar_stand", [...standBottom, line(standEnd, outerBottom), line(outerBottom, outerTop), line(outerTop, topEnd), ...rev(standTop), line(topStart, standStart)], {
    foldX: cbx, edges: { body_attach: standBottom, collar_attach: standTop }, labelAt: pt((cbx + cfX) / 2, -0.8),
    grain: { a: pt(cbx + 2, -0.3), b: pt(cfX - 3, -0.3) },
    marks: [{ id: "CF", type: "fold", segs: [line(standEnd, topEnd)] }, { id: "stand-hole", type: "buttonhole", segs: [line(pt(cfX - p.buttonhole_length / 2, (outerTop.y + outerBottom.y) / 2), pt(cfX + p.buttonhole_length / 2, (outerTop.y + outerBottom.y) / 2))] }],
    notches: [notch(standBottom, pathLen(bNeck), "shoulder-neck")],
  });
  const collarBase = (width: number): Seg[] => [cubic(pt(0, 0), pt(width * 0.4, 0), pt(width * 0.7, -p.collar_fall_roll), pt(width, -p.collar_fall_roll))];
  const collarW = solveWidth(pathLen(standTop), collarBase), collarBottom = collarBase(collarW);
  const collarEnd = collarBottom[collarBottom.length - 1].b, collarTip = pt(collarW + p.collar_tip, -p.collar_width - p.collar_fall_roll);
  const collar = makePiece("collar", [...collarBottom, line(collarEnd, collarTip), line(collarTip, pt(collarW * 0.45, -p.collar_width)), line(pt(collarW * 0.45, -p.collar_width), pt(0, -p.collar_width)), line(pt(0, -p.collar_width), pt(0, 0))], {
    foldX: 0, edges: { stand_attach: collarBottom }, labelAt: pt(collarW / 2, -p.collar_width / 2), grain: { a: pt(2, -1), b: pt(collarW - 3, -1) },
    notches: [notch(collarBottom, pathLen(collarBottom) / 2, "collar-mid")],
  });
  const placketLen = pathLen(frontEdge);
  const placket = (id: string, folds: number) => {
    const width = p.placket_width * folds, piece = makePiece(id, rect(0, 0, width, placketLen), { rotated: true, edges: { attach: [line(pt(0, 0), pt(0, placketLen))] }, labelAt: pt(width / 2, placketLen / 2), grain: { a: pt(width / 2, 3), b: pt(width / 2, placketLen - 3) }, interfaceArea: rect(0, 0, p.placket_width, placketLen) });
    for (let i = 1; i < folds; i++) piece.marks.push({ id: `fold-${i}`, type: "fold", segs: [line(pt(i * p.placket_width, 0), pt(i * p.placket_width, placketLen))] });
    return piece;
  };
  const tw = p.tower_width * 2 + 2, th = p.slit_length + 4.5;
  const tower = makePiece("tower_placket", [line(pt(0, 2.5), pt(tw - p.tower_width, 2.5)), line(pt(tw - p.tower_width, 2.5), pt(tw - p.tower_width / 2, 0)), line(pt(tw - p.tower_width / 2, 0), pt(tw, 2.5)), line(pt(tw, 2.5), pt(tw, th)), line(pt(tw, th), pt(0, th)), line(pt(0, th), pt(0, 2.5))], {
    edges: { slit_attach: [line(pt(p.tower_width, 2.5), pt(p.tower_width, 2.5 + p.slit_length))] }, labelAt: pt(tw / 2, th * 0.55),
    marks: [{ id: "tower-fold", type: "fold", segs: [line(pt(p.tower_width, 2.5), pt(p.tower_width, th)), line(pt(tw - 1, 2.5), pt(tw - 1, th))] }],
  });
  const under = makePiece("underplacket", rect(0, 0, p.underplacket_width, p.slit_length + 2), { edges: { slit_attach: [line(pt(0, 1), pt(0, p.slit_length + 1))] }, marks: [{ id: "under-fold", type: "fold", segs: [line(pt(p.underplacket_width / 2, 0), pt(p.underplacket_width / 2, p.slit_length + 2))] }] });
  const pocket = makePiece("pocket", [line(pt(0, 0), pt(p.pocket_width, 0)), line(pt(p.pocket_width, 0), pt(p.pocket_width, p.pocket_height - 2)), line(pt(p.pocket_width, p.pocket_height - 2), pt(p.pocket_width / 2, p.pocket_height)), line(pt(p.pocket_width / 2, p.pocket_height), pt(0, p.pocket_height - 2)), line(pt(0, p.pocket_height - 2), pt(0, 0))], { hem: { path: [line(pt(0, 0), pt(p.pocket_width, 0))], direction: pt(0, -1) }, labelAt: pt(p.pocket_width / 2, 4), grain: { a: pt(p.pocket_width / 2, 6), b: pt(p.pocket_width / 2, p.pocket_height - 3) } });
  const pieces = [b, y, f, fr, placket("placket_left", 3), placket("placket_right", 2), sleeve, tower, under, cuff, stand, collar, ...(project.pocketEnabled ? [pocket] : [])];
  if (!(sd < wy - 3 && hy < sideBottom - 1)) errors.push("ترتیب قدی سینه، کمر، باسن و پایین پیراهن معتبر نیست؛ قد پیراهن یا بالاتنه را اصلاح کنید.");
  if (!(p.yoke_depth > bS.y + 1 && p.yoke_depth < sd - 3)) errors.push("عمق یوک با شانه یا حلقه تداخل دارد.");
  if (capHeight < 3 || capHeight >= Math.min(frontLen, backLen) - 0.5 || sleeveBottom <= capHeight + p.slit_length + 4) errors.push("قد آستین، چاک یا ارتفاع تاج ناسازگار است.");
  if (bw > backU.x - 0.5 || cw > frontU.x - 0.5 || cw <= 3 || p.back_ease_share + p.scye_ease_share >= 0.99) errors.push("تقسیم کارور، عرض حلقه یا سهم آزادی با پهنای تنه سازگار نیست.");
  if (Math.abs(balance) > 6) errors.push("اختلاف قد جلو و پشت خارج از محدودهٔ بازسازی آزمایشی است (حداکثر ۶ سانتی‌متر).");
  const abw = Math.max(m.waist / 4 - p.abdomen_deduction, cw);
  f.guides.push({ id: "abdomen", segs: [line(pt(0, wy), pt(abw, wy))] });
  fr.guides.push({ id: "abdomen", segs: [line(pt(0, wy), pt(-abw, wy))] });
  return { project, pieces, refs: { chestY: sd, waistY: wy, hipY: hy, raw, bw, sw, cw, abw, capHeight, cbCorrection: cbx, neckline: 2 * neckline, figure: figureType(m).id }, targets: { chest: m.chest + 2 * p.chest_half_ease, waist: m.waist + p.waist_ease, hip: m.hip + p.hip_ease, capEase: p.cap_ease, cuff: cuffAttach, bicep: m.bicep_girth + p.bicep_ease }, errors };
}
