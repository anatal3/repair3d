/**
 * موتور الگو: بالاتنهٔ پشت و جلو و آستین پایه به روش متریک آلدریچ.
 * مختصات محلی هر قطعه: x=0 خط وسط (دولا)، x مثبت به سمت پهلو، y رو به پایین، واحد cm.
 * قطعهٔ جلو هم در همین مختصات ساخته می‌شود و فقط هنگام چیدن روی صفحه قرینه می‌شود.
 */
import {
  type P, type Seg, add, arcLen, atLength, cubic, curvature, cutAtY, dist, lerp, line, mapSeg, meet, pathBox, pathLen, pt,
  reverse, rotate, sub, unit, xAtY,
} from "./bezier";
import type { Eases, Measures, Settings } from "./fields";

/** دهانهٔ پنس سینه بر حسب دور سینه (جدول متریک)؛ بین ردیف‌ها درون‌یابی خطی */
const DART_TABLE: [number, number][] = [
  [80, 5.8], [84, 6.4], [88, 7], [92, 7.6], [97, 8.2], [102, 8.8], [107, 9.4], [112, 10], [117, 10.6], [122, 11.2],
];
export function dartFromTable(bust: number): number {
  let i = 0;
  while (i < DART_TABLE.length - 2 && bust > DART_TABLE[i + 1][0]) i++;
  const [x0, y0] = DART_TABLE[i];
  const [x1, y1] = DART_TABLE[i + 1];
  return y0 + ((bust - x0) * (y1 - y0)) / (x1 - x0);
}

export interface WaistDart {
  x: number;
  w: number;
  top: number;
  bot: number;
}
export type EdgeKind = "neck" | "shoulder" | "armhole" | "side" | "hem" | "fold";
export interface Edge {
  kind: EdgeKind;
  segs: Seg[];
}

export interface Bodice {
  D: number;
  Qb: number;
  Qw: number;
  Qh: number;
  bl: number;
  hipY: number;
  nw: number;
  nd: number;
  fnd: number;
  dyb: number;
  dyf: number;
  bw: number;
  theta: number;
  side: number;
  wdB: number;
  wdF: number;
  /** تورفتگی درز وسط پشت در خط کمر؛ صفر یعنی وسط پشت دولا و مستقیم است */
  cb: number;
  /** مسیر کامل وسط پشت از گودی یقه تا لبهٔ پایین (برش‌نخورده) */
  cbSegs: Seg[];
  /** بیرون‌رفتگی پهلو از کمر تا باسن: Qh − Wp.x */
  flare: number;
  /** بیشترین بیرون‌رفتگی که شیب را روی هدف نگه می‌دارد */
  flareCap: number;
  /** مقداری که برای کم کردن شیب به مجموع دو پنس اضافه شد */
  dartExtra: number;
  /** کسری که با سقف درز وسط پشت و پنس‌ها پر نشد (بر حسب مجموع cb + wdB + wdF)؛ یعنی برش عصایی لازم است */
  princessNeeded: number;
  chestY: number;
  chestGap: number;
  U: P;
  Wp: P;
  Hp: P;
  sideUp: Seg;
  sideLow: Seg;
  back: {
    neck: Seg; N: P; k1: P; k2: P; apex: P; peak: P; Sb: P; C: P; arm: Seg[]; armLen: number; neckLen: number; dart: WaistDart;
  };
  front: {
    neck: Seg; H: P; K: P; K2: P; S0: P; S: P; BP: P; peak: P; C: P; arm: Seg[]; armLen: number; neckLen: number; dart: WaistDart;
  };
  AH: number;
}

/** نوک پنس روی لبهٔ درز: وقتی پنس تا می‌خورد و به سمت یقه می‌خوابد، لبه‌اش با درز سرشانه یکی می‌شود. */
function dartPeak(neckEnd: P, k1: P, k2: P, apex: P): P {
  const ax = unit(sub(apex, k1));
  const d = unit(sub(neckEnd, k1));
  const dot = d.x * ax.x + d.y * ax.y;
  const refl = pt(2 * dot * ax.x - d.x, 2 * dot * ax.y - d.y);
  const mid = lerp(k1, k2, 0.5);
  return meet(k1, refl, apex, sub(mid, apex)) ?? mid;
}

