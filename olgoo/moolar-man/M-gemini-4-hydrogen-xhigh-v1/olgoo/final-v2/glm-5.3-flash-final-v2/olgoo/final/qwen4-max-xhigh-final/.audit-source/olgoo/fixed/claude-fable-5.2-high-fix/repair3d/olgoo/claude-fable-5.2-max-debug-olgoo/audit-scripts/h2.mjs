import fs from 'node:fs';
import * as h from './hlib.mjs';
import { analyze, mk, inp, line, bb, allLayers, plainLayers, DM, DE, DS, S_SEAM, NEW, OLD, INK, GREY, TAPE, r3 } from './h1.mjs';
const which = new Set(process.argv.slice(3)); const want = (s) => which.size === 0 || which.has(s); const R = {};
let seed = 777; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const base = mk(NEW, DM, DE, DS); const baseSeam = mk(NEW, DM, DE, { ...S_SEAM, cut: 'dress' }); const baseCb = mk(NEW, DM, DE, { ...DS, cbSeam: true, cut: 'hip' });
const BIGM = { ...DM, bust: 150, waist: 130, hip: 190, back: 50, chest: 48, neck: 50, ah: 65, arm: 55, sl: 75, dress: 160, shirt: 150, bl: 50, wh: 30, sbp: 40, sh: 16, bps: 28, wrist: 24 };
const big = mk(NEW, BIGM, DE, { ...DS, cut: 'dress' });

