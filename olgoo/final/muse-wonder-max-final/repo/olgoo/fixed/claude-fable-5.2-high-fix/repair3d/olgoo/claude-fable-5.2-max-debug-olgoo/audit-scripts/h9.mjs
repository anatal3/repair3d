import fs from 'node:fs';
import * as h from './hlib.mjs';
const doc = h.parsePdf(fs.readFileSync('out/a5.pdf')); const out = [];
for (let i = 4; i < doc.pages.length && out.length < 14; i++) { const r = h.interpPage(doc.pages[i]); const win = r.does[0].clip; const dots = r.prims.filter((p) => p.src === 'form' && p.op === 'S' && p.lwUser === 1.5).map((p) => p.path[0].segs[0][1]).filter((q) => q[0] > win[0] + 2 && q[0] < win[2] - 2 && q[1] > win[1] + 2 && q[1] < win[3] - 2);
  // control points: middle of long straight 'main' strokes (0.5 mm), away from dots
  const ctrl = r.prims.filter((p) => p.src === 'form' && p.op === 'S' && p.lwUser === 0.5 && p.path.length === 1 && p.path[0].segs.length === 1 && p.path[0].segs[0][0] === 'L').map((p) => { const g = p.path[0].segs[0]; return [(g[1][0] * 0.37 + g[2][0] * 0.63), (g[1][1] * 0.37 + g[2][1] * 0.63)]; }).filter((q) => q[0] > win[0] + 3 && q[0] < win[2] - 3 && q[1] > win[1] + 3 && q[1] < win[3] - 3 && dots.every((d) => Math.hypot(d[0] - q[0], d[1] - q[1]) > 4)).slice(0, 1);
  if (dots.length) out.push({ page: i + 1, dots, ctrl }); }
fs.writeFileSync('out/dots.json', JSON.stringify(out)); console.log('pages with dots:', out.length, 'dots:', out.reduce((s, p) => s + p.dots.length, 0), 'controls:', out.reduce((s, p) => s + p.ctrl.length, 0));
