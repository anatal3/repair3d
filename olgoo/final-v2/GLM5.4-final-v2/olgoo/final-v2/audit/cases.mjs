/**
 * مولد مجموعه‌اندازه‌ها با seed ثابت. همین فهرست برای هر دو نسخه (پایه و نهایی) به کار می‌رود.
 * هر مجموعه دو بار اجرا می‌شود: بدون جای دوخت و با جای دوخت.
 */

/** محدودهٔ ورودی هر فیلد (برابر با کمینه و بیشینهٔ فرم برنامه) */
export const RANGE = {
  neck: [28, 60], back: [24, 60], chest: [22, 58], bps: [12, 36], ah: [28, 80], arm: [18, 65], wrist: [11, 32], hb: [58, 170],
  bust: [60, 180], waist: [45, 180], hip: [60, 200], sh: [8, 20], bl: [30, 60], sbp: [18, 48], wh: [12, 36],
  dress: [40, 160], shirt: [40, 160], sl: [20, 80],
  eb: [0, 40], ew: [0, 60], eh: [0, 50], ea: [0, 25], ec: [0, 25], ed: [-3, 14], cap: [0, 6], dw: [-4, 6], sd: [0, 3],
  bd: [-4, 8], nd: [0.5, 6], fd: [-2, 12],
};
const MKEYS = ["neck", "back", "chest", "bps", "ah", "arm", "wrist", "bust", "waist", "hip", "sh", "bl", "sbp", "wh", "dress", "shirt", "sl"];
const EKEYS = Object.keys(RANGE).filter((k) => !MKEYS.includes(k) && k !== "hb");

export const DEFAULT = {
  M: { neck: 41, back: 39, chest: 36, bps: 23, ah: 49, sbp: 32, bust: 105, waist: 85, hip: 123, sh: 14, arm: 37, wrist: 19, wh: 27, bl: 44, shirt: 73, sl: 60, dress: 70, hb: null },
  E: { eb: 10, ew: 6, eh: 8, ed: 2.5, ea: 5, dw: 1, ec: 5, cap: 2, nd: 2, fd: 0, sd: 1.5, bd: 0 },
  S: { fitArm: false, cbSeam: false, cbMax: 2, seam: { on: false, main: 1.5, curve: 1, hem: 3 }, cut: "shirt" },
};

/** mulberry32 */
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const u = (lo, hi) => lo + (hi - lo) * next();
  const pick = (arr) => arr[Math.floor(next() * arr.length)];
  const gauss = () => {
    let s = 0;
    for (let i = 0; i < 5; i++) s += next();
    return (s - 2.5) / Math.sqrt(5 / 12);
  };
  return { next, u, pick, gauss };
}

const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/**
 * @param n تعداد مجموعه‌اندازه‌ها
 * @param seed
 * @returns {{ id:number, kind:string, M:object, E:object, S:object, seam:object }[]}
 */