export interface CbOpts {
  cbSeam: boolean;
  cbMax: number;
}
const NO_CB: CbOpts = { cbSeam: false, cbMax: 0 };

/** هدف شیب پهلو و سقف هر پنس (cm) */
export const TARGET_SLOPE = 17.5;
export const DART_CAP = 4;
/** ضریب دستگیره‌های منحنی پهلو از کمر تا باسن (بالا ۰٫۲ و پایین ۰٫۳۶ از ارتفاع) */
const SIDE_K1 = 0.2;
const SIDE_K2 = 0.36;
/**
 * منحنی پهلو x(t) = f·(3t²−2t³) و y(t) با دستگیره‌های (۰، K1، ۱−K2، ۱)·wh است؛
 * پس tan شیب = (f / wh) · c و c فقط به K1 و K2 بستگی دارد. دستگیره‌ها را متقارن نکن: شیب بدتر می‌شود.
 */
const SIDE_C = (() => {
  let c = 0;
  for (let i = 1; i < 4000; i++) {
    const t = i / 4000;
    const m = 1 - t;
    const dy = 3 * m * m * SIDE_K1 + 6 * m * t * (1 - SIDE_K2 - SIDE_K1) + 3 * t * t * SIDE_K2;
    c = Math.max(c, (6 * t * m) / dy);
  }
  return c;
})();
/** تندترین شیب (درجه از خط عمود) برای بیرون‌رفتگی f روی ارتفاع wh */
export const lowSideSlope = (f: number, wh: number): number => (Math.atan((Math.abs(f) * SIDE_C) / wh) * 180) / Math.PI;
/** بیشترین بیرون‌رفتگی که شیب از TARGET_SLOPE بالاتر نرود */
export const flareCapFor = (wh: number): number => (Math.tan((TARGET_SLOPE * Math.PI) / 180) * wh) / SIDE_C;

/** x وسط پشت در تراز y (صفر اگر وسط پشت دولا است) */
export const cbGap = (b: Bodice, y: number): number => xAtY(b.cbSegs, y) ?? 0;

/** بالای پنس کمر: زیر خط حلقه، و دست‌کم ۳ سانت بالاتر از کمر */
const dartTop = (D: number, bl: number, want: number): number => Math.min(bl - 1, Math.max(D + 1, Math.min(want, bl - 3)));

/**
 * نقطهٔ کنترل اول منحنی بالای حلقه: اجازه نمی‌دهد منحنی از خط پهنا (پشت یا کارور) به داخل برود.
 * تا وقتی کوتاه کردن دستگیره در امتداد عمود بر سرشانه شعاع انحنا را بالای rMin نگه می‌دارد، زاویهٔ ۹۰ درجه دست‌نخورده می‌ماند.
 */
function safeArmC1(A: P, dir: P, k0: number, c2: P, lineX: number, rMin = 1.6): P {
  const limit = Math.min(A.x, lineX);
  const h = add(A, dir, k0);
  if (h.x >= limit) return h;
  const cross = Math.abs((c2.x - A.x) * dir.y - (c2.y - A.y) * dir.x);
  const kSafe = Math.min(k0, Math.sqrt((cross * rMin) / 1.5));
  if (dir.x < -1e-9) {
    const kMax = (A.x - limit) / (-dir.x);
    if (kMax >= kSafe) return add(A, dir, kMax);
  }
  const hs = add(A, dir, Math.max(kSafe, 1e-3));
  return pt(Math.max(hs.x, limit), hs.y);
}

