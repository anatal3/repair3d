/**
 * موتور الگوکشی پیراهن مردانه به روش مولر و زون (M. Müller & Sohn — HAKA Hemd).
 * مختصات محلی هر قطعه بر حسب سانتی‌متر (Net Pattern — بدون جای دوخت):
 *   x = ۰ خط مبنای وسط (CB / CF / محور آستین)، y رو به پایین.
 * تمام حلقه‌های بستهٔ لبه‌ها در جهت عقربه‌های ساعت (Clockwise در مختصات y رو به پایین) چیده می‌شوند
 * تا seam.ts همواره آفست بیرون‌رو دقیق بسازد.
 */
import {
  type P, type Seg, add, arcLen, at, atLength, cubic, curvature, dist, lerp, line, pathLen, pt,
  reverse, sub, tAtY, unit, xAtY,
} from "./bezier";
import { COLLAR_SPECS, type Eases, type FigureMode, type Measures, type Settings, type SourceTag } from "./fields";

export type PieceId =
  | "back"
  | "yoke"
  | "frontRight"
  | "frontLeft"
  | "placketRight"
  | "placketLeft"
  | "sleeve"
  | "sleevePlacket"
  | "cuff"
  | "collarStand"
  | "collarLeaf"
  | "pocket";

export interface PieceDef {
  id: PieceId;
  label: string;
  short: string;
  group: "تنه و آستین" | "یقه، مچ و سجاف";
  color: string;
  cutNote: (d: Draft) => string;
  interfacing: (d: Draft) => string;
  enabled: (d: Draft) => boolean;
}

export const PIECE_DEFS: PieceDef[] = [
  {
    id: "back",
    label: "پشت",
    short: "پشت",
    group: "تنه و آستین",
    color: "#1D5AA6",
    cutNote: (d) => (d.S.cbSeam ? "۲ عدد، قرینه (درز وسط پشت)" : "۱ عدد روی دولای بسته"),
    interfacing: () => "ندارد",
    enabled: () => true,
  },
  {
    id: "yoke",
    label: "یوک پشت",
    short: "یوک",
    group: "تنه و آستین",
    color: "#2E6FBE",
    cutNote: () => "۲ عدد روی دولای بسته (رویه و آستر خودی)",
    interfacing: () => "ندارد (در پارچهٔ نازک می‌توان لایی نازک گذاشت)",
    enabled: (d) => d.S.hasBackYoke,
  },
  {
    id: "frontRight",
    label: "جلوی راست (سمت دکمه)",
    short: "جلوی راست",
    group: "تنه و آستین",
    color: "#BC2F4A",
    cutNote: () => "۱ عدد (سمت راست پوشنده — محل دوخت دکمه)",
    interfacing: () => "نوار لایی ۳ سانت روی سجاف راست",
    enabled: () => true,
  },
  {
    id: "frontLeft",
    label: "جلوی چپ (سمت جادکمه)",
    short: "جلوی چپ",
    group: "تنه و آستین",
    color: "#9E1F3A",
    cutNote: () => "۱ عدد (سمت چپ پوشنده — محل جادکمه)",
    interfacing: () => "نوار لایی ۳ سانت روی سجاف چپ",
    enabled: () => true,
  },
  {
    id: "sleeve",
    label: "آستین",
    short: "آستین",
    group: "تنه و آستین",
    color: "#0C7458",
    cutNote: () => "۲ عدد، قرینه (چپ و راست)",
    interfacing: () => "ندارد",
    enabled: () => true,
  },
  {
    id: "placketRight",
    label: "سجاف راست (دکمه‌دوزی)",
    short: "سجاف راست",
    group: "یقه، مچ و سجاف",
    color: "#B45309",
    cutNote: () => "الگوی تا/برش سجاف راست (۱٫۵ هم‌پوشانی + ۲×عرض سجاف)",
    interfacing: (d) => `لایی به عرض ${d.b.placketW} سانت در طول سجاف`,
    enabled: () => true,
  },
  {
    id: "placketLeft",
    label: "سجاف چپ (جادکمه)",
    short: "سجاف چپ",
    group: "یقه، مچ و سجاف",
    color: "#92400E",
    cutNote: () => "الگوی تا/برش سجاف چپ (۱٫۵ هم‌پوشانی + ۳×عرض سجاف)",
    interfacing: (d) => `لایی به عرض ${d.b.placketW} سانت (۱ عدد)`,
    enabled: () => true,
  },
  {
    id: "collarStand",
    label: "پایهٔ یقه",
    short: "پایه یقه",
    group: "یقه، مچ و سجاف",
    color: "#6D28D9",
    cutNote: () => "۲ عدد روی دولا (رویه و آستر)",
    interfacing: () => "۱ تا ۲ عدد لایی یقه روی دولا",
    enabled: () => true,
  },
  {
    id: "collarLeaf",
    label: "برگردان یقه",
    short: "برگردان یقه",
    group: "یقه، مچ و سجاف",
    color: "#5B21B6",
    cutNote: () => "۲ عدد روی دولا (رویه و زیره)",
    interfacing: () => "۱ عدد لایی یقه روی دولا",
    enabled: () => true,
  },
  {
    id: "cuff",
    label: "مچ",
    short: "مچ",
    group: "یقه، مچ و سجاف",
    color: "#0F766E",
    cutNote: () => "۴ عدد (۲ جفت رویه و آستر)",
    interfacing: () => "۲ عدد لایی مچ",
    enabled: () => true,
  },
  {
    id: "sleevePlacket",
    label: "پلاکت و چاک آستین",
    short: "پلاکت آستین",
    group: "یقه، مچ و سجاف",
    color: "#0369A1",
    cutNote: () => "۲ عدد روکش برجی + ۲ عدد سجاف زیرین چاک",
    interfacing: () => "لایی ۲٫۵ سانت داخل روکش برجی (۲ عدد)",
    enabled: () => true,
  },
  {
    id: "pocket",
    label: "جیب سینه",
    short: "جیب",
    group: "یقه، مچ و سجاف",
    color: "#4338CA",
    cutNote: () => "۱ عدد (سمت چپ پوشنده)",
    interfacing: () => "نوار لایی ۲٫۵ سانت در لبهٔ بالای دهانهٔ جیب",
    enabled: (d) => d.S.hasPocket,
  },
];

export type EdgeKind = "neck" | "shoulder" | "armhole" | "side" | "cb" | "hem" | "fold" | "trim";
export interface Edge {
  kind: EdgeKind;
  segs: Seg[];
}

export interface WaistDart {
  x: number;
  w: number;
  top: number;
  bot: number;
}

export interface Notch {
  p: P;
  /** بردار یکهٔ عمود رو به بیرون */
  n: P;
}

