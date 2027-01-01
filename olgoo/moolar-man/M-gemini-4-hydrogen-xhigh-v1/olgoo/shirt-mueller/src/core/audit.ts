/**
 * کنترل نهایی هندسی پیراهن مردانه مولر و زون:
 * تمامی اندازه‌ها مستقیماً از روی مسیرهای رسم‌شده در Scene و لبه‌های Draft خوانده می‌شوند، نه از فرمول ورودی.
 */
import { type P, type Seg, at, dist, mapSeg, pathLen, pt, xAtY } from "./bezier";
import { type Draft, type Edge, PIECE_DEFS, type PieceId, minRadius, signedLoopArea } from "./draft";
import { fa } from "./format";
import { type Scene, PIECE_FA } from "./scene";
import { seamActive } from "./seam";

export type Level = "ok" | "warn" | "bad";
export interface AuditRow {
  id: string;
  group: "تراز عرض و دورها" | "یقه و آستین" | "درزهای جفت و هندسه";
  label: string;
  value: string;
  target: string;
  level: Level;
  note?: string;
}

const TOL = 0.1; // ۱ میلی‌متر

function selfCrossingSegs(segs: Seg[]): boolean {
  const p: P[] = [];
  for (const s of segs) {
    for (let j = 0, k = s.k === "L" ? 1 : 24; j < k; j++) {
      const q = at(s, j / k);
      if (!p.length || dist(p[p.length - 1], q) > 1e-6) p.push(q);
    }
  }
  const n = p.length;
  if (n < 3) return false;
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    const a = p[i];
    const b = p[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = p[j];
      const d = p[(j + 1) % n];
      if (
        side(a, b, c) * side(a, b, d) < -1e-10 &&
        side(c, d, a) * side(c, d, b) < -1e-10
      ) {
        return true;
      }
    }
  }
  return false;
}

const loopSegs = (edges: Edge[]): Seg[] => edges.flatMap((e) => e.segs);

/** تبدیل مختصات یک نقطه از صحنه (mm) به مختصات محلی قطعه (cm) */
function toLocal(scene: Scene, piece: PieceId, p: P): P {
  const ox = scene.origin[piece];
  const oy = scene.originY[piece];
  if (piece === "frontRight") return pt((ox - p.x) / 10, (p.y - oy) / 10);
  return pt((p.x - ox) / 10, (p.y - oy) / 10);
}

/** عرض رسم‌شدهٔ یک نیمهٔ تنه در تراز y مستقیماً از مسیرهای صحنهٔ رسم‌شده */
function measureDrawnBodyWidthAtY(d: Draft, scene: Scene, piece: "back" | "frontRight", y: number): number {
  let maxOuter = -Infinity;
  for (const it of scene.items) {
    if (it.t !== "path" || it.piece !== piece || it.layer !== "outline") continue;
    const localSegs = it.segs.map((s) => mapSeg(s, (p) => toLocal(scene, piece, p)));
    const x = xAtY(localSegs, y);
    if (x !== null && x > maxOuter) maxOuter = x;
  }
  const xOuter = Number.isFinite(maxOuter) ? maxOuter : piece === "back" ? d.b.U_back.x : d.b.U_front.x;

  // کسر ساسون کمر پشت در تراز y مستقیماً از مسیرهای لایهٔ ساسون در scene
  let dartOpen = 0;
  if (piece === "back") {
    const xs: number[] = [];
    for (const it of scene.items) {
      if (it.t !== "path" || it.piece !== "back" || it.layer !== "darts" || it.stroke !== "dart") continue;
      const localSegs = it.segs.map((s) => mapSeg(s, (p) => toLocal(scene, "back", p)));
      const x = xAtY(localSegs, y);
      if (x !== null) xs.push(x);
    }
    if (xs.length >= 2) dartOpen = Math.max(...xs) - Math.min(...xs);
  }
  const cfBase = piece === "back" ? 0 : d.b.cfX;
  return xOuter - cfBase - dartOpen;
}