export function buildBodice(M: Measures, E: Eases, ed: number, opt: CbOpts = NO_CB): Bodice {
  const ref = M.hb === null ? M.bust : M.hb + 5; // مبنای کاپ B: اختلاف ۵ سانتی سینه و بالاسینه
  const cupExtra = M.hb === null ? 0 : M.bust - M.hb - 5;
  const D = ref / 5 + ed;
  const Qb = (M.bust + E.eb) / 4;
  const Qw = (M.waist + E.ew) / 4;
  const Qh = (M.hip + E.eh) / 4;
  const bl = M.bl;
  const hipY = bl + M.wh;
  const nw = M.neck / 5 - 0.2;
  const nd = E.nd;
  const fnd = M.neck / 5 - 0.5 + E.fd;
  const dyb = D / 5 - 0.7;
  const dyf = D / 5 + 0.3;
  const bw = Math.max(0, dartFromTable(ref) + 0.6 * cupExtra + E.bd);

  // ——— پهلو و پنس کمر (مشترک) ———
  const diff = Qb - Qw;
  const wd = diff > 0 ? 0.55 * diff : 0;
  const shift = Math.max(-wd, Math.min(wd, E.dw / 2)); // بدون کمک، مجموع دو پنس همیشه 2·wd می‌ماند
  let wdB = wd + shift;
  let wdF = wd - shift;
  let cb = 0;
  let princessNeeded = 0;
  const flareCap = flareCapFor(M.wh);
  const flare0 = Qh - (Qw + (wdB + wdF) / 2);
  /*
   * بقای دور کمر وقتی پهلو بین جلو و پشت مشترک است (Wp.x) و وسط پشت cb تو می‌رود:
   *   2·(Wp.x − cb − wdB) + 2·(Wp.x − wdF) = 4·Qw
   *   Wp.x   = Qw + (cb + wdB + wdF) / 2
   *   flare  = Qh − Wp.x = (Qh − Qw) − (cb + wdB + wdF) / 2
   * یعنی برای هر ۱ سانت کم شدن flare باید ۲ سانت به مجموع cb + wdB + wdF اضافه شود.
   */
  if (opt.cbSeam && diff > 0 && flare0 > flareCap) {
    const need = 2 * (flare0 - flareCap);
    // مجموع cb + wdB + wdF از 2·diff بیشتر نشود تا پهلو بالای کمر به بیرون نزند (side ≥ 0)
    const room = Math.max(0, 2 * diff - (wdB + wdF));
    // گام ۱: وسط پشت تا سقف کاربر
    cb = Math.min(need, Math.max(0, opt.cbMax), room);
    if (cb < 0.01) cb = 0;
    let rest = need - cb;
    // گام ۲: پنس‌ها، ۵۵٪ پشت و ۴۵٪ جلو، هر کدام تا سقف ۴ سانت؛ ساسون بالاتر از سقف چیزی نمی‌گیرد
    const capB = Math.max(0, DART_CAP - wdB);
    const capF = Math.max(0, DART_CAP - wdF);
    const give = Math.max(0, Math.min(rest, capB + capF, room - cb));
    let gB = give * 0.55;
    let gF = give * 0.45;
    if (gB > capB) {
      gF += gB - capB;
      gB = capB;
    } else if (gF > capF) {
      gB += gF - capF;
      gF = capF;
    }
    wdB += gB;
    wdF += gF;
    rest -= gB + gF;
    // گام ۳: هرچه ماند، باید با برش عصایی یا دو ساسون گرفته شود
    princessNeeded = rest > 0.01 ? rest : 0;
  }
  const dartExtra = wdB + wdF - 2 * wd;
  const Wpx = Qw + (cb + wdB + wdF) / 2;
  const side = Qb - Wpx;
  const flare = Qh - Wpx;
  const U = pt(Qb, D);
  const Wp = pt(Wpx, bl);
  const Hp = pt(Qh, hipY);
  const up = bl - D;
  const sideUp = cubic(U, add(U, pt(0, up * 0.42)), add(Wp, pt(0, -up * 0.3)), Wp);
  const sideLow = cubic(Wp, add(Wp, pt(0, M.wh * SIDE_K1)), add(Hp, pt(0, -M.wh * SIDE_K2)), Hp);
  const bottom = Math.max(hipY, M.shirt, M.dress);
  // وسط پشت: مستقیم تا خط حلقه، S نرم تا cb در کمر، برگشت نرم تا خط باسن و دوباره مستقیم
  const cbSegs: Seg[] = cb > 0
    ? [
        line(pt(0, nd), pt(0, D)),
        cubic(pt(0, D), pt(0, D + up * 0.5), pt(cb, bl - up * 0.5), pt(cb, bl)),
        cubic(pt(cb, bl), pt(cb, bl + (hipY - bl) * 0.5), pt(0, hipY - (hipY - bl) * 0.5), pt(0, hipY)),
        line(pt(0, hipY), pt(0, bottom)),
      ]
    : [line(pt(0, nd), pt(0, bottom))];

  // ——— پشت ———
  const Lb = Math.max(1e-6, M.sh + E.sd);
  const sinB = Math.max(-1, Math.min(1, dyb / Lb));
  const ub = pt(Math.sqrt(Math.max(0, 1 - sinB * sinB)), sinB);
  const N = pt(nw, 0);
  const Sb = add(N, ub, M.sh + E.sd);
  const k1 = add(N, ub, M.sh / 2);
  const k2 = add(N, ub, M.sh / 2 + E.sd);
  const downB = pt(-ub.y, ub.x);
  const apexB = add(lerp(k1, k2, 0.5), downB, 7);
  const neckB = cubic(pt(0, nd), pt(nw * 0.62, nd), add(N, downB, nd * 0.94), N);
  const Cb = pt(M.back / 2 + 0.5, D / 2);
  const c2B = add(Cb, pt(0, -D * 0.13));
  const c1B = safeArmC1(Sb, downB, dist(Sb, Cb) * 0.36, c2B, Cb.x);
  const armB = [
    cubic(Sb, c1B, c2B, Cb),
    cubic(Cb, add(Cb, pt(0, (D - Cb.y) * 0.56)), add(U, pt(-(U.x - Cb.x) * 0.62, 0)), U),
  ];
  const dartB: WaistDart = { x: (M.back / 2 + 0.5) / 2, w: wdB, top: dartTop(D, bl, D + 2), bot: bl + Math.min(14, M.wh - 3) };

  // ——— جلو ———
  const shSafe = Math.max(1e-6, M.sh);
  const sinF = Math.max(-1, Math.min(1, dyf / shSafe));
  const uf = pt(Math.sqrt(Math.max(0, 1 - sinF * sinF)), sinF);
  const H = pt(nw, 0);
  const bpDx = M.bps / 2 - nw;
  const BP = pt(M.bps / 2, Math.sqrt(Math.max(1, M.sbp ** 2 - bpDx ** 2)));
  const K = add(H, uf, Math.min(5, M.sh * 0.36));
  const S0 = add(H, uf, M.sh);
  const theta = 2 * Math.asin(Math.min(0.6, bw / (2 * dist(K, BP))));
  const K2 = rotate(K, BP, theta);
  const S = rotate(S0, BP, theta);
  const downF = pt(-uf.y, uf.x);
  const neckF = cubic(pt(0, fnd), pt(nw * 0.6, fnd), add(H, downF, fnd * 0.5), H);
  const chestY = 0.74 * D;
  const halfChest = M.chest / 2;
  // مماس حلقه در نقطهٔ کارور طوری چرخانده می‌شود که پس از بستن پنس (−theta) دقیقاً عمود شود
  const tC = rotate(pt(0, 1), pt(0, 0), theta);
  const uClosedX = rotate(U, BP, -theta).x;
  const targetClosedX = Math.min(halfChest, S0.x, uClosedX);
  const frontArm = (gap: number): Seg[] => {
    const C = pt(halfChest + gap, chestY);
    const c2 = add(C, tC, -Math.max(1, chestY - S.y) * 0.42);
    const c2Closed = rotate(c2, BP, -theta);
    const c1Closed = safeArmC1(S0, downF, dist(S, C) * 0.4, c2Closed, targetClosedX);
    const c1 = rotate(c1Closed, BP, theta);
    const dyLow = Math.max(0.5, D - chestY);
    const dxLow = Math.max(0, U.x - C.x);
    const k3 = Math.min(dyLow * 0.6, (dyLow * 0.85) / Math.max(0.2, Math.cos(theta)));
    return [
      cubic(S, c1, c2, C),
      cubic(C, add(C, tC, k3), add(U, pt(-dxLow * 0.6, 0)), U),
    ];
  };
  /*
   * کارور با پنس بسته سنجیده می‌شود. نقطهٔ ۱۶ با چرخش دقیق حول نوک سینه قرار می‌گیرد و مماسش در حالت
   * بسته عمود است؛ اگر پایین حلقه هنوز از خط هدف داخل‌تر برود، دوبخشی پیوسته آن را به هدف می‌رساند.
   */
  const cosT = Math.cos(theta);
  const openX = Math.abs(cosT) > 1e-6 ? BP.x + (halfChest - BP.x - (chestY - BP.y) * Math.sin(theta)) / cosT : halfChest;
  let chestGap = Math.max(0.5 - halfChest, openX - halfChest);
  let armF = frontArm(chestGap);
  if (closedArmX(armF, BP, theta) < targetClosedX - 1e-5) {
    let gLo = chestGap;
    let gHi = chestGap + Math.max(2, U.x - (halfChest + chestGap) + 4);
    while (gHi < 40 && closedArmX(frontArm(gHi), BP, theta) < targetClosedX - 1e-5) gHi *= 1.5;
    if (closedArmX(frontArm(gHi), BP, theta) >= targetClosedX - 1e-5) {
      for (let i = 0; i < 45; i++) {
        const m = (gLo + gHi) / 2;
        if (closedArmX(frontArm(m), BP, theta) < targetClosedX) gLo = m;
        else gHi = m;
      }
      chestGap = gHi;
      armF = frontArm(chestGap);
    }
  }
  const Cf = armF[0].b;
  const dartF: WaistDart = { x: BP.x, w: wdF, top: dartTop(D, bl, BP.y + 2.5), bot: bl + Math.min(12, M.wh - 3) };

  const armLenB = pathLen(armB);
  const armLenF = pathLen(armF);
  return {
    D, Qb, Qw, Qh, bl, hipY, nw, nd, fnd, dyb, dyf, bw, theta, side, wdB, wdF, cb, cbSegs, flare, flareCap, dartExtra, princessNeeded, chestY, chestGap, U, Wp, Hp, sideUp, sideLow,
    back: {
      neck: neckB, N, k1, k2, apex: apexB, peak: E.sd > 0 ? dartPeak(N, k1, k2, apexB) : k1, Sb, C: Cb, arm: armB,
      armLen: armLenB, neckLen: arcLen(neckB), dart: dartB,
    },
    front: {
      neck: neckF, H, K, K2, S0, S, BP, peak: bw > 0 ? dartPeak(H, K, K2, BP) : K, C: Cf, arm: armF,
      armLen: armLenF, neckLen: arcLen(neckF), dart: dartF,
    },
    AH: armLenB + armLenF,
  };
}

