// Local mock pages for the acceptance tests. Served by the app itself on
// localhost; nothing here is ever written to the real database.
export const dynamic = "force-dynamic";

const html = (body: string, title = "Mock") => `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;

const LOREM = "این یک صفحهٔ آزمایشی سالم است. محتوای سایت به‌درستی باز می‌شود و شامل چند پاراگراف متن فارسی برای آزمون استخراج و برچسب‌گذاری است. آموزش برنامه‌نویسی، دانلود نرم‌افزار و اخبار اقتصادی. ".repeat(6);

export async function GET(req: Request, ctx: { params: Promise<{ page: string }> }) {
  const { page } = await ctx.params;
  const url = new URL(req.url);
  // use the requested Host (not the bind address 0.0.0.0) so links/assets stay on the same host
  const hostHeader = (req.headers.get("host") ?? url.host).replace(/^localhost/, "127.0.0.1");
  const base = `http://${hostHeader}/api/mock`;

  switch (page) {
    case "healthy":
      return new Response(html(`<h1>صفحهٔ سالم</h1><p>${LOREM}</p><a href="${base}/healthy">خانه</a>`, "سایت سالم"), { headers: { "content-type": "text/html; charset=utf-8" } });
    case "slow": {
      const delay = Number(url.searchParams.get("ms") ?? 5000);
      await new Promise((r) => setTimeout(r, delay));
      return new Response(html(`<h1>صفحهٔ خیلی کند</h1><p>${LOREM}</p>`, "سایت کند"), { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    case "broken-assets":
      return new Response(
        html(`<link rel="stylesheet" href="${base}/missing.css"><script src="${base}/missing.js"></script><img src="${base}/missing.png"><h1>صفحه با فایل‌های شکسته</h1><p>${LOREM}</p>`, "سایت ناقص"),
        { headers: { "content-type": "text/html; charset=utf-8" } },
      );
    case "captcha":
      return new Response(
        html(`<div id="cf-wrapper"><h1>Just a moment...</h1><p>لطفا صبر کنید – تایید کنید که ربات نیستید</p><form><div class="g-recaptcha" data-sitekey="x"></div></form></div>`, "Attention Required"),
        { status: 403, headers: { "content-type": "text/html; charset=utf-8" } },
      );
    case "filtered":
      // real block page: HTTP 200 with an injected iframe to 10.10.34.x (fingerprint from hatamiarash7/CheckFiltering)
      return new Response(html(`<iframe src="http://10.10.34.35/?type=Invalid Site&policy=MainPolicy" style="width:100%;height:100%" frameborder="0"></iframe>`, "M8-4"), {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    case "deep": {
      // deep chain: /deep?n=0 -> 1 -> 2 -> 3 -> 4 (term "pytorch" lives only on n=4)
      const n = Number(url.searchParams.get("n") ?? 0);
      if (n >= 4) {
        return new Response(
          html(`<h1>Package index</h1><p>فهرست بسته‌های علمی.</p><h2 id="ml-frameworks">ML frameworks</h2><p>pytorch 2.3 wheels for cp311 — آموزش نصب pytorch از میرور داخلی.</p><a href="${base}/deep?n=${n}&x=1">self</a>`, "deep level 4"),
          { headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      const decoys = [1, 2, 3].map((d) => `<a href="${base}/decoy?n=${n}&d=${d}">decoy ${d}</a>`).join(" ");
      return new Response(html(`<h1>سطح ${n}</h1><p>${LOREM.slice(0, 200)}</p>${decoys} <a href="${base}/deep?n=${n + 1}">بعدی</a>`, `deep level ${n}`), { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    case "decoy":
      return new Response(html(`<h1>بن‌بست</h1><p>صفحه‌ای بدون لینک و بدون واژهٔ موردنظر.</p>`, "decoy"), { headers: { "content-type": "text/html; charset=utf-8" } });
    default:
      return new Response("not found", { status: 404 });
  }
}
