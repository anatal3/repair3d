// بازتولید ادعاهای رسم الگو روی پایه (بدون تغییر کد)
import { buildBodice, buildDraft, fitArm, sewnWidth } from "./lib/core/draft.js";
import { buildScene } from "./lib/core/scene.js";
import { auditDraft, checkBody } from "./lib/core/audit.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S } from "./lib/core/fields.js";
import { rotate, at, pathLen } from "./lib/core/bezier.js";

const r2 = (v) => Math.round(v * 100) / 100;
const d0 = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S);
console.log("=== الگوی پیش‌فرض (bust 105, ah 49, ed 2.5) ===");
console.log("D =", r2(d0.b.D), " AH =", r2(d0.b.AH), " بدن ah =", DEFAULT_M.ah);
console.log("کاپ: h =", r2(d0.s.h), " نسبت =", r2((d0.s.h / d0.b.AH) * 100) + "%  شیب پهلو =", r2(d0.maxSlope) + "°");
console.log("ردیف‌های کنترل نهایی پیش‌فرض:");
for (const row of auditDraft(d0, buildScene(d0))) console.log(`  [${row.level}] ${row.label}: ${row.value} / هدف ${row.target}`);

// ——— ادعای B: کارور جلو با پنس بسته ———
console.log("\n=== ادعای B: کارور جلو با پنس بسته (چرخش وارون دور BP) ===");
for (const [name, M] of [["پیش‌فرض", DEFAULT_M], ["سینه ۱۲۲", { ...DEFAULT_M, bust: 122, chest: 42.5, back: 44, bps: 26, sbp: 35, waist: 98, hip: 138, ah: 55, neck: 44, arm: 42 }]]) {
  const d = buildDraft(M, DEFAULT_E, DEFAULT_S);
  const b = d.b;
  const CfClosed = rotate(b.front.C, b.front.BP, -b.theta);
  // پهنای واقعی روی منحنی بسته‌شده در تراز chestY
  const closedSegs = b.front.arm.map((s) => s.k === "L" ? s : { k: "C", a: rotate(s.a, b.front.BP, -b.theta), c1: rotate(s.c1, b.front.BP, -b.theta), c2: rotate(s.c2, b.front.BP, -b.theta), b: rotate(s.b, b.front.BP, -b.theta) });
  let xAtChest = null;
  for (const s of closedSegs) { for (let i = 0; i <= 400; i++) { const p = at(s, i / 400); if (Math.abs(p.y - b.chestY) < 0.05) { xAtChest = p.x; break; } } if (xAtChest !== null) break; }
  console.log(`${name}: chest ورودی=${M.chest}  Cf.xباز=${r2(b.front.C.x)}  chestGap=${r2(b.chestGap)}  ۲×(Cf.x−gap)=${r2(2 * (b.front.C.x - b.chestGap))} (چک برنامه)  بسته: ۲×Cf'= ${r2(2 * CfClosed.x)}  روی منحنی در تراز کارور: ${r2(2 * (xAtChest ?? NaN))}`);
}

// ——— ادعای C: حساسیت AH به جابه‌جایی D ———
console.log("\n=== ادعای C: اگر D از گودی یقه (nd) پایین شمرده شود ===");
for (const add of [0, 1.5, 2]) {
  const b = buildBodice(DEFAULT_M, DEFAULT_E, DEFAULT_E.ed + add);
  console.log(`D+${add}: D=${r2(b.D)} AH=${r2(b.AH)} (بدن ۴۹)`);
}
// جدول آلدریچ: armscye = bust/10 + 12.2 از پشت گردن؛ خط حلقه از بالای کادر = ۱٫۵ + آن + ۰٫۵
console.log("مقایسه با جدول کتاب (خط حلقه از بالای کادر، ed=۲٫۵):");
for (const bust of [80, 88, 96, 105, 116, 122]) {
  const M = { ...DEFAULT_M, bust };
  const app = buildBodice(M, DEFAULT_E, DEFAULT_E.ed).D;
  const book = 1.5 + (bust / 10 + 12.2) + 0.5;
  console.log(`  سینه ${bust}: برنامه ${r2(app)} | کتاب ${r2(book)} | اختلاف ${r2(app - book)}`);
}

