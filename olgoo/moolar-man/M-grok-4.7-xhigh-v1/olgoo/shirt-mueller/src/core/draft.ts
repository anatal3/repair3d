/**
 * الگوی پیراهن مردانه مولر و زون، خط دوخت خالص.
 * مختصات هر قطعه: x از خط وسط به بیرون، y رو به پایین، سانتی‌متر.
 * جای دوخت این‌جا ضرب نمی‌شود.
 */
import {
  type P, type Seg, add, arcLen, cubic, dist, line, pathLen, pt, sub, unit, xAtY,
} from "./bezier";
import {
  type Eases, type Figure, type Measures, type Settings, FIGURE_FA, easedSections, figureOf, rawSections,
} from "./fields";

export type EdgeKind = "neck" | "shoulder" | "armhole" | "side" | "hem" | "fold" | "seam";
export interface Edge {
  kind: EdgeKind;
  segs: Seg[];
}
export interface Notch {
  p: P;
  n: P;
}
export interface Mark {
  p: P;
  kind: "button" | "hole";
}
export interface PatternPiece {
  id: PieceId;
  title: string;
  subtitle: string;
  cut: string;
  cutCount: number;
  onFold: boolean;
  grainNote: string;
  interfacing: boolean;
  edges: Edge[];
  guides: Seg[];
  grain: [P, P];
  notches: Notch[];
  marks: Mark[];
  flip: boolean;
}
export type PieceId =
  | "back" | "yoke" | "frontRight" | "frontLeft"
  | "placketButton" | "placketHole"
  | "sleeve" | "sleevePlacket" | "sleeveVent"
  | "cuff" | "collarStand" | "collar" | "pocket";

export interface Tag {
  id: string;
  label: string;
  value: string;
  origin: "سند" | "منبع" | "فرض";
  detail: string;
}

export interface Draft {
  M: Measures;
  E: Eases;
  S: Settings;
  figure: Figure;
  chartNote: string;
  tags: Tag[];
  warnings: string[];
  /** برای سازگاری خروجی PDF */
  fit: { status: "off"; ed: number; target: number; got: number; bracket: [number, number]; iterations: number };
  cutY: number;
  pieces: PatternPiece[];
  /** هندسهٔ اندازه‌گیری، همان چیزی که رسم می‌شود */
  geom: Geom;
}

export interface Geom {
  chestY: number;
  waistY: number;
  hipY: number;
  hemY: number;
  hemSideY: number;
  ndB: number;
  bw: number;
  sw: number;
  cw: number;
  sideB: number;
  sideF: number;
  waistB: number;
  waistF: number;
  hipB: number;
  hipF: number;
  dart: number;
  cbHip: number;
  backSide: Seg[];
  frontSide: Seg[];
  cb: Seg[];
  backArm: Seg[];
  frontArm: Seg[];
  backNeck: Seg[];
  frontNeck: Seg[];
  backShoulder: Seg[];
  frontShoulder: Seg[];
  yokeArm: Seg[];
  bodyArm: Seg[];
  yokeBottom: Seg[];
  capB: Seg[];
  capF: Seg[];
  sleeveWrist: number;
  cuffAttach: number;
  cuffLen: number;
  collarNeck: Seg[];
  collarOuter: Seg[];
  leafInner: Seg[];
  cfLen: number;
  slit: number;
  ac: number;
  capH: number;
  capHFormula: number;
  halfChest: number;
  finChest: number;
  finWaist: number;
  finHip: number;
  neckHalf: number;
  standOuterLen: number;
  abwIgnored: boolean;
  abw: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function bulged(a: P, b: P, pull: number): Seg {
  const d = sub(b, a);
  const len = Math.hypot(d.x, d.y) || 1e-6;
  const u = pt(d.x / len, d.y / len);
  const n = pt(-u.y, u.x);
  return cubic(a, add(add(a, u, len * 0.33), n, pull), add(add(b, u, -len * 0.33), n, pull), b);
}

function chain(pts: P[], pull: number): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) out.push(bulged(pts[i], pts[i + 1], i === 0 ? pull : pull * 0.45));
  return out;
}

function fitPull(pts: P[], target: number): Seg[] {
  const base = pathLen(chain(pts, 0));
  if (Math.abs(base - target) < 0.02 || target < base) return chain(pts, 0);
  let lo = 0;
  let hi = 3.5;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2;
    if (pathLen(chain(pts, m)) < target) lo = m;
    else hi = m;
  }
  return chain(pts, (lo + hi) / 2);
}

function capSeg(a: P, b: P, bow: number): Seg {
  const d = sub(b, a);
  const len = Math.hypot(d.x, d.y) || 1;
  const u = pt(d.x / len, d.y / len);
  let n = pt(-u.y, u.x);
  if (n.y > 0) n = pt(-n.x, -n.y);
  const pull = bow * len * 0.5;
  return cubic(a, add(add(a, u, len * 0.34), n, pull), add(add(b, u, -len * 0.34), n, pull * 0.82), b);
}

function solveBow(target: number, a: P, b: P): { bow: number; ok: boolean } {
  const len = (bow: number) => arcLen(capSeg(a, b, bow));
  const loL = len(0);
  const hiL = len(1.35);
  if (target <= loL + 0.01) return { bow: 0, ok: target >= loL - 0.15 };
  if (target > hiL) return { bow: 1.35, ok: false };
  let lo = 0;
  let hi = 1.35;
  for (let i = 0; i < 36; i++) {
    const m = (lo + hi) / 2;
    if (len(m) < target) lo = m;
    else hi = m;
  }
  return { bow: (lo + hi) / 2, ok: true };
}