export interface AuxData {
  figureType: Exclude<FigureMode, "auto">;
  bwlRaw: number;
  sdRaw: number;
  bwRaw: number;
  swRaw: number;
  cwRaw: number;
  abwRaw: number;
  nw: number;
  lg: number;
  hd: number;
  bwl: number;
  sd: number;
  ad: number;
  bw: number;
  sw: number;
  cw: number;
  halfChestRawSum: number;
  halfChestFinished: number;
  targetWaist: number;
  targetHip: number;
  bellyDelta: number;
  bellyCF: number;
  bellySideExt: number;
  bellyHemDrop: number;
  sideIntakeWaist: number;
  backDartW: number;
  placketOverlap: number;
  placketW: number;
  yokeY: number;
  shLen: number;
  shSlopeB: number;
  shSlopeF: number;
  backNeckLen: number;
  frontNeckLen: number;
  bodyHalfNeck: number;
  backArmLen: number;
  yokeArmLen: number;
  lowerBackArmLen: number;
  frontArmLen: number;
  Ac: number;
  backWidthChest: number;
  frontWidthChest: number;
  /** نقاط و مسیرهای اصلی تنه */
  yChest: number;
  yWaist: number;
  yHip: number;
  yHem: number;
  yHemSide: number;
  yTopF: number;
  fnd: number;
  cfX: number;
  cbPleatHalf: number;
  /** مشخصات دکمه و جیب جلو */
  buttonsY: number[];
  pocketBox: { x: number; y: number; w: number; hSide: number; hTip: number };
  /** مسیرهای تنه برای محاسبه پهنا و ردیابی */
  sideBack: Seg[];
  sideFront: Seg[];
  backDart: WaistDart;
  /** نقاط کلیدی */
  N_raw: P;
  Sb_raw: P;
  N_sh: P;
  Sb_sh: P;
  Y_arm: P;
  U_back: P;
  H_raw: P;
  H_sh: P;
  S_sh: P;
  U_front: P;
  backNeckSeg: Seg;
  frontNeckSeg: Seg;
  yokeArmSegs: Seg[];
  backArmSegs: Seg[];
  frontArmSegs: Seg[];
  backShoulderSeg: Seg;
  frontShoulderSeg: Seg;
  backSideSegs: Seg[];
  frontSideSegs: Seg[];
  backHemSegs: Seg[];
  frontHemSegs: Seg[];
}

export interface SleeveData {
  Ch: number;
  SlwB: number;
  SlwF: number;
  W: number;
  ax: number;
  bx: number;
  sLen: number;
  SlHw: number;
  cuffLen: number;
  capB: Seg[];
  capF: Seg[];
  capLenB: number;
  capLenF: number;
  top: P;
  Ub: P;
  Uf: P;
  Wb: P;
  Wf: P;
  elbowY: number;
  slitX: number;
  slitTopY: number;
  pleatsX: [number, number];
  pleatIntake: number;
}

export interface CollarData {
  halfNeck: number;
  standH: number;
  roll: number;
  leafH: number;
  pointLen: number;
  spreadOut: number;
  cfOverlap: number;
  standLowerSew: Seg[];
  standUpperJoin: Seg[];
  standFrontTab: Seg[];
  standLowerLen: number;
  standUpperLen: number;
  leafLowerSew: Seg[];
  leafTopEdge: Seg[];
  leafPointEdge: Seg[];
  leafLowerLen: number;
  shoulderNotchPos: P;
  shoulderNotchN: P;
  buttonPos: P;
  pointTip: P;
}

export interface CuffData {
  len: number;
  width: number;
  mitre: number;
  overlap: number;
  buttonPos: P;
  holePos: P;
}

export interface SleevePlacketData {
  towerW: number;
  towerLen: number;
  towerPeak: number;
  underW: number;
  underLen: number;
  gapX: number;
}

export interface PocketData {
  w: number;
  hSide: number;
  hTip: number;
  topHem: number;
}

export interface PieceGeometry {
  id: PieceId;
  loops: Edge[][];
  notches: Notch[];
  enabled: boolean;
}

export interface Draft {
  M: Measures;
  E: Eases;
  S: Settings;
  b: AuxData;
  s: SleeveData;
  collar: CollarData;
  cuff: CuffData;
  sleevePlacket: SleevePlacketData;
  pocket: PocketData;
  pieces: Record<PieceId, PieceGeometry>;
  provenanceNotes: { key: string; tag: SourceTag; note: string }[];
}

export const NOTCH_FRONT = [8.0];
export const NOTCH_BACK = [8.0, 9.2];

function makeNeckCurve(start: P, end: P, endShoulderDir: P, horizWeight = 0.55): Seg {
  const nIn = pt(endShoulderDir.y, -endShoulderDir.x); // عمود به سمت یقه (رو به بالا و چپ)
  const span = dist(start, end);
  const c1 = pt(start.x + (end.x - start.x) * horizWeight, start.y);
  const c2 = add(end, nIn, -Math.min(span * 0.45, Math.max(0.8, Math.abs(start.y - end.y) * 0.65)));
  return cubic(start, c1, c2, end);
}

/** تقسیم‌بندی یکنواخت منحنی در امتداد محور y روی چند قطعه */
function splitArmAtY(segs: Seg[], y: number): { upper: Seg[]; lower: Seg[]; ptY: P } {
  const upper: Seg[] = [];
  const lower: Seg[] = [];
  let hit: P | null = null;
  for (const s of segs) {
    if (hit) {
      lower.push(s);
      continue;
    }
    if (s.b.y <= y + 1e-7) {
      upper.push(s);
      if (Math.abs(s.b.y - y) <= 1e-7) hit = s.b;
      continue;
    }
    const t = tAtY(s, y);
    if (t !== null && t > 1e-6 && t < 1 - 1e-6) {
      const m = at(s, t);
      const [u, l] = [
        s.k === "L" ? line(s.a, m) : (() => {
          const p01 = lerp(s.a, s.c1, t);
          const p12 = lerp(s.c1, s.c2, t);
          const p23 = lerp(s.c2, s.b, t);
          const p012 = lerp(p01, p12, t);
          const p123 = lerp(p12, p23, t);
          const q = lerp(p012, p123, t);
          return cubic(s.a, p01, p012, q);
        })(),
        s.k === "L" ? line(m, s.b) : (() => {
          const p01 = lerp(s.a, s.c1, t);
          const p12 = lerp(s.c1, s.c2, t);
          const p23 = lerp(s.c2, s.b, t);
          const p012 = lerp(p01, p12, t);
          const p123 = lerp(p12, p23, t);
          const q = lerp(p012, p123, t);
          return cubic(q, p123, p23, s.b);
        })(),
      ];
      upper.push(u);
      lower.push(l);
      hit = m;
    } else {
      lower.push(s);
    }
  }
  return { upper, lower, ptY: hit ?? segs[segs.length - 1].b };
}

