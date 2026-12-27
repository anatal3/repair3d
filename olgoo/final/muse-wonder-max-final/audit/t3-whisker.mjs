import { buildDraft } from "./lib/core/draft.js";
import { buildScene } from "./lib/core/scene.js";
import { auditDraft, checkBody } from "./lib/core/audit.js";
import { seamPath } from "./lib/core/seam.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S } from "./lib/core/fields.js";
import { at } from "./lib/core/bezier.js";
const r2 = (v) => Math.round(v * 100) / 100;
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

// زائدهٔ واقعی: مسیر دست‌کم ۳mm بیرون می‌رود و تقریباً به همان نقطه برمی‌گردد
function whiskerLen(path) {
  const P = [];
  for (const s of path) { const k = s.k === "L" ? 2 : 60; for (let j = 0; j < k; j++) P.push(at(s, j / k)); }
  P.push(path[path.length - 1].b);
  let worst = 0;
  for (let i = 0; i < P.length; i++) {
    // طول پیموده‌شده از i تا j و بیشترین فاصله از P[i]
    let travelled = 0, far = 0;
    for (let j = i + 1; j < P.length; j++) {
      travelled += Math.hypot(P[j].x - P[j - 1].x, P[j].y - P[j - 1].y);
      far = Math.max(far, Math.hypot(P[j].x - P[i].x, P[j].y - P[i].y));
      if (Math.hypot(P[j].x - P[i].x, P[j].y - P[i].y) < 0.02 && travelled > 0.3 && far > 0.25) worst = Math.max(worst, far);
      if (travelled > 3) break;
    }
  }
  return worst;
}
const S2 = { ...DEFAULT_S, seam: { on: true, main: 1.5, curve: 1, hem: 3 } };
let nW = 0, worstW = 0, tot = 0;
for (const cut of ["shirt", "dress", "hip", "waist"]) {
  for (let i = 0; i < 40; i++) {
    const M = { ...DEFAULT_M };
    for (const k of Object.keys(M)) if (typeof M[k] === "number") M[k] = Math.max(1, M[k] * (0.85 + 0.3 * rnd()));
    const S = { ...S2, cut };
    const d = buildDraft(M, DEFAULT_E, S);
    for (const piece of ["back", "front", "sleeve"]) { tot++; const w = whiskerLen(seamPath(d.edges[piece], S.seam).path); if (w > 0.03) { nW++; worstW = Math.max(worstW, w); } }
  }
}
console.log(`زائدهٔ رفت‌وبرگشتی خط برش: ${nW} از ${tot} قطعه؛ بدترین ${r2(worstW)} سانت`);

// مثال خودِ Fable: پیش‌فرض، جای دوخت روشن، قد شومیز ۵۶
const dEx = buildDraft({ ...DEFAULT_M, shirt: 56 }, DEFAULT_E, S2);
for (const piece of ["back", "front"]) console.log(`مثال Fable (${piece}): زائده ${r2(whiskerLen(seamPath(dEx.edges[piece], S2.seam).path))} سانت`);

// مورد بی‌پیام خودمتقاطع: چه هشدارهایی دارد؟
const exM = {"bust":148.77,"waist":82.06,"hip":80.28,"neck":38.83,"ah":58.68,"arm":19.16,"wrist":14.2,"back":35.4,"chest":40.64,"bps":35.17,"sh":8.92,"bl":56.53,"sbp":40.53,"wh":29.01,"dress":148.77,"shirt":78.5,"sl":71.41,"hb":null};
const exE = {"eb":38.33,"ew":59.3,"eh":14.67,"ea":20.44,"ec":15.46,"ed":9.67,"cap":5.2,"dw":5.83,"sd":0.97,"bd":6.89,"nd":5.89,"fd":8.5};
const dx = buildDraft(exM, exE, DEFAULT_S);
console.log("سطوح ردیف‌های مثال بی‌پیام:", auditDraft(dx, buildScene(dx)).map(r => `${r.label}:${r.level}`).join(" | "));
console.log("پیام‌های بدن:", checkBody(dx).length);