// ——— منحنی حلقه تو می‌رود؟ (یافتهٔ high ردیف ۲۱) ———
console.log("\n=== فرورفتگی منحنی حلقه نسبت به خط پهنای پشت/کارور ===");
function scoop(b) {
  // کمینهٔ (x − xخط) روی قطعهٔ اول حلقه، بین سرشانه و نقطهٔ پهنا
  let worstB = 0, worstF = 0;
  const segB = b.back.arm[0];
  for (let i = 0; i <= 200; i++) { const p = at(segB, i / 200); worstB = Math.min(worstB, p.x - b.back.C.x); }
  const segF = b.front.arm[0];
  for (let i = 0; i <= 200; i++) { const p = at(segF, i / 200); worstF = Math.min(worstF, p.x - b.front.C.x); }
  return [r2(worstB), r2(worstF)];
}
console.log("پیش‌فرض [پشت، جلو]:", scoop(d0.b));
// جاروب بدن‌های باورپذیر (تصادفی ±۱۵٪ دانه ثابت)
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const vary = (base) => { const M = { ...DEFAULT_M }; for (const k of Object.keys(M)) if (typeof M[k] === "number") M[k] = Math.max(1, M[k] * (0.85 + 0.3 * rnd())); return M; };
let nSc = 0, worstAll = [0, 0], nCross = 0, nNaN = 0, nNotch = 0, nRed = 0, nNoWarnCross = 0;
const segInt = (p, p2, q, q2) => { const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y; const det = rx * sy - ry * sx; if (Math.abs(det) < 1e-12) return false; const dx = q.x - p.x, dy = q.y - p.y; const t = (dx * sy - dy * sx) / det, u = (dx * ry - dy * rx) / det; return t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4; };
function outlineSelfCross(d) {
  for (const piece of ["back", "front", "sleeve"]) {
    const segs = d.edges[piece].flatMap((e) => e.segs);
    const pts = [];
    for (const s of segs) { const k = s.k === "L" ? 1 : 32; let prev = s.a; for (let j = 1; j <= k; j++) { const cur = at(s, j / k); if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 1e-6) pts.push([prev, cur]); prev = cur; } }
    for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) { if (i === 0 && j === pts.length - 1) continue; if (segInt(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) return piece; }
  }
  return null;
}
const NB = 600;
for (let i = 0; i < NB; i++) {
  const M = vary();
  let d;
  try { d = buildDraft(M, DEFAULT_E, DEFAULT_S); } catch { nNaN++; continue; }
  const flat = JSON.stringify(d.b).includes("null");
  const [wb, wf] = scoop(d.b);
  worstAll = [Math.min(worstAll[0], wb), Math.min(worstAll[1], wf)];
  if (wb < -0.05 || wf < -0.05) nSc++;
  if (!Number.isFinite(d.b.AH) || !Number.isFinite(d.s.capLenB)) nNaN++;
  const cross = outlineSelfCross(d);
  const scene = buildScene(d);
  const rows = auditDraft(d, scene);
  const reds = rows.filter((r) => r.level === "bad").length;
  if (reds) nRed++;
  if (cross) { nCross++; if (!reds && !checkBody(d).length) nNoWarnCross++; }
  // شمارش چرت‌ها
  if (d.notches.back.length !== 2 || d.notches.sleeve.length !== 3) nNotch++;
}
console.log(`جاروب ${NB} بدن باورپذیر (±۱۵٪): فرورفتگی حلقه بدتر از ۰٫۵mm در ${nSc} بدن؛ بدترین [${worstAll}] سانت؛ خودمتقاطع: ${nCross}؛ NaN: ${nNaN}؛ چرت ناهماهنگ: ${nNotch}؛ دارای ردیف قرمز: ${nRed}؛ خودمتقاطعِ بدون هیچ پیام: ${nNoWarnCross}`);

// ——— خودمتقاطع در کل بازهٔ فرم (مثال mistral) ———
console.log("\n=== مثال‌های افراطی mistral ===");
for (const [name, M, E] of [
  ["سینه ۱۸۰ + گودی ۱۰", { ...DEFAULT_M, bust: 180 }, { ...DEFAULT_E, ed: 10 }],
  ["قد بالاتنه ۳۰ + گودی ۱۴", { ...DEFAULT_M, bl: 30 }, { ...DEFAULT_E, ed: 14 }],
  ["سینه ۶۰، باسن ۲۰۰، کمر ۴۵", { ...DEFAULT_M, bust: 60, hip: 200, waist: 45 }, DEFAULT_E],
]) {
  const d = buildDraft(M, E, DEFAULT_S);
  const rows = auditDraft(d, buildScene(d));
  console.log(`${name}: D=${r2(d.b.D)} bl=${M.bl} خودمتقاطع=${outlineSelfCross(d)} ردیف قرمز=[${rows.filter(r => r.level === "bad").map(r => r.label).join("، ") || "هیچ"}] پیام بدن=[${checkBody(d).map(c => c.msg).join(" ") || "هیچ"}]`);
}
console.log("\nتمام.");
