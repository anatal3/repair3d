import * as h from './hlib.mjs';
import { mk, inp, DM, DE, DS, S_SEAM, NEW, OLD, allLayers } from './h1.mjs';
// exact check against the ORIGINAL code: old 'A4' vs new custom 210x297 (same sheet, back+front get the same portrait layout)
for (const [nm, S] of [['default', DS], ['seam', S_SEAM]]) {
  const bo = mk(OLD, DM, DE, S), bn = mk(NEW, DM, DE, S);
  const a = h.parsePdf(await OLD.pdf.makePdf(inp(OLD, bo, { paper: 'A4' }))); const b = h.parsePdf(await NEW.pdf.makePdf(inp(NEW, bn, { paper: { w: 210, h: 297 } })));
  const po = OLD.pdf.planTiles(bo.scene, ['back', 'front', 'sleeve'], allLayers(OLD), 'A4'); const pn = NEW.pdf.planTiles(bn.scene, ['back', 'front', 'sleeve'], allLayers(NEW), { w: 210, h: 297 });
  let same = 0, diff = 0, forms = 0; const lay = [];
  for (let i = 0; i < 3; i++) { const A = po[i], B = pn[i]; lay.push(`${A.piece}: old ${A.cols}x${A.rows} ${A.pw}x${A.ph} / new ${B.cols}x${B.rows} ${B.pw}x${B.ph}`); if (A.cols !== B.cols || A.rows !== B.rows || A.pw !== B.pw) continue;
    for (let k = 0; k < A.tiles.length; k++) { const ta = A.tiles[k], tb = B.tiles[k]; if (!ta.page || !tb.page) { if (ta.page !== tb.page) diff++; continue; } const pa = a.pages[ta.page - 1], pb = b.pages[tb.page - 1]; if (ta.page === tb.page && pa.content.stream === pb.content.stream && String(pa.mb) === String(pb.mb)) same++; else diff++; if (pa.xobj.stream === pb.xobj.stream && pa.xobj.dict === pb.xobj.dict) forms++; } }
  console.log('OLD-A4 vs NEW-custom-210x297', nm, lay.join(' | '), 'tile pages identical:', same, 'different:', diff, 'forms identical:', forms, 'summary identical:', [0, 1, 2].map((i) => a.pages[i].content.stream === b.pages[i].content.stream));
}
