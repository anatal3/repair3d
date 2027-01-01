// Shared black-box test kit — loopback-only mock sites.
// Usage: node mock-server.mjs [port]   (default: 0 = random, prints MOCK_BASE)
// Every request is appended to results/outgoing.log (the egress record).
// No external connection is ever made by this server.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOG = path.join(HERE, "results", "outgoing.log");
fs.mkdirSync(path.join(HERE, "results"), { recursive: true });

const SLOW_MS = Number(process.env.MOCK_SLOW_MS ?? 6000);

function log(req) {
  const line = `${new Date().toISOString()} ${req.socket.remoteAddress} ${req.method} ${req.url}\n`;
  fs.appendFileSync(LOG, line);
}

const FILTERED_HTML = `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>پیوندها</title></head>
<body><h1>دسترسی به این صفحه امکان‌پذیر نیست</h1>
<p>این صفحه بر اساس قوانین مسدود شده است. سامانه پیوندها.</p>
<iframe src="http://10.10.34.5/block?url=example" width="0" height="0"></iframe></body></html>`;

const CAPTCHA_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Security check</title></head>
<body><h1>Verify you are human</h1><p>checking your browser before accessing</p>
<form><input name="captcha" placeholder="CAPTCHA"><button>Submit</button></form></body></html>`;

function depthPage(n, base) {
  if (n < 4) {
    const next = n + 1 === 4 ? `${base}/depth/4/packages/pytorch/index.html` : `${base}/depth/${n + 1}`;
    return { status: 200, body: `<!doctype html><html><body><h1>depth ${n}</h1><a href="${next}">next level</a></body></html>` };
  }
  return { status: 200, body: `<!doctype html><html><body><h1>pytorch packages</h1><p>pytorch wheelhouse index for intranet mirror</p></body></html>` };
}

const server = http.createServer((req, res) => {
  log(req);
  const url = new URL(req.url, `http://${req.headers.host}`);
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (status, body, type = "text/html; charset=utf-8") => {
    res.writeHead(status, { "content-type": type, "content-length": Buffer.byteLength(body) });
    res.end(body);
  };
  switch (url.pathname) {
    case "/healthy":
      return send(200, `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><title>سالم</title></head><body><h1>صفحه سالم</h1><p>این یک صفحه تستی سالم است. healthy content here.</p></body></html>`);
    case "/slow":
      return setTimeout(() => send(200, `<!doctype html><html><body><h1>slow page</h1><p>eventually loaded</p></body></html>`), SLOW_MS);
    case "/broken-assets":
      return send(200, `<!doctype html><html><body><h1>broken assets</h1><p>text is readable</p><link rel="stylesheet" href="http://127.0.0.1:9/missing.css"><img src="http://127.0.0.1:9/x.png"><script src="http://127.0.0.1:9/y.js"></script></body></html>`);
    case "/captcha":
      return send(200, CAPTCHA_HTML);
    case "/forbidden":
      return send(403, `<!doctype html><html><body><h1>403 Forbidden</h1><p>access denied by WAF</p></body></html>`);
    case "/filtered":
      return send(200, FILTERED_HTML);
    case "/blackhole":
      return; // never respond; client must time out
    case "/bertina-fixture": {
      const q = url.searchParams.get("q") ?? "pytorch";
      return send(200, `<!doctype html><html><body><h1>results for ${q}</h1><a href="${base}/depth/0">repo mirror</a><script>self.__next_f.push(["url":"${base}/depth/4/packages/pytorch/index.html"])</script></body></html>`);
    }
    default:
      break;
  }
  const m = url.pathname.match(/^\/depth\/(\d)(\/packages\/pytorch\/index\.html)?$/);
  if (m) {
    if (m[2]) return send(200, depthPage(4, base).body);
    const n = Number(m[1]);
    if (n <= 3) { const p = depthPage(n, base); return send(p.status, p.body); }
  }
  if (url.pathname === "/depth/4/packages/pytorch/index.html") return send(200, depthPage(4, base).body);
  return send(404, "not found", "text/plain");
});

const port = Number(process.argv[2] ?? 0);
server.listen(port, "127.0.0.1", () => {
  const addr = server.address();
  console.log(`MOCK_BASE=http://127.0.0.1:${addr.port}`);
  console.log(`routes: /healthy /slow /broken-assets /captcha /forbidden /filtered /blackhole /depth/0..3 /depth/4/packages/pytorch/index.html /bertina-fixture?q=`);
});