export function auditDraft(d: Draft, scene: Scene): AuditRow[] {
  const { M, E, S, b, s, collar, cuff } = d;
  const rows: AuditRow[] = [];
  const push = (r: AuditRow) => rows.push(r);

  // ۱) تراز عرض سینه: (Bw + Sw + Cw) − Cg/2 == halfChestEase
  const drawnBackPitch = b.bw;
  const drawnFrontPitch = b.cw;
  const drawnScyeTotal = (b.U_back.x - drawnBackPitch) + (b.U_front.x - drawnFrontPitch);
  const gridHalf = drawnBackPitch + drawnScyeTotal + drawnFrontPitch;
  const measuredHalfEase = gridHalf - 0.5 * M.cg;
  const chestGridOk = Math.abs(measuredHalfEase - E.halfChestEase) <= TOL;
  push({
    id: "chestGrid",
    group: "تراز عرض و دورها",
    label: "تراز (Bw + Sw + Cw) − ½ Cg",
    value: `${fa(measuredHalfEase, 2)} سانت`,
    target: `${fa(E.halfChestEase, 2)} (±۰٫۱)`,
    level: chestGridOk ? "ok" : "bad",
    note: chestGridOk ? undefined : "جمع Bw+Sw+Cw منهای نصف دور سینه با آزادی نصف هدف اختلاف دارد.",
  });

  // ۲) دور تمام‌شدهٔ سینه، کمر و باسن از هندسهٔ رسم‌شده
  const chestDrawn = 2 * measureDrawnBodyWidthAtY(d, scene, "back", b.yChest) + 2 * measureDrawnBodyWidthAtY(d, scene, "frontRight", b.yChest);
  const chestTarget = M.cg + 2 * E.halfChestEase + 2 * b.bellyCF;
  push({
    id: "chestGirth",
    group: "تراز عرض و دورها",
    label: "دور تمام‌شدهٔ سینه",
    value: fa(chestDrawn, 2),
    target: fa(chestTarget, 2),
    level: Math.abs(chestDrawn - chestTarget) <= TOL ? "ok" : "bad",
    note: Math.abs(chestDrawn - chestTarget) <= TOL ? undefined : "دور سینهٔ رسم‌شده با هدف سینه + آزادی برابر نیست.",
  });

  const waistDrawn = 2 * measureDrawnBodyWidthAtY(d, scene, "back", b.yWaist) + 2 * measureDrawnBodyWidthAtY(d, scene, "frontRight", b.yWaist);
  push({
    id: "waistGirth",
    group: "تراز عرض و دورها",
    label: "دور تمام‌شدهٔ کمر (با ساسون بسته)",
    value: fa(waistDrawn, 2),
    target: fa(b.targetWaist, 2),
    level: Math.abs(waistDrawn - b.targetWaist) <= TOL ? "ok" : "bad",
    note: Math.abs(waistDrawn - b.targetWaist) <= TOL ? undefined : "دور کمر رسم‌شده با دور کمر + آزادی هم‌خوان نیست.",
  });

  // باسن: در تراز باسن اگر قد پیراهن تا باسن برسد از ضلع پهلو می‌خوانیم، وگرنه از انتهای لبهٔ باسنِ الگو
  const hipYCheck = Math.min(b.yHip, b.yHemSide);
  const hipDrawn = 2 * measureDrawnBodyWidthAtY(d, scene, "back", hipYCheck) + 2 * measureDrawnBodyWidthAtY(d, scene, "frontRight", hipYCheck);
  const halfHipEaseDrawn = hipDrawn / 2 - M.hg / 2;
  const minHalfHipReq = S.enforceStrictSpecHipEase ? 8.0 : 4.0;
  const hipMatch = Math.abs(hipDrawn - b.targetHip) <= TOL || b.yHemSide < b.yHip;
  const hipEnough = halfHipEaseDrawn >= minHalfHipReq - 0.05;
  push({
    id: "hipGirth",
    group: "تراز عرض و دورها",
    label: `دور باسن (آزادی نصف: ${fa(halfHipEaseDrawn, 1)})`,
    value: fa(hipDrawn, 2),
    target: `${fa(b.targetHip, 1)} (حداقل +${fa(2 * minHalfHipReq, 0)})`,
    level: !hipMatch ? "bad" : hipEnough ? "ok" : "warn",
    note: !hipEnough
      ? `آزادی نصف باسن (${fa(halfHipEaseDrawn, 1)} سانت) کمتر از حداقل ${fa(minHalfHipReq, 1)} سانت است.`
      : undefined,
  });

  // کنترل Abw در برش کلاسیک
  if (b.figureType !== "belly" && b.abwRaw < b.cwRaw) {
    push({
      id: "abwRule",
      group: "تراز عرض و دورها",
      label: "قید عدم فرورفتگی شکم (Abw < Cw)",
      value: `Abw ${fa(b.abwRaw, 1)} < Cw ${fa(b.cwRaw, 1)}`,
      target: "نادیده گرفتن Abw",
      level: "ok",
      note: "طبق قاعدهٔ مولر، چون Abw کوچک‌تر از Cw است در کادر جلو نادیده گرفته شد.",
    });
  }

  // ۳) انطباق یقه و بدنه (اختلاف حداکثر 0.2 cm)
  const bodyNeckFull = 2 * (pathLen([b.backNeckSeg]) + pathLen([b.frontNeckSeg]));
  const collarSewFull = 2 * pathLen(collar.standLowerSew);
  const neckDiff = Math.abs(collarSewFull - bodyNeckFull);
  push({
    id: "collarMatch",
    group: "یقه و آستین",
    label: "تطبیق دوخت یقه با هلال یقهٔ تنه",
    value: `${fa(collarSewFull, 2)} (اختلاف ${fa(neckDiff, 2)})`,
    target: `${fa(bodyNeckFull, 2)} (±۰٫۲)`,
    level: neckDiff <= 0.2 ? "ok" : "bad",
    note: neckDiff <= 0.2 ? undefined : "خط دوخت پایهٔ یقه باید در سمت CB تنظیم شود تا با هلال یقهٔ تنه بخواند.",
  });

  const standUpperMeas = pathLen(collar.standUpperJoin);
  const leafLowerMeas = pathLen(collar.leafLowerSew);
  const collarJoinDiff = Math.abs(standUpperMeas - leafLowerMeas);
  push({
    id: "collarLeafJoin",
    group: "یقه و آستین",
    label: "انطباق برگردان یقه با بالای پایهٔ یقه",
    value: fa(leafLowerMeas, 2),
    target: fa(standUpperMeas, 2),
    level: collarJoinDiff <= 0.15 ? "ok" : "bad",
    note: collarJoinDiff <= 0.15 ? undefined : "درز اتصال برگردان یقه با بالای پایهٔ یقه برابر نیست.",
  });

  // ۴) حلقه و کاپ آستین از مسیرهای رسم‌شده
  const armBMeas = pathLen(b.yokeArmSegs) + pathLen(b.backArmSegs);
  const armFMeas = pathLen(b.frontArmSegs);
  const acMeas = armBMeas + armFMeas;
  const capBMeas = pathLen(s.capB);
  const capFMeas = pathLen(s.capF);
  const capTotalMeas = capBMeas + capFMeas;
  const easeMeasured = capTotalMeas - acMeas;
  const capOk =
    Math.abs(easeMeasured - E.sleeveCapEase) <= TOL &&
    Math.abs(capBMeas - (armBMeas + 0.6 * E.sleeveCapEase)) <= TOL &&
    Math.abs(capFMeas - (armFMeas + 0.4 * E.sleeveCapEase)) <= TOL;
  push({
    id: "sleeveCap",
    group: "یقه و آستین",
    label: "کاپ آستین = حلقه + خورد",
    value: `${fa(capTotalMeas, 2)} (خورد ${fa(easeMeasured, 2)})`,
    target: `${fa(acMeas + E.sleeveCapEase, 2)} (خورد ${fa(E.sleeveCapEase, 2)})`,
    level: capOk ? "ok" : "bad",
    note: capOk ? undefined : "طول کاپ پشت یا جلو با حلقهٔ متناظرش مطابقت ندارد.",
  });

  const sleeveBicepEase = s.W - M.bg;
  push({
    id: "sleeveBicep",
    group: "یقه و آستین",
    label: "پهنای بازوی آستین نسبت به Bg",
    value: `${fa(s.W, 1)} (آزادی ${fa(sleeveBicepEase, 1)})`,
    target: `بیش از ${fa(M.bg + 3.5, 1)}`,
    level: sleeveBicepEase >= 3.5 ? "ok" : sleeveBicepEase >= 1 ? "warn" : "bad",
    note: sleeveBicepEase < 3.5 ? "پهنای آستین در خط بازو تنگ است؛ کسر تاج را بیشتر یا حلقه را گشادتر کن." : undefined,
  });

  // ۵) درزهای جفت و مچ
  const shBackLen = pathLen([b.backShoulderSeg]);
  const shFrontLen = pathLen([b.frontShoulderSeg]);
  push({
    id: "shoulderSeam",
    group: "درزهای جفت و هندسه",
    label: "برابری درز سرشانه (یوک/پشت با جلو)",
    value: `${fa(shBackLen, 2)} و ${fa(shFrontLen, 2)}`,
    target: fa(shBackLen, 2),
    level: Math.abs(shBackLen - shFrontLen) <= 0.05 ? "ok" : "bad",
  });

  const sideBackLen = pathLen(b.backSideSegs);
  const sideFrontLen = pathLen(b.frontSideSegs);
  push({
    id: "sideSeam",
    group: "درزهای جفت و هندسه",
    label: "برابری درز پهلوی پشت و جلو",
    value: `${fa(sideBackLen, 2)} و ${fa(sideFrontLen, 2)}`,
    target: fa(sideBackLen, 2),
    level: Math.abs(sideBackLen - sideFrontLen) <= TOL ? "ok" : "bad",
  });

  if (S.hasBackYoke) {
    const yokeBottomEdge = d.pieces.yoke.loops[0].find((e) => e.kind === "trim");
    const backTopEdge = d.pieces.back.loops[0].find((e) => e.kind === "trim");
    const yLen = yokeBottomEdge ? pathLen(yokeBottomEdge.segs) : 0;
    const bTopFolded = (backTopEdge ? pathLen(backTopEdge.segs) : 0) - b.cbPleatHalf;
    push({
      id: "yokeSeam",
      group: "درزهای جفت و هندسه",
      label: "تراز درز یوک با بالای پشت (با پیلی بسته)",
      value: `${fa(yLen, 2)} و ${fa(bTopFolded, 2)}`,
      target: fa(yLen, 2),
      level: Math.abs(yLen - bTopFolded) <= 0.05 ? "ok" : "bad",
    });
  }

  const slUnderB = dist(s.Ub, s.Wb);
  const slUnderF = dist(s.Uf, s.Wf);
  const slHemMeas = dist(s.Wf, s.Wb);
  const cuffTargetHem = cuff.len + E.sleevePleatTotal + 0.5;
  const sleeveLowerOk = Math.abs(slUnderB - slUnderF) <= 0.05 && Math.abs(slHemMeas - cuffTargetHem) <= 0.05;
  push({
    id: "cuffSleeve",
    group: "درزهای جفت و هندسه",
    label: "درز زیرآستین و تطبیق دهانه با مچ + پیلی",
    value: `درز ${fa(slUnderB, 2)} | دهانه ${fa(slHemMeas, 2)}`,
    target: `مچ ${fa(cuff.len, 1)} + پیلی ${fa(E.sleevePleatTotal, 1)} + ۰٫۵`,
    level: sleeveLowerOk ? "ok" : "bad",
  });

  // ۶) بدون تقاطع خط (خالص و با جای دوخت) و ساعت‌گرد بودن همهٔ حلقه‌ها
  const badGeom: string[] = [];
  for (const def of PIECE_DEFS) {
    if (!def.enabled(d)) continue;
    for (const loop of d.pieces[def.id].loops) {
      const segs = loopSegs(loop);
      const area = signedLoopArea(loop);
      const gap = segs.length ? dist(segs[segs.length - 1].b, segs[0].a) : 0;
      if (selfCrossingSegs(segs) || area <= 0 || gap > 0.02) {
        badGeom.push(def.short);
        break;
      }
    }
  }
  push({
    id: "netGeom",
    group: "درزهای جفت و هندسه",
    label: "سلامت مسیر بستهٔ همهٔ قطعه‌ها (بدون تقاطع)",
    value: badGeom.length ? `خطا در: ${badGeom.join("، ")}` : `${fa(scene.activePieces.length, 0)} قطعه سالم`,
    target: "بدون تقاطع و بسته",
    level: badGeom.length === 0 ? "ok" : "bad",
    note: badGeom.length ? "خط دور برخی قطعه‌ها باز یا متقاطع است؛ اندازه‌ها را اصلاح کن." : undefined,
  });

  if (seamActive(S.seam)) {
    const cutCrossed: string[] = [];
    for (const it of scene.items) {
      if (it.t === "path" && it.layer === "seam" && it.stroke === "cut" && selfCrossingSegs(it.segs)) {
        cutCrossed.push(PIECE_FA[it.piece]);
      }
    }
    const rMin = Math.min(
      minRadius([b.backNeckSeg]),
      minRadius([b.frontNeckSeg]),
      minRadius(b.yokeArmSegs),
      minRadius(b.backArmSegs),
      minRadius(b.frontArmSegs),
    );
    const saBad = cutCrossed.length > 0 || scene.seamTight || rMin <= S.seam.curve;
    push({
      id: "seamCut",
      group: "درزهای جفت و هندسه",
      label: "خط برش پس از جای دوخت",
      value: cutCrossed.length ? `تقاطع در: ${cutCrossed.join("، ")}` : `شعاع ${fa(rMin, 2)}`,
      target: `بیش از ${fa(S.seam.curve, 1)} و بدون تقاطع`,
      level: saBad ? "bad" : "ok",
      note: saBad ? "جای دوخت منحنی از شعاع انحنا بزرگ‌تر است یا خط برش تقاطع دارد؛ مقدار جای دوخت منحنی را کمتر کن." : undefined,
    });
  }

  return rows;
}

