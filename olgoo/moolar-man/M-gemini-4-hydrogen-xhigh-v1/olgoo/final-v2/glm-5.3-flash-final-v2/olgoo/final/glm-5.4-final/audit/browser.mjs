// Real Chromium: sign up, create a pattern, open the export dialog, download PDFs; then render pattern pages with pdf.js.
// Needs Playwright + Chromium outside the project:  see audit/README.md
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { readPdf, paths } from "./pdfread.mjs";

const PW = process.env.PW_DIR ?? "/tmp/pw";
const OUT = process.argv[2] ?? ".audit-build/e2e";
mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(PW + "/package.json")("playwright");
const PDFJS = PW + "/node_modules/pdfjs-dist/build/";
const html = readFileSync("dist/index.html");
const server = createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(html);
  }
  const m = url.match(/^\/pdfjs\/([\w.]+)$/);
  if (m && existsSync(PDFJS + m[1])) {
    res.writeHead(200, { "content-type": "text/javascript" });
    return res.end(readFileSync(PDFJS + m[1]));
  }
  res.writeHead(404);
  res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const say = (s) => console.log(s);
let fails = 0;
const check = (ok, msg) => {
  if (!ok) fails++;
  say(`${ok ? "PASS" : "FAIL"} ${msg}`);
};

/** page sizes of a downloaded file; A4 and A3 sheets may be turned for one piece, custom paper never is */
const sizes = (file, pw, ph, mayTurn) => {
  const list = readPdf(readFileSync(`${OUT}/${file}`)).pages.map((p) => [((p.w * 25.4) / 72).toFixed(3), ((p.h * 25.4) / 72).toFixed(3)]);
  const ok = list.every(([w, h]) => (w === pw.toFixed(3) && h === ph.toFixed(3)) || (mayTurn && w === ph.toFixed(3) && h === pw.toFixed(3)));
  const kinds = [...new Set(list.map((s) => s.join("x")))];
  return { ok, text: `${list.length} pages, ${kinds.join(" and ")} mm` };
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

const download = async (file) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "گرفتن PDF" }).click()]);
  await dl.saveAs(`${OUT}/${file}`);
  return dl.suggestedFilename();
};

say(`browser ${browser.version()}`);
await page.goto(base + "/");
await page.getByLabel("نام", { exact: true }).fill("آزمون");
await page.getByLabel("نام کاربری").fill("tester");
await page.getByLabel("رمز").fill("secret12");
await page.getByRole("button", { name: "ساختن حساب" }).click();
await page.waitForFunction(() => !document.querySelector('input[type="password"]'));
say("signed up; the account was created in the browser's own storage");

const create = async (title, measures = {}) => {
  await page.goto(base + "/#/new");
  await page.locator("#f-title").fill(title);
  for (const [k, v] of Object.entries(measures)) await page.getByLabel(k, { exact: false }).fill(String(v));
  await page.getByRole("button", { name: "ساختن الگو" }).click();
  await page.getByRole("button", { name: "خروجی" }).waitFor();
};

