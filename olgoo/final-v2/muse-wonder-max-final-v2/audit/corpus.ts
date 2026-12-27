/**
 * پیکرهٔ اندازه‌ها: مولد تصادفی با بذر ثابت + حالت‌های حدی.
 * همهٔ مقدارها داخل بازهٔ مجاز فیلدهای خود برنامه‌اند، یعنی هر مجموعه از راه رابط کاربری قابل ورود است.
 */
export interface Measures {
  neck: number; back: number; chest: number; bps: number; ah: number; sbp: number;
  bust: number; waist: number; hip: number; sh: number; arm: number; wrist: number;
  wh: number; bl: number; shirt: number; sl: number; dress: number; hb: number | null;
}
export interface Eases {
  eb: number; ew: number; eh: number; ed: number; ea: number; dw: number;
  ec: number; cap: number; nd: number; fd: number; sd: number; bd: number;
}
export interface Case {
  name: string;
  M: Measures;
  E: Eases;
}

/** مولد شبه‌تصادفی قطعی (mulberry32) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const R = (r: () => number, lo: number, hi: number) => lo + r() * (hi - lo);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** بدن‌های محتمل: اندازه‌ها به هم گره خورده‌اند، مثل آدم واقعی */
function plausible(r: () => number): Measures {
  const bust = R(r, 78, 162);
  const waist = Math.max(46, bust - R(r, 6, 40));
  const hip = clamp(waist + R(r, 2, 44), 58, 198);
  const neck = clamp(29 + (bust - 80) * 0.1 + R(r, -2, 3.5), 28, 56);
  const back = clamp(bust * 0.355 + R(r, -3.5, 3.5), 24, 58);
  const chest = clamp(back - R(r, -1, 7), 22, 56);
  const bps = clamp(14 + (bust - 80) * 0.095 + R(r, -2.5, 2.5), 12, 35);
  const ah = clamp(bust * 0.44 + R(r, -5, 5), 28, 78);
  const sbp = clamp(23 + (bust - 80) * 0.075 + R(r, -3, 3), 18, 46);
  const sh = clamp(11 + (bust - 80) * 0.022 + R(r, -1.6, 1.6), 8.2, 19);
  const arm = clamp(23 + (bust - 80) * 0.17 + R(r, -3.5, 3.5), 18, 62);
  const wrist = clamp(arm * 0.52 + R(r, -1.6, 1.6), 11, 30);
  const wh = R(r, 15, 32);
  const bl = clamp(35 + (bust - 80) * 0.03 + R(r, -3, 4), 30, 55);
  const sl = clamp(52 + (bl - 40) * 0.5 + R(r, -4, 6), 30, 78);
  return {
    neck: r2(neck), back: r2(back), chest: r2(chest), bps: r2(bps), ah: r2(ah), sbp: r2(sbp),
    bust: r2(bust), waist: r2(waist), hip: r2(hip), sh: r2(sh), arm: r2(arm), wrist: r2(wrist),
    wh: r2(wh), bl: r2(bl), shirt: r2(bl + R(r, 14, 55)), sl: r2(sl), dress: r2(bl + R(r, 8, 80)),
    hb: r() < 0.5 ? null : r2(clamp(bust - R(r, 3, 20), 58, 169)),
  };
}

function eases(r: () => number): Eases {
  return {
    eb: r2(R(r, 0, 22)), ew: r2(R(r, 0, 24)), eh: r2(R(r, 0, 20)), ed: r2(R(r, -2, 8)),
    ea: r2(R(r, 0, 12)), dw: r2(R(r, -4, 6)), ec: r2(R(r, 0, 12)), cap: r2(R(r, 0, 6)),
    nd: r2(R(r, 0.5, 6)), fd: r2(R(r, -2, 10)), sd: r2(R(r, 0, 3)), bd: r2(R(r, -4, 8)),
  };
}

/** کران‌های فیلدها (همان min/max فرم ورودی برنامه) */
const BOUNDS: Record<keyof Measures, [number, number]> = {
  neck: [28, 60], back: [24, 60], chest: [22, 58], bps: [12, 36], ah: [28, 80], sbp: [18, 48],
  bust: [60, 180], waist: [45, 180], hip: [60, 200], sh: [8, 20], arm: [18, 65], wrist: [11, 32],
  wh: [12, 36], bl: [30, 60], shirt: [40, 160], sl: [20, 80], dress: [40, 160], hb: [58, 170],
};
const E_BOUNDS: Record<keyof Eases, [number, number]> = {
  eb: [0, 40], ew: [0, 60], eh: [0, 50], ed: [-3, 14], ea: [0, 25], dw: [-4, 6],
  ec: [0, 25], cap: [0, 6], nd: [0.5, 6], fd: [-2, 12], sd: [0, 3], bd: [-4, 8],
};

/** هر فیلد مستقل و یکنواخت در کران خودش: ناسازگار و خشن، برای فشار آوردن به حل‌کننده‌ها */
function extreme(r: () => number): Case {
  const M = {} as Measures;
  (Object.keys(BOUNDS) as (keyof Measures)[]).forEach((k) => {
    const [lo, hi] = BOUNDS[k];
    M[k] = r2(R(r, lo, hi)) as never;
  });
  if (r() < 0.5) M.hb = null;
  const E = {} as Eases;
  (Object.keys(E_BOUNDS) as (keyof Eases)[]).forEach((k) => {
    const [lo, hi] = E_BOUNDS[k];
    E[k] = r2(R(r, lo, hi));
  });
  return { name: "extreme", M, E };
}

export function buildCorpus(seed = 20240817, nPlausible = 1600, nExtreme = 400): Case[] {
  const r = rng(seed);
  const out: Case[] = [];
  out.push({
    name: "default",
    M: { neck: 41, back: 39, chest: 36, bps: 23, ah: 49, sbp: 32, bust: 105, waist: 85, hip: 123, sh: 14, arm: 37, wrist: 19, wh: 27, bl: 44, shirt: 73, sl: 60, dress: 70, hb: null },
    E: { eb: 10, ew: 6, eh: 8, ed: 2.5, ea: 5, dw: 1, ec: 5, cap: 2, nd: 2, fd: 0, sd: 1.5, bd: 0 },
  });
  for (let i = 0; i < nPlausible; i++) out.push({ name: `p${i}`, M: plausible(r), E: eases(r) });
  // نسخهٔ سختِ بدن‌های محتمل: سینهٔ درشت با سرشانهٔ کوتاه و برعکس
  for (let i = 0; i < 120; i++) {
    const M = plausible(r);
    if (i % 3 === 0) { M.sh = r2(R(r, 8, 10.5)); M.bust = r2(Math.max(M.bust, R(r, 120, 180))); M.hb = null; }
    if (i % 3 === 1) { M.wrist = r2(Math.min(32, M.arm + R(r, 0, 6))); M.waist = r2(Math.min(180, M.hip + R(r, 0, 15))); }
    if (i % 3 === 2) { M.back = r2(Math.min(58, M.chest + R(r, 8, 20))); M.sbp = r2(Math.min(46, M.bl * R(r, 0.9, 1.02))); }
    out.push({ name: `hard${i}`, M, E: eases(r) });
  }
  for (let i = 0; i < nExtreme; i++) out.push({ ...extreme(r), name: `x${i}` });
  return out;
}
