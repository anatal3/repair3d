// خط برش در بدن‌های باورپذیر: هر جا پهنای جای دوخت غلط است، کدام لبه و چرا؟
import { seamCheck } from "./t3.mjs";
import { measure } from "./t2.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs"); const F = L.fields;
let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
let n = 0, hits = 0; const kinds = {}; const ex = [];
for (let i = 0; i < 700; i++) {
  const M = {}; for (const f of F.M_FIELDS) { if (f.key === "hb") { M.hb = null; continue; } M[f.key] = Math.min(f.max, Math.max(f.min, F.DEFAULT_M[f.key] * (0.92 + 0.16 * rnd()))); }
  const k = 0.8 + 0.4 * rnd(); for (const key of ["bust", "waist", "hip", "ah", "arm", "back", "chest", "neck"]) M[key] = Math.min(F.M_FIELDS.find((f) => f.key === key).max, M[key] * (key === "neck" ? 0.9 + 0.2 * (k - 0.8) / 0.4 : k));
  const cut = ["shirt", "dress", "hip", "waist"][i % 4]; if (i % 5 === 0) M.shirt = M.bl + 3 + rnd() * (M.wh - 3);
  const S = { fitArm: i % 2 === 0, cbSeam: i % 3 === 0, cbMax: 2, cut, seam: { on: true, main: [1, 1.5, 2][i % 3], curve: [0.6, 1][i % 2], hem: [0, 2, 3, 4][(i >> 2) % 4] } };
  const o = { M, E: {}, S }; const { D } = measure(o); const scene = L.scene.buildScene(D); const audit = L.audit.auditDraft(D, scene); const body = L.audit.checkBody(D);
  n++; const rows = seamCheck(o);
  for (const r of rows) { const badE = r.edges.filter((e) => e.includes("<<<") && !e.startsWith("shoulder") && !e.startsWith("hem")); const spur = r.cutBottom - (r.hemY + S.seam.hem);
    if (badE.length || r.selfX || r.gap > 1e-6 || spur > 0.01) { hits++; const key = (badE.map((e) => e.split("#")[0]).join("+") || "") + (r.selfX ? " selfX" : "") + (spur > 0.01 ? " spurBelowHem" : "") + (audit.some((a) => a.level === "bad") ? " [audit bad: " + audit.filter((a) => a.level === "bad").map((a) => a.id).join(",") + "]" : "") + (body.length ? " [body]" : ""); kinds[key] = (kinds[key] ?? 0) + 1;
      if (ex.length < 5 && !audit.some((a) => a.level === "bad") && !body.length && (badE.length || r.selfX)) ex.push({ piece: r.piece, edges: badE, selfX: r.selfX, spur: +spur.toFixed(3), cut, seam: S.seam, cutY: +D.cutY.toFixed(2), bl: +D.b.bl.toFixed(2), hipY: +D.b.hipY.toFixed(2), D: +D.b.D.toFixed(2), M: Object.fromEntries(Object.entries(M).map(([k2, v]) => [k2, v === null ? null : +v.toFixed(1)])) }); } }
}
console.log("patterns", n, "piece-rows with a cut-line issue", hits); console.log(JSON.stringify(kinds, null, 1)); console.log(JSON.stringify(ex, null, 0).slice(0, 3500));
