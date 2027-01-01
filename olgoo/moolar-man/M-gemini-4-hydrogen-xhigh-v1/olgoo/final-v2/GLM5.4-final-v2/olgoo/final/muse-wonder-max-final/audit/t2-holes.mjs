// طبقه‌بندی فرورفتگی حلقه، شمارش درست چرت‌ها، جاروب کل‌بازه برای خودمتقاطعِ بی‌پیام، زائدهٔ جای دوخت، راه‌پارچه
import { buildBodice, buildDraft, buildSleeve } from "./lib/core/draft.js";
import { buildScene } from "./lib/core/scene.js";
import { auditDraft, checkBody } from "./lib/core/audit.js";
import { seamPath } from "./lib/core/seam.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S, M_FIELDS, E_FIELDS } from "./lib/core/fields.js";
import { at, pt, dist, pathLen } from "./lib/core/bezier.js";

const r2 = (v) => Math.round(v * 100) / 100;
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// ——— فرورفتگی واقعی: پایین‌تر از کمینهٔ دو سر قطعهٔ اول حلقه ———
function bite(b) {
  const mB = Math.min(b.back.Sb.x, b.back.C.x), mF = Math.min(b.front.S.x, b.front.C.x);
  let wB = 0, wF = 0;
  for (let i = 0; i <= 300; i++) { const p = at(b.back.arm[0], i / 300); wB = Math.min(wB, p.x - mB); }
  for (let i = 0; i <= 300; i++) { const p = at(b.front.arm[0], i / 300); wF = Math.min(wF, p.x - mF); }
  return [wB, wF];
}
console.log("پیش‌فرض bite [پشت، جلو]:", bite(buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S).b).map(r2));
const vary = (f) => { const M = { ...DEFAULT_M }; for (const k of Object.keys(M)) if (typeof M[k] === "number") M[k] = Math.max(1, M[k] * (1 - f + 2 * f * rnd())); return M; };
let nBite = 0, worst = [0, 0], nBiteNoRed = 0;
for (let i = 0; i < 600; i++) {
  const d = buildDraft(vary(0.15), DEFAULT_E, DEFAULT_S);
  const [wb, wf] = bite(d.b);
  worst = [Math.min(worst[0], wb), Math.min(worst[1], wf)];
  if (wb < -0.1 || wf < -0.1) { nBite++; const rows = auditDraft(d, buildScene(d)); if (!rows.some(r => r.level === "bad")) nBiteNoRed++; }
}
console.log(`۶۰۰ بدن ±۱۵٪: گازگرفتگی حلقه >۱mm در ${nBite} بدن (بدون ردیف قرمز: ${nBiteNoRed})؛ بدترین [${worst.map(r2)}] سانت`);

// ——— چرت‌ها: شمارش همتاها ———
let nNotchBad = 0, nNotchBadRed = 0;
for (let i = 0; i < 600; i++) {
  const d = buildDraft(vary(0.15), DEFAULT_E, DEFAULT_S);
  const capB = d.notches.sleeve.filter((_, ix) => ix < 2).length; // ترتیب: پشت ۸ و ۹٫۲، بعد جلو، بعد نوک
  const mismatch = d.notches.back.length + d.notches.front.length + 1 !== d.notches.sleeve.length;
  if (mismatch) { nNotchBad++; if (auditDraft(d, buildScene(d)).some(r => r.level === "bad")) nNotchBadRed++; }
}
console.log(`چرت ناهماهنگ در بدن باورپذیر: ${nNotchBad} (با ردیف قرمز: ${nNotchBadRed})`);

