import http from "http"; import fs from "fs"; import path from "path"; import { firefox, chromium } from "playwright";
const srv = http.createServer((q, r) => { const f = path.join("/tmp/pw", decodeURIComponent(q.url.split("?")[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": f.endsWith(".mjs") ? "text/javascript" : f.endsWith(".html") ? "text/html" : "application/pdf" }); fs.createReadStream(f).pipe(r); }).listen(8123);
const files = process.argv.slice(2);
for (const [name, bt] of [["firefox", firefox], ["chromium", chromium]]) {
  const br = await bt.launch(); const pg = await br.newPage(); await pg.goto("http://localhost:8123/page.html"); await pg.waitForFunction(() => window.ready);
  console.log(name, br.version(), "| raw canvas zero-length round-cap pixel:", await pg.evaluate(() => canvasProbe()));
  const s = await pg.evaluate(() => render("/synth.pdf", 1, 8, [[20, 20], [50, 50], [80, 80], [20, 80], [80, 20]]));
  console.log(`  synth.pdf  centre pixels [zero-len x3, disc, 0.01mm line]:`, s.at.join(" | "), "blue px:", s.blue);
  for (const f of files) { const out = []; for (let p = 1; p <= 8; p++) { try { const r = await pg.evaluate(([f, p]) => render("/" + f, p, 6), [f, p]); out.push(r.blue); } catch { break; } } console.log(`  ${f} blue px per page:`, out.join(" ")); }
  await br.close();
}
srv.close();