if (want('C')) { // PDF-based sweep
  const out = []; let worst = { minClear: Infinity }; let lost = 0, markProb = 0, maxShift = 0, skipped = 0, islands = 0, issues = 0, n = 0, sizeErr = 0, rulerErr = 0, sqErr = 0, clipMk = 0;
  const sizes = []; for (let i = 0; i < 26; i++) sizes.push({ w: Math.round((148 + rnd() * 300) * 10) / 10, h: Math.round((148 + rnd() * 400) * 10) / 10 }); sizes.push({ w: 148, h: 148.5 + 61.5 }, { w: 160, h: 210 }, { w: 210, h: 160 }, { w: 176, h: 250 }, { w: 257, h: 364 }, { w: 148, h: 420 });
  for (const paper of sizes) { if (!NEW.pdf.validSize(paper.w, paper.h)) continue; for (const [nm, b, lay] of [['def', base, undefined], ['seam-dress-plain', baseSeam, plainLayers(true)], ['cb-hip', baseCb, undefined]]) {
    const { res } = await analyze(NEW, b, { paper, layers: lay }, false); n++; issues += res.issues.length; markProb += res.markProblems; clipMk += res.clippedMarks; maxShift = Math.max(maxShift, res.maxShift); skipped += res.skipped; sizeErr = Math.max(sizeErr, res.sizeErr); rulerErr = Math.max(rulerErr, res.rulerErr);
    for (const e of res.sum) if (e.square) sqErr = Math.max(sqErr, Math.abs(e.square.w - 100), Math.abs(e.square.h - 100));
    for (const p of res.pieces) { lost += p.lost; if (p.islands !== 1) islands++; if (p.minClear < worst.minClear) worst = { minClear: p.minClear, paper, cfg: nm, piece: p.piece, at: p.worst }; if (p.lost) out.push({ paper, cfg: nm, piece: p.piece, lost: p.lost, lostBy: p.lostBy }); } } }
  R.C = { pdfs: n, issues, markProb, clipMk, maxShift, skippedTiles: skipped, islandsProblems: islands, lostPoints: lost, sizeErr, rulerErr, sqErr, worst, lostCases: out.slice(0, 6) }; console.log('C sweep', JSON.stringify(R.C));
}
if (want('C2')) { // plan-based fuzz of the empty-tile logic (fast; windows taken from planTiles, shown equal to PDF windows in B/C)
  let n = 0, lostCases = 0, skipped = 0, minClear = Infinity, worst = null; const lostList = [];
  for (const [nm, b, lay] of [['def', base, allLayers(NEW)], ['seam-dress-plain', baseSeam, plainLayers(true)], ['big', big, allLayers(NEW)], ['plain-noseam', base, plainLayers(false)]]) {
    const refs = {}; for (const piece of ['back', 'front', 'sleeve']) { const pr = h.parseSvg(NEW.svg.sceneToSvg(b.scene, { layers: lay, pieces: [piece], text: 'outline', title: 't' })); const pts = []; for (const q of pr) { const hw = q.lw / 2; for (const pt of (q.dot ? [q.dot] : h.flat(q, 0.8))) pts.push([pt[0], pt[1], hw]); } refs[piece] = pts; }
    for (let i = 0; i < 220; i++) { const paper = i % 3 === 0 ? { w: 148 + rnd() * 80, h: 148 + rnd() * 120 } : { w: 148 + rnd() * 500, h: 148 + rnd() * 700 }; if (!NEW.pdf.validSize(paper.w, paper.h)) continue; n++;
      for (const p of NEW.pdf.planTiles(b.scene, ['back', 'front', 'sleeve'], lay, paper)) { const sx = p.w - 15, sy = p.h - 15; const wins = p.tiles.filter((t) => t.page).map((t) => [p.ox + t.col * sx, p.oy + t.row * sy, p.ox + t.col * sx + p.w, p.oy + t.row * sy + p.h]); skipped += p.tiles.filter((t) => !t.page).length;
        let lost = 0; for (const pt of refs[p.piece]) { let best = -Infinity; for (const w of wins) { const c = Math.min(pt[0] - w[0], w[2] - pt[0], pt[1] - w[1], w[3] - pt[1]); if (c > best) { best = c; if (c > 8) break; } } const cl = best - pt[2]; if (cl < minClear) { minClear = cl; worst = { cfg: nm, paper, piece: p.piece, at: [r3(pt[0]), r3(pt[1])] }; } if (cl < 0) lost++; }
        if (lost) { lostCases++; if (lostList.length < 5) lostList.push({ cfg: nm, paper, piece: p.piece, lost, grid: `${p.cols}x${p.rows}`, skippedHere: p.tiles.filter((t) => !t.page).map((t) => `${t.row},${t.col}`) }); } } } }
  R.C2 = { papers: n, skippedTiles: skipped, lostCases, minClear: r3(minClear), worst, lostList }; console.log('C2 plan fuzz', JSON.stringify(R.C2));
}
if (want('D')) { // invalid paper must never give a PDF
  const bad = [{ w: NaN, h: 297 }, { w: 210, h: NaN }, { w: Infinity, h: 297 }, { w: -210, h: -297 }, { w: 0, h: 0 }, { w: 147.99, h: 210 }, { w: 148, h: 209.99 }, { w: 5000.01, h: 300 }, { w: 300, h: 5000.01 }, { w: '210', h: '297' }, null, undefined, 'A5', 'a4', '', {}, { w: 210 }, [210, 297], { w: 1e9, h: 1e9 }, { w: 148, h: 148 }, { w: 100, h: 5000 }, 210, true];
  const leaked = []; for (const paper of bad) { try { const bytes = await NEW.pdf.makePdf(inp(NEW, base, { paper })); const doc = h.parsePdf(bytes); leaked.push({ paper: JSON.stringify(paper) ?? String(paper), pages: doc.pages.length, size: [r3(doc.pages[0].wmm), r3(doc.pages[0].hmm)] }); } catch (e) { /* rejected */ } }
  const P = NEW.fmt.parseNum; const V = NEW.pdf.validSize; const dlg = (w, hh) => { const a = P(w), b = P(hh); return a !== null && b !== null && V(a, b) ? { w: a, h: b } : null; };
  const table = ['210', '۲۱۰', '٢١٠', ' 210 ', '210.5', '210,5', '210٫5', '210/5', '210،5', '1,500', '1.500', '1500', '1٬500', '210mm', '1e3', '0x100', '210.', '.5', '-210', '−210', '+210', '', '21 0', '2 1 0', '148', '147.999', '5000', '5000.0001', '297/420', '00210', '210.0000000001', 'Infinity', 'NaN'].map((s) => [s, P(s)]);
  const alphabet = '0123456789۰۱۲۳٤٥.,٫،/-−– e+١٠'; let fz = 0, fzValid = 0, fzBad = 0;
  for (let i = 0; i < 200000; i++) { const mkS = () => { let s = ''; const L = 1 + Math.floor(rnd() * 6); for (let k = 0; k < L; k++) s += alphabet[Math.floor(rnd() * alphabet.length)]; return s; }; const p = dlg(mkS(), mkS()); fz++; if (p) { fzValid++; if (!(Number.isFinite(p.w) && Number.isFinite(p.h) && Math.min(p.w, p.h) >= 148 && Math.max(p.w, p.h) >= 210 && Math.max(p.w, p.h) <= 5000)) fzBad++; } }
  const edge = []; for (const [w, hh] of [['148', '210'], ['210٫5', '297/3'], ['۵۰۰۰', '۱۴۸'], ['1,500', '900'], ['210', ''], ['21 0', '2 97']]) { const p = dlg(w, hh); let got = null; if (p) { const doc = h.parsePdf(await NEW.pdf.makePdf(inp(NEW, base, { paper: p, pieces: ['sleeve'] }))); got = [r3(doc.pages[0].wmm), r3(doc.pages[0].hmm)]; } edge.push({ w, h: hh, paper: p, pdf: got }); }
  R.D = { tried: bad.length, leaked, parseTable: table, fuzz: { fz, fzValid, fzBad }, edge }; console.log('D invalid', JSON.stringify(R.D));
}
if (want('E')) { // narrow sheets, long names, 100+ sheets
  const LONG_T = 'پیراهن مجلسی یقه‌هفت با آستین بلند و درز وسط پشت برای مراسم عقد خانوادگی در اردیبهشت'.slice(0, 80); const LONG_C = 'سرکار خانم دکتر فاطمه‌السادات میرمحمدصادقی اصفهانی به سفارش مزون گل‌های بهاری تهران'.slice(0, 80);
  const E = { titleLen: [LONG_T.length, LONG_C.length], cases: [] };
  for (const [nm, b, paper] of [['default', base, { w: 148, h: 210 }], ['default', base, { w: 210, h: 148 }], ['default', base, 'A4'], ['big', big, { w: 148, h: 210 }], ['big', big, { w: 210, h: 148 }], ['big', big, 'A4']]) {
    const { res, doc, plans } = await analyze(NEW, b, { paper, title: LONG_T, client: LONG_C }, false); const c = { cfg: nm, paper, pages: res.pages, summary: res.summary, where: res.minWhere, whereGap: res.whereGap, footClash: res.footClash, lost: res.pieces.reduce((s, p) => s + p.lost, 0), markProb: res.markProblems, issues: res.issues.length, sum: [] };
    for (let i = 0; i < res.summary; i++) { const pg = doc.pages[i]; const r = h.interpPage(pg); const groups = {}; for (const p of r.prims) if (p.tg) (groups[p.tg] ??= []).push(p); const gb = Object.entries(groups).map(([id, g]) => ({ id: +id, b: bb(g), size: r.tgs[id].size, bold: g[0].op === 'B' }));
      const off = gb.filter((g) => g.b[0] < 0 || g.b[2] > pg.wmm || g.b[1] < 0 || g.b[3] > pg.hmm); let overlaps = 0; for (let a = 0; a < gb.length; a++) for (let q = a + 1; q < gb.length; q++) { const A = gb[a].b, B = gb[q].b; const ox = Math.min(A[2], B[2]) - Math.max(A[0], B[0]), oy = Math.min(A[3], B[3]) - Math.max(A[1], B[1]); if (ox > 0.3 && oy > 0.3) overlaps++; }
      const tape = r.prims.filter((p) => p.op === 'f' && p.fc === TAPE).map((p) => h.primBox(p)); const s = tape.length ? (tape[0][2] - tape[0][0]) / 180 : 1; const e = { page: i + 1, scale: r3(s), minText: r3(Math.min(...gb.map((g) => g.size))), offPage: off.length, minX: r3(Math.min(...gb.map((g) => g.b[0]))), textOverlaps: overlaps };
      if (i === res.summary - 2) { // assembly map
        const rects = r.prims.filter((p) => p.op === 'S' && p.path.length === 1 && p.path[0].rect && p.sc === GREY).map((p) => h.primBox(p)); const labels = gb.filter((g) => g.bold && Math.abs(g.size / s - 4) < 0.02).map((g) => ({ ...g, at: r.tgs[g.id].at }));
        let over = 0, maxOver = 0, noRect = 0; for (const l of labels) { const rc = rects.find((q) => Math.abs(q[2] - (l.at[0] + 1.2 * s)) < 0.03 && Math.abs(q[1] - (l.at[1] - 4.6 * s)) < 0.03); if (!rc) { noRect++; continue; } const o = Math.max(rc[0] - l.b[0], l.b[3] - rc[3]); if (o > 0.05) { over++; maxOver = Math.max(maxOver, o); } }
        let lo = 0; for (let a = 0; a < labels.length; a++) for (let q = a + 1; q < labels.length; q++) { const A = labels[a].b, B = labels[q].b; if (Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > 0.05 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > 0.05) lo++; }
        const tw = rects.length ? Math.min(...rects.map((q) => q[2] - q[0])) : 0, th = rects.length ? Math.min(...rects.map((q) => q[3] - q[1])) : 0;
        e.map = { tileRects: rects.length, labels: labels.length, labelHeightMm: r3(4 * s), minTileW: r3(tw), minTileH: r3(th), labelsOverflowingTile: over, maxOverflowMm: r3(maxOver), labelPairsOverlapping: lo, noRect }; }
      c.sum.push(e); }
    E.cases.push(c); console.log('E', JSON.stringify(c)); }
  R.E = E;
}
if (want('F')) { // browser without CompressionStream
  const CS = globalThis.CompressionStream; const o = { paper: { w: 148, h: 210 } }; const a = await NEW.pdf.makePdf(inp(NEW, base, o)); globalThis.CompressionStream = undefined; const b = await NEW.pdf.makePdf(inp(NEW, base, o)); globalThis.CompressionStream = CS;
  const da = h.parsePdf(a), db = h.parsePdf(b); let same = da.pages.length === db.pages.length; for (let i = 0; i < da.pages.length && same; i++) same = da.pages[i].content.stream === db.pages[i].content.stream && String(da.pages[i].mb) === String(db.pages[i].mb) && (da.pages[i].xobj?.stream === db.pages[i].xobj?.stream);
  R.F = { withCS: { bytes: a.length, issues: da.issues, flate: da.flate }, withoutCS: { bytes: b.length, issues: db.issues, flate: db.flate }, sameContent: same }; console.log('F', JSON.stringify(R.F));
  fs.writeFileSync('out/a5.pdf', a); fs.writeFileSync('out/a5_raw.pdf', b); fs.writeFileSync('out/a4.pdf', await NEW.pdf.makePdf(inp(NEW, base, { paper: 'A4' }))); fs.writeFileSync('out/letter.pdf', await NEW.pdf.makePdf(inp(NEW, base, { paper: { w: 215.9, h: 279.4 } })));
  // data for the raster check: a tile page with dots
  const doc = da; const plans = NEW.pdf.planTiles(base.scene, ['back', 'front', 'sleeve'], allLayers(NEW), o.paper); const t = plans[0].tiles.find((q) => q.page); const r = h.interpPage(doc.pages[t.page - 1]); const win = r.does[0].clip;
  const dots = r.prims.filter((p) => p.src === 'form' && p.op === 'S' && p.lwUser === 1.5).map((p) => p.path[0].segs[0][1]).filter((q) => q[0] > win[0] + 2 && q[0] < win[2] - 2 && q[1] > win[1] + 2 && q[1] < win[3] - 2);
  let pg = t.page, dd = dots; if (!dd.length) for (const tt of plans[0].tiles) { if (!tt.page) continue; const rr = h.interpPage(doc.pages[tt.page - 1]); const w2 = rr.does[0].clip; const d2 = rr.prims.filter((p) => p.src === 'form' && p.op === 'S' && p.lwUser === 1.5).map((p) => p.path[0].segs[0][1]).filter((q) => q[0] > w2[0] + 2 && q[0] < w2[2] - 2 && q[1] > w2[1] + 2 && q[1] < w2[3] - 2); if (d2.length) { pg = tt.page; dd = d2; break; } }
  fs.writeFileSync('out/raster.json', JSON.stringify({ file: 'out/a5.pdf', raw: 'out/a5_raw.pdf', w: 148, h: 210, tilePage: pg, dots: dd, square: [24, 30, 124, 130] }));
}
fs.writeFileSync(`out/print2_${[...which].join('') || 'all'}.json`, JSON.stringify(R, null, 1));