/** باریک‌ترین x حلقهٔ جلو با پنس سینهٔ بسته: حلقه دور نوک سینه به اندازهٔ −theta چرخانده می‌شود */
export const closedArmX = (arm: Seg[], BP: P, theta: number): number =>
  pathBox(arm.map((s) => mapSeg(s, (p) => rotate(p, BP, -theta)))).x0;

/** x روی ساق پنس در تراز y (پایین‌تر از نوک پنس: خودِ نوک) */
export function xOnLeg(top: P, apex: P, y: number): number {
  if (y >= apex.y) return apex.x;
  return apex.x + ((top.x - apex.x) * (apex.y - y)) / (apex.y - top.y);
}
/** پهنای جمع‌شدهٔ پنس کمر در تراز y */
export function waistGap(d: WaistDart, y: number, bl: number): number {
  if (y <= d.top || y >= d.bot) return 0;
  return y <= bl ? (d.w * (y - d.top)) / (bl - d.top) : (d.w * (d.bot - y)) / (d.bot - bl);
}

// ————————————————— fitArm —————————————————
export type FitStatus = "off" | "ok" | "low" | "high" | "invalid";
export interface FitResult {
  status: FitStatus;
  /** گودی مؤثر حلقه که الگو با آن کشیده می‌شود */
  ed: number;
  target: number;
  /** محیط حلقهٔ به‌دست‌آمده */
  got: number;
  bracket: [number, number];
  iterations: number;
}