const E2E = !process.env.PDFJS_ONLY; // PDFJS_ONLY=1: only the rendering check, on the file given as the third argument
if (E2E) {
// 1. default pattern: A4, A3 and three custom sizes, all downloaded from the dialog
await create("الگوی آزمون");
await page.screenshot({ path: `${OUT}/studio.png` });
await page.getByRole("button", { name: "خروجی" }).click();
const btn = page.getByRole("button", { name: "گرفتن PDF" });
await btn.waitFor();
check(!(await btn.isDisabled()), "default pattern: the PDF button is on (three warnings, no red row)");
say(`dialog says: ${(await page.getByText(/برگ خلاصه و/).textContent()).trim()}`);
const a4 = await download("a4.pdf");
let s = sizes("a4.pdf", 210, 297, true);
check(s.ok, `A4 downloaded from the dialog ("${a4}"): ${s.text}`);
await page.getByText("A3", { exact: true }).click();
await download("a3.pdf");
s = sizes("a3.pdf", 297, 420, true);
check(s.ok, `A3 downloaded: ${s.text}`);

await page.getByText("دلخواه", { exact: true }).click();
const w = page.getByLabel("عرض (میلی‌متر)");
const h = page.getByLabel("ارتفاع (میلی‌متر)");
const typed = [
  ["215.9", "279.4", "custom-decimal.pdf", 215.9, 279.4, "typed with a decimal point"],
  ["۲۱۰", "۲۹۷", "custom-persian.pdf", 210, 297, "typed with Persian digits"],
  ["300", "200", "custom-landscape.pdf", 300, 200, "wider than tall"],
  ["۱۴۸.۵", "۲۱۰", "custom-small.pdf", 148.5, 210, "smallest allowed, mixed digits"],
];
for (const [a, b, file, pw, ph, note] of typed) {
  await w.fill(a);
  await h.fill(b);
  await page.getByText(/هر برگ PDF دقیقاً/).waitFor();
  await download(file);
  s = sizes(file, pw, ph, false);
  check(s.ok, `custom ${pw} x ${ph} mm ${note}: ${s.text}`);
}
await page.screenshot({ path: `${OUT}/dialog.png` });
for (const [a, b] of [["100", "50"], ["148", "200"], ["abc", "297"], ["", "297"], ["5001", "6000"], ["-210", "297"]]) {
  await w.fill(a);
  await h.fill(b);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((el) => el.textContent.includes("گرفتن PDF") && el.disabled));
  check(await btn.isDisabled(), `invalid custom size "${a}" x "${b}": the PDF button is off`);
}
await w.fill("210");
await h.fill("");
await page.getByRole("button", { name: "جابه‌جایی عرض و ارتفاع" }).click();
check((await w.inputValue()) === "" && (await h.inputValue()) === "210", "swap button exchanges width and height");
await page.keyboard.press("Escape");