export function makeCases(n = 2000, seed = 20260101) {
  const R = rng(seed);
  const out = [];
  const uniformAll = () => {
    const M = {};
    for (const k of MKEYS) M[k] = r2(R.u(...RANGE[k]));
    M.hb = R.next() < 0.12 ? r2(R.u(...RANGE.hb)) : null;
    const E = {};
    for (const k of EKEYS) E[k] = r2(R.u(...RANGE[k]));
    return { M, E };
  };
  const extremeAll = () => {
    const M = {};
    for (const k of MKEYS) {
      const [lo, hi] = RANGE[k];
      M[k] = R.pick([lo, hi, r2(lo + (hi - lo) * 0.02), r2(hi - (hi - lo) * 0.02)]);
    }
    M.hb = R.next() < 0.4 ? R.pick(RANGE.hb) : null;
    const E = {};
    for (const k of EKEYS) E[k] = R.pick(RANGE[k]);
    return { M, E };
  };
  const realistic = () => {
    const M = {};
    const base = DEFAULT.M;
    for (const k of MKEYS) {
      const sd = ["bps", "sh", "sbp", "neck", "back", "chest", "wh", "bl"].includes(k) ? 0.07 : 0.11;
      M[k] = r2(clamp(base[k] * Math.exp(R.gauss() * sd), RANGE[k]));
    }
    M.hip = r2(clamp(M.waist * R.u(1.15, 1.5), RANGE.hip));
    M.waist = r2(Math.min(M.waist, M.bust * R.u(0.62, 0.95)));
    M.hb = R.next() < 0.2 ? r2(clamp(M.bust - R.u(5, 15), RANGE.hb)) : null;
    M.shirt = r2(clamp(Math.max(M.shirt, M.bl + M.wh * 0.5), RANGE.shirt));
    M.dress = r2(clamp(Math.max(M.dress, M.shirt), RANGE.dress));
    const E = {};
    for (const k of EKEYS) E[k] = r2(clamp(DEFAULT.E[k] * (1 + R.gauss() * 0.35), RANGE[k]));
    return { M, E };
  };
  const targeted = () => {
    const c = realistic();
    const M = c.M;
    const E = c.E;
    const set = (o) => Object.assign(M, o);
    switch (R.pick(["dyf", "dyf", "hb", "narrowSh", "narrowSh", "bigHip", "bigDart", "deepAh", "longSl", "smallBust"])) {
      case "dyf":
        set({ bust: r2(R.u(150, 180)), sh: r2(R.u(8, 10.5)), neck: r2(R.u(30, 46)) });
        E.ed = r2(R.u(6, 14));
        M.hb = null;
        break;
      case "hb":
        M.hb = r2(R.u(140, 170));
        set({ sh: r2(R.u(8, 12)) });
        break;
      case "narrowSh":
        set({ sh: r2(R.u(8, 11)), back: r2(R.u(42, 60)), chest: r2(R.u(42, 58)), neck: r2(R.u(28, 42)) });
        break;
      case "bigHip":
        set({ hip: r2(R.u(160, 200)), waist: r2(R.u(45, 75)) });
        E.eh = r2(R.u(20, 50));
        break;
      case "bigDart":
        set({ bust: r2(R.u(125, 180)), bps: r2(R.u(12, 20)), sbp: r2(R.u(22, 32)) });
        E.bd = r2(R.u(4, 8));
        M.hb = R.next() < 0.5 ? r2(R.u(58, 100)) : null;
        break;
      case "deepAh":
        set({ ah: r2(R.pick([RANGE.ah[0], RANGE.ah[1]])), bust: r2(R.u(60, 180)) });
        break;
      case "longSl":
        set({ sl: r2(R.u(20, 30)), arm: r2(R.u(50, 65)), wrist: r2(R.u(25, 32)) });
        E.ea = r2(R.u(15, 25));
        break;
      default:
        set({ bust: r2(R.u(60, 80)), hip: r2(R.u(60, 90)), waist: r2(R.u(45, 62)), sh: r2(R.u(16, 20)) });
    }
    for (const k of MKEYS) M[k] = r2(clamp(M[k], RANGE[k]));
    if (M.hb !== null) M.hb = r2(clamp(M.hb, RANGE.hb));
    for (const k of EKEYS) E[k] = r2(clamp(E[k], RANGE[k]));
    return c;
  };

  for (let i = 0; i < n; i++) {
    const roll = R.next();
    const kind = roll < 0.2 ? "realistic" : roll < 0.65 ? "broad" : roll < 0.9 ? "extreme" : "targeted";
    const { M, E } = kind === "realistic" ? realistic() : kind === "broad" ? uniformAll() : kind === "extreme" ? extremeAll() : targeted();
    const S = {
      fitArm: R.next() < 0.4,
      cbSeam: R.next() < 0.3,
      cbMax: r2(R.u(0, 4)),
      seam: { on: false, main: 1.5, curve: 1, hem: 3 },
      cut: kind === "realistic" ? R.pick(["shirt", "shirt", "shirt", "dress", "dress", "hip", "waist"]) : R.pick(["shirt", "dress", "hip", "waist"]),
    };
    const seam = { on: true, main: r2(R.u(0.6, 2.5)), curve: r2(R.u(0.4, 2)), hem: r2(R.u(1.5, 6)) };
    out.push({ id: i, kind, M, E, S, seam });
  }
  return out;
}

export const withSeam = (c, on) => ({ ...c, S: { ...c.S, seam: on ? c.seam : { ...c.S.seam, on: false } } });
