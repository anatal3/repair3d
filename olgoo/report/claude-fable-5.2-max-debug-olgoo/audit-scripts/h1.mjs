import fs from 'node:fs';
import * as h from './hlib.mjs';
const NEW = await import('./lib_new.mjs'); const OLD = await import('./lib_old.mjs');
const which = new Set(process.argv.slice(2)); const want = (s) => which.size === 0 || which.has(s);
const ALLP = ['back', 'front', 'sleeve']; const INK = h.hexKey('#17202E'); const GREY = h.hexKey('#5B6877'); const TAPE = h.hexKey('#FFCB2E');
const allLayers = (L) => new Set(['outline', ...L.scene.LAYERS.map((l) => l.id)]);
const plainLayers = (seam) => new Set(['outline', 'darts', 'grain', 'waist', ...(seam ? ['seam'] : [])]);
const mk = (L, M, E, S) => { const d = L.draft.buildDraft(M, E, S); const sc = L.scene.buildScene(d); return { draft: d, scene: sc, audit: L.audit.auditDraft(d, sc) }; };
const inp = (L, base, o) => ({ ...base, title: o.title ?? 'الگوی آزمون', client: o.client ?? 'خانم نمونه', date: '۶ دی ۱۴۰۵', paper: o.paper, pieces: o.pieces ?? ALLP, layers: o.layers ?? allLayers(L) });
const F = NEW.fields; const DM = F.DEFAULT_M, DE = F.DEFAULT_E, DS = F.DEFAULT_S;
const S_SEAM = { ...DS, seam: { ...DS.seam, on: true } };
let seed = 20261227; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const perturb = (amt) => { const M = {}; for (const f of F.M_FIELDS) M[f.key] = DM[f.key] === null ? (rnd() < 0.5 ? null : 96) : Math.min(f.max, Math.max(f.min, Math.round(DM[f.key] * (1 + (rnd() * 2 - 1) * amt) * 2) / 2)); const E = {}; for (const f of F.E_FIELDS) E[f.key] = Math.min(f.max, Math.max(f.min, Math.round((DE[f.key] + (rnd() * 2 - 1) * 3 * amt * 5) * 2) / 2)); return { M, E }; };
const bb = (prims) => { let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of prims) { let q = h.primBox(p); const hw = (p.op === 'f' ? 0 : p.lw / 2); q = [q[0] - hw, q[1] - hw, q[2] + hw, q[3] + hw]; if (p.clip) q = [Math.max(q[0], p.clip[0]), Math.max(q[1], p.clip[1]), Math.min(q[2], p.clip[2]), Math.min(q[3], p.clip[3])]; if (q[0] > q[2] || q[1] > q[3]) continue; b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; } return b; };
const R = {}; const r3 = (v) => Math.round(v * 1e4) / 1e4;

// ---------- A. byte identity A4/A3 old vs new ----------
if (want('A')) {
  const cfgs = [['default', DM, DE, DS], ['seam', DM, DE, S_SEAM], ['cb', DM, DE, { ...DS, cbSeam: true }], ['fit', DM, DE, { ...DS, fitArm: true }], ['dress+seam', DM, DE, { ...S_SEAM, cut: 'dress' }], ['waist', DM, DE, { ...DS, cut: 'waist' }], ['hb', { ...DM, hb: 96 }, DE, DS]];
  for (let i = 0; i < 8; i++) { const p = perturb(0.12); cfgs.push(['rnd' + i, p.M, p.E, i % 2 ? S_SEAM : DS]); }
  let same = 0, diff = 0, both = 0; const diffs = []; const CS = globalThis.CompressionStream; let n = 0;
  for (const [name, M, E, S] of cfgs) {
    let bo, bn; try { bo = mk(OLD, M, E, S); bn = mk(NEW, M, E, S); } catch (e) { both++; continue; }
    for (const paper of ['A4', 'A3']) for (const [ln, lay] of [['all', null], ['plain', plainLayers(S.seam.on)]]) for (const pieces of (name === 'default' || name === 'seam' ? [ALLP, ['sleeve'], ['back', 'front'], ['front']] : [ALLP])) for (const comp of (name === 'default' || name === 'seam' || name === 'rnd0' ? [true, false] : [true])) {
      globalThis.CompressionStream = comp ? CS : undefined;
      const o = { paper, pieces, layers: lay ?? undefined, title: name === 'seam' ? 'پیراهن مجلسی یقه‌هفت با آستین بلند و درز وسط پشت برای مراسم عقد خانم محمدی' : undefined };
      const a = Buffer.from(await OLD.pdf.makePdf(inp(OLD, bo, o))); const b = Buffer.from(await NEW.pdf.makePdf(inp(NEW, bn, o))); n++;
      if (Buffer.compare(a, b) === 0) same++; else { diff++; let k = 0; while (k < a.length && a[k] === b[k]) k++; diffs.push({ name, paper, ln, pieces, comp, lenOld: a.length, lenNew: b.length, firstDiff: k }); }
    }
  }
  globalThis.CompressionStream = CS;
  R.A = { compared: n, same, diff, skippedCfg: both, diffs: diffs.slice(0, 5) }; console.log('A byte-identity', JSON.stringify(R.A));
}

