import fs from 'node:fs';
import * as h from './hlib.mjs';
const NEW = await import('./lib_new.mjs'); const F = NEW.fields;
const d = NEW.draft.buildDraft(F.DEFAULT_M, F.DEFAULT_E, F.DEFAULT_S); const sc = NEW.scene.buildScene(d); const au = NEW.audit.auditDraft(d, sc);
const layers = new Set(['outline', ...NEW.scene.LAYERS.map((l) => l.id)]);
for (const [file, paper] of [['out/chrome_a5.pdf', { w: 148, h: 210 }], ['out/chrome_a4.pdf', 'A4']]) {
  const node = h.parsePdf(await NEW.pdf.makePdf({ draft: d, scene: sc, audit: au, title: 'الگوی آزمون مرورگر', client: 'خانم نمونه', date: NEW.fmt.faDate(Date.now()), paper, pieces: ['back', 'front', 'sleeve'], layers }));
  const chrome = h.parsePdf(fs.readFileSync(file)); let same = 0, diff = 0, forms = 0; const diffPages = [];
  for (let i = 0; i < chrome.pages.length; i++) { const a = chrome.pages[i], b = node.pages[i]; if (b && a.content.stream === b.content.stream && String(a.mb) === String(b.mb)) same++; else { diff++; diffPages.push(i + 1); } if (a.xobj && b?.xobj && a.xobj.stream === b.xobj.stream) forms++; }
  console.log(file, '| pages chrome/node', chrome.pages.length, node.pages.length, '| identical page content:', same, 'different:', diff, diffPages.slice(0, 6), '| identical pattern forms:', forms, '| issues', chrome.issues.length, '| size chrome/node', chrome.size, node.size);
}