/** بررسی هم‌خوانی اندازه‌های بدن و مقایسهٔ مقادیر اندازه‌گیری‌شده با فرمول مولر */
export function checkBody(d: Draft): { key: string; msg: string }[] {
  const { M, b } = d;
  const out: { key: string; msg: string }[] = [];
  const add = (c: boolean, key: string, msg: string) => c && out.push({ key, msg });
  add(M.neck_girth > M.cg * 0.55, "neck_girth", "دور گردن نسبت به دور سینه غیرمعمول بزرگ است.");
  add(M.wrg >= M.bg, "wrg", "دور مچ نباید بزرگ‌تر یا مساوی دور بازو باشد.");
  add(b.lg < b.yWaist + 12, "lg", "قد پیراهن نسبت به خط کمر بسیار کوتاه است.");
  add(M.bwl_measured !== null && Math.abs(M.bwl_measured - b.bwlRaw) > 2.5, "bwl_measured", `اختلاف قد کمر اندازه‌شده (${fa(M.bwl_measured ?? 0)}) با فرمول ¼ Bh (${fa(b.bwlRaw)}) بیش از ۲٫۵ سانت است؛ انحنای پشت یا گودی کمر را در پروو بررسی کن.`);
  add(M.sd_measured !== null && Math.abs(M.sd_measured - b.sdRaw) > 2.0, "sd_measured", `اختلاف عمق حلقهٔ اندازه‌شده (${fa(M.sd_measured ?? 0)}) با فرمول (${fa(b.sdRaw)}) بیش از ۲ سانت است.`);
  add(M.bw_measured !== null && Math.abs(M.bw_measured / 2 - b.bwRaw) > 1.5, "bw_measured", `نصف عرض پشت اندازه‌شده (${fa((M.bw_measured ?? 0) / 2)}) با فرمول (${fa(b.bwRaw)}) بیش از ۱٫۵ سانت اختلاف دارد.`);
  return out;
}