/**
 * گودی حلقه را طوری پیدا می‌کند که محیط حلقه با اندازهٔ بدن برابر شود.
 * ۱) بازهٔ مجاز از خود هندسه می‌آید (نه عدد ثابت): حلقه نه از کارور بالاتر می‌رود نه به کمر می‌رسد.
 * ۲) جست‌وجو از اطراف مقدار فعلی شروع می‌شود و تا تغییر علامت f(lo)·f(hi) ≤ 0 باز می‌شود.
 * ۳) اگر تا مرز تغییر علامتی نباشد، ed کاربر دست‌نخورده می‌ماند و وضعیت low/high گزارش می‌شود.
 */
export function fitArm(M: Measures, E: Eases, S: CbOpts = NO_CB): FitResult {
  const base = (M.hb === null ? M.bust : M.hb + 5) / 5;
  const f = (ed: number) => buildBodice(M, E, ed, S).AH - M.ah;
  const min = Math.max(12, M.bl * 0.3) - base;
  const max = M.bl - 6 - base;
  const keep = (status: FitStatus, got: number, br: [number, number], n: number): FitResult => ({
    status, ed: E.ed, target: M.ah, got, bracket: br, iterations: n,
  });
  if (!(max > min)) return keep("invalid", NaN, [min, max], 0);

  const mid = Math.min(max, Math.max(min, E.ed));
  let step = 1;
  let lo = mid;
  let hi = mid;
  let flo = f(lo);
  let fhi = flo;
  let n = 1;
  while (flo * fhi > 0 && (lo > min || hi < max)) {
    lo = Math.max(min, mid - step);
    hi = Math.min(max, mid + step);
    flo = f(lo);
    fhi = f(hi);
    step *= 2;
    n += 2;
  }
  if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return keep("invalid", NaN, [min, max], n);
  if (flo * fhi > 0) return flo > 0 ? keep("low", flo + M.ah, [min, max], n) : keep("high", fhi + M.ah, [min, max], n);

  for (let i = 0; i < 100 && hi - lo > 1e-12; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    n++;
    if (flo * fm <= 0) {
      hi = m;
    } else {
      lo = m;
      flo = fm;
    }
  }
  const ed = (lo + hi) / 2;
  const got = f(ed) + M.ah;
  return Math.abs(got - M.ah) < 1e-6
    ? { status: "ok", ed, target: M.ah, got, bracket: [min, max], iterations: n }
    : keep("invalid", got, [min, max], n);
}

