/**
 * مولد مجموعه‌اندازه‌ها با بذر ثابت.
 * بازه‌ها همان حدّاقل و حدّاکثر پنجرهٔ ورودی برنامه است؛ ۳۰٪ موارد به‌صورت عمدی به لبه‌ها چسبانده می‌شود.
 */
import { clamp, rng } from "./geom.mjs";

export const MRANGE = {
  bust: [60, 180], waist: [45, 180], hip: [60, 200], neck: [28, 60], ah: [28, 80], arm: [18, 65],
  wrist: [11, 32], back: [24, 60], chest: [22, 58], bps: [12, 36], sh: [8, 20], bl: [30, 60],
  sbp: [18, 48], wh: [12, 36], dress: [40, 160], shirt: [40, 160], sl: [20, 80], hb: [58, 170],
};
export const ERANGE = {
  eb: [0, 40], ew: [0, 60], eh: [0, 50], ea: [0, 25], ec: [0, 25], ed: [-3, 14],
  cap: [0, 6], dw: [-4, 6], sd: [0, 3], bd: [-4, 8], nd: [0.5, 6], fd: [-2, 12],
};

const u = (r, a, b) => a + (b - a) * r();
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

function body(r, extreme) {
  const bust = extreme ? pick(r, [60, 61, 178, 180]) : u(r, 62, 175);
  const bl = extreme ? pick(r, [30, 31, 59, 60]) : u(r, 32, 58);
  const waist = clamp(bust * u(r, 0.6, 0.95), MRANGE.waist[0], MRANGE.waist[1]);
  const hip = clamp(bust * u(r, 0.85, 1.35), MRANGE.hip[0], MRANGE.hip[1]);
  const out = {
    bust: round1(bust),
    waist: round1(waist),
    hip: round1(hip),
    neck: round1(clamp(bust * u(r, 0.3, 0.4), ...MRANGE.neck)),
    ah: round1(clamp(bust * u(r, 0.4, 0.55), ...MRANGE.ah)),
    arm: round1(clamp(bust * u(r, 0.3, 0.42), ...MRANGE.arm)),
    wrist: round1(clamp(bust * u(r, 0.16, 0.24), ...MRANGE.wrist)),
    back: round1(clamp(bust * u(r, 0.32, 0.44), ...MRANGE.back)),
    chest: round1(clamp(bust * u(r, 0.3, 0.4), ...MRANGE.chest)),
    bps: round1(clamp(bust * u(r, 0.18, 0.27), ...MRANGE.bps)),
    sh: round1(clamp(bl * u(r, 0.26, 0.4), ...MRANGE.sh)),
    bl: round1(bl),
    sbp: round1(clamp(bl * u(r, 0.62, 0.85), ...MRANGE.sbp)),
    wh: round1(clamp(bl * u(r, 0.5, 0.72), ...MRANGE.wh)),
    sl: round1(clamp(bl * u(r, 1.1, 1.6), ...MRANGE.sl)),
    shirt: round1(clamp(bl * u(r, 1.4, 1.9), ...MRANGE.shirt)),
    dress: round1(clamp(bl * u(r, 1.5, 2.1), ...MRANGE.dress)),
    hb: r() < 0.45 ? round1(clamp(bust - u(r, 0, 28), ...MRANGE.hb)) : null,
  };
  if (extreme) {
    const keys = ["bust", "waist", "hip", "neck", "ah", "arm", "back", "chest", "bps", "sh", "bl", "sbp", "wh", "sl"];
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const k = pick(r, keys);
      const [lo, hi] = MRANGE[k];
      out[k] = round1(r() < 0.5 ? lo : hi);
    }
    // سرشانه تا نوک سینه نباید از نصف قد بالاتنه کمتر باشد؛ این دو را با هم لبه می‌گیریم
    if (r() < 0.3) out.sbp = round1(r() < 0.5 ? MRANGE.sbp[0] : Math.max(MRANGE.sbp[0], out.bl * 0.52));
  }
  return out;
}

const round1 = (v) => Math.round(v * 10) / 10;

function eases(r, extreme) {
  const e = {};
  for (const k of Object.keys(ERANGE)) {
    const [lo, hi] = ERANGE[k];
    e[k] = extreme && r() < 0.25 ? (r() < 0.5 ? lo : hi) : round1(u(r, lo, Math.max(lo, hi - 0.1)));
  }
  return e;
}

function settings(r, withSeam) {
  const on = withSeam ?? r() < 0.5;
  return {
    fitArm: r() < 0.5,
    cbSeam: r() < 0.5,
    cbMax: round1(u(r, 0, 4)),
    seam: { on, main: round1(u(r, 0.6, 2.5)), curve: round1(u(r, 0.5, 1.4)), hem: r() < 0.15 ? 0 : round1(u(r, 1.5, 4)) },
    cut: pick(r, ["shirt", "dress", "hip", "waist"]),
  };
}

/** n مجموعهٔ اندازه؛ با بذر ثابت، با حالت‌های لبه‌ای و با و بدون جای دوخت */
export function makeCases(n, seed = 20260117) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const extreme = r() < 0.3;
    const M = body(r, extreme);
    const E = eases(r, extreme);
    out.push({ i, M, E, S: settings(r, null) });
  }
  return out;
}

/** همان مجموعه با جای دوخت اجباری (برای آزمون خط برش) */
export function withSeam(cases) {
  return cases.map((c) => ({
    ...c,
    S: { ...c.S, seam: { ...c.S.seam, on: true, main: Math.max(0.8, c.S.seam.main), curve: Math.max(0.5, c.S.seam.curve), hem: c.S.seam.hem || 3 } },
  }));
}

/** همان مجموعه بدون جای دوخت */
export function withoutSeam(cases) {
  return cases.map((c) => ({ ...c, S: { ...c.S, seam: { ...c.S.seam, on: false } } }));
}