function buildCapBack(ax: number, h: number, guideOut: number): Seg[] {
  const f = (x: number, y: number) => pt(x * ax, h * (1 - y));
  const m = 1.56 + (guideOut - 0.7) * 0.25;
  const g = (dx: number) => f(0.39 + dx, 0.45 + dx * m);
  return [
    cubic(f(0, 0), f(0.18, 0), g(-0.11), g(0)),
    cubic(g(0), g(0.17), f(0.67, 1), f(1, 1)),
  ];
}

function buildCapFront(bx: number, h: number): Seg[] {
  const f = (x: number, y: number) => pt(bx * (1 - x), h * (1 - y));
  const m = 1.78;
  const g = (dx: number) => f(0.43 + dx, 0.44 + dx * m);
  return [
    cubic(f(1, 1), f(0.65, 1), g(0.16), g(0)),
    cubic(g(0), g(-0.12), f(0.24, 0), f(0, 0)),
  ];
}

export function buildDraft(M: Measures, E: Eases, S: Settings): Draft {
  const diffCgWg = M.cg - M.wg;
  const figureType: Exclude<FigureMode, "auto"> =
    S.figureMode !== "auto" ? S.figureMode : M.wg > M.cg ? "belly" : diffCgWg <= 6.5 ? "stocky" : "normal";
  const isBelly = figureType === "belly";

  // ۱) فرمول‌های کمکی رسمی مولر (Fundamentals Menswear ص ۸–۱۰)
  const bwlRaw = M.bh / 4;
  const sdRaw = M.cg / 10 + 12;
  const bwRaw = M.cg <= 112 ? 0.2 * M.cg - 1.0 : 0.1 * M.cg + 10.5;
  const swRaw = 0.1 * M.cg + 2.0;
  const cwRaw = M.cg <= 112 ? 0.2 * M.cg - 1.0 : 0.5 * M.cg - bwRaw - swRaw;
  const abwRaw = 0.25 * M.wg - 0.75;
  const nw = M.neck_girth / 6;
  const lgBase = M.lg ?? 0.5 * M.bh - 14.5;
  const lg = lgBase + (S.conductorMode ? 4.0 : 0);
  const hd = 0.1 * M.bh + 4.5;

  const bwl = (M.bwl_measured ?? bwlRaw) + E.eBwl;
  const sd = sdRaw + E.eSd + (S.conductorMode ? 1.5 : 0);
  const ad = sd - (isBelly ? 0 : E.adDeduct);
  const bw = bwRaw + E.eBw;
  const sw = swRaw + E.eSw;
  const cw = cwRaw + E.eCw;

  const halfChestRawSum = bwRaw + swRaw + cwRaw;
  const halfChestFinished = bw + sw + cw;
  const fullChestFinished = 2 * halfChestFinished;

  // ۲) تراز کمر، باسن و اصلاح شکم‌دار
  const targetWaist = M.wg + E.waistEase;
  const minHalfHip = Math.max(4.0, E.hipEaseHalf);
  const targetHip = Math.max(M.hg + 2 * minHalfHip, isBelly ? targetWaist : 0);

  let bellyDelta = 0;
  let bellyCF = 0;
  let bellySideExt = 0;
  let bellyHemDrop = 0;
  let sideIntakeWaist = 0;
  let backDartW = 0;

  // عرض پایهٔ پشت و جلو در تراز سینه (نصف الگو: ۱/۴ Cg + ۱/۴ آزادی کل = نصف عرض کل)
  const backWidthChest = 0.25 * M.cg + 0.5 * (halfChestFinished - 0.5 * M.cg);
  const frontWidthChest = halfChestFinished - backWidthChest;

  if (isBelly && targetWaist > fullChestFinished) {
    bellyDelta = targetWaist - fullChestFinished;
    bellyCF = 0.25 * bellyDelta;
    bellySideExt = 0.125 * bellyDelta;
    bellyHemDrop = E.bellyHemDrop;
  } else if (targetWaist < fullChestFinished) {
    const red = fullChestFinished - targetWaist;
    backDartW = E.backDartMax > 0 && red > 1.2 ? Math.min(E.backDartMax, (red * 0.48) / 2) : 0;
    sideIntakeWaist = Math.max(0, (red - 2 * backDartW) / 4);
  }

  const yChest = sd;
  const yWaist = bwl;
  const yHip = Math.max(bwl + 8, bwl + hd);
  const yHem = Math.max(yWaist + 10, lg);
  const yHemSide = yHem - Math.min(E.hemCurve, Math.max(0, yHem - yWaist - 4));

  // ۳) پشت و سرشانهٔ پشت + جابه‌جایی ۲ سانتی‌متری شانه
  const neckRiseB = 1.7;
  const N_raw = pt(nw, -neckRiseB);
  const shSlopeB = isBelly ? 2.3 : 2.0;
  const slopePtB = pt(bw, shSlopeB);
  const u_b = unit(sub(slopePtB, N_raw));
  const shExtB = S.conductorMode || isBelly ? 1.5 : 2.0;
  const Sb_raw = add(slopePtB, u_b, shExtB);
  const n_upB = pt(u_b.y, -u_b.x); // عمود به سمت بالا-راست
  const N_sh = add(N_raw, n_upB, 2.0);
  const Sb_sh = add(Sb_raw, n_upB, 2.0);
  const shLen = dist(N_sh, Sb_sh);
  const backNeckSeg = makeNeckCurve(pt(0, 0), N_sh, u_b, 0.58);
  const backNeckLen = arcLen(backNeckSeg);

  // حلقه پشت: از Sb_sh عمود بر سرشانه، عبور از نقطهٔ عرض پشت (1/2 Sd) و کنترل 1/4 Sd + 1.5، تا U_back
  const downB = pt(-u_b.y, u_b.x);
  const Pb = pt(Math.min(bw, Sb_sh.x - 0.5), yChest * 0.5);
  const U_back = pt(backWidthChest, yChest);
  const c2B_upper = pt(Pb.x, Math.max(Sb_sh.y + 0.5, Pb.y - yChest * 0.16));
  const c1B_upper = pt(
    Math.max(Pb.x, Sb_sh.x + downB.x * dist(Sb_sh, Pb) * 0.36),
    Sb_sh.y + downB.y * dist(Sb_sh, Pb) * 0.36,
  );
  const c1B_lower = pt(Pb.x + 0.35, Pb.y + (yChest - Pb.y) * 0.45);
  const c2B_lower = pt(U_back.x - (U_back.x - Pb.x) * 0.62, yChest);
  const fullBackArm: Seg[] = [
    cubic(Sb_sh, c1B_upper, c2B_upper, Pb),
    cubic(Pb, c1B_lower, c2B_lower, U_back),
  ];

  // یوک پشت
  const yokeY = S.hasBackYoke ? Math.min(Math.max(2.5, E.yokeDepth - 2.0), yChest - 4.0) : 0;
  const splitB = S.hasBackYoke ? splitArmAtY(fullBackArm, yokeY) : { upper: [], lower: fullBackArm, ptY: Sb_sh };
  const yokeArmSegs = splitB.upper;
  const backArmSegs = splitB.lower;
  const Y_arm = splitB.ptY;
  const yokeArmLen = pathLen(yokeArmSegs);
  const lowerBackArmLen = pathLen(backArmSegs);
  const backArmLen = yokeArmLen + lowerBackArmLen;

  // ۴) جلو و تطبیق هلال یقه با دور گردن + جابه‌جایی ۲ سانتی‌متری شانه
  const yTopF = sd - ad;
  const cfX = -bellyCF;
  const H_raw = pt(cfX + nw, yTopF);
  const shSlopeF = isBelly ? 4.2 : 4.0;
  const slopePtF = pt(cfX + bw, yTopF + shSlopeF);
  const u_f = unit(sub(slopePtF, H_raw));
  const n_downF = pt(-u_f.y, u_f.x); // عمود به سمت پایین-چپ
  const H_sh = add(H_raw, n_downF, 2.0);
  const S_sh = add(H_sh, u_f, shLen);

  // تنظیم گودی یقه جلو نزدیک Nw + 2.0 تا کل هلال یقه = M.neck_girth + E.collarEase
  const targetHalfNeck = (M.neck_girth + E.collarEase) / 2;
  const buildFrontNeck = (fndVal: number): Seg => {
    const cfPt = pt(cfX, yTopF + fndVal);
    return makeNeckCurve(cfPt, H_sh, u_f, 0.56);
  };
  const fndBase = nw + 2.0;
  let fndLo = Math.max(H_sh.y - yTopF + 1.5, fndBase - 3.5);
  let fndHi = fndBase + 4.5;
  for (let i = 0; i < 45; i++) {
    const mid = (fndLo + fndHi) / 2;
    if (backNeckLen + arcLen(buildFrontNeck(mid)) < targetHalfNeck) fndLo = mid;
    else fndHi = mid;
  }
  const fnd = (fndLo + fndHi) / 2;
  const frontNeckSeg = buildFrontNeck(fnd);
  const frontNeckLen = arcLen(frontNeckSeg);
  const bodyHalfNeck = backNeckLen + frontNeckLen;

  // حلقه جلو: از S_sh عمود بر سرشانه، عبور از 1/4 Sw بالای خط سینه روی خط کارور جلو (Cw)، تا U_front
  const U_front = pt(frontWidthChest, yChest);
  const Pf = pt(Math.min(cw, S_sh.x - 0.3), yChest - 0.25 * sw);
  const c1F_upper = pt(
    Math.max(Pf.x, S_sh.x + n_downF.x * dist(S_sh, Pf) * 0.35),
    S_sh.y + n_downF.y * dist(S_sh, Pf) * 0.35,
  );
  const c2F_upper = pt(Pf.x, Math.max(S_sh.y + 0.5, Pf.y - (Pf.y - S_sh.y) * 0.38));
  const c1F_lower = pt(Pf.x, Pf.y + (yChest - Pf.y) * 0.55);
  const c2F_lower = pt(U_front.x - (U_front.x - Pf.x) * 0.62, yChest);
  const frontArmSegs: Seg[] = [
    cubic(S_sh, c1F_upper, c2F_upper, Pf),
    cubic(Pf, c1F_lower, c2F_lower, U_front),
  ];
  const frontArmLen = pathLen(frontArmSegs);
  const Ac = backArmLen + frontArmLen;

  // ۵) درز پهلو و لبهٔ پایین (مشترک پشت و جلو برای هم‌طولی دقیق درز پهلو)
  // درز پهلو در تراز کمر و باسن
  const xWaistB = U_back.x - sideIntakeWaist + bellySideExt;
  const xWaistF = U_front.x - sideIntakeWaist + bellySideExt;
  // عرض باسن هر نیمه طوری تعیین می‌شود که کل دور باسن دقیقاً targetHip شود
  const hipHalfNet = targetHip / 2;
  const hipBackX = Math.max(xWaistB - 0.5, (hipHalfNet - bellyCF) / 2);
  const hipFrontX = hipHalfNet - bellyCF - hipBackX;

  const makeSide = (xTop: number, xW: number, xH: number, targetYEnd: number): Seg[] => {
    const up = yWaist - yChest;
    const pTop = pt(xTop, yChest);
    const pW = pt(xW, yWaist);
    const pH = pt(xH, yHip);
    const sUp = cubic(pTop, pt(xTop, yChest + up * 0.42), pt(xW, yWaist - up * 0.35), pW);
    const dn = yHip - yWaist;
    const sDn = cubic(pW, pt(xW, yWaist + dn * 0.35), pt(xH, yHip - dn * 0.35), pH);
    if (targetYEnd <= yHip + 1e-6) {
      return splitArmAtY([sUp, sDn], targetYEnd).upper;
    }
    const sTail = line(pH, pt(xH, targetYEnd));
    return [sUp, sDn, sTail];
  };

  const backSideSegs = makeSide(U_back.x, xWaistB, hipBackX, yHemSide);
  const backSideLen = pathLen(backSideSegs);
  // هم‌طول کردن دقیق درز پهلوی جلو با پشت بدون شکستن انحنا
  let fEndLo = yWaist + 2;
  let fEndHi = Math.max(yHem + 8, yHip + 10);
  for (let i = 0; i < 40; i++) {
    const m = (fEndLo + fEndHi) / 2;
    if (pathLen(makeSide(U_front.x, xWaistF, hipFrontX, m)) < backSideLen) fEndLo = m;
    else fEndHi = m;
  }
  const frontSideSegs = makeSide(U_front.x, xWaistF, hipFrontX, (fEndLo + fEndHi) / 2);

  const backDart: WaistDart = {
    x: bw / 2 + 1.0,
    w: backDartW,
    top: yChest + 2.5,
    bot: Math.min(yHip - 2.0, yHem - 4.0),
  };

  const cbPleatHalf = S.hasBackYoke ? E.backPleat / 2 : 0;
  const backHemEnd = backSideSegs[backSideSegs.length - 1].b;
  const frontHemEnd = frontSideSegs[frontSideSegs.length - 1].b;
  const yHemFrontCF = yHem + bellyHemDrop;

  const makeHem = (rightPt: P, leftX: number, leftY: number): Seg[] => {
    if (Math.abs(rightPt.y - leftY) < 1e-4) return [line(rightPt, pt(leftX, leftY))];
    const span = rightPt.x - leftX;
    return [
      cubic(
        rightPt,
        pt(rightPt.x - span * 0.16, rightPt.y + (leftY - rightPt.y) * 0.35),
        pt(leftX + span * 0.45, leftY),
        pt(leftX, leftY),
      ),
    ];
  };
  const backHemSegs = makeHem(backHemEnd, -cbPleatHalf, yHem);
  const frontHemSegs = makeHem(frontHemEnd, cfX, yHemFrontCF);

  // ۶) سجاف جلو، دکمه‌ها و جیب سینه
  const placketOverlap = S.placketType === "topstitched" ? 1.2 : 1.5;
  const placketW = S.placketType === "topstitched" ? 2.4 : S.placketType === "concealed" ? 3.8 : 3.0;
  const buttonsY: number[] = [];
  for (let by = yTopF + fnd + E.buttonTop; by < yHemFrontCF - 6.0; by += E.buttonStep) {
    buttonsY.push(by);
  }
  const pocketBox = { x: cfX + 6.0, y: yChest - 1.0, w: 11.5, hSide: 11.0, hTip: 12.5 };

  const backShoulderSeg = line(N_sh, Sb_sh);
  const frontShoulderSeg = line(H_sh, S_sh);

  // ۷) آستین (Fundamentals Menswear ص ۵۵)
  const Ch = Math.max(5.0, Ac / 3 - E.sleeveCapDeduct);
  const guideB = S.fit === "slim" && E.sleeveCapDeduct < 5.0 ? 1.2 : S.fit === "normal" ? 0.9 : 0.7;
  const tCapB = backArmLen + 0.6 * E.sleeveCapEase;
  const tCapF = frontArmLen + 0.4 * E.sleeveCapEase;

  let loB = 2.0;
  let hiB = tCapB + 2.0;
  for (let i = 0; i < 60; i++) {
    const m = (loB + hiB) / 2;
    if (pathLen(buildCapBack(m, Ch, guideB)) < tCapB) loB = m;
    else hiB = m;
  }
  const ax = (loB + hiB) / 2;

  let loF = 2.0;
  let hiF = tCapF + 2.0;
  for (let i = 0; i < 60; i++) {
    const m = (loF + hiF) / 2;
    if (pathLen(buildCapFront(m, Ch)) < tCapF) loF = m;
    else hiF = m;
  }
  const bx = (loF + hiF) / 2;
  const W = ax + bx;
  const capB = buildCapBack(ax, Ch, guideB);
  const capF = buildCapFront(bx, Ch).map((q) =>
    q.k === "L"
      ? line(add(q.a, pt(ax, 0)), add(q.b, pt(ax, 0)))
      : cubic(add(q.a, pt(ax, 0)), add(q.c1, pt(ax, 0)), add(q.c2, pt(ax, 0)), add(q.b, pt(ax, 0))),
  );
  const capLenB = pathLen(capB);
  const capLenF = pathLen(capF);

  const cuffLen = M.wrg + E.cuffEase + 2.0; // شامل ۱ سانت هم‌پوشانی + ۱ سانت زیرلایه
  const SlHw = cuffLen + E.sleevePleatTotal + 0.5;
  const sLen = Math.max(Ch + 15, M.slg - (2 / 3) * E.cuffWidth);
  const midSleeve = W / 2;
  const Ub = pt(0, Ch);
  const Uf = pt(W, Ch);
  const topSleeve = pt(ax, 0);
  const Wb = pt(midSleeve - SlHw / 2, sLen);
  const Wf = pt(midSleeve + SlHw / 2, sLen);
  const elbowY = Ch + (sLen - Ch) * 0.48;
  const slitX = (Wb.x + midSleeve) / 2;
  const slitTopY = sLen - E.slitLen;
  const pleatEach = E.sleevePleatTotal / 2;
  const pleatsX: [number, number] = [slitX + 2.5, slitX + 2.5 + pleatEach + 2.5];

  // ۸) یقه (پایه + برگردان — Fundamentals Menswear ص ۶۰–۶۱ و سند ۴.۴)
  const cSpec = COLLAR_SPECS[S.collarStyle];
  const standH = cSpec.standH;
  const roll = cSpec.roll;
  const leafH = cSpec.leafH;
  const pointLen = cSpec.pointLen;
  const spreadOut = cSpec.spreadOut;
  const cfOverlap = placketOverlap;
  const cfRise = cfOverlap >= 1.5 ? 1.4 : 1.2;
  const cbCurve = 0.7;

  const yBaseStand = standH + cfRise + 0.5;
  const makeStandLower = (cbX: number): Seg[] => [
    cubic(
      pt(cbX, yBaseStand - cbCurve),
      pt(cbX + (bodyHalfNeck - cbX) * 0.25, yBaseStand - cbCurve),
      pt(cbX + (bodyHalfNeck - cbX) * 0.65, yBaseStand - cbCurve - (cfRise - cbCurve) * 0.45),
      pt(bodyHalfNeck, yBaseStand - cfRise),
    ),
  ];
  let cbLo = -2.0;
  let cbHi = 2.0;
  for (let i = 0; i < 50; i++) {
    const m = (cbLo + cbHi) / 2;
    if (pathLen(makeStandLower(m)) > bodyHalfNeck) cbLo = m;
    else cbHi = m;
  }
  const standCbX = (cbLo + cbHi) / 2;
  const standLowerSew = makeStandLower(standCbX);
  const standLowerLen = pathLen(standLowerSew);

  // بالای پایه یقه: موازی لبهٔ پایین در CB و امتداد عمود در CF
  const standUpperCB = pt(standCbX, yBaseStand - cbCurve - standH);
  const standLowerCF = pt(bodyHalfNeck, yBaseStand - cfRise);
  // مماس در CF پایه یقه به سمت بالا-راست؛ خط جلو عمود بر منحنی یقه
  const tCF = unit(sub(standLowerCF, pt(standCbX + (bodyHalfNeck - standCbX) * 0.65, yBaseStand - cbCurve - (cfRise - cbCurve) * 0.45)));
  const perpUpCF = pt(tCF.y, -tCF.x); // به سمت بالا و چپ
  const standUpperCF = add(standLowerCF, perpUpCF, standH);
  const standTip = add(lerp(standUpperCF, standLowerCF, 0.52), tCF, cfOverlap);
  const rVertTop = dist(standUpperCF, standTip) * 0.44;
  const rVertBot = dist(standLowerCF, standTip) * 0.44;

  const standUpperJoin: Seg[] = [
    cubic(
      standUpperCB,
      pt(standCbX + (standUpperCF.x - standCbX) * 0.35, standUpperCB.y),
      pt(standCbX + (standUpperCF.x - standCbX) * 0.72, standUpperCF.y + 0.15),
      standUpperCF,
    ),
  ];
  const standFrontTab: Seg[] = [
    cubic(standUpperCF, add(standUpperCF, tCF, cfOverlap * 0.5523), add(standTip, perpUpCF, rVertTop), standTip),
    cubic(standTip, add(standTip, perpUpCF, -rVertBot), add(standLowerCF, tCF, cfOverlap * 0.5523), standLowerCF),
  ];
  const standUpperLen = pathLen(standUpperJoin);
  const shPosStand = atLength(standLowerSew, backNeckLen);
  const buttonPosStand = pt(bodyHalfNeck + cfOverlap * 0.45, (standLowerCF.y + standUpperCF.y) / 2);

  // برگردان یقه (Collar Leaf) با تنظیم طول درز پایینی برابر standUpperLen
  const leafTopY = 0;
  const leafSewCB_Y = leafTopY + leafH;
  const leafSewCF_Y = leafSewCB_Y + roll - 0.5;
  const makeLeafLower = (lCbX: number): Seg[] => [
    cubic(
      pt(lCbX, leafSewCB_Y),
      pt(lCbX + (bodyHalfNeck - lCbX) * 0.35, leafSewCB_Y),
      pt(lCbX + (bodyHalfNeck - lCbX) * 0.72, leafSewCF_Y - 0.15),
      pt(bodyHalfNeck, leafSewCF_Y),
    ),
  ];
  let lLo = -2.0;
  let lHi = 2.5;
  for (let i = 0; i < 50; i++) {
    const m = (lLo + lHi) / 2;
    if (pathLen(makeLeafLower(m)) > standUpperLen) lLo = m;
    else lHi = m;
  }
  const leafCbX = (lLo + lHi) / 2;
  const leafLowerSew = makeLeafLower(leafCbX);
  const leafLowerLen = pathLen(leafLowerSew);

  // نوک برگردان یقه با طول دقیق pointLen و زاویه/گستردگی spreadOut
  const leafJoinCF = pt(bodyHalfNeck, leafSewCF_Y);
  const dxPt = spreadOut;
  const dyPt = -Math.sqrt(Math.max(4, pointLen * pointLen - dxPt * dxPt));
  const pointTip = pt(leafJoinCF.x + dxPt, leafJoinCF.y + dyPt);
  const leafTopCB = pt(leafCbX, leafTopY);
  const leafTopEdge: Seg[] = [
    cubic(
      leafTopCB,
      pt(leafCbX + (pointTip.x - leafCbX) * 0.4, leafTopY),
      pt(pointTip.x - (pointTip.x - leafCbX) * 0.25, pointTip.y + (leafTopY - pointTip.y) * 0.35),
      pointTip,
    ),
  ];
  const leafPointEdge: Seg[] = [line(pointTip, leafJoinCF)];

  // ۹) ساخت حلقه‌های بسته (Clockwise) برای همهٔ ۱۲ قطعه
  const aux: AuxData = {
    figureType, bwlRaw, sdRaw, bwRaw, swRaw, cwRaw, abwRaw, nw, lg, hd,
    bwl, sd, ad, bw, sw, cw, halfChestRawSum, halfChestFinished,
    targetWaist, targetHip, bellyDelta, bellyCF, bellySideExt, bellyHemDrop,
    sideIntakeWaist, backDartW, placketOverlap, placketW, yokeY, shLen, shSlopeB, shSlopeF,
    backNeckLen, frontNeckLen, bodyHalfNeck, backArmLen, yokeArmLen, lowerBackArmLen, frontArmLen, Ac,
    backWidthChest, frontWidthChest,
    yChest, yWaist, yHip, yHem, yHemSide, yTopF, fnd, cfX, cbPleatHalf,
    buttonsY, pocketBox,
    sideBack: backSideSegs, sideFront: frontSideSegs, backDart,
    N_raw, Sb_raw, N_sh, Sb_sh, Y_arm, U_back, H_raw, H_sh, S_sh, U_front,
    backNeckSeg, frontNeckSeg, yokeArmSegs, backArmSegs, frontArmSegs,
    backShoulderSeg, frontShoulderSeg, backSideSegs, frontSideSegs, backHemSegs, frontHemSegs,
  };

  const sleeve: SleeveData = {
    Ch, SlwB: Math.hypot(ax, Ch), SlwF: Math.hypot(bx, Ch),
    W, ax, bx, sLen, SlHw, cuffLen, capB, capF, capLenB, capLenF,
    top: topSleeve, Ub, Uf, Wb, Wf, elbowY, slitX, slitTopY, pleatsX, pleatIntake: pleatEach,
  };

  const collar: CollarData = {
    halfNeck: bodyHalfNeck, standH, roll, leafH, pointLen, spreadOut, cfOverlap,
    standLowerSew, standUpperJoin, standFrontTab, standLowerLen, standUpperLen,
    leafLowerSew, leafTopEdge, leafPointEdge, leafLowerLen,
    shoulderNotchPos: shPosStand.p,
    shoulderNotchN: pt(shPosStand.t.y, -shPosStand.t.x),
    buttonPos: buttonPosStand,
    pointTip,
  };

  const cuff: CuffData = {
    len: cuffLen,
    width: E.cuffWidth,
    mitre: 1.5,
    overlap: 1.0,
    buttonPos: pt(1.5, E.cuffWidth / 2),
    holePos: pt(cuffLen - 1.5, E.cuffWidth / 2),
  };

  const sleevePlacket: SleevePlacketData = {
    towerW: 5.0, // ۲ × ۲٫۵ سانت تمام‌شده
    towerLen: E.slitLen + 4.0,
    towerPeak: 2.0,
    underW: 3.0, // ۲ × ۱٫۵ سانت تمام‌شده
    underLen: E.slitLen + 2.0,
    gapX: 2.5,
  };

  const pocket: PocketData = {
    w: pocketBox.w,
    hSide: pocketBox.hSide,
    hTip: pocketBox.hTip,
    topHem: 2.5,
  };

  // چرت‌های حلقه و کاپ آستین
  const armNotches = (arm: Seg[], ds: number[]): Notch[] => {
    const rev = [...arm].reverse().map(reverse);
    return ds.filter((d) => d < pathLen(rev) - 1.5).map((d) => {
      const q = atLength(rev, d);
      return { p: q.p, n: pt(-q.t.y, q.t.x) };
    });
  };
  const capNotches = (cap: Seg[], ds: number[], flip: boolean): Notch[] =>
    ds.filter((d) => d < pathLen(cap) - 1.5).map((d) => {
      const q = atLength(cap, d);
      return { p: q.p, n: flip ? pt(-q.t.y, q.t.x) : pt(q.t.y, -q.t.x) };
    });

  const notchB = NOTCH_BACK.filter((v) => v < Math.min(backArmLen, capLenB) - 1.5);
  const notchF = NOTCH_FRONT.filter((v) => v < Math.min(frontArmLen, capLenF) - 1.5);

  const backFullNotches = armNotches(fullBackArm, notchB);
  const yokeNotches = backFullNotches.filter((q) => q.p.y <= yokeY);
  const lowerBackNotches = backFullNotches.filter((q) => q.p.y > yokeY);

  // حلقهٔ بستهٔ یوک (Clockwise)
  const yokeEdges: Edge[] = S.hasBackYoke
    ? [
        { kind: "neck", segs: [backNeckSeg] },
        { kind: "shoulder", segs: [backShoulderSeg] },
        { kind: "armhole", segs: yokeArmSegs },
        { kind: "trim", segs: [line(Y_arm, pt(0, yokeY))] },
        { kind: "fold", segs: [line(pt(0, yokeY), pt(0, 0))] },
      ]
    : [];

  // حلقهٔ بستهٔ پشت (Clockwise)
  const backEdges: Edge[] = S.hasBackYoke
    ? [
        { kind: "trim", segs: [line(pt(-cbPleatHalf, yokeY), Y_arm)] },
        { kind: "armhole", segs: backArmSegs },
        { kind: "side", segs: backSideSegs },
        { kind: "hem", segs: backHemSegs },
        { kind: S.cbSeam ? "cb" : "fold", segs: [line(pt(-cbPleatHalf, yHem), pt(-cbPleatHalf, yokeY))] },
      ]
    : [
        { kind: "neck", segs: [backNeckSeg] },
        { kind: "shoulder", segs: [backShoulderSeg] },
        { kind: "armhole", segs: fullBackArm },
        { kind: "side", segs: backSideSegs },
        { kind: "hem", segs: backHemSegs },
        { kind: S.cbSeam ? "cb" : "fold", segs: [line(pt(0, yHem), pt(0, 0))] },
      ];

  // جلوی راست و چپ (Clockwise در مختصات محلی x >= cfX - placketOverlap)
  const buildFrontEdges = (): Edge[] => {
    const cfEdgeX = cfX - placketOverlap;
    const cfNeckEnd = pt(cfEdgeX, frontNeckSeg.a.y);
    const frontHemExt = makeHem(frontHemEnd, cfEdgeX, yHemFrontCF);
    return [
      { kind: "neck", segs: [line(cfNeckEnd, frontNeckSeg.a), frontNeckSeg] },
      { kind: "shoulder", segs: [frontShoulderSeg] },
      { kind: "armhole", segs: frontArmSegs },
      { kind: "side", segs: frontSideSegs },
      { kind: "hem", segs: frontHemExt },
      { kind: "trim", segs: [line(pt(cfEdgeX, yHemFrontCF), cfNeckEnd)] },
    ];
  };

  // سجاف چپ (جادکمه: ۳ × placketW) و سجاف راست (دکمه: ۲ × placketW)
  const frontOpenLen = yHemFrontCF - frontNeckSeg.a.y;
  const makePlacketEdges = (layersCount: number): Edge[] => {
    const w = layersCount * placketW;
    return [
      { kind: "neck", segs: [line(pt(0, 0), pt(w, 0))] },
      { kind: "trim", segs: [line(pt(w, 0), pt(w, frontOpenLen))] },
      { kind: "hem", segs: [line(pt(w, frontOpenLen), pt(0, frontOpenLen))] },
      { kind: "trim", segs: [line(pt(0, frontOpenLen), pt(0, 0))] },
    ];
  };

  // آستین (Clockwise)
  const sleeveEdges: Edge[] = [
    { kind: "armhole", segs: [...capB, ...capF] },
    { kind: "side", segs: [line(Uf, Wf)] },
    { kind: "hem", segs: [line(Wf, Wb)] },
    { kind: "side", segs: [line(Wb, Ub)] },
  ];

  // مچ (Clockwise)
  const m = cuff.mitre;
  const cuffEdges: Edge[] = [
    { kind: "trim", segs: [line(pt(m, 0), pt(cuffLen - m, 0)), line(pt(cuffLen - m, 0), pt(cuffLen, m))] },
    { kind: "trim", segs: [line(pt(cuffLen, m), pt(cuffLen, E.cuffWidth))] },
    { kind: "trim", segs: [line(pt(cuffLen, E.cuffWidth), pt(0, E.cuffWidth))] },
    { kind: "trim", segs: [line(pt(0, E.cuffWidth), pt(0, m)), line(pt(0, m), pt(m, 0))] },
  ];

  // پایه یقه (Clockwise: CB top -> standUpperJoin -> standFrontTab -> reverse(standLowerSew) -> CB fold)
  const collarStandEdges: Edge[] = [
    { kind: "trim", segs: standUpperJoin },
    { kind: "trim", segs: standFrontTab },
    { kind: "neck", segs: [...standLowerSew].reverse().map(reverse) },
    { kind: "fold", segs: [line(pt(standCbX, yBaseStand - cbCurve), standUpperCB)] },
  ];

  // برگردان یقه (Clockwise: CB top -> leafTopEdge -> leafPointEdge -> reverse(leafLowerSew) -> CB fold)
  const collarLeafEdges: Edge[] = [
    { kind: "trim", segs: leafTopEdge },
    { kind: "trim", segs: leafPointEdge },
    { kind: "trim", segs: [...leafLowerSew].reverse().map(reverse) },
    { kind: "fold", segs: [line(pt(leafCbX, leafSewCB_Y), leafTopCB)] },
  ];

  // پلاکت برجی آستین (دو حلقهٔ جدا: روکش برجی + زیرلایه چاک)
  const tW = sleevePlacket.towerW;
  const tL = sleevePlacket.towerLen;
  const tP = sleevePlacket.towerPeak;
  const towerLoop: Edge[] = [
    { kind: "trim", segs: [line(pt(0, tP), pt(tW / 2, 0)), line(pt(tW / 2, 0), pt(tW, tP))] },
    { kind: "trim", segs: [line(pt(tW, tP), pt(tW, tL))] },
    { kind: "trim", segs: [line(pt(tW, tL), pt(0, tL))] },
    { kind: "trim", segs: [line(pt(0, tL), pt(0, tP))] },
  ];
  const uX0 = tW + sleevePlacket.gapX;
  const uW = sleevePlacket.underW;
  const uL = sleevePlacket.underLen;
  const underLoop: Edge[] = [
    { kind: "trim", segs: [line(pt(uX0, tP), pt(uX0 + uW, tP))] },
    { kind: "trim", segs: [line(pt(uX0 + uW, tP), pt(uX0 + uW, tP + uL))] },
    { kind: "trim", segs: [line(pt(uX0 + uW, tP + uL), pt(uX0, tP + uL))] },
    { kind: "trim", segs: [line(pt(uX0, tP + uL), pt(uX0, tP))] },
  ];

  // جیب سینه (Clockwise)
  const pocketEdges: Edge[] = [
    { kind: "trim", segs: [line(pt(0, 0), pt(pocket.w, 0))] },
    { kind: "trim", segs: [line(pt(pocket.w, 0), pt(pocket.w, pocket.hSide))] },
    { kind: "trim", segs: [line(pt(pocket.w, pocket.hSide), pt(pocket.w / 2, pocket.hTip)), line(pt(pocket.w / 2, pocket.hTip), pt(0, pocket.hSide))] },
    { kind: "trim", segs: [line(pt(0, pocket.hSide), pt(0, 0))] },
  ];

  const pieces: Record<PieceId, PieceGeometry> = {
    back: {
      id: "back",
      loops: [backEdges],
      notches: S.hasBackYoke
        ? [...lowerBackNotches, ...(cbPleatHalf > 0.05 ? [{ p: pt(0, yokeY), n: pt(0, -1) }] : [])]
        : backFullNotches,
      enabled: true,
    },
    yoke: {
      id: "yoke",
      loops: S.hasBackYoke ? [yokeEdges] : [],
      notches: S.hasBackYoke ? yokeNotches : [],
      enabled: S.hasBackYoke,
    },
    frontRight: {
      id: "frontRight",
      loops: [buildFrontEdges()],
      notches: [...armNotches(frontArmSegs, notchF), { p: pt(cfX, frontNeckSeg.a.y), n: pt(0, -1) }],
      enabled: true,
    },
    frontLeft: {
      id: "frontLeft",
      loops: [buildFrontEdges()],
      notches: [...armNotches(frontArmSegs, notchF), { p: pt(cfX, frontNeckSeg.a.y), n: pt(0, -1) }],
      enabled: true,
    },
    placketRight: {
      id: "placketRight",
      loops: [makePlacketEdges(2)],
      notches: [{ p: pt(placketW, 0), n: pt(0, -1) }],
      enabled: true,
    },
    placketLeft: {
      id: "placketLeft",
      loops: [makePlacketEdges(3)],
      notches: [{ p: pt(placketW, 0), n: pt(0, -1) }, { p: pt(2 * placketW, 0), n: pt(0, -1) }],
      enabled: true,
    },
    sleeve: {
      id: "sleeve",
      loops: [sleeveEdges],
      notches: [
        ...capNotches(capB, notchB, false),
        ...capNotches([...capF].reverse().map(reverse), notchF, true),
        { p: topSleeve, n: pt(0, -1) },
        { p: pt(slitX, sLen), n: pt(0, 1) },
      ],
      enabled: true,
    },
    sleevePlacket: {
      id: "sleevePlacket",
      loops: [towerLoop, underLoop],
      notches: [{ p: pt(tW / 2, tL), n: pt(0, 1) }],
      enabled: true,
    },
    cuff: {
      id: "cuff",
      loops: [cuffEdges],
      notches: [{ p: pt(cuffLen / 2, 0), n: pt(0, -1) }],
      enabled: true,
    },
    collarStand: {
      id: "collarStand",
      loops: [collarStandEdges],
      notches: [{ p: collar.shoulderNotchPos, n: collar.shoulderNotchN }],
      enabled: true,
    },
    collarLeaf: {
      id: "collarLeaf",
      loops: [collarLeafEdges],
      notches: [],
      enabled: true,
    },
    pocket: {
      id: "pocket",
      loops: S.hasPocket ? [pocketEdges] : [],
      notches: [],
      enabled: S.hasPocket,
    },
  };

  const provenanceNotes: { key: string; tag: SourceTag; note: string }[] = [
    { key: "chart", tag: "سند", note: `جدول سایز انتخاب‌شده: نسخهٔ ${S.sizeChart}` },
    { key: "bwl", tag: "سند", note: `Bwl خام = Bh/4 = ${bwlRaw.toFixed(2)}؛ نهایی = ${bwl.toFixed(2)} cm` },
    { key: "sd", tag: "سند", note: `Sd خام = Cg/10+12 = ${sdRaw.toFixed(2)}؛ نهایی = ${sd.toFixed(2)}؛ Ad = ${ad.toFixed(2)} cm` },
    {
      key: "chest_grid",
      tag: "سند",
      note: `Bw=${bwRaw.toFixed(2)}+${E.eBw}, Sw=${swRaw.toFixed(2)}+${E.eSw}, Cw=${cwRaw.toFixed(2)}+${E.eCw} (${M.cg <= 112 ? "Cg ≤ 112" : "Cg > 112"})`,
    },
    { key: "sleeve_cap", tag: E.sleeveCapDeduct === 6 ? "سند" : "منبع", note: `Ch = Ac/3 − ${E.sleeveCapDeduct} = ${Ch.toFixed(2)} cm` },
    { key: "figure", tag: isBelly ? "منبع" : "سند", note: `تیپ اندامی: ${figureType}` },
  ];

  return {
    M, E, S, b: aux, s: sleeve, collar, cuff, sleevePlacket, pocket, pieces, provenanceNotes,
  };
}

