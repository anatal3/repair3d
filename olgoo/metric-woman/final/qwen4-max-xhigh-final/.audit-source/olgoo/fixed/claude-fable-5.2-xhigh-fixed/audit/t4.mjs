// فاز: بدن‌های باورپذیر و کل‌بازه؛ خطای بی‌صدا = سنجش مستقل خراب، بدون ردیف قرمز و بدون پیام ناسازگاری
import { measure, poly } from "./t2.mjs";
import { seamCheck } from "./t3.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const F = L.fields;
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const selfX = (segs) => { const pts = poly(segs, 30); const S = []; for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i].x - pts[i-1].x, pts[i].y - pts[i-1].y) > 1e-9) S.push([pts[i - 1], pts[i]]); let c = 0; const ccw = (a, b, q) => (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
  for (let i = 0; i < S.length; i++) for (let j = i + 2; j < S.length; j++) { if (i === 0 && j >= S.length - 2) continue; const [a, b] = S[i], [p, q] = S[j]; if (ccw(a, b, p) * ccw(a, b, q) < -1e-9 && ccw(p, q, a) * ccw(p, q, b) < -1e-9) c++; } return c; };
const mode = process.argv[2] ?? "plausible"; const N = +(process.argv[3] ?? 600);
const stat = { n: 0, nan: 0, bad: 0, body: 0, silent: {}, loud: {}, examples: [] };
for (let i = 0; i < N; i++) {
  const M = {}, E = {};
  for (const f of F.M_FIELDS) { if (f.key === "hb") { M.hb = rnd() < 0.3 ? (mode === "plausible" ? null : f.min + rnd() * (f.max - f.min)) : null; continue; } M[f.key] = mode === "plausible" ? Math.min(f.max, Math.max(f.min, F.DEFAULT_M[f.key] * (0.85 + 0.3 * rnd()))) : f.min + rnd() * (f.max - f.min); }
  if (mode === "plausible") { const k = 0.8 + 0.4 * rnd(); for (const key of ["bust", "waist", "hip", "ah", "arm", "back", "chest"]) M[key] = Math.min(F.M_FIELDS.find((f) => f.key === key).max, M[key] * k); if (M.hb === null && rnd() < 0.25) M.hb = M.bust - 3 - 6 * rnd(); }
  for (const f of F.E_FIELDS) E[f.key] = mode === "plausible" ? (rnd() < 0.5 ? F.DEFAULT_E[f.key] : Math.min(f.max, Math.max(f.min, F.DEFAULT_E[f.key] + (rnd() - 0.5) * 2))) : f.min + rnd() * (f.max - f.min);
  const S = { fitArm: rnd() < 0.5, cbSeam: rnd() < 0.5, cbMax: 2, cut: ["shirt", "dress", "hip", "waist"][Math.floor(rnd() * 4)], seam: { on: rnd() < 0.5, main: 1.5, curve: 1, hem: 3 } };
  let m; try { m = measure({ M, E, S }); } catch (e) { stat.silent.crash = (stat.silent.crash ?? 0) + 1; continue; }
  const { r, D } = m; stat.n++;
  const scene = L.scene.buildScene(D); const audit = L.audit.auditDraft(D, scene); const body = L.audit.checkBody(D);
  const loud = audit.some((a) => a.level === "bad") || body.length > 0;
  if (audit.some((a) => a.level === "bad")) stat.bad++; if (body.length) stat.body++;
  const fails = [];
  if (!scene.items.every((it) => it.t === "path" ? it.segs.every((s) => [s.a, s.b].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) : Number.isFinite(it.p.x) && Number.isFinite(it.p.y))) fails.push("nan");
  if (Math.abs(r.shBackSewn - r.shFrontSewn) > 0.05) fails.push("shoulder");
  if (r.ok && (Math.abs(r.easeB - r.easeTarget[0]) > 0.05 || Math.abs(r.easeF - r.easeTarget[1]) > 0.05)) fails.push("ease");
  if (!r.ok) fails.push("sleeveNotOk");
  if (Math.abs(r.girthBust - r.bustTarget) > 0.05) fails.push("bust");
  if (Math.abs(r.girthWaist - r.waistTarget) > 0.05) fails.push("waist");
  if (Math.abs(r.girthHip - r.hipTarget) > 0.05) fails.push("hip");
  if (Math.abs(r.sideBack - r.sideFront) > 0.01) fails.push("side");
  const nb = r.notchBackArm.length, nf = r.notchFrontArm.length, sb = r.notchSleeve.filter((x) => x.startsWith("پشت")).length, sf = r.notchSleeve.filter((x) => x.startsWith("جلو")).length - 1;
  if (nb !== sb || nf !== sf) fails.push("notchCount");
  for (const p of ["back", "front", "sleeve"]) if (selfX(D.edges[p].flatMap((e) => e.segs))) fails.push("selfX-" + p);
  if (S.seam.on) { try { for (const row of seamCheck({ M, E, S })) { if (row.selfX && !row.tight) fails.push("cutSelfX-" + row.piece); if (row.gap > 1e-6) fails.push("cutOpen"); if (row.edges.some((e) => e.includes("<<<") && !e.startsWith("shoulder") && !e.startsWith("hem"))) fails.push("cutWidth-" + row.piece); } } catch (e) { fails.push("seamCrash"); } }
  if (D.b.back.dart.w > 0.01 && (D.b.back.dart.x - D.b.back.dart.w / 2 < 0.3)) fails.push("dartOverCB");
  for (const f of fails) { const t = loud ? stat.loud : stat.silent; t[f] = (t[f] ?? 0) + 1; }
  if (!loud && fails.length && stat.examples.length < 6) stat.examples.push({ fails, M: Object.fromEntries(Object.entries(M).map(([k, v]) => [k, v === null ? null : +v.toFixed(1)])), E: Object.fromEntries(Object.entries(E).map(([k, v]) => [k, +v.toFixed(1)])), S, audit: audit.filter((a) => a.level !== "ok").map((a) => a.id + ":" + a.level) });
}
console.log(mode, JSON.stringify(stat, null, 1).slice(0, 6000));