// 2. a pattern with a red row: the dialog refuses to make a PDF
await create("الگوی خراب", { "دور سینه": 60, "دور کمر": 45, "دور باسن": 200 });
await page.getByRole("button", { name: "خروجی" }).click();
await page.getByText(/نباید بریده شود/).waitFor();
check(await btn.isDisabled(), "pattern with a red row: the PDF button is off");
check(await page.getByRole("button", { name: /گرفتن SVG/ }).isDisabled(), "pattern with a red row: the SVG button is off");
await page.screenshot({ path: `${OUT}/dialog-red.png` });
await btn.evaluate((el) => (el.disabled = false));
let leaked = false;
const onDl = () => (leaked = true);
page.on("download", onDl);
await btn.click();
await page.waitForTimeout(1500);
page.off("download", onDl);
check(!leaked, "pattern with a red row: even with the button switched on by hand, no file is produced");

}
// 3. are the numbered points drawn by pdf.js?  (sheet millimetres from the top-left corner)
const K = 72 / 25.4;
const C = "-?[\\d.]+";
const DISC = new RegExp(`(${C}) (${C}) m (?:${C} ){5}${C} c (?:${C} ){5}${C} c (?:${C} ){5}${C} c (?:${C} ){5}${C} c h f`, "g");
const ZERO = new RegExp(`(${C}) (${C}) m \\1 \\2 l S`, "g");
/** numbered points as the PDF draws them: a filled disc of radius 0.75, or a zero-length line with a round cap */
const findDots = (form) => {
  const plain = form.replace(/q [\s\S]*?\nQ\n/g, ""); // text runs removed
  const out = [];
  for (const m of plain.matchAll(DISC)) out.push([+m[1] - 0.75, +m[2]]);
  for (const m of plain.matchAll(ZERO)) out.push([+m[1], +m[2]]);
  return out;
};
const file = process.argv[3] ?? "a4.pdf";
const bytes = [...readFileSync(`${OUT}/${file}`)];
const doc = readPdf(readFileSync(`${OUT}/${file}`));
const pages = [];
for (const pg of doc.pages) {
  if (!pg.form) continue;
  const P = paths(pg.content);
  const tr = P.cms.find((c) => c.depth === 2 && c.m[1] === 0 && c.m[2] === 0 && Math.abs(c.m[0] - K) < 1e-9);
  if (!tr) continue;
  const tx = 10 - tr.m[4] / K;
  const ty = 10 + (tr.m[5] / K - pg.h / K);
  const clip = P.rects.find(([a, b]) => Math.abs(a[0] - 10) < 0.01 && Math.abs(Math.max(a[1], b[1]) - (pg.h / K - 10)) < 0.01);
  if (!clip) continue;
  const cw = Math.abs(clip[1][0] - clip[0][0]), chh = Math.abs(clip[1][1] - clip[0][1]);
  // the form holds the whole piece; only the points that lie on this sheet can be visible
  const dots = findDots(pg.form).map(([x, y]) => [x - tx + 10, y - ty + 10]).filter(([X, Y]) => X >= 11 && X <= 9 + cw && Y >= 11 && Y <= 9 + chh);
  if (dots.length) pages.push({ index: doc.pages.indexOf(pg), dots });
  if (pages.length >= 6) break;
}
const rendered = await page.evaluate(
  async ({ base, bytes, pages }) => {
    const pdfjs = await import(base + "/pdfjs/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = base + "/pdfjs/pdf.worker.mjs";
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    const scale = 300 / 72;
    const pxmm = 300 / 25.4;
    const out = { version: pdfjs.version, dots: [], ink: 0 };
    for (const p of pages) {
      const pg = await doc.getPage(p.index + 1);
      const canvas = document.createElement("canvas");
      const vp = pg.getViewport({ scale });
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const c2 = canvas.getContext("2d", { willReadFrequently: true });
      await pg.render({ canvasContext: c2, viewport: vp }).promise;
      const all = c2.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < all.length; i += 4 * 97) if (all[i] < 200 || all[i + 1] < 200 || all[i + 2] < 200) out.ink++;
      const R = Math.ceil(pxmm);
      for (const [x, y] of p.dots) {
        const cx = x * pxmm, cy = y * pxmm;
        let n = 0;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy > R * R) continue;
          const i = 4 * ((Math.round(cy) + dy) * canvas.width + Math.round(cx) + dx);
          if (all[i] < 200 || all[i + 1] < 200 || all[i + 2] < 200) n++;
        }
        out.dots.push(n);
      }
      if (p === pages[0]) {
        const small = document.createElement("canvas");
        small.width = 700;
        small.height = 990;
        small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
        out.shot = small.toDataURL("image/png");
      }
    }
    return out;
  },
  { base, bytes, pages }
);
if (rendered.shot) writeFileSync(`${OUT}/pdfjs-page.png`, Buffer.from(rendered.shot.split(",")[1], "base64"));
const full = 0.8 * Math.PI * 0.75 * 0.75 * (300 / 25.4) ** 2;
const missing = rendered.dots.filter((n) => n < full).length;
say(`pdf.js ${rendered.version} rendered ${pages.length} pattern pages of ${file} at 300 dpi (${rendered.ink} sampled ink pixels): ${rendered.dots.length} numbered points in the file, ${rendered.dots.length - missing} fully drawn, ${missing} missing or incomplete; smallest ${Math.min(...rendered.dots)} px, largest ${Math.max(...rendered.dots)} px (a filled 1.5 mm disc is about ${Math.round(Math.PI * 0.75 * 0.75 * (300 / 25.4) ** 2)} px)`);
check(missing === 0 && rendered.dots.length >= 10, "numbered points are drawn by pdf.js");

check(errors.length === 0, `no browser errors (${errors.length ? errors.join(" | ") : "none"})`);
await browser.close();
server.close();
console.log(`RESULT browser: ${fails} failed`);
process.exit(fails ? 1 : 0);