// ---------- analysis of one PDF ----------
async function analyze(L, base, o, deep) {
  const input = inp(L, base, o); const bytes = await L.pdf.makePdf(input); const doc = h.parsePdf(bytes);
  const plans = L.pdf.planTiles(input.scene, input.pieces, input.layers, input.paper);
  const res = { paper: o.paper, issues: doc.issues, pages: doc.pages.length, bytes: bytes.length, countFn: L.pdf.pageCount(plans, input.paper) };
  const custom = typeof o.paper !== 'string'; const [ew, eh] = custom ? [o.paper.w, o.paper.h] : [0, 0];
  res.sizeErr = custom ? Math.max(...doc.pages.map((p) => Math.max(Math.abs(p.wmm - ew), Math.abs(p.hmm - eh)))) : null;
  res.extraKeys = [...new Set(doc.pages.flatMap((p) => p.extra))];
  const printed = plans.reduce((c, p) => c + p.tiles.filter((t) => t.page).length, 0); const nSum = doc.pages.length - printed; res.summary = nSum; res.tiles = printed; res.skipped = plans.reduce((c, p) => c + p.tiles.filter((t) => !t.page).length, 0);
  res.grid = plans.map((p) => `${p.piece}:${p.cols}x${p.rows}`).join(' ');
  // summary pages
  let scaleErr = 0; const unknown = new Set(); const sum = [];
  for (let i = 0; i < nSum; i++) { const pg = doc.pages[i]; const r = h.interpPage(pg); r.unknown.forEach((u) => unknown.add(u)); const m = r.baseCm[0]; scaleErr = Math.max(scaleErr, Math.abs(m[0] / h.K - 1), Math.abs(-m[3] / h.K - 1), Math.abs(m[5] - pg.H) / h.K);
    const flow = r.baseCm[1] ? r.baseCm[1][0] : 1; const box = bb(r.prims); const e = { page: i + 1, flow: r3(flow), margins: [box[0], box[1], pg.wmm - box[2], pg.hmm - box[3]].map(r3) };
    const sq = r.prims.filter((p) => p.op === 'S' && p.path.length === 1 && p.path[0].rect && Math.abs(p.lwUser - 0.35) < 1e-9).map((p) => h.primBox(p)).filter((q) => q[2] - q[0] > 50);
    if (sq.length) { const q = sq[0]; e.square = { w: q[2] - q[0], h: q[3] - q[1], x0: r3(q[0]), y0: r3(q[1]), edge: r3(Math.min(q[0], q[1], pg.wmm - q[2], pg.hmm - q[3])) };
      // text groups vs square
      const groups = {}; for (const p of r.prims) if (p.tg) { const g = groups[p.tg] ??= []; g.push(p); }
      let clash = 0, lowText = 0; for (const id in groups) { const g = bb(groups[id]); const inside = g[0] > q[0] && g[2] < q[2] && g[1] > q[1] && g[3] < q[3]; const hit = g[2] > q[0] - 1 && g[0] < q[2] + 1 && g[3] > q[1] - 1 && g[1] < q[3] + 1; if (hit && !inside) clash++; lowText = Math.max(lowText, g[3]); }
      e.square.textClash = clash; e.textBottomGap = r3(pg.hmm - lowText); }
    const tape = r.prims.filter((p) => p.op === 'f' && p.fc === TAPE).map((p) => h.primBox(p)); if (tape.length) e.tapeLen = r3(tape[0][2] - tape[0][0]);
    sum.push(e); }
  res.sum = sum;
  // tiles
  let ruler = 0, mscale = 0, maxShift = 0, markSpread = 0, markProblems = 0, clippedMarks = 0, minWhere = Infinity, whereGap = Infinity, footClash = 0; const pieces = [];
  for (const p of plans) {
    const sheets = new Map(); let formId = 0; let ref = null; const info = { piece: p.piece, cols: p.cols, rows: p.rows, printed: 0, skipped: 0 };
    for (const t of p.tiles) { if (!t.page) { info.skipped++; continue; } info.printed++;
      const pg = doc.pages[t.page - 1]; const first = !formId; if (first) formId = pg.xobjId; else if (pg.xobjId !== formId) res.issues.push('form id differs');
      const r = h.interpPage(pg, !(first && deep)); r.unknown.forEach((u) => unknown.add(u)); const m = r.baseCm[0]; scaleErr = Math.max(scaleErr, Math.abs(m[0] / h.K - 1), Math.abs(-m[3] / h.K - 1), Math.abs(m[5] - pg.H) / h.K);
      const d = r.does[0]; mscale = Math.max(mscale, Math.abs(d.sx - 1), Math.abs(d.sy - 1), d.skew);
      const pagePr = r.prims.filter((q) => q.src === 'page');
      const rl = pagePr.filter((q) => !q.clip && Math.abs(q.lwUser - 0.25) < 1e-9 && q.path[0].segs.length === 1).map((q) => q.path[0].segs[0]).filter((g) => Math.abs(g[1][1] - g[2][1]) < 1e-9 && Math.abs(g[2][0] - g[1][0]) > 20);
      if (rl.length !== 1) res.issues.push('ruler not found p' + t.page); else ruler = Math.max(ruler, Math.abs(Math.abs(rl[0][2][0] - rl[0][1][0]) - 50));
      const ml = pagePr.filter((q) => q.clip && q.sc === INK && Math.abs(q.lwUser - 0.2) < 1e-9 && q.path.length === 1 && q.path[0].segs.length === 1 && q.path[0].segs[0][0] === 'L').map((q) => q.path[0].segs[0]);
      const hz = ml.filter((g) => Math.abs(g[1][1] - g[2][1]) < 1e-9 && Math.abs(Math.abs(g[2][0] - g[1][0]) - 8) < 0.0021).map((g) => [(g[1][0] + g[2][0]) / 2, g[1][1]]);
      const vt = ml.filter((g) => Math.abs(g[1][0] - g[2][0]) < 1e-9 && Math.abs(Math.abs(g[2][1] - g[1][1]) - 8) < 0.0021).map((g) => [g[1][0], (g[1][1] + g[2][1]) / 2]);
      const marks = hz.filter((a) => vt.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.0021)); if (marks.length !== hz.length || marks.length !== vt.length) markProblems++;
      for (const mk2 of marks) if (mk2[0] - 4 < d.clip[0] || mk2[0] + 4 > d.clip[2] || mk2[1] - 4 < d.clip[1] || mk2[1] + 4 > d.clip[3]) clippedMarks++;
      // footer texts
      const foot = Object.values(r.tgs).filter((g) => g.src === 'page' && !g.clip); const gb = foot.map((g) => bb(r.prims.filter((q) => q.tg === g.id)));
      if (foot.length === 3) { minWhere = Math.min(minWhere, foot[1].size); whereGap = Math.min(whereGap, gb[1][0] - 60); if (gb[1][2] > gb[0][0]) footClash++; } else res.issues.push('footer groups ' + foot.length);
      sheets.set(`${t.row},${t.col}`, { t: d.t, win: d.clip, bbox: d.bbox, marks, page: t.page, row: t.row, col: t.col });
      if (first && deep) ref = { formPrims: r.prims.filter((q) => q.src === 'form'), t: d.t, tgs: r.tgs };
    }
    // adjacency via cross marks
    const adj = new Map([...sheets.keys()].map((k) => [k, []]));
    for (const A of sheets.values()) for (const [dr, dc] of [[0, 1], [1, 0]]) { const B = sheets.get(`${A.row + dr},${A.col + dc}`); if (!B) continue;
      const a = dc ? A.marks.filter((q) => Math.abs(q[0] - (A.win[2] - 7.5)) < 0.01).sort((x, y) => x[1] - y[1]) : A.marks.filter((q) => Math.abs(q[1] - (A.win[3] - 7.5)) < 0.01).sort((x, y) => x[0] - y[0]);
      const b = dc ? B.marks.filter((q) => Math.abs(q[0] - (B.win[0] + 7.5)) < 0.01).sort((x, y) => x[1] - y[1]) : B.marks.filter((q) => Math.abs(q[1] - (B.win[1] + 7.5)) < 0.01).sort((x, y) => x[0] - y[0]);
      if (!a.length || a.length !== b.length) { markProblems++; continue; }
      const offs = a.map((q, i) => [q[0] - b[i][0], q[1] - b[i][1]]); const off = offs[0]; for (const q of offs) markSpread = Math.max(markSpread, Math.hypot(q[0] - off[0], q[1] - off[1]));
      maxShift = Math.max(maxShift, Math.hypot(B.t[0] + off[0] - A.t[0], B.t[1] + off[1] - A.t[1])); adj.get(`${A.row},${A.col}`).push(`${B.row},${B.col}`); adj.get(`${B.row},${B.col}`).push(`${A.row},${A.col}`); }
    const seen = new Set(); let comps = 0; for (const k of adj.keys()) { if (seen.has(k)) continue; comps++; const st = [k]; seen.add(k); while (st.length) for (const q of adj.get(st.pop())) if (!seen.has(q)) { seen.add(q); st.push(q); } }
    info.islands = comps;
    // coverage against the svg.ts reference
    const svg = L.svg.sceneToSvg(input.scene, { layers: input.layers, pieces: [p.piece], text: 'outline', title: 't' }); const refPr = h.parseSvg(svg); info.refPrims = refPr.length;
    const wins = [...sheets.values()].map((s) => [Math.max(s.win[0] - s.t[0], s.bbox[0]), Math.max(s.win[1] - s.t[1], s.bbox[1]), Math.min(s.win[2] - s.t[0], s.bbox[2]), Math.min(s.win[3] - s.t[1], s.bbox[3])]);
    let minClear = Infinity, lost = 0, npts = 0; const lostBy = {}; let worst = null;
    for (const q of refPr) { const pts = q.dot ? [q.dot] : h.flat(q, 0.25); const hw = q.lw / 2; for (const pt of pts) { npts++; let best = -Infinity; for (const w of wins) { const c = Math.min(pt[0] - w[0], w[2] - pt[0], pt[1] - w[1], w[3] - pt[1]); if (c > best) best = c; } const cl = best - hw; if (cl < minClear) { minClear = cl; worst = { key: q.key, at: pt.map(r3), text: q.text }; } if (cl < 0) { lost++; lostBy[q.key + (q.text ? ' «' + q.text + '»' : '')] = (lostBy[q.key + (q.text ? ' «' + q.text + '»' : '')] || 0) + 1; } } }
    info.coverPts = npts; info.minClear = r3(minClear); info.lost = lost; if (lost) { info.lostBy = lostBy; } info.worst = worst;
    // geometry: PDF form vs SVG reference
    if (ref) { const cls = {}; const add = (side, key, pts) => { const c = cls[key] ??= { ref: [], pdf: [] }; for (const q of pts) c[side].push(q); };
      for (const q of refPr) add('ref', q.key, q.dot ? [q.dot] : h.flat(q, 0.025));
      for (const q of ref.formPrims) { const sh = (pts) => pts.map((v) => [v[0] - ref.t[0], v[1] - ref.t[1]]); const g = q.path[0]?.segs[0];
        if (q.op === 'S' && q.path.length === 1 && q.path[0].segs.length === 1 && g[0] === 'L' && Math.hypot(g[1][0] - g[2][0], g[1][1] - g[2][1]) < 1e-9) add('pdf', `dot|${q.sc}`, sh([g[1]]));
        else if (q.op === 'S') add('pdf', `S|${q.sc}|${q.lwUser}|${q.dash}`, sh(h.flat(q, 0.025))); else add('pdf', `fill|${q.fc}`, sh(h.flat(q, 0.025))); }
      const geo = {}; let gmax = 0, un = 0;
      for (const key in cls) { const c = cls[key]; const ga = new h.Grid(0.05), gb2 = new h.Grid(0.05); c.pdf.forEach((q) => ga.add(q)); c.ref.forEach((q) => gb2.add(q)); let m1 = 0, u1 = 0, m2 = 0, u2 = 0;
        for (const q of c.ref) { const dd = ga.near(q); if (dd > 0.05) u1++; else if (dd > m1) m1 = dd; } for (const q of c.pdf) { const dd = gb2.near(q); if (dd > 0.05) u2++; else if (dd > m2) m2 = dd; }
        geo[key] = { ref: c.ref.length, pdf: c.pdf.length, refNotInPdf: u1, pdfNotInRef: u2, maxDev: r3(Math.max(m1, m2)) }; gmax = Math.max(gmax, m1, m2); un += u1 + u2; }
      info.geoMaxDev = r3(gmax); info.geoUnmatched = un; info.geoClasses = Object.keys(geo).length; if (un) info.geo = geo; info.dotR = { pdf: 0.75, svg: 0.8 }; }
    pieces.push(info);
  }
  Object.assign(res, { scaleErr, formScaleErr: mscale, rulerErr: ruler, maxShift, markSpread, markProblems, clippedMarks, minWhere: r3(minWhere), whereGap: r3(whereGap), footClash, unknownOps: [...unknown], pieces });
  return { res, doc, plans, input };
}
const line = (r) => `${typeof r.paper === 'string' ? r.paper : r.paper.w + 'x' + r.paper.h} pages=${r.pages}(${r.summary}+${r.tiles}, skip ${r.skipped}) issues=${r.issues.length} sizeErr=${r.sizeErr === null ? '-' : r.sizeErr.toExponential(1)} scaleErr=${r.scaleErr.toExponential(1)} form=${r.formScaleErr.toExponential(1)} sq=${r.sum.filter((e) => e.square).map((e) => 'p' + e.page + ':' + r3(e.square.w) + 'x' + r3(e.square.h) + ' edge' + e.square.edge + ' clash' + e.square.textClash + ' txtBottom' + e.textBottomGap).join(';')} flow=${r.sum.map((e) => e.flow).join('/')} tape=${r.sum.map((e) => e.tapeLen ?? '-').join('/')} ruler=${r.rulerErr.toExponential(1)} shift=${r.maxShift.toExponential(1)} spread=${r.markSpread.toExponential(1)} markProb=${r.markProblems} clipMk=${r.clippedMarks} where=${r.minWhere}mm gap=${r.whereGap} footClash=${r.footClash} | ${r.pieces.map((p) => `${p.piece} ${p.cols}x${p.rows} isl${p.islands} minClear=${p.minClear} lost=${p.lost}${p.geoMaxDev !== undefined ? ' geoDev=' + p.geoMaxDev + ' unm=' + p.geoUnmatched : ''}`).join(' ; ')}`;