// ————————————————— آستین —————————————————
export interface Sleeve {
  ok: boolean;
  W: number;
  h: number;
  a: number;
  wrist: number;
  len: number;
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
}

/** کاپ پشت: از زیر بغل پشت (0,h) تا نوک آستین (ax,0)؛ مماس در هر دو سر افقی */
function capBack(ax: number, h: number): Seg[] {
  const f = (x: number, y: number) => pt(x * ax, h * (1 - y));
  const m = 1.636; // شیب مشترک دو منحنی در نقطهٔ عطف
  const g = (dx: number) => f(0.38 + dx, 0.45 + dx * m);
  return [cubic(f(0, 0), f(0.2, 0), g(-0.115), g(0)), cubic(g(0), g(0.165), f(0.68, 1), f(1, 1))];
}
/** کاپ جلو: از نوک (0,0) تا زیر بغل جلو (bx,h)؛ گودی پایین بیشتر از پشت */
function capFront(bx: number, h: number): Seg[] {
  const f = (x: number, y: number) => pt(bx * (1 - x), h * (1 - y));
  const m = 1.783;
  const g = (dx: number) => f(0.42 + dx, 0.45 + dx * m);
  return [cubic(f(1, 1), f(0.66, 1), g(0.16), g(0)), cubic(g(0), g(-0.12), f(0.25, 0), f(0, 0))];
}

/**
 * ارتفاع کاپ h و جابه‌جایی نوک a با هم حل می‌شوند تا
 * طول کاپ پشت = حلقهٔ پشت + ۶۰٪ خورد و طول کاپ جلو = حلقهٔ جلو + ۴۰٪ خورد.
 */
