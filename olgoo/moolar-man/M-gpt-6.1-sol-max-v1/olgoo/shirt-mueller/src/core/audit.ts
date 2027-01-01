/** Live geometry audit; measurements are taken from the rendered net paths, not draft.refs. */
import { type P, type Seg, at, dist, pathLen, flattenPath, atLength } from "./bezier";
import type { Draft, PatternPiece } from "./draft";
import type { CutLine } from "./seam";
import { FITS } from "./fields";
export type AuditLevel = "ok" | "warn" | "bad";
export interface AuditRow { id: string; label: string; group: string; level: AuditLevel; measured?: number; target?: number; delta?: number; tolerance?: number; unit?: string; note: string }
export interface AuditReport { rows: AuditRow[]; passed: number; warnings: number; failed: number; canExport: boolean; measurements: Record<string, number> }
const cross = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function onSegment(a: P, b: P, p: P): boolean { return Math.abs(cross(a, b, p)) < 1e-8 && p.x >= Math.min(a.x, b.x) - 1e-8 && p.x <= Math.max(a.x, b.x) + 1e-8 && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8; }
export function selfCrosses(segs: Seg[]): boolean {
  const raw = flattenPath(segs, 0.02), points = raw.length > 1 && dist(raw[0], raw[raw.length - 1]) < 1e-7 ? raw.slice(0, -1) : raw;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if ((j + 1) % n === i) continue;
      const c = points[j], d = points[(j + 1) % n];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) - 1e-8 || Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1e-8 || Math.max(a.y, b.y) < Math.min(c.y, d.y) - 1e-8 || Math.max(c.y, d.y) < Math.min(a.y, b.y) - 1e-8) continue;
      const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
      if ((abC * abD < -1e-12 && cdA * cdB < -1e-12) || onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b)) return true;
    }
  }
  return false;
}
export function pointInside(path: Seg[], point: P): boolean {
  const ring = flattenPath(path, 0.01); let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if (onSegment(a, b, point)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
/** Maximum absolute distance from CF/CB on an actual horizontal net section. */
export function sectionWidth(piece: PatternPiece, y: number): number {
  const values: number[] = [];
  for (const s of piece.outline) {
    if (s.k === "L") {
      if (Math.abs(s.b.y - s.a.y) < 1e-9) { if (Math.abs(y - s.a.y) < 1e-7) values.push(s.a.x, s.b.x); continue; }
      const t = (y - s.a.y) / (s.b.y - s.a.y); if (t >= -1e-9 && t <= 1 + 1e-9) values.push(at(s, Math.max(0, Math.min(1, t))).x);
    } else {
      let old = at(s, 0);
      for (let i = 1; i <= 100; i++) {
        const q = at(s, i / 100);
        if ((old.y <= y && q.y >= y) || (old.y >= y && q.y <= y)) {
          let lo = (i - 1) / 100, hi = i / 100;
          const increasing = q.y >= old.y;
          for (let k = 0; k < 35; k++) { const mid = (lo + hi) / 2; if ((at(s, mid).y < y) === increasing) lo = mid; else hi = mid; }
          values.push(at(s, (lo + hi) / 2).x);
        }
        old = q;
      }
    }
  }
  return Math.max(0, ...values.map(Math.abs));
}
function distanceAlong(path: Seg[], point: P): number {
  let best = Infinity, bestD = 0, prefix = 0;
  for (const s of path) {
    let atT = 0;
    for (let i = 0; i <= 80; i++) { const d = dist(at(s, i / 80), point); if (d < best) { best = d; atT = i / 80; bestD = prefix; } }
    if (bestD === prefix) {
      let lo = Math.max(0, atT - 1 / 80), hi = Math.min(1, atT + 1 / 80);
      for (let k = 0; k < 35; k++) { const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3; if (dist(at(s, x), point) < dist(at(s, y), point)) hi = y; else lo = x; }
      const t = (lo + hi) / 2, d = dist(at(s, t), point);
      if (d <= best + 1e-7) { best = d; bestD = prefix + pathLen([s.k === "L" ? { ...s, b: at(s, t) } : subCurve(s, t)]); }
    }
    prefix += pathLen([s]);
  }
  return bestD;
}
function subCurve(s: Extract<Seg, { k: "C" }>, t: number): Seg {
  const a = { x: s.a.x + (s.c1.x - s.a.x) * t, y: s.a.y + (s.c1.y - s.a.y) * t };
  const b = { x: s.c1.x + (s.c2.x - s.c1.x) * t, y: s.c1.y + (s.c2.y - s.c1.y) * t };
  const c = { x: s.c2.x + (s.b.x - s.c2.x) * t, y: s.c2.y + (s.b.y - s.c2.y) * t };
  const d = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  const e = { x: b.x + (c.x - b.x) * t, y: b.y + (c.y - b.y) * t };
  return { k: "C", a: s.a, c1: a, c2: d, b: { x: d.x + (e.x - d.x) * t, y: d.y + (e.y - d.y) * t } };
}
export function auditDraft(draft: Draft, cuts: Record<string, CutLine> = {}): AuditReport {
  const rows: AuditRow[] = [], measurements: Record<string, number> = {};
  const pieces = Object.fromEntries(draft.pieces.map(p => [p.id, p]));
  const { m, p, fit } = draft.project;
  const check = (id: string, label: string, group: string, measured: number, target: number, tolerance = 0.1, note = "اندازه‌گیری روی خط خالص دوخت.") => {
    const delta = measured - target, pass = Number.isFinite(delta) && Math.abs(delta) <= tolerance;
    rows.push({ id, label, group, measured, target, delta, tolerance, level: pass ? "ok" : "bad", unit: "cm", note }); measurements[id] = measured;
  };
  const boolean = (id: string, label: string, group: string, pass: boolean, note: string) => rows.push({ id, label, group, level: pass ? "ok" : "bad", note });
  const warn = (id: string, label: string, note: string) => rows.push({ id, label, group: "اعتبار روش", level: "warn", note });
  const back = pieces.back, front = pieces.front_left, right = pieces.front_right, sleeve = pieces.sleeve, yoke = pieces.yoke;
  if (!back || !front || !right || !sleeve || !yoke) return { rows: [{ id: "missing", label: "قطعات اصلی وجود ندارند", group: "ساختار", level: "bad", note: "پشت، یوک، دو جلو و آستین الزامی‌اند." }], passed: 0, warnings: 0, failed: 1, canExport: false, measurements };
  for (const error of draft.errors) boolean(`input-${rows.length}`, "ناسازگاری ورودی", "ورودی‌ها", false, error);
  for (const [level, target] of [["chest", m.chest + 2 * p.chest_half_ease], ["waist", m.waist + p.waist_ease], ["hip", m.hip + p.hip_ease]] as const) {
    const y = back.guides.find(g => g.id === level)!.segs[0].a.y;
    const actual = 2 * sectionWidth(back, y) + sectionWidth(front, y) + sectionWidth(right, y);
    check(level, { chest: "دور تمام‌شدهٔ سینه", waist: "دور تمام‌شدهٔ کمر", hip: "دور تمام‌شدهٔ باسن" }[level], "دورها", actual, target, 0.1, "تقاطع افقی با مرز واقعی قطعات؛ هم‌پوشانی CF شمرده نمی‌شود.");
  }
  const guideLen = (piece: PatternPiece, id: string) => pathLen(piece.guides.find(g => g.id === id)!.segs);
  const widths = guideLen(back, "bw") + guideLen(back, "scye_back") + guideLen(front, "scye_front") + guideLen(front, "cw");
  check("half-ease", "تراز آزادی نصف سینه", "دورها", widths - m.chest / 2, p.chest_half_ease, 0.1, "جمع طول خطوط هندسی Bw، دو بخش Sw و Cw منهای نصف دور بدن.");
  const profile = FITS.find(f => f.id === fit)!;
  boolean("ease-range", "آزادی در بازهٔ فرم انتخابی", "دورها", p.chest_half_ease >= profile.range[0] - 1e-7 && p.chest_half_ease <= profile.range[1] + 1e-7, `بازهٔ نصف سینه: ${profile.range[0]} تا ${profile.range[1]} سانتی‌متر.`);
  const edge = (id: string, key: string) => pieces[id]?.edges[key] ?? [];
  check("front-balance", "افزونهٔ قد CF نسبت به پشت", "تعادل درزها", pathLen(edge("front_left", "placket_attach")) + edge("front_left", "neckline")[0].a.y - m.shirt_length, m.front_waist_length - m.back_waist_length, 0.05, "فرض مهندسی: اختلاف قد جلو به CF زیر حلقه منتقل می‌شود؛ این کنترل جای پرو تعادل جلو را نمی‌گیرد.");
  const armFront = pathLen(edge("front_left", "armhole")), armBack = pathLen([...edge("yoke", "armhole"), ...edge("back", "armhole")]);
  const bodyNeckHalf = pathLen(edge("yoke", "neckline")) + pathLen(edge("front_left", "neckline"));
  measurements["body-neckline"] = bodyNeckHalf * 2;
  boolean("neck-clearance", "حداقل آزادی گردن روی هلال واقعی", "یقه و آستین", bodyNeckHalf * 2 >= m.neck_girth + p.neck_min_ease - 0.1, `دور واقعی ${ (bodyNeckHalf * 2).toFixed(2) }؛ حداقل هدف ${(m.neck_girth + p.neck_min_ease).toFixed(2)} سانتی‌متر. این حداقل فرض مهندسی است.`);
  check("abdomen", "راهنمای شکم بدون فرورفتگی", "دورها", guideLen(front, "abdomen"), Math.max(m.waist / 4 - p.abdomen_deduction, guideLen(front, "cw")), 0.05);
  if (pieces.pocket) {
    const place = front.marks.find(mark => mark.id === "pocket-position");
    const anchor = place?.segs[1]?.a;
    boolean("pocket-placement", "جیب در محدودهٔ جلوی چپ", "ساختار", !!anchor && flattenPath(pieces.pocket.outline, 0.05).every(q => pointInside(front.outline, { x: q.x + anchor.x, y: q.y + anchor.y })), "محل نصب از نشانه‌های واقعی جلو خوانده می‌شود؛ کل محیط جیب باید داخل قطعه باشد.");
  }
  check("neckline", "پایهٔ یقه ↔ خط یقهٔ تنه", "یقه و آستین", pathLen(edge("collar_stand", "body_attach")), bodyNeckHalf, 0.2);
  check("collar-fall", "برگردان ↔ لبهٔ بالای پایه", "یقه و آستین", pathLen(edge("collar", "stand_attach")), pathLen(edge("collar_stand", "collar_attach")), 0.1);
  check("cap", "تاج آستین ↔ حلقه + خورد", "یقه و آستین", pathLen([...edge("sleeve", "cap_front"), ...edge("sleeve", "cap_back")]), armFront + armBack + p.cap_ease, 0.1);
  check("cap-front", "تاج جلو و سهم خورد", "یقه و آستین", pathLen(edge("sleeve", "cap_front")), armFront + p.cap_ease * p.cap_front_ease_share, 0.1);
  check("cap-back", "تاج پشت و سهم خورد", "یقه و آستین", pathLen(edge("sleeve", "cap_back")), armBack + p.cap_ease * (1 - p.cap_front_ease_share), 0.1);
  const actualIntake = sleeve.marks.filter(m => m.type === "pleat").reduce((total, mark) => total + Math.abs(mark.segs[0].a.x - mark.segs[1].a.x), 0);
  check("cuff", "دهانه پس از پیلی ↔ مچ", "یقه و آستین", pathLen(edge("sleeve", "opening")) - actualIntake, pathLen(edge("cuff", "attach")), 0.1);
  const cuffButton = pieces.cuff.marks.find(mark => mark.type === "button")!.segs[0], cuffHole = pieces.cuff.marks.find(mark => mark.type === "buttonhole")!.segs[0];
  check("cuff-closed", "فاصلهٔ دکمه‌ها در مچ بسته", "یقه و آستین", Math.abs((cuffHole.a.x + cuffHole.b.x - cuffButton.a.x - cuffButton.b.x) / 2), m.wrist_girth + p.cuff_ease, 0.05, "فاصلهٔ مرکز واقعی دکمه و جادکمه، بدون هم‌پوشانی تکراری.");
  const standHole = pieces.collar_stand.marks.find(mark => mark.type === "buttonhole")!.segs[0], standCF = edge("collar_stand", "body_attach").slice(-1)[0].b;
  check("stand-closure", "نشان بست پایهٔ یقه روی CF", "یقه و آستین", (standHole.a.x + standHole.b.x) / 2, standCF.x, 0.05, "روی قطعهٔ کامل: چپِ پوشنده جادکمه و راست دکمه؛ هم‌پوشانی طول بستهٔ گردن را زیاد نمی‌کند.");
  const bicep = guideLen(sleeve, "bicep");
  boolean("bicep", "حداقل آزادی واقعی بازو", "یقه و آستین", bicep >= m.bicep_girth + p.bicep_ease - 0.1, `پهنای واقعی ${bicep.toFixed(2)}؛ حداقل هدف ${(m.bicep_girth + p.bicep_ease).toFixed(2)} سانتی‌متر. اگر کم است تاج را کوتاه یا حلقه را اصلاح کنید.`);
  const wf = Math.abs(edge("sleeve", "cap_front")[0].a.x), wb = Math.abs(edge("sleeve", "cap_back").slice(-1)[0].b.x);
  boolean("asymmetry", "جلوی آستین باریک‌تر از پشت", "یقه و آستین", wf < wb - 0.02, `پهنای جلو ${wf.toFixed(2)}، پشت ${wb.toFixed(2)}؛ محور تاج مرکز هندسی نیست.`);
  check("slit-tower", "پلاکت برجی ↔ طول چاک", "تعادل درزها", pathLen(edge("tower_placket", "slit_attach")), pathLen(edge("sleeve", "slit")), 0.05);
  check("slit-under", "نوار زیرچاک ↔ طول چاک", "تعادل درزها", pathLen(edge("underplacket", "slit_attach")), pathLen(edge("sleeve", "slit")), 0.05);
  const pairs = [
    ["side-left", "پهلوی پشت و جلوی چپ", "back", "side", "front_left", "side"],
    ["side-right", "پهلوی پشت و جلوی راست", "back", "side", "front_right", "side"],
    ["shoulder-left", "شانهٔ یوک و جلوی چپ", "yoke", "shoulder", "front_left", "shoulder"],
    ["shoulder-right", "شانهٔ یوک و جلوی راست", "yoke", "shoulder", "front_right", "shoulder"],
    ["yoke", "لبهٔ یوک و پشت", "yoke", "yoke", "back", "yoke"],
    ["underarm", "دو درز زیر آستین", "sleeve", "underarm_front", "sleeve", "underarm_back"],
    ["left-placket", "روکش سجاف چپ و تنه", "placket_left", "attach", "front_left", "placket_attach"],
    ["right-placket", "روکش سجاف راست و تنه", "placket_right", "attach", "front_right", "placket_attach"],
  ];
  for (const [id, label, a, ae, b, be] of pairs) check(`pair-${id}`, label, "تعادل درزها", pathLen(edge(a, ae)), pathLen(edge(b, be)), 0.1);
  const fn = front.notches.find(n => n.id === "front"), sn = sleeve.notches.find(n => n.id === "front");
  if (fn && sn) check("notch-front", "تطابق تک‌چرت جلو", "تعادل درزها", armFront - distanceAlong(edge("front_left", "armhole"), fn.p), distanceAlong(edge("sleeve", "cap_front"), sn.p), 0.05);
  const bn = [...back.notches, ...yoke.notches].find(n => n.id === "back"), sb = sleeve.notches.find(n => n.id === "back");
  if (bn && sb) check("notch-back", "تطابق دوچرت پشت", "تعادل درزها", armBack - distanceAlong([...edge("yoke", "armhole"), ...edge("back", "armhole")], bn.p), pathLen(edge("sleeve", "cap_back")) - distanceAlong(edge("sleeve", "cap_back"), sb.p), 0.05);
  for (const piece of draft.pieces) {
    const connected = piece.outline.every((seg, i) => dist(seg.b, piece.outline[(i + 1) % piece.outline.length].a) < 1e-5);
    const finite = piece.outline.every(seg => [seg.a, seg.b, ...(seg.k === "C" ? [seg.c1, seg.c2] : [])].every(q => Number.isFinite(q.x) && Number.isFinite(q.y)));
    boolean(`net-${piece.id}`, `مرز خالص ${piece.name}`, "سلامت هندسی", connected && finite && !selfCrosses(piece.outline), "مسیر بسته، پیوسته، متناهی و بدون تقاطع؛ نمونه‌برداری تطبیقی با خطای تخت‌سازی حداکثر ۰٫۰۲ سانتی‌متر.");
    const internalMarks = piece.marks.filter(mark => mark.type === "button" || mark.type === "buttonhole" || mark.type === "slit");
    if (internalMarks.length) boolean(`marks-${piece.id}`, `محل دکمه و چاک ${piece.name}`, "ساختار", internalMarks.every(mark => flattenPath(mark.segs, 0.02).every(q => pointInside(piece.outline, q))), "دکمه، جادکمه و چاک نباید از مرز خالص قطعه خارج باشند.");
    if (draft.project.seamEnabled) {
      const cut = cuts[piece.id];
      boolean(`cut-${piece.id}`, `خط برش ${piece.name}`, "سلامت هندسی", !!cut && cut.fragments === 1 && !cut.errors.length && cut.paths.length === 1 && !selfCrosses(cut.paths[0]), cut?.errors.join(" ") || "افست مستقل؛ بدون چندتکه‌شدن و تقاطع روی خط برش.");
    }
  }
  boolean("button-sides", "جادکمه چپ / دکمه راستِ پوشنده", "ساختار", front.marks.some(m => m.type === "buttonhole") && !front.marks.some(m => m.type === "button") && right.marks.some(m => m.type === "button") && !right.marks.some(m => m.type === "buttonhole"), "نام‌گذاری بر مبنای بدن پوشنده، نه جای قطعه روی نمایشگر.");
  warn("toile", "تأیید تن‌خور فقط با متقال", "این ممیزی سازگاری عددی و هندسی را می‌سنجد، نه تن‌خور، رفتار پارچه یا صحت تمام مختصات روش مولر. پیش از برش پارچه نمونهٔ متقال بدوزید.");
  warn("hip-policy", "آزادی باسن، فرض قابل‌ویرایش", "تناقض ۸ روی نصف در برابر ۸ روی کل از منبع رسمی حل نشد؛ مثال نقدشده مربوط به بلوک زنانه است. هدف انتخابی کل دور صریح و اندازه‌گیری می‌شود، نه حداقل اجباری ۱۶.");
  warn("reconstruction", "هندسهٔ حلقه و جزئیات بازسازی است", "مختصات کامل صفحهٔ ۴۹، بلوک شکم‌دار، بازتاب کامل یقهٔ سجاف و فرم پلاکت برجی و افزونهٔ تعادل قد جلو در منبع عمومی تأیید نشده‌اند. این موارد فرض مهندسی هستند.");
  if (fit !== "slim") warn("cap-method", "ارتفاع تاج این فرم، فرض مهندسی", "فرمول Ac/3−6 فقط برای تخت جذب در سند آمده؛ برای این فرم کسر قابل‌ویرایش استفاده می‌شود و انتساب رسمی به مولر ندارد.");
  if (draft.refs.figure === "belly") warn("belly-block", "اندام شکم‌دار: پرو الزامی", "توزیع ثابت عرض به جلو با حفظ طول پهلو پیاده شده است، نه بلوک رسمی شکم‌دار مولر. تعادل قد جلو را روی متقال اصلاح کنید.");
  const passed = rows.filter(r => r.level === "ok").length, failed = rows.filter(r => r.level === "bad").length, warnings = rows.filter(r => r.level === "warn").length;
  return { rows, passed, failed, warnings, canExport: failed === 0, measurements };
}
export function assertExportable(report: AuditReport): void {
  if (!report.canExport) throw new Error(`خروجی مسدود است: ${report.rows.filter(r => r.level === "bad").map(r => r.label).join("، ")}`);
}