/** پهنای دوخته‌شدهٔ یک نیمهٔ تنه در تراز y با اندازه‌گیری مستقیم از روی لبه‌های رسم‌شده */
export function sewnHalfWidth(d: Draft, side: "back" | "front", y: number): number {
  const { b } = d;
  if (side === "back") {
    const xOuter = xAtY(b.sideBack, y) ?? b.U_back.x;
    let dart = 0;
    if (b.backDart.w > 0 && y > b.backDart.top && y < b.backDart.bot) {
      dart = y <= b.yWaist
        ? (b.backDart.w * (y - b.backDart.top)) / (b.yWaist - b.backDart.top)
        : (b.backDart.w * (b.backDart.bot - y)) / (b.backDart.bot - b.yWaist);
    }
    // x = 0 خط تقارن پس از بستن پیلی پشت است
    return xOuter - dart;
  }
  const xOuter = xAtY(b.sideFront, y) ?? b.U_front.x;
  return xOuter - b.cfX;
}

export function minRadius(segs: Seg[]): number {
  let k = 0;
  for (const s of segs) for (let i = 0; i <= 60; i++) k = Math.max(k, Math.abs(curvature(s, i / 60)));
  return k > 0 ? 1 / k : Infinity;
}

/** مساحت علامت‌دار چندضلعی بسته در مختصات y رو به پایین: مثبت یعنی ساعت‌گرد (Clockwise) */
export function signedLoopArea(edges: Edge[]): number {
  const pts: P[] = [];
  for (const e of edges) {
    for (const s of e.segs) {
      const n = s.k === "L" ? 1 : 12;
      for (let i = 0; i < n; i++) pts.push(at(s, i / n));
    }
  }
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
