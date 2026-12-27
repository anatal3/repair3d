import fs from 'node:fs';
import { createCanvas, Path2D, DOMMatrix, ImageData } from '@napi-rs/canvas';
globalThis.Path2D = Path2D; globalThis.DOMMatrix = DOMMatrix; globalThis.ImageData = ImageData;
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'); const D = JSON.parse(fs.readFileSync('/tmp/audit/out/dots.json', 'utf8'));
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync('/tmp/audit/out/a5.pdf')), verbosity: 0 }).promise; const dpi = 300; const pages = [1, 2, 3, 4, ...D.slice(0, 8).map((p) => p.page)]; const meta = [];
for (const n of pages) { const page = await doc.getPage(n); const vp = page.getViewport({ scale: dpi / 72 }); const c = createCanvas(Math.round(vp.width), Math.round(vp.height)); const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise; const im = ctx.getImageData(0, 0, c.width, c.height).data; const g = Buffer.alloc(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = Math.round((im[i * 4] * 299 + im[i * 4 + 1] * 587 + im[i * 4 + 2] * 114) / 1000); fs.writeFileSync(`/tmp/audit/out/pj_${n}.bin`, g); meta.push({ page: n, w: c.width, h: c.height }); }
fs.writeFileSync('/tmp/audit/out/pj_meta.json', JSON.stringify(meta)); console.log('pdf.js rendered pages', pages.join(','));
