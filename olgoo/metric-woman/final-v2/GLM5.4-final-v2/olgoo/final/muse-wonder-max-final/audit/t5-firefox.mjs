import { firefox } from "playwright-core";
import { readFileSync } from "node:fs";

const exe = process.env.HOME + "/.cache/ms-playwright/firefox-1589/firefox/firefox";
const browser = await firefox.launch({ executablePath: exe, headless: true });

// ——— آزمون ۱: خودِ Canvas2D فایرفاکس با خط طول صفر و سر گرد (همان چیزی که pdf.js می‌سازد) ———
const page1 = await browser.newPage();
await page1.setContent(`<canvas id="c" width="120" height="120"></canvas>`);
const res1 = await page1.evaluate(() => {
  const ctx = document.getElementById("c").getContext("2d");
  ctx.clearRect(0, 0, 120, 120);
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = "#1D5AA6";
  const p = new Path2D(); p.moveTo(60, 60); p.lineTo(60, 60);
  ctx.stroke(p);
  const d = ctx.getImageData(50, 50, 20, 20).data;
  let painted = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) painted++;
  return painted;
});
console.log("Canvas2D فایرفاکس: پیکسل رنگ‌شده در ناحیهٔ نقطه (از ۴۰۰):", res1);

// ——— آزمون ۲: PDF واقعی در نمایشگر خودِ فایرفاکس (pdf.js داخلی) ———
const pdfB64 = readFileSync("audit/out-base-a4.pdf").toString("base64");
const page2 = await browser.newPage();
await page2.goto("about:blank");
const res2 = await page2.evaluate(async (b64) => {
  const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/pdf.min.mjs").catch(() => null);
  return { loaded: !!pdfjs };
}, pdfB64).catch((e) => ({ err: String(e).slice(0, 120) }));
console.log("بارگذاری pdfjs از CDN در صفحه:", JSON.stringify(res2));

// نمایشگر داخلی: فایل را باز می‌کنیم و اسکرین‌شات می‌گیریم
const page3 = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
await page3.goto("file:///home/user/sandbox/audit/out-base-a4.pdf");
await page3.waitForTimeout(6000);
await page3.screenshot({ path: "audit/ff-pdf-p1.png" });
console.log("اسکرین‌شات برگ ۱ گرفته شد؛ عنوان صفحه:", await page3.title());
await browser.close();
console.log("تمام");