export const MUSLIN: { id: string; title: string; how: string }[] = [
  { id: "square", title: "کالیبراسیون چاپ ۱:۱", how: "مربع ۱۰۰×۱۰۰ میلی‌متر برگ یک را با خط‌کش دقیق اندازه بگیر (خطای مجاز ≤ ۱ میلی‌متر)." },
  { id: "collar", title: "یقه و پایهٔ یقه", how: "وقتی دکمهٔ پایه یقه بسته است، یک تا دو انگشت باید به‌راحتی بین یقه و گردن جا بگیرد و یقه به سمت عقب نکشد." },
  { id: "shoulder", title: "سرشانه و جابه‌جایی ۲ سانت", how: "درز سرشانه باید روی قلهٔ کتف و کمی رو به جلو بنشیند و انتهای یوک دقیقاً سر استخوان بازو تمام شود." },
  { id: "armhole", title: "عمق حلقه و حرکت دست", how: "با بالا بردن دست‌ها، پیراهن نباید از شلوار بیرون بکشد یا زیر بغل جمع شود (به خصوص در برش جذب با تاج تخت)." },
  { id: "chest_placket", title: "سجاف جلو و فاصلهٔ دکمه‌ها", how: "دکمه در سمت راست و جادکمه در سمت چپ پوشنده است؛ فاصلهٔ دکمه‌ها روی سینه و شکم نباید دهان باز کند." },
  { id: "cuff_placket", title: "مچ، پیلی‌ها و پلاکت برجی", how: "چاک آستین روی نیمهٔ پشت، باز شدن راحت دست و طول آستین روی استخوان مچ (۱ تا ۱٫۵ سانت زیر سرآستین کت) را کنترل کن." },
  { id: "hem_belly", title: "آزادی باسن و افت جلو (اندام شکم‌دار)", how: "در حالت نشسته، دکمه‌های پایین نباید بکشند و هلال پایین روی باسن آزاد بنشیند." },
];