function neckCurve(a: P, b: P, deep: number): Seg {
  return cubic(a, pt(a.x + (b.x - a.x) * 0.55, a.y), pt(b.x - (b.x - a.x) * 0.08, a.y + (b.y - a.y) * 0.42), b);
  void deep;
}

function armThrough(shoulder: P, via: P, side: P): Seg[] {
  const d1 = dist(shoulder, via);
  const d2 = dist(via, side);
  const tin = unit(sub(via, shoulder));
  const tout = pt(1, 0);
  const mid = unit(sub(side, shoulder));
  return [
    cubic(shoulder, add(shoulder, tin, d1 * 0.38), add(via, mid, -d1 * 0.28), via),
    cubic(via, add(via, mid, d2 * 0.32), add(side, tout, -d2 * 0.42), side),
  ];
}

function splitAtY(segs: Seg[], y: number): { above: Seg[]; below: Seg[] } {
  const above: Seg[] = [];
  const below: Seg[] = [];
  let hit = false;
  for (const s of segs) {
    if (hit) {
      below.push(s);
      continue;
    }
    if (s.b.y <= y + 1e-6) {
      above.push(s);
      continue;
    }
    if (s.a.y >= y - 1e-6) {
      hit = true;
      below.push(s);
      continue;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      const yy = s.k === "L"
        ? s.a.y + (s.b.y - s.a.y) * m
        : (1 - m) ** 3 * s.a.y + 3 * (1 - m) ** 2 * m * s.c1.y + 3 * (1 - m) * m ** 2 * s.c2.y + m ** 3 * s.b.y;
      if (yy < y) lo = m;
      else hi = m;
    }
    const t = (lo + hi) / 2;
    const { split } = requireSplit();
    const [u, v] = split(s, t);
    above.push(u);
    below.push(v);
    hit = true;
  }
  return { above, below };
}

function requireSplit(): { split: (s: Seg, t: number) => [Seg, Seg] } {
  return { split: splitSeg };
}
function splitSeg(s: Seg, t: number): [Seg, Seg] {
  if (s.k === "L") {
    const m = pt(s.a.x + (s.b.x - s.a.x) * t, s.a.y + (s.b.y - s.a.y) * t);
    return [line(s.a, m), line(m, s.b)];
  }
  const p01 = pt(s.a.x + (s.c1.x - s.a.x) * t, s.a.y + (s.c1.y - s.a.y) * t);
  const p12 = pt(s.c1.x + (s.c2.x - s.c1.x) * t, s.c1.y + (s.c2.y - s.c1.y) * t);
  const p23 = pt(s.c2.x + (s.b.x - s.c2.x) * t, s.c2.y + (s.b.y - s.c2.y) * t);
  const p012 = pt(p01.x + (p12.x - p01.x) * t, p01.y + (p12.y - p01.y) * t);
  const p123 = pt(p12.x + (p23.x - p12.x) * t, p12.y + (p23.y - p12.y) * t);
  const m = pt(p012.x + (p123.x - p012.x) * t, p012.y + (p123.y - p012.y) * t);
  return [cubic(s.a, p01, p012, m), cubic(m, p123, p23, s.b)];
}

function fitSpan(target: number, build: (span: number) => Seg): number {
  let lo = target * 0.72;
  let hi = target * 1.05;
  for (let i = 0; i < 36; i++) {
    const m = (lo + hi) / 2;
    if (arcLen(build(m)) < target) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

function shoulderEnd(origin: P, drop: number, length: number): P {
  const sin = Math.max(-0.65, Math.min(0.65, drop / Math.max(length, drop + 0.5)));
  const cos = Math.sqrt(Math.max(0, 1 - sin * sin));
  return add(origin, pt(cos, sin), length);
}

function shiftSeg(a: P, b: P, distY: number): [P, P] {
  const d = unit(sub(b, a));
  let n = pt(d.y, -d.x);
  if ((distY < 0 && n.y > 0) || (distY > 0 && n.y < 0)) n = pt(-n.x, -n.y);
  const k = Math.abs(distY);
  return [add(a, n, k), add(b, n, k)];
}

function rect(w: number, h: number, kinds: [EdgeKind, EdgeKind, EdgeKind, EdgeKind]): Edge[] {
  const a = pt(0, 0);
  const b = pt(w, 0);
  const c = pt(w, h);
  const d = pt(0, h);
  return [
    { kind: kinds[0], segs: [line(a, b)] },
    { kind: kinds[1], segs: [line(b, c)] },
    { kind: kinds[2], segs: [line(c, d)] },
    { kind: kinds[3], segs: [line(d, a)] },
  ];
}

function notchAt(segs: Seg[], distFromStart: number, outward: 1 | -1): Notch {
  const L = pathLen(segs);
  const d = Math.max(0.4, Math.min(L - 0.4, distFromStart));
  let rest = d;
  for (const s of segs) {
    const sl = arcLen(s);
    if (rest <= sl || s === segs[segs.length - 1]) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 30; i++) {
        const m = (lo + hi) / 2;
        if (arcLen(s, 0, m) < rest) lo = m;
        else hi = m;
      }
      const t = (lo + hi) / 2;
      const p = s.k === "L"
        ? pt(s.a.x + (s.b.x - s.a.x) * t, s.a.y + (s.b.y - s.a.y) * t)
        : pt(
            (1 - t) ** 3 * s.a.x + 3 * (1 - t) ** 2 * t * s.c1.x + 3 * (1 - t) * t ** 2 * s.c2.x + t ** 3 * s.b.x,
            (1 - t) ** 3 * s.a.y + 3 * (1 - t) ** 2 * t * s.c1.y + 3 * (1 - t) * t ** 2 * s.c2.y + t ** 3 * s.b.y,
          );
      const tan = s.k === "L" ? unit(sub(s.b, s.a)) : unit(sub(s.b, s.a));
      const n = pt(tan.y * outward, -tan.x * outward);
      return { p, n };
    }
    rest -= sl;
  }
  return { p: segs[0].a, n: pt(1, 0) };
}