if (want('B')) {
  const base = mk(NEW, DM, DE, DS); const baseSeam = mk(NEW, DM, DE, S_SEAM); R.B = [];
  const papers = ['A4', 'A3', { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 215.9, h: 279.4 }, { w: 210, h: 275 }, { w: 209.9, h: 297 }, { w: 210, h: 296.9 }, { w: 182, h: 257 }, { w: 300, h: 200 }, { w: 420, h: 594 }, { w: 914, h: 1500 }, { w: 5000, h: 148 }, { w: 148, h: 5000 }, { w: 5000, h: 5000 }, { w: 150.123, h: 333.456 }, { w: 210, h: 297 }, { w: 297, h: 420 }];
  for (const paper of papers) { const { res } = await analyze(NEW, base, { paper }, paper === 'A4' || paper.w === 148 && paper.h === 210); R.B.push(res); console.log('B', line(res)); }
  for (const paper of ['A4', { w: 148, h: 210 }, { w: 215.9, h: 279.4 }]) { const { res } = await analyze(NEW, baseSeam, { paper, layers: plainLayers(true) }, true); res.cfg = 'seam+plain'; R.B.push(res); console.log('B seam+plain', line(res)); if (res.pieces.some((p) => p.geo)) console.log(JSON.stringify(res.pieces.map((p) => p.geo))); }
  for (const r of R.B) for (const p of r.pieces) if (p.lost) console.log('  LOST', typeof r.paper === 'string' ? r.paper : r.paper.w + 'x' + r.paper.h, p.piece, JSON.stringify(p.lostBy), JSON.stringify(p.worst));
  const g = R.B.find((r) => r.pieces.some((p) => p.geo)); if (g) console.log('GEO detail', JSON.stringify(g.pieces.map((p) => p.geo)).slice(0, 3000));
}
fs.writeFileSync(`out/print_${[...which].join('') || 'all'}.json`, JSON.stringify(R, null, 1));
export { analyze, mk, inp, line, bb, allLayers, plainLayers, DM, DE, DS, S_SEAM, NEW, OLD, INK, GREY, TAPE, r3 };
