// هندسهٔ الگو، مستقل از audit.ts برنامه: NaN، بسته بودن، خودبُری، جور بودن درزها، کارور با پنس بسته، فرورفتگی حلقه
// اجرا: LIB=./lib-final.mjs node audit/geo.mjs
const L = await import(process.env.LIB ?? "./lib-final.mjs");
const { fields, draft: DR, bezier: BZ, scene: SC, audit: AU } = L;
const N = +(process.env.N ?? 1500);
let seed = +(process.env.SEED ?? 12345);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const poly = (segs, k = 24) => { const out = []; for (const s of segs) { const n = s.k === "L" ? 1 : k; for (let i = out.length ? 1 : 0; i <= n; i++) out.push(BZ.at(s, i / n)); } return out; };
const fin = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? "BAD" : v)).includes("BAD");
function selfCross(pts) {
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const p = pts[i], p2 = pts[i + 1], q = pts[j], q2 = pts[j + 1];
    const rx = p2.x - p.x, ry = p2.y - p.y, sx = q2.x - q.x, sy = q2.y - q.y, det = rx * sy - ry * sx;
    if (Math.abs(det) < 1e-12) continue;
    const dx = q.x - p.x, dy = q.y - p.y, t = (dx * sy - dy * sx) / det, u = (dx * ry - dy * rx) / det;
    if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) return { x: p.x + t * rx, y: p.y + t * ry };
  }
  return null;
}
const rotSegs = (segs, c, a) => segs.map((s) => BZ.mapSeg(s, (p) => BZ.rotate(p, c, a)));
const minX = (segs) => Math.min(...poly(segs, 200).map((p) => p.x));
/** همهٔ سنجه‌های یک الگو */
export function measure(M, E, S) {
  const d = DR.buildDraft(M, E, S);
  const { b, s } = d;
  const r = { bad: [] };
  if (fin(d.edges) || fin(d.notches) || fin([b.D, b.bl, s.h, s.W])) r.bad.push("NaN");
  for (const piece of ["back", "front", "sleeve"]) {
    const segs = d.edges[piece].flatMap((e) => e.segs);
    for (let i = 0; i < segs.length; i++) if (BZ.dist(segs[i].b, segs[(i + 1) % segs.length].a) > 1e-6) { r.bad.push(`open:${piece}`); break; }
    const x = selfCross(poly(segs));
    if (x) r.bad.push(`cross:${piece}@${x.x.toFixed(1)},${x.y.toFixed(1)}`);
  }
  const shB = BZ.dist(b.back.N, b.back.k1) + BZ.dist(b.back.k2, b.back.Sb);
  const shF = BZ.dist(b.front.H, b.front.K) + BZ.dist(b.front.K2, b.front.S);
  r.shoulder = shB - shF;
  r.capEaseErr = s.ok ? Math.max(Math.abs(s.capLenB - b.back.armLen - 0.6 * E.cap), Math.abs(s.capLenF - b.front.armLen - 0.4 * E.cap)) : NaN;
  r.sleeveSides = BZ.dist(s.Uf, s.Wf) - BZ.dist(s.Wb, s.Ub);
  // کارور با پنس بسته: نیمهٔ پهلویی جلو حول نوک سینه برمی‌گردد تا K2 روی K بیفتد
  const F = b.front;
  const back2K = BZ.rotate(F.K2, F.BP, -b.theta);
  r.closeErr = BZ.dist(back2K, F.K);
  const Cc = BZ.rotate(F.C, F.BP, -b.theta);
  r.chestClosedPoint = 2 * Cc.x; // نقطهٔ کارور (۱۶) بعد از بستن پنس
  r.chestClosedMin = 2 * minX(rotSegs([F.arm[0]], F.BP, -b.theta)); // باریک‌ترین جای حلقهٔ بالایی بعد از بستن
  r.chestTarget = M.chest;
  r.chestApp = AU.auditDraft(d, SC.buildScene(d)).find((x) => x.id === "chest");
  // فرورفتگی حلقه از خط پهنای پشت و کارور (الگوی باز)
  r.dipB = Math.min(b.back.C.x, b.back.Sb.x) - minX([b.back.arm[0]]); // قلاب: حلقه از سرشانه و خط پهنای پشت هر دو تو می‌رود
  r.dipF = Math.min(F.C.x, F.S.x) - minX([F.arm[0]]);
  r.inB = b.back.C.x - minX([b.back.arm[0]]); // ادعای Fable-high: تو رفتن از خط پهنای پشت
  r.inF = F.C.x - minX([F.arm[0]]);
  r.AH = b.AH;
  r.d = d;
  return r;
}
const M0 = fields.DEFAULT_M, E0 = fields.DEFAULT_E, S0 = fields.DEFAULT_S;
function body(kind) {
  const M = { ...M0 };
  if (kind === "full") { for (const f of fields.M_FIELDS) M[f.key] = f.optional && rnd() < 0.7 ? null : +(f.min + (f.max - f.min) * rnd()).toFixed(1); }
  else if (kind === "indep") for (const k of Object.keys(M)) { if (M[k] !== null) M[k] = +(M[k] * (0.85 + 0.3 * rnd())).toFixed(1); }
  else {
    const g = 0.78 + 0.5 * rnd(), h = 0.9 + 0.2 * rnd();
    for (const k of ["bust", "waist", "hip", "neck", "ah", "arm", "wrist", "back", "chest", "bps"]) M[k] = +(M0[k] * g * (0.94 + 0.12 * rnd())).toFixed(1);
    for (const k of ["bl", "sbp", "wh", "dress", "shirt", "sl", "sh"]) M[k] = +(M0[k] * h * (0.95 + 0.1 * rnd())).toFixed(1);
  }
  if (rnd() < 0.2) M.hb = +(M.bust - 3 - 6 * rnd()).toFixed(1);
  if (M.dress < M.bl + M.wh) M.dress = +(M.bl + M.wh + 5).toFixed(1);
  if (M.shirt < M.bl + 8) M.shirt = +(M.bl + 8).toFixed(1);
  const P = fields.PRESETS[Math.floor(rnd() * fields.PRESETS.length)];
  const E = { ...E0, ...P.e };
  const S = { ...S0, fitArm: rnd() < 0.5, cbSeam: rnd() < 0.5, cut: ["shirt", "dress", "hip", "waist"][Math.floor(rnd() * 4)], seam: { ...S0.seam, on: rnd() < 0.5 } };
  return { M, E, S };
}
if (process.argv[1].endsWith("geo.mjs")) {
  const def = measure(M0, E0, S0);
  const f = (x) => (typeof x === "number" ? x.toFixed(3) : x);
  console.log("DEFAULT", JSON.stringify({ bad: def.bad, AH: f(def.AH), shoulder: f(def.shoulder), capEaseErr: f(def.capEaseErr), closeErr: f(def.closeErr), chestTarget: def.chestTarget, chestClosedPoint: f(def.chestClosedPoint), chestClosedMin: f(def.chestClosedMin), app: def.chestApp.value + " " + def.chestApp.level, dipB: f(def.dipB), dipF: f(def.dipF) }));
  const b122 = measure({ ...M0, bust: 122, chest: 42.5 }, E0, S0);
  console.log("BUST122 chest42.5", f(b122.chestClosedPoint), f(b122.chestClosedMin), b122.chestApp.value, b122.chestApp.level);
  for (const kind of (process.env.KINDS ?? "indep,corr,full").split(",")) {
    const st = { n: 0, red: 0, nan: 0, cross: 0, crossNoRed: 0, open: 0, sh: 0, cap: 0, sides: 0, chestShort05: 0, worstChest: 0, dipB: 0, dipF: 0, dipBmax: 0, dipFmax: 0, ex: [] };
    for (let i = 0; i < N; i++) {
      const { M, E, S } = body(kind);
      let r;
      try { r = measure(M, E, S); } catch (e) { st.ex.push("THROW " + e.message); continue; }
      st.n++;
      const red = AU.auditDraft(r.d, SC.buildScene(r.d)).some((x) => x.level === "bad");
      if (red) st.red++;
      if (r.bad.includes("NaN")) st.nan++;
      if (r.bad.some((x) => x.startsWith("open"))) st.open++;
      if (r.bad.some((x) => x.startsWith("cross"))) { st.cross++; if (!red) { st.crossNoRed++; if (st.ex.length < 4) st.ex.push(JSON.stringify({ bad: r.bad, M })); } }
      if (Math.abs(r.shoulder) > 1e-6) st.sh++;
      if (r.capEaseErr > 0.05) st.cap++;
      if (Math.abs(r.sleeveSides) > 1e-6) st.sides++;
      if (!red) {
        const short = r.chestTarget - r.chestClosedPoint;
        if (short > 0.5) st.chestShort05++;
        st.worstChest = Math.max(st.worstChest, short);
        if (r.dipB > 0.1) st.dipB++;
        if (r.dipF > 0.1) st.dipF++;
        st.dipBmax = Math.max(st.dipBmax, r.dipB);
        st.dipFmax = Math.max(st.dipFmax, r.dipF);
        st.inBmax = Math.max(st.inBmax ?? 0, r.inB); st.inFmax = Math.max(st.inFmax ?? 0, r.inF);
      }
    }
    console.log(kind, JSON.stringify({ ...st, ex: undefined }));
    st.ex.forEach((e) => console.log("   ", e.slice(0, 400)));
  }
}