export function buildSleeve(M: Measures, E: Eases, b: Bodice): Sleeve {
  const W = M.arm + E.ea;
  const wrist = M.wrist + E.ec;
  const tB = b.back.armLen + 0.6 * E.cap;
  const tF = b.front.armLen + 0.4 * E.cap;
  const axFor = (h: number): number => {
    let lo = 0.05;
    let hi = Math.min(tB, W - 0.05);
    if (pathLen(capBack(hi, h)) < tB) return hi;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (pathLen(capBack(m, h)) < tB) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const g = (h: number) => pathLen(capFront(W - axFor(h), h)) - tF;
  let lo = 0.5;
  let hi = Math.min(tB, tF, M.sl - 8);
  const bracketed = W < tB + tF && hi > lo && g(lo) <= 0 && g(hi) >= 0;
  let h = Math.min(b.AH / 4, M.sl / 3);
  let ax = W / 2;
  let ok = false;
  if (bracketed) {
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (g(m) < 0) lo = m;
      else hi = m;
    }
    const hTry = (lo + hi) / 2;
    const axTry = axFor(hTry);
    const lenB = pathLen(capBack(axTry, hTry));
    const lenF = pathLen(capFront(W - axTry, hTry));
    if (Math.abs(lenB - tB) <= 0.01 && Math.abs(lenF - tF) <= 0.01) {
      h = hTry;
      ax = axTry;
      ok = true;
    }
  }
  const capB = capBack(ax, h);
  const capF = capFront(W - ax, h).map((s) => cubicShift(s, ax));
  const capLenB = pathLen(capB);
  const capLenF = pathLen(capF);
  const mid = W / 2;
  return {
    ok, W, h, a: ax - W / 2, wrist, len: M.sl, capB, capF, capLenB, capLenF,
    top: pt(ax, 0), Ub: pt(0, h), Uf: pt(W, h), Wb: pt(mid - wrist / 2, M.sl), Wf: pt(mid + wrist / 2, M.sl),
    elbowY: h + (M.sl - h) / 2 - 2,
  };
}
const cubicShift = (s: Seg, dx: number): Seg =>
  s.k === "L" ? s : cubic(add(s.a, pt(dx, 0)), add(s.c1, pt(dx, 0)), add(s.c2, pt(dx, 0)), add(s.b, pt(dx, 0)));

// ————————————————— چرت‌ها —————————————————
export interface Notch {
  p: P;
  /** بردار یکهٔ عمود رو به بیرون قطعه */
  n: P;
}
export const NOTCH_FRONT = [8];
export const NOTCH_BACK = [8, 9.2];

// ————————————————— الگوی کامل —————————————————
export interface Draft {
  M: Measures;
  E: Eases;
  S: Settings;
  fit: FitResult;
  b: Bodice;
  s: Sleeve;
  cutY: number;
  bottom: number;
  /** پهلو از زیر بغل تا لبهٔ برش */
  side: Seg[];
  sideFull: Seg[];
  edges: { back: Edge[]; front: Edge[]; sleeve: Edge[] };
  notches: { back: Notch[]; front: Notch[]; sleeve: Notch[] };
  maxSlope: number;
  /** وسط پشت برش‌خورده در لبهٔ پایین */
  cbCut: Seg[];
}

