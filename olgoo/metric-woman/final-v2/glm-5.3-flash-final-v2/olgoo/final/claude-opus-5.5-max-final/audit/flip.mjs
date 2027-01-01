const B = await import("./lib-base.mjs"), F = await import("./lib-final.mjs");
let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const M0 = B.fields.DEFAULT_M, E0 = B.fields.DEFAULT_E, S0 = B.fields.DEFAULT_S; const tally = {}, back = {}; let n = 0, hookOnly = 0, changedSame = 0;
for (let i = 0; i < 1000; i++) {
  const M = { ...M0 }; const g = 0.78 + 0.5 * rnd(), h = 0.9 + 0.2 * rnd();
  for (const k of ["bust", "waist", "hip", "neck", "ah", "arm", "wrist", "back", "chest", "bps"]) M[k] = +(M0[k] * g * (0.94 + 0.12 * rnd())).toFixed(1);
  for (const k of ["bl", "sbp", "wh", "dress", "shirt", "sl", "sh"]) M[k] = +(M0[k] * h * (0.95 + 0.1 * rnd())).toFixed(1);
  const E = { ...E0, ...B.fields.PRESETS[Math.floor(rnd() * 4)].e }; const S = { ...S0, fitArm: rnd() < 0.5, cbSeam: rnd() < 0.5, seam: { ...S0.seam, on: rnd() < 0.5 } };
  const red = (L) => { const d = L.draft.buildDraft(M, E, S); return L.audit.auditDraft(d, L.scene.buildScene(d)).filter((r) => r.level === "bad").map((r) => r.id); };
  const rb = red(B), rf = red(F); n++;
  for (const id of rf) if (!rb.includes(id)) { tally[id] = (tally[id] ?? 0) + 1; if (tally[id] <= 1) console.log("example newly red", id, JSON.stringify({ chest: M.chest, bust: M.bust, back: M.back, sh: M.sh, seam: S.seam.on, fit: S.fitArm })); }
  for (const id of rb) if (!rf.includes(id)) back[id] = (back[id] ?? 0) + 1;
}
console.log("bodies", n, "newly red by id:", JSON.stringify(tally), "no longer red:", JSON.stringify(back));