export function buildDraft(M: Measures, E: Eases, S: Settings): Draft {
  const warnings: string[] = [];
  const tags: Tag[] = [];
  const fig = figureOf(M.cg, M.wg);
  const chartNote = `جدول ${S.chart}، سایز ${S.size || "آزاد"}${S.chart === "A" && S.auxFromB ? "، ستون‌های گردن/مچ/بازو آگاهانه از B" : ""}`;

  const raw = rawSections(M.cg);
  const eased = easedSections(M.cg, E.halfChest);
  const bw = eased.bw;
  const sw = eased.sw;
  const cw = eased.cw;
  const sideB = bw + sw / 2;
  const sideF = eased.half - sideB;

  const ndB = S.backNeck;
  const sdFormula = M.cg / 10 + 12;
  const sdUsed = M.sdMeasured ?? sdFormula;
  let ahDepth = sdUsed + E.ahDelta;
  if (S.movement) ahDepth += 2;
  if (fig === "belly") ahDepth += 1;
  const bwl = M.bwl;
  let waistY = ndB + bwl;
  let ahY = ndB + ahDepth;
  if (ahY > waistY - 4) {
    ahY = waistY - 4;
    ahDepth = ahY - ndB;
    warnings.push("قد بالاتنه برای این عمق حلقه کوتاه بود؛ عمق حلقه تا ۴ سانت بالای کمر محدود شد.");
  }
  const hipY = waistY + M.hipDrop;
  let shirtLen = M.shirt;
  const minShirt = bwl + M.hipDrop + 8;
  if (shirtLen < minShirt) {
    shirtLen = minShirt;
    warnings.push("قد پیراهن تا زیر خط باسن بلند شد تا پهلو و لبه ساخته شوند.");
  }
  const hemY = ndB + shirtLen;
  const raise = S.hem === "curved" ? S.hemRaise : 0;
  const belly = fig === "belly" ? 1.5 : 0;
  const hemSideY = hemY - raise;
  const cutY = S.cut === "waist" ? waistY + 1.5 : S.cut === "hip" ? hipY : hemY;
  const sideEndY = Math.min(hemSideY, cutY);
  const cfHemY = Math.min(hemY + belly, cutY === hemY ? hemY + belly : cutY);

  const finChest = M.cg + 2 * E.halfChest;
  const finWaist = M.wg + E.waistEase;
  const finHip = M.hg + E.hipEase;
  const halfW = finWaist / 2;
  const halfH = finHip / 2;

  const abwRaw = M.wg / 4 - S.abdDeduct;
  const abwIgnored = abwRaw < raw.cw;
  const minFront = cw;
  let waistF = halfW * (sideF / eased.half);
  let waistB = halfW - waistF;
  if (waistF < minFront && !abwIgnored) {
    /* Abw از Cw بزرگ‌تر است؛ کف همان Cw است تا جلو تو نرود */
  }
  if (waistF < minFront) {
    waistF = Math.min(minFront, halfW - 8);
    waistB = halfW - waistF;
  }
  if (waistB < 8) {
    waistB = 8;
    waistF = halfW - waistB;
    warnings.push("کف پهنای پشت در کمر ۸ سانت ماند تا درز پهلو نشکند.");
  }
  let hipF = halfH * (sideF / eased.half);
  let hipB = halfH - hipF;
  if (hipF < minFront * 0.92) {
    hipF = Math.min(minFront * 0.92, halfH - 8);
    hipB = halfH - hipF;
  }
  if (hipB < 8) {
    hipB = 8;
    hipF = halfH - hipB;
  }
  const cbHip = Math.max(0, Math.min(4, S.cbHip));
  const hipBCut = hipB + cbHip;
  const dart = S.fit === "slim" ? 1.2 : 0;
  const waistBCut = waistB + dart;

  const nw = M.neckGirth / 6;
  const ndF = nw + S.frontNeckExtra;
  const dropB = S.backDrop * (M.cg / 100);
  const dropF = S.frontDrop * (M.cg / 100);
  let sh = M.sh;
  const spanB = sideB - nw - 1.4;
  const maxShB = Math.sqrt(Math.max(1, spanB * spanB + dropB * dropB));
  if (sh > maxShB) {
    sh = Math.max(dropB + 2, maxShB);
    warnings.push("طول سرشانه تا داخل حلقه کوتاه شد تا نوک شانه از درز پهلو نگذرد.");
  }
  const Nb = pt(nw, 0);
  const Nf = pt(nw, 0);
  const Sb0 = shoulderEnd(Nb, dropB, sh);
  const Sf0 = shoulderEnd(Nf, dropF, Math.min(sh, Math.sqrt(Math.max(1, (sideF - nw - 1.4) ** 2 + dropF * dropF))));
  const [NbS, Sb] = shiftSeg(Nb, Sb0, -E.shoulderShift);
  const [NfS0, SfS0] = shiftSeg(Nf, Sf0, E.shoulderShift);
  const backShLen = dist(NbS, Sb);
  const frontDir = unit(sub(SfS0, NfS0));
  const NfS = NfS0;
  const Sf = add(NfS, frontDir, backShLen);

  const backNeck = [neckCurve(pt(0, ndB), NbS, ndB)];
  const frontNeck = [neckCurve(pt(0, ndF), NfS, ndF)];
  const backShoulder = [line(NbS, Sb)];
  const frontShoulder = [line(NfS, Sf)];

  const q = pt(Math.min(bw + 1.5, sideB - 0.6), ahY - Math.max(2.2, ahDepth / 4));
  const r = pt(Math.min(cw, sideF - 0.8), ahY - Math.max(1.6, sw / 4));
  const Ub = pt(sideB, ahY);
  const Uf = pt(sideF, ahY);
  const backArm = armThrough(Sb, q, Ub);
  const frontArm = armThrough(Sf, r, Uf);

  const backPts = [Ub, pt(waistBCut, waistY), pt(hipBCut, hipY), pt(hipBCut, sideEndY)];
  const frontPts = [Uf, pt(waistF, waistY), pt(hipF, hipY), pt(hipF, sideEndY)];
  const backLen0 = pathLen(chain(backPts, 0));
  const frontLen0 = pathLen(chain(frontPts, 0));
  const targetSide = Math.max(backLen0, frontLen0);
  const backSide = fitPull(backPts, targetSide);
  const frontSide = fitPull(frontPts, targetSide);

  const cb: Seg[] = cbHip > 0.05
    ? [
        line(pt(0, ndB), pt(0, waistY)),
        bulged(pt(0, waistY), pt(cbHip, hipY), 0.2),
        bulged(pt(cbHip, hipY), pt(0, sideEndY), -0.15),
      ]
    : [line(pt(0, ndB), pt(0, sideEndY))];

  const yokeY = Math.min(ahY - 2.2, Math.max(Sb.y + 2.4, ndB + E.yokeDepth));
  const split = splitAtY(backArm, yokeY);
  const yokeArm = split.above.length ? split.above : backArm.slice(0, 1);
  const bodyArm = split.below.length ? split.below : backArm.slice(-1);
  const yokeJoin = yokeArm[yokeArm.length - 1].b;
  const yokeBottom = [line(yokeJoin, pt(0, yokeY))];

  const backArmLen = pathLen(backArm);
  const frontArmLen = pathLen(frontArm);
  const ac = backArmLen + frontArmLen;
  const capHFormula = S.movement
    ? ac / 3 - 9
    : S.fit === "slim"
      ? ac / 3 - 6
      : S.fit === "loose"
        ? ac / 3 - 8
        : ac / 3 - 6.5;
  let capH = Math.max(4.2, capHFormula);
  const pleatTotal = 2 * E.pleat;
  const cuffAttach = M.wrg + E.wristEase;
  const sleeveWrist = cuffAttach + pleatTotal;
  let W = Math.max(M.bg + E.bicepsEase, sleeveWrist + 6);
  let axRatio = 0.56;
  let bowB = 0.4;
  let bowF = 0.4;
  let solved = false;
  for (let attempt = 0; attempt < 28 && !solved; attempt++) {
    const ax = W * axRatio;
    const tB = backArmLen + 0.6 * E.capEase;
    const tF = frontArmLen + 0.4 * E.capEase;
    const sb = solveBow(tB, pt(0, capH), pt(ax, 0));
    const sf = solveBow(tF, pt(ax, 0), pt(W, capH));
    const backShort = arcLen(capSeg(pt(0, capH), pt(ax, 0), 1.35)) < tB - 0.05;
    const frontShort = arcLen(capSeg(pt(ax, 0), pt(W, capH), 1.35)) < tF - 0.05;
    const backLong = dist(pt(0, capH), pt(ax, 0)) > tB + 0.05;
    const frontLong = dist(pt(ax, 0), pt(W, capH)) > tF + 0.05;
    if (sb.ok && sf.ok && !backLong && !frontLong) {
      bowB = sb.bow;
      bowF = sf.bow;
      solved = true;
      break;
    }
    if (backLong || frontLong) {
      if (axRatio > 0.52 && backLong) axRatio -= 0.01;
      else if (axRatio < 0.6 && frontLong) axRatio += 0.01;
      else if (capH > 4.4) capH -= 0.25;
      else W = Math.max(sleeveWrist + 6, W - 0.4);
    } else if (backShort || frontShort) {
      W += 0.7;
    } else {
      bowB = sb.bow;
      bowF = sf.bow;
      solved = sb.ok && sf.ok;
      if (!solved) W += 0.5;
    }
  }
  const ax = W * axRatio;
  const capB = [capSeg(pt(0, capH), pt(ax, 0), bowB)];
  const capF = [capSeg(pt(ax, 0), pt(W, capH), bowF)];
  if (Math.abs(capH - capHFormula) > 0.35) {
    warnings.push(`ارتفاع تاج برای جور شدن با حلقه از فرمول ${r2(capHFormula)} به ${r2(capH)} رسید.`);
  }
  const sleeveLen = Math.max(capH + 18, M.slg - E.cuffWidth);
  if (M.slg - E.cuffWidth < capH + 18) warnings.push("قد آستین برای این تاج کوتاه بود؛ الگو بلندتر از قد آستین منهای مچ شد.");
  const Wb = pt(ax - sleeveWrist / 2, sleeveLen);
  const Wf = pt(ax + sleeveWrist / 2, sleeveLen);
  const sleeveBack = [line(pt(0, capH), Wb)];
  const sleeveFront = [line(pt(W, capH), Wf)];
  const sleeveHem = [line(Wf, Wb)];

  const neckHalf = pathLen(backNeck) + pathLen(frontNeck);
  const standH = S.standCb;
  const standFrontH = S.standCf;
  const span = fitSpan(neckHalf, (L) => cubic(
    pt(0, standH),
    pt(L * 0.22, standH - 0.35),
    pt(L * 0.62, (standH + standFrontH) / 2 - 0.7),
    pt(L, standFrontH),
  ));
  const collarNeck = [cubic(
    pt(0, standH),
    pt(span * 0.22, standH - 0.35),
    pt(span * 0.62, (standH + standFrontH) / 2 - 0.7),
    pt(span, standFrontH),
  )];
  const overlap = S.placketOverlap;
  const frontTop = pt(span + overlap, 0.35);
  const standFrontPt = pt(span, standFrontH);
  const collarOuter = [cubic(pt(0, 0), pt(span * 0.4, -0.15), pt(span * 0.75, 0.05), pt(span, 0.15)), line(pt(span, 0.15), frontTop)];
  const standOuterLen = pathLen(collarOuter.slice(0, 1));
  const leafSpan = fitSpan(standOuterLen, (L) => cubic(
    pt(0, E.collarWidth),
    pt(L * 0.3, E.collarWidth - 0.2),
    pt(L * 0.72, E.collarWidth * 0.55),
    pt(L, 0.2),
  ));
  const leafInner = [cubic(
    pt(0, E.collarWidth),
    pt(leafSpan * 0.3, E.collarWidth - 0.2),
    pt(leafSpan * 0.72, E.collarWidth * 0.55),
    pt(leafSpan, 0.2),
  )];

  const cfTop = Math.max(ndF, NfS.y);
  const cfLen = cfHemY - cfTop;
  const grown = S.placket === "grown";
  const holeCut = 1.5 + 3 * E.placketWidth;
  const btnCut = overlap + 2 * E.placketWidth;

  const backHem = [line(pt(xAtY(backSide, sideEndY) ?? hipBCut, sideEndY), pt(cbHip > 0 && sideEndY > hipY ? 0 : 0, cutY === hemY ? hemY : sideEndY))];
  const backHemY = cutY === hemY ? hemY : sideEndY;
  const backHemSegs = [line(backSide[backSide.length - 1].b, pt(0, backHemY))];
  const frontHemSegs = [line(frontSide[frontSide.length - 1].b, pt(grown ? -holeCut : 0, cutY === hemY ? cfHemY : sideEndY))];

  const yokeEdges: Edge[] = [
    { kind: "neck", segs: backNeck },
    { kind: "shoulder", segs: backShoulder },
    { kind: "armhole", segs: yokeArm },
    { kind: "seam", segs: [line(yokeJoin, pt(0, yokeY))] },
    { kind: "fold", segs: [line(pt(0, yokeY), backNeck[0].a)] },
  ];
  const backEdges: Edge[] = [
    { kind: "seam", segs: [line(pt(0, yokeY), yokeJoin)] },
    { kind: "armhole", segs: bodyArm },
    { kind: "side", segs: backSide },
    { kind: "hem", segs: backHemSegs },
    { kind: "fold", segs: [line(pt(0, backHemY), pt(0, yokeY))] },
  ];

  const frontBody = (cutX: number, grownOn: boolean): Edge[] => {
    const hemTo = grownOn ? pt(cutX, cutY === hemY ? cfHemY : sideEndY) : pt(0, cutY === hemY ? cfHemY : sideEndY);
    const top = grownOn ? pt(cutX, cfTop) : pt(0, cfTop);
    const neckFrom = grownOn ? pt(0, ndF) : pt(0, ndF);
    return [
      { kind: "neck", segs: [line(neckFrom, frontNeck[0].a.x === 0 ? frontNeck[0].a : neckFrom), ...frontNeck] },
      { kind: "shoulder", segs: frontShoulder },
      { kind: "armhole", segs: frontArm },
      { kind: "side", segs: frontSide },
      { kind: "hem", segs: [line(frontSide[frontSide.length - 1].b, hemTo)] },
      { kind: grownOn ? "fold" : "seam", segs: [line(hemTo, top)] },
      ...(grownOn ? [{ kind: "fold" as const, segs: [line(top, neckFrom)] }] : []),
    ];
  };
  // neck curve already starts at CF; don't duplicate a zero line
  const frontEdges = (cutX: number, grownOn: boolean): Edge[] => {
    const hemTo = grownOn ? pt(-cutX, cutY === hemY ? cfHemY : sideEndY) : pt(0, cutY === hemY ? cfHemY : sideEndY);
    const top = grownOn ? pt(-cutX, frontNeck[0].a.y) : frontNeck[0].a;
    const edges: Edge[] = [
      { kind: "neck", segs: frontNeck },
      { kind: "shoulder", segs: frontShoulder },
      { kind: "armhole", segs: frontArm },
      { kind: "side", segs: frontSide },
      { kind: "hem", segs: [line(frontSide[frontSide.length - 1].b, hemTo)] },
      { kind: grownOn ? "fold" : "seam", segs: [line(hemTo, top)] },
    ];
    if (grownOn && dist(top, frontNeck[0].a) > 0.05) edges.push({ kind: "fold", segs: [line(top, frontNeck[0].a)] });
    return edges;
  };
  void frontBody;
  void backHem;

  const holeEdges = frontEdges(holeCut, grown);
  const btnEdges = frontEdges(btnCut, grown);

  const sleeveEdges: Edge[] = [
    { kind: "armhole", segs: [...capB, ...capF] },
    { kind: "side", segs: sleeveFront },
    { kind: "hem", segs: sleeveHem },
    { kind: "side", segs: [...sleeveBack].reverse().map((s) => s.k === "L" ? line(s.b, s.a) : s) },
  ];

  const cuffLen = cuffAttach + S.cuffOverlap;
  const cuffH = E.cuffWidth * 2;
  const placketH = Math.max(8, cfLen);
  const towerW = 3;
  const ventW = 2;

  const revNeck = (s: Seg): Seg => s.k === "L" ? line(s.b, s.a) : cubic(s.b, s.c2, s.c1, s.a);
  const standEdges: Edge[] = [
    { kind: "seam", segs: collarOuter },
    { kind: "side", segs: [line(frontTop, add(standFrontPt, pt(overlap, 0)))] },
    { kind: "neck", segs: [line(add(standFrontPt, pt(overlap, 0)), standFrontPt), ...[...collarNeck].reverse().map(revNeck)] },
    { kind: "fold", segs: [line(collarNeck[0].a, pt(0, 0))] },
  ];
  const leafEnd = leafInner[0].b;
  const leafTip = pt(leafEnd.x + 1.6, Math.min(0.15, leafEnd.y - 0.4));
  const leafEdges: Edge[] = [
    { kind: "fold", segs: [line(pt(0, 0), pt(0, E.collarWidth))] },
    { kind: "neck", segs: leafInner },
    { kind: "side", segs: [line(leafEnd, leafTip)] },
    { kind: "seam", segs: [cubic(leafTip, pt(leafEnd.x * 0.62, -0.35), pt(leafEnd.x * 0.28, -0.2), pt(0, 0))] },
  ];

  const pocketEdges = rect(S.pocketW, S.pocketH, ["seam", "seam", "seam", "seam"]);
  const holePlacket = rect(E.placketWidth, placketH, ["seam", "seam", "seam", "seam"]);
  const btnPlacket = rect(E.placketWidth, placketH, ["seam", "seam", "seam", "seam"]);
  const tower = rect(towerW, S.slit, ["seam", "seam", "seam", "seam"]);
  const vent = rect(ventW, S.slit, ["seam", "seam", "seam", "seam"]);
  const cuffEdges: Edge[] = [
    { kind: "seam", segs: [line(pt(0, 0), pt(cuffAttach, 0))] },
    { kind: "side", segs: [line(pt(cuffAttach, 0), pt(cuffLen, 0)), line(pt(cuffLen, 0), pt(cuffLen, cuffH))] },
    { kind: "fold", segs: [line(pt(cuffLen, cuffH), pt(0, cuffH))] },
    { kind: "side", segs: [line(pt(0, cuffH), pt(0, 0))] },
  ];

  const nB = notchAt(backArm, pathLen(backArm) * 0.42, 1);
  const nF = notchAt(frontArm, pathLen(frontArm) * 0.38, 1);
  const nCapB = notchAt(capB, pathLen(capB) * (1 - 0.42 * backArmLen / Math.max(backArmLen, 1)), -1);
  const nCapF = notchAt([...capF].reverse().map((s) => (s.k === "L" ? line(s.b, s.a) : cubic(s.b, s.c2, s.c1, s.a))), pathLen(capF) * 0.38, 1);

  const buttonsY: number[] = [];
  for (let y = ndF + S.buttonFirst; y < cfHemY - 8; y += E.buttonGap) buttonsY.push(y);
  const leftMarks: Mark[] = buttonsY.map((y) => ({ p: pt(grown ? -overlap : E.placketWidth / 2, grown ? y : y - cfTop), kind: "hole" }));
  const rightMarks: Mark[] = buttonsY.map((y) => ({ p: pt(grown ? -overlap : E.placketWidth / 2, grown ? y : y - cfTop), kind: "button" }));

  const dartGuides: Seg[] = dart > 0
    ? [
        line(pt(bw * 0.55 - dart / 2, waistY), pt(bw * 0.55, waistY - 12)),
        line(pt(bw * 0.55 + dart / 2, waistY), pt(bw * 0.55, waistY - 12)),
        line(pt(bw * 0.55 - dart / 2, waistY), pt(bw * 0.55, waistY + 11)),
        line(pt(bw * 0.55 + dart / 2, waistY), pt(bw * 0.55, waistY + 11)),
      ]
    : [];

  const piece = (
    id: PieceId, title: string, subtitle: string, cut: string, cutCount: number, onFold: boolean,
    grainNote: string, interfacing: boolean, edges: Edge[], guides: Seg[], grain: [P, P],
    notches: Notch[], marks: Mark[], flip = false,
  ): PatternPiece => ({ id, title, subtitle, cut, cutCount, onFold, grainNote, interfacing, edges, guides, grain, notches, marks, flip });

  const pieces: PatternPiece[] = [
    piece("yoke", "یوک پشت", "دولا، درز شانه ۲ سانت جلو آمده", "برش ۲، روی دولا", 2, true, "راه‌پارچه موازی وسط پشت", false, yokeEdges, [], [pt(1.2, ndB + 1), pt(1.2, yokeY - 1)], [], [], false),
    piece("back", "پشت", dart ? "ساسون کمر در برش جذب" : "بدون ساسون", "برش ۱، روی دولا", 1, true, "راه‌پارچه موازی وسط پشت", false, backEdges, [
      line(pt(0, ahY), pt(sideB, ahY)),
      line(pt(bw, ahY), pt(bw, ahY - ahDepth / 4)),
      line(pt(0, waistY), pt(waistBCut, waistY)),
      line(pt(0, hipY), pt(hipBCut, hipY)),
      ...dartGuides,
    ], [pt(sideB * 0.42, yokeY + 4), pt(sideB * 0.42, backHemY - 5)], [nB], [], false),
    piece("frontRight", "جلوی راست", "راستِ پوشنده — دکمه", grown ? "یکسره با سجاف" : "برش ۱، سجاف جدا", 1, false, "راه‌پارچه موازی وسط جلو", false, btnEdges, [
      line(pt(0, ahY), pt(sideF, ahY)),
      line(pt(cw, ahY), pt(cw, r.y)),
      line(pt(0, waistY), pt(waistF, waistY)),
    ], [pt(sideF * 0.45, ahY + 6), pt(sideF * 0.45, (cutY === hemY ? cfHemY : sideEndY) - 5)], [nF], grown ? rightMarks : [], true),
    piece("frontLeft", "جلوی چپ", "چپِ پوشنده — جادکمه", grown ? "یکسره با سجاف" : "برش ۱، سجاف جدا", 1, false, "راه‌پارچه موازی وسط جلو", false, holeEdges, [
      line(pt(4 + E.placketWidth, ahY * 0.78), pt(4 + E.placketWidth + S.pocketW, ahY * 0.78)),
      line(pt(4 + E.placketWidth, ahY * 0.78), pt(4 + E.placketWidth, ahY * 0.78 + S.pocketH)),
    ], [pt(sideF * 0.45, ahY + 6), pt(sideF * 0.45, (cutY === hemY ? cfHemY : sideEndY) - 5)], [nF], grown ? leftMarks : [], false),
    piece("placketButton", "سجاف دکمه", "روی جلوی راستِ پوشنده", grown ? "در حالت یکسره بریده نمی‌شود" : "برش ۱، لایی", grown ? 0 : 1, false, "راه‌پارچه طول سجاف", true, btnPlacket, [], [pt(E.placketWidth / 2, 2), pt(E.placketWidth / 2, placketH - 2)], [], grown ? [] : rightMarks.map((m) => ({ ...m, p: pt(E.placketWidth / 2, m.p.y) })), false),
    piece("placketHole", "سجاف جادکمه", "روی جلوی چپِ پوشنده", grown ? "در حالت یکسره بریده نمی‌شود" : "برش ۱، لایی", grown ? 0 : 1, false, "راه‌پارچه طول سجاف", true, holePlacket, [], [pt(E.placketWidth / 2, 2), pt(E.placketWidth / 2, placketH - 2)], [], grown ? [] : leftMarks.map((m) => ({ ...m, p: pt(E.placketWidth / 2, m.p.y) })), false),
    piece("sleeve", "آستین", "جلو باریک‌تر از پشت؛ محور از نوک تاج", "برش ۲، آینه", 2, false, "راه‌پارچه از نوک تاج، نه وسط هندسی", false, sleeveEdges, [
      line(pt(ax, 0), pt(ax, sleeveLen)),
      line(Wb, Wf),
      line(pt(ax - E.pleat, sleeveLen), pt(ax - E.pleat, sleeveLen - 7)),
      line(pt(ax + E.pleat, sleeveLen), pt(ax + E.pleat, sleeveLen - 7)),
      line(pt(Wf.x - 3, sleeveLen), pt(Wf.x - 3, sleeveLen - S.slit)),
    ], [pt(ax, capH + 2), pt(ax, sleeveLen - 4)], [nCapB, { p: capB[0].b, n: pt(0, -1) }, nCapF], [], false),
    piece("sleevePlacket", "پلاکت آستین", "برجی؛ اندازهٔ چاک. جملهٔ ناتمام ۲٫۵ سانت قفل نشده", "برش ۲", 2, false, "راه‌پارچه طول", false, tower, [], [pt(towerW / 2, 1), pt(towerW / 2, S.slit - 1)], [], [], false),
    piece("sleeveVent", "چاک آستین", "زیرلایهٔ چاک", "برش ۲", 2, false, "راه‌پارچه طول", false, vent, [], [pt(ventW / 2, 1), pt(ventW / 2, S.slit - 1)], [], [], false),
    piece("cuff", "مچ", "تا از طول؛ لایی روی لایهٔ رو", "برش ۲، لایی ۲", 2, false, "راه‌پارچه طول مچ", true, cuffEdges, [line(pt(0, E.cuffWidth), pt(cuffLen, E.cuffWidth))], [pt(2, cuffH / 2), pt(cuffLen - 2, cuffH / 2)], [], [{ p: pt(cuffLen - S.cuffOverlap / 2, E.cuffWidth), kind: "button" }], false),
    piece("collarStand", "پایهٔ یقه", "دکمه وسط پایه؛ تنظیم طول فقط در CB", "برش ۲، روی دولا، لایی", 2, true, "راه‌پارچه عمود بر CB", true, standEdges, [], [pt(1, standH / 2), pt(span * 0.45, standH / 2)], [], [{ p: pt(span + overlap / 2, standFrontH / 2), kind: "hole" }], false),
    piece("collar", "برگردان یقه", "پهنای سند ۴٫۵ در CB", "برش ۲، روی دولا، لایی", 2, true, "راه‌پارچه عمود بر CB", true, leafEdges, [], [pt(1, E.collarWidth / 2), pt(leafSpan * 0.4, E.collarWidth / 2)], [], [], false),
    piece("pocket", "جیب", "وصله‌ای، روی جلوی چپِ پوشنده", "برش ۱", 1, false, "راه‌پارچه موازی CF", false, pocketEdges, [], [pt(S.pocketW / 2, 1.5), pt(S.pocketW / 2, S.pocketH - 1.5)], [], [], false),
  ];

  tags.push(
    { id: "bw", label: "عرض پشت خام", value: `${r2(raw.bw)}`, origin: "سند", detail: raw.branch === "le112" ? "Cg≤۱۱۲: ۲/۱۰ Cg − ۱" : "Cg>۱۱۲: ۱/۱۰ Cg + ۱۰٫۵" },
    { id: "sw", label: "عرض حلقه خام", value: `${r2(raw.sw)}`, origin: "سند", detail: "۱/۱۰ Cg + ۲" },
    { id: "cw", label: "عرض سینه خام", value: `${r2(raw.cw)}`, origin: "سند", detail: raw.branch === "le112" ? "Cg≤۱۱۲: ۲/۱۰ Cg − ۱" : "½Cg − Bw − Sw" },
    { id: "half", label: "آزادی نصف سینه", value: `${r2(E.halfChest)}`, origin: "سند", detail: "روی Bw+Sw+Cw پس از توزیع متناسب" },
    { id: "sd", label: "عمق حلقهٔ محاسباتی", value: `${r2(sdFormula)}`, origin: "سند", detail: "Cg÷۱۰ + ۱۲. ستون جدول A استفاده نشده." },
    { id: "ah", label: "عمق نهایی حلقه", value: `${r2(ahDepth)}`, origin: S.movement || fig === "belly" ? "فرض" : "سند", detail: "Sd + اصلاح ۰ تا −۱؛ حرکت و شکم افزودهٔ فرضی دارند." },
    { id: "bwl", label: "قد بالاتنه پشت", value: `${r2(bwl)}`, origin: "سند", detail: "ورودی؛ پیش‌فرض Bh÷۴" },
    { id: "nw", label: "عرض گردن", value: `${r2(nw)}`, origin: "سند", detail: "۱/۶ دور گردن، نه دور خط یقه" },
    { id: "cap", label: "فرمول تاج", value: `${r2(capHFormula)}`, origin: S.fit === "slim" && !S.movement ? "سند" : "فرض", detail: S.fit === "slim" ? "Ac/3 − ۶ فقط برای تخت جذب" : "معمولی −۶٫۵ و آزاد −۸؛ خارج از بازهٔ کتابی −۳ تا −۶" },
    { id: "hip", label: "آزادی کل باسن", value: `${r2(E.hipEase)}`, origin: "فرض", detail: "حداقل ۸ سانت روی نصف دور اعمال نشد." },
    { id: "shift", label: "جابه‌جایی شانه", value: `${r2(E.shoulderShift)}`, origin: "سند", detail: "۲ سانت به جلو" },
    { id: "placket", label: "سجاف", value: `${r2(E.placketWidth)} / ${r2(overlap)}`, origin: "سند", detail: "پهنای ۳ و هم‌پوشانی ۱٫۵. جادکمه چپِ پوشنده." },
    { id: "cuff", label: "مچ", value: `${r2(E.cuffWidth)}`, origin: "منبع", detail: "مقالهٔ ۲۰۱۵ مولر" },
    { id: "slit", label: "چاک آستین", value: `${r2(S.slit)}`, origin: "منبع", detail: "همان مقاله، ۱۲ سانت. جای ۲٫۵ سانت قفل نشده." },
    { id: "sh", label: "سرشانه و شیب", value: `${r2(sh)} / ${r2(dropB)}`, origin: "فرض", detail: "طول Cg/10+۴. شیب ۲٫۳ و ۴٫۲ از تصویر سایز ۵۰، مقیاس Cg/100، منبع ناقص." },
    { id: "chart", label: "جدول سایز", value: S.chart, origin: "سند", detail: chartNote },
  );

  const geom: Geom = {
    chestY: ahY, waistY, hipY, hemY, hemSideY, ndB, bw, sw, cw, sideB, sideF,
    waistB: waistBCut, waistF, hipB: hipBCut, hipF, dart, cbHip,
    backSide, frontSide, cb, backArm, frontArm, backNeck, frontNeck, backShoulder, frontShoulder,
    yokeArm, bodyArm, yokeBottom, capB, capF, sleeveWrist, cuffAttach, cuffLen, collarNeck, collarOuter,
    leafInner, cfLen, slit: S.slit, ac, capH, capHFormula, halfChest: E.halfChest,
    finChest, finWaist, finHip, neckHalf, standOuterLen, abwIgnored, abw: abwIgnored ? raw.cw : abwRaw,
  };

  return {
    M, E, S, figure: fig, chartNote, tags, warnings, pieces, geom, cutY,
    fit: { status: "off", ed: ahDepth, target: ac, got: ac, bracket: [0, 0], iterations: 0 },
  };
}

export const figureLabel = (f: Figure): string => FIGURE_FA[f];

export function edgeLen(edges: Edge[], kind?: EdgeKind): number {
  return edges.filter((e) => !kind || e.kind === kind).reduce((n, e) => n + pathLen(e.segs), 0);
}

export function pieceById(d: Draft, id: PieceId): PatternPiece {
  const p = d.pieces.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
}