// ——— جاروب کل بازهٔ فرم: خودمتقاطع، NaN، بی‌پیام ———
const segInt = (p, p2, q, q2) => { const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y; const det = rx * sy - ry * sx; if (Math.abs(det) < 1e-12) return false; const dx = q.x - p.x, dy = q.y - p.y; const t = (dx * sy - dy * sx) / det, u = (dx * ry - dy * rx) / det; return t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4; };
function crossOf(d) {
  for (const piece of ["back", "front", "sleeve"]) {
    const pts = [];
    for (const s of d.edges[piece].flatMap((e) => e.segs)) { const k = s.k === "L" ? 1 : 24; let prev = s.a; for (let j = 1; j <= k; j++) { const cur = at(s, j / k); if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 1e-6) pts.push([prev, cur]); prev = cur; } }
    for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) { if (i === 0 && j === pts.length - 1) continue; if (segInt(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) return piece; }
  }
  return null;
}
let nC = 0, nSilent = 0, nNan = 0, silentEx = null;
const randFull = () => {
  const M = {};
  for (const f of M_FIELDS) if (!f.optional) M[f.key] = f.min + rnd() * (f.max - f.min);
  M.hb = null;
  const E = {};
  for (const f of E_FIELDS) E[f.key] = f.min + rnd() * (f.max - f.min);
  return [M, E];
};
for (let i = 0; i < 800; i++) {
  const [M, E] = randFull();
  let d;
  try { d = buildDraft(M, E, DEFAULT_S); } catch { nNan++; continue; }
  if (!Number.isFinite(d.b.AH + d.s.capLenB + d.cutY)) { nNan++; continue; }
  const c = crossOf(d);
  if (c) {
    nC++;
    const rows = auditDraft(d, buildScene(d));
    if (!rows.some(r => r.level === "bad") && !checkBody(d).length) { nSilent++; silentEx ??= { M, E }; }
  }
}
console.log(`۸۰۰ ترکیب کل‌بازه: خودمتقاطع ${nC}؛ کاملاً بی‌پیام ${nSilent}؛ NaN/خطا ${nNan}`);
if (silentEx) console.log("مثال بی‌پیام:", JSON.stringify(silentEx.M), JSON.stringify(silentEx.E));

// ——— زائدهٔ خط برش در گوشهٔ زاپاس (seam whisker) ———
function whisker(path) {
  // نقطه‌ای که مسیر از آن برمی‌گردد: فاصلهٔ بیرون‌زدگی از پاره‌خط بین همسایه‌ها
  let worst = 0;
  const P = [];
  for (const s of path) { const k = s.k === "L" ? 1 : 40; for (let j = 0; j < k; j++) P.push(at(s, j / k)); }
  P.push(path[path.length - 1].b);
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i + 1], p = P[i];
    const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2)) : 0;
    worst = Math.max(worst, Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t)));
  }
  return worst;
}
let nW = 0, worstW = 0;
const S2 = { ...DEFAULT_S, seam: { on: true, main: 1.5, curve: 1, hem: 3 }, cut: "shirt" };
for (const shirt of [56, 60, 66, 73, 80]) {
  for (let i = 0; i < 60; i++) {
    const M = { ...vary(0.15), shirt };
    const d = buildDraft(M, DEFAULT_E, S2);
    for (const piece of ["back", "front"]) { const w = whisker(seamPath(d.edges[piece], S2.seam).path); if (w > 0.05) { nW++; worstW = Math.max(worstW, w); } }
  }
}
console.log(`زائدهٔ خط برش (>۰٫۵mm): ${nW} قطعه از ۶۰۰؛ بدترین ${r2(worstW)} سانت`);

// ——— راه‌پارچه بیرون از لبه (cut=waist) ———
let nG = 0, worstG = 0;
for (let i = 0; i < 200; i++) {
  const M = vary(0.15);
  const S3 = { ...DEFAULT_S, cut: "waist" };
  const d = buildDraft(M, DEFAULT_E, S3);
  const scene = buildScene(d);
  for (const it of scene.items) if (it.t === "path" && it.stroke === "grain" && it.piece !== "sleeve") {
    const endY = it.segs[0].b.y; // mm
    worstG = Math.max(worstG, endY / 10 - d.cutY); if (endY / 10 > d.cutY + 0.01) nG++;
  }
}
console.log(`راه‌پارچه پایین‌تر از لبهٔ برش (لبه=کمر): ${nG} مورد از ۴۰۰؛ بدترین ${r2(worstG)} سانت پایین‌تر`);
console.log("تمام.");
