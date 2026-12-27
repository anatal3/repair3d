// Does the armhole curve dip inside BOTH the shoulder tip and the across-back/chest point? usage: node t6_armhole.mjs <bundle>
import { load, segAt } from "./lib.mjs";
const T = await load(process.argv[2] ?? "final"); const { fields, draft: D, scene: SC, audit: AU } = T;
let seed = 777; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const plaus = (k) => { const M = {}; for (const f of fields.M_FIELDS) M[f.key] = f.optional ? null : Math.min(f.max, Math.max(f.min, Math.round(fields.DEFAULT_M[f.key] * (1 - k + rnd() * 2 * k) * 2) / 2)); return M; };
const minX = (segs) => { let m = { x: Infinity }; for (const q of segs) for (let t = 0; t <= 400; t++) { const p = segAt(q, t / 400); if (p.x < m.x) m = p; } return m; };
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 : v));
for (const k of [0, 0.05, 0.1, 0.15]) { let n = 0, tipInside = 0, dipB = 0, dipF = 0, worstB = 0, worstF = 0, ex = null, red = 0;
  for (let i = 0; i < (k ? 1500 : 1); i++) { const M = plaus(k); for (const fitArm of [false, true]) { const d = D.buildDraft({ ...fields.DEFAULT_M, ...M }, fields.DEFAULT_E, { ...fields.DEFAULT_S, fitArm }); const au = AU.auditDraft(d, SC.buildScene(d)); if (au.some((x) => x.level === "bad")) { red++; continue; } n++; const b = d.b;
    if (b.back.Sb.x < b.back.C.x) tipInside++;
    const mb = minX(b.back.arm), mf = minX(b.front.arm);
    const db = Math.min(b.back.Sb.x, b.back.C.x) - mb.x, df = Math.min(b.front.S.x, b.front.C.x) - mf.x;
    if (db > 0.02) { dipB++; if (db > worstB) { worstB = db; ex = { back: M.back, sh: M.sh, neck: M.neck, bust: M.bust, Sb: b.back.Sb, C: b.back.C, min: mb }; } }
    if (df > 0.02) { dipF++; worstF = Math.max(worstF, df); } } }
  console.log(`±${k * 100}%`, J({ drafts: n, skippedRed: red, shoulderTipInsideBackWidth: tipInside, curveDipsBack: dipB, worstBack_cm: worstB, curveDipsFront: dipF, worstFront_cm: worstF }), ex ? J(ex) : ""); }