export function buildDraft(M: Measures, E: Eases, S: Settings): Draft {
  const fit: FitResult = S.fitArm
    ? fitArm(M, E, S)
    : { status: "off", ed: E.ed, target: M.ah, got: NaN, bracket: [NaN, NaN], iterations: 0 };
  const b = buildBodice(M, E, fit.ed, S);
  if (!S.fitArm) fit.got = b.AH;
  const s = buildSleeve(M, E, b);

  const lens = { shirt: M.shirt, dress: M.dress, hip: b.hipY, waist: b.bl };
  const cutY = Math.max(b.D + 4, lens[S.cut]);
  const bottom = Math.max(b.hipY, M.shirt, M.dress);
  const sideFull: Seg[] = [b.sideUp, b.sideLow];
  if (bottom > b.hipY + 1e-9) sideFull.push(line(b.Hp, pt(b.Hp.x, bottom)));
  const side = cutAtY(sideFull, cutY);
  const hemX = side[side.length - 1].b.x;

  const cbCut = cutAtY(b.cbSegs, cutY);
  const cbEnd = cbCut[cbCut.length - 1].b;
  const cbEdge: Edge = { kind: "side", segs: [...cbCut].reverse().map(reverse) };
  const body = (neck: Seg, a: P, k1: P, pk: P, k2: P, tip: P, arm: Seg[], dart: boolean, centre?: Edge): Edge[] => [
    { kind: "neck", segs: [neck] },
    { kind: "shoulder", segs: dart ? [line(a, k1), line(k1, pk), line(pk, k2), line(k2, tip)] : [line(a, tip)] },
    { kind: "armhole", segs: arm },
    { kind: "side", segs: side },
    { kind: "hem", segs: [line(pt(hemX, cutY), centre ? cbEnd : pt(0, cutY))] },
    centre ?? { kind: "fold", segs: [line(pt(0, cutY), neck.a)] },
  ];

  const armNotch = (arm: Seg[], ds: number[]): Notch[] => {
    const rev = [...arm].reverse().map(reverse);
    return ds.filter((d) => d < pathLen(rev) - 2).map((d) => {
      const q = atLength(rev, d);
      return { p: q.p, n: pt(-q.t.y, q.t.x) };
    });
  };
  const capNotch = (cap: Seg[], ds: number[], flip: boolean): Notch[] =>
    ds.filter((d) => d < pathLen(cap) - 2).map((d) => {
      const q = atLength(cap, d);
      return { p: q.p, n: flip ? pt(-q.t.y, q.t.x) : pt(q.t.y, -q.t.x) };
    });
  const capFrev = [...s.capF].reverse().map(reverse);

  const maxSlope = lowSideSlope(b.flare, M.wh);
  const notchB = NOTCH_BACK.filter((v) => v < Math.min(b.back.armLen, s.capLenB) - 2);
  const notchF = NOTCH_FRONT.filter((v) => v < Math.min(b.front.armLen, s.capLenF) - 2);

  return {
    M, E, S, fit, b, s, cutY, bottom, side, sideFull, maxSlope, cbCut,
    edges: {
      back: body(b.back.neck, b.back.N, b.back.k1, b.back.peak, b.back.k2, b.back.Sb, b.back.arm, E.sd > 0, b.cb > 0 ? cbEdge : undefined),
      front: body(b.front.neck, b.front.H, b.front.K, b.front.peak, b.front.K2, b.front.S, b.front.arm, b.bw > 0),
      sleeve: [
        { kind: "armhole", segs: [...s.capB, ...s.capF] },
        { kind: "side", segs: [line(s.Uf, s.Wf)] },
        { kind: "hem", segs: [line(s.Wf, s.Wb)] },
        { kind: "side", segs: [line(s.Wb, s.Ub)] },
      ],
    },
    notches: {
      back: armNotch(b.back.arm, notchB),
      front: armNotch(b.front.arm, notchF),
      sleeve: [
        ...capNotch(s.capB, notchB, false),
        ...capNotch(capFrev, notchF, true),
        { p: s.top, n: pt(0, -1) },
      ],
    },
  };
}

/** پهنای واقعی دوخته‌شدهٔ یک قطعه در تراز y: از خط وسط تا پهلو منهای پنس‌های بازِ همان تراز */
export function sewnWidth(d: Draft, piece: "back" | "front", y: number, withBustDart = false): number {
  const { b } = d;
  const edge = xAtY(d.sideFull, y) ?? b.Qb;
  const wDart = piece === "back" ? b.back.dart : b.front.dart;
  const bust = withBustDart && piece === "front" ? xOnLeg(b.front.K2, b.front.BP, y) - xOnLeg(b.front.K, b.front.BP, y) : 0;
  return edge - (piece === "back" ? cbGap(b, y) : 0) - waistGap(wDart, y, b.bl) - bust;
}

export function minRadius(segs: Seg[]): number {
  let k = 0;
  for (const s of segs) for (let i = 0; i <= 60; i++) k = Math.max(k, Math.abs(curvature(s, i / 60)));
  return k > 0 ? 1 / k : Infinity;
}
