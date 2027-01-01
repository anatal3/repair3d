// Local mock web. Every *.mock.test host is served by one server on 127.0.0.1.
import http from "node:http";
import net from "node:net";

export const state = { down: new Set<string>(), hits: [] as string[] };

/** Accepts TCP connections and then says nothing useful. */
export function startMute(): Promise<{ port: number; close: () => void }> {
  const server = net.createServer((socket) => socket.once("data", () => socket.destroy()));
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as net.AddressInfo).port, close: () => server.close() })));
}

const page = (title: string, body: string, head = "") =>
  `<!doctype html><html lang="fa"><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>${body}</body></html>`;
const prose = "این یک صفحه‌ی آزمایشی با محتوای واقعی است. ".repeat(6);

export function startMock(): Promise<{ port: number; closedPort: number; close: () => void }> {
  const server = http.createServer((req, res) => {
    const host = (req.headers.host ?? "").split(":")[0].replace(/^www\./, "");
    const path = req.url ?? "/";
    state.hits.push(`${host}${path}`);
    if (state.down.has(host)) return void req.socket.destroy();
    const send = (body: string, status = 200, type = "text/html; charset=utf-8") => {
      res.writeHead(status, { "content-type": type });
      res.end(body);
    };
    if (path === "/robots.txt") return send("not found", 404);
    switch (host) {
      case "healthy.mock.test":
        return send(page("سایت سالم", `<h1>سلام</h1><p>${prose} آموزش برنامه‌نویسی پایتون. برنامه نویسی python</p>`));
      case "slow.mock.test":
        return void setTimeout(() => send(page("سایت کند", `<p>${prose}</p>`)), 5000);
      case "broken.mock.test":
        if (path !== "/") return send("missing", 404);
        return send(page("دارایی خراب", `<p>${prose}</p><img src="/gone.png">`, `<link rel="stylesheet" href="/gone.css">`));
      case "stall.mock.test":
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return void res.write(page("بارگذاری ناقص", `<p>${prose}</p>`).replace("</body></html>", "")); // never ends
      case "captcha.mock.test":
        return send(page("بررسی امنیتی", `<div class="g-recaptcha" data-sitekey="x"></div><p>من ربات نیستم</p>`));
      case "forbidden.mock.test":
        return send(page("403", "Forbidden"), 403);
      case "filtered.mock.test":
        return send(page("", `<iframe src="http://10.10.34.34?type=Invalid Site&policy=MainPolicy" style="width:100%;height:100%"></iframe>`));
      case "js.mock.test":
        return send(page("برنامه جاوااسکریپتی", `<div id="app"></div><script>document.getElementById("app").textContent="محتوای ساخته‌شده با جاوااسکریپت zzrendered ".repeat(8)</script>`));
      case "bertina.engine.test":
        return send(page("نتایج", `<a href="/about">درباره</a><a href="http://repo.mock.test:${port}/">مخزن نمونه</a>`));
      case "repo.mock.test": {
        // The term exists only four links below the home page.
        const chain: Record<string, string> = {
          "/": `<a href="/mirrors/">مخازن</a>`,
          "/mirrors/": `<a href="../">بالا</a><a href="/mirrors/python/">python</a>`,
          "/mirrors/python/": `<a href="/mirrors/python/simple/">simple</a><a href="/mirrors/python/?C=M;O=A">sort</a>`,
          "/mirrors/python/simple/": `<a href="/mirrors/python/simple/t/">t</a>`,
          "/mirrors/python/simple/t/": `<h2 id="torch">بسته</h2><p>pytorch package files</p><a href="files/torch-2.0.whl">torch wheel pytorch</a>`,
        };
        const body = chain[path.split("?")[0]];
        return body ? send(page(`Index of ${path}`, `<p>${prose}</p>${body}`)) : send("no", 404);
      }
      default:
        return send("unknown host", 404);
    }
  });
  let port = 0;
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      port = (server.address() as { port: number }).port;
      const probe = http.createServer().listen(0, "127.0.0.1", () => {
        const closedPort = (probe.address() as { port: number }).port;
        probe.close(() => resolve({ port, closedPort, close: () => (server.closeAllConnections(), server.close()) }));
      });
    });
  });
}
