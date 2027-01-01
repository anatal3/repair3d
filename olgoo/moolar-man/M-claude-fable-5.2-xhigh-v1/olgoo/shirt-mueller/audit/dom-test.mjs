#!/usr/bin/env node
/**
 * آزمون خودِ فایل ساخته‌شده (dist/index.html) در jsdom: بارگذاری، ساختن الگو، زبانه‌ها، جای دوخت، آموزش، خروجی SVG و PDF، ذخیرهٔ خودکار.
 * jsdom چیدمان و رسم واقعی ندارد؛ این آزمون جای باز کردن برنامه در مرورگر واقعی را نمی‌گیرد.
 */
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "index.html"), "utf8");
const m = /<script type="module"[^>]*>([\s\S]*?)<\/script>/.exec(html);
if (!m) throw new Error("اسکریپت درون‌خطی پیدا نشد");
if (/<script[^>]+src=|<link[^>]+rel="stylesheet"[^>]+href="(?!data:)/.test(html)) throw new Error("فایل به منبع بیرونی وابسته است");
const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => !/Not implemented: navigation/.test(String(e.message)) && errors.push(String(e.message).slice(0, 300)));
vc.on("error", (e) => errors.push(String(e).slice(0, 300)));
const blobs = [];
const dom = new JSDOM(html.replace(m[0], ""), {
  url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.TextEncoder = TextEncoder;
    w.TextDecoder = TextDecoder;
    if (!w.crypto?.getRandomValues) Object.defineProperty(w, "crypto", { value: webcrypto });
    w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = (q) => ({ matches: /1180|768/.test(q), addEventListener() {}, removeEventListener() {} });
    w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    w.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    const B = w.Blob;
    w.Blob = class extends B { constructor(parts, o) { super(parts, o); blobs.push({ parts, type: o?.type }); } };
    w.URL.createObjectURL = () => "blob:test";
    w.URL.revokeObjectURL = () => {};
  },
});
const w = dom.window;
const d = w.document;
w.addEventListener("error", (e) => errors.push(String(e.message).slice(0, 300)));
w.eval(m[1]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const byText = (sel, t) => [...d.querySelectorAll(sel)].find((e) => e.textContent.replace(/\s+/g, " ").includes(t));
const must = (c, msg) => { if (!c) throw new Error(msg); };
let n = 0;
const step = (msg) => console.log(`  ✓ ${++n}. ${msg}`);

await wait(150);
must(d.getElementById("root").children.length > 0 && byText("h1", "الگوکش پیراهن مردانه"), "صفحهٔ فهرست رندر نشد");
must(d.documentElement.getAttribute("dir") === "rtl" && d.documentElement.lang === "fa", "صفحه فارسی و راست‌چین نیست");
step("فهرست الگوها، فارسی و راست‌چین، بدون منبع بیرونی");

byText("button", "ساختن الگو").click();
await wait(300);
must(/^#\/p\//.test(w.location.hash), "الگو ساخته نشد");
must(byText("button", "خروجی"), "استودیو باز نشد");
const paths0 = d.querySelectorAll("svg[role=img] path").length;
must(paths0 > 80, `نقشه رسم نشد (${paths0} مسیر)`);
step(`ساختن الگو و باز شدن استودیو (${paths0} مسیر روی نقشه)`);

for (const t of ["کنترل", "قطعه‌ها", "منابع", "پروو", "مراحل", "آزادی و فرض", "اندازه"]) {
  byText("[role=tab]", t).click();
  await wait(60);
  must(d.querySelector("[role=tabpanel]")?.textContent.length > 50, `زبانهٔ ${t} خالی است`);
}
byText("[role=tab]", "کنترل").click();
await wait(60);
const audit = d.querySelectorAll("[role=tabpanel]")[1]?.textContent ?? "";
must(/درست/.test(audit) && !/خطا/.test(audit.replace(/خطای/g, "")), "پنل کنترل خطا نشان می‌دهد");
step("هفت زبانه باز شد؛ پنل کنترل بدون خطا");

byText("[role=tab]", "آزادی و فرض").click();
await wait(60);
d.querySelector("input.switch").click();
await wait(200);
const paths1 = d.querySelectorAll("svg[role=img] path").length;
must(paths1 >= paths0 + 13, `جای دوخت اضافه نشد (${paths0} → ${paths1})`);
step(`روشن شدن جای دوخت: ${paths1 - paths0} خط برش تازه`);

byText("button", "آموزش کشیدن الگو").click();
await wait(200);
const during = d.querySelectorAll("svg[role=img] path").length;
must(during < paths1 && byText("b", "خط‌های افقی پایه"), "پخش آموزش شروع نشد");
d.querySelector("button[aria-label='پایان پخش و نمایش کامل']").click();
await wait(100);
step(`آموزش مرحله‌به‌مرحله: مرحلهٔ اول فقط ${during} مسیر نشان می‌دهد`);

byText("button", "خروجی").click();
await wait(150);
must(d.querySelector("dialog[open]") && /برگ/.test(d.querySelector("dialog").textContent), "پنجرهٔ خروجی باز نشد");
blobs.length = 0;
byText("dialog button", "دریافت SVG").click();
await wait(100);
const svg = blobs.find((b) => b.type === "image/svg+xml");
must(svg && String(svg.parts[0]).startsWith("<?xml") && String(svg.parts[0]).length > 50000, "SVG ساخته نشد");
byText("dialog button", "دریافت PDF").click();
for (let i = 0; i < 100 && !blobs.some((b) => b.type === "application/pdf"); i++) await wait(100);
const pdf = blobs.find((b) => b.type === "application/pdf");
must(pdf && Buffer.from(pdf.parts[0]).subarray(0, 5).toString() === "%PDF-", "PDF ساخته نشد");
const pages = (Buffer.from(pdf.parts[0]).toString("latin1").match(/\/Type \/Page \//g) ?? []).length;
step(`خروجی از درون برنامه: SVG ${(String(svg.parts[0]).length / 1024).toFixed(0)}KB و PDF ${pages} برگ`);

await wait(700);
const saved = JSON.parse(w.localStorage.getItem("olgoo-shirt-mueller:docs:v1") ?? "[]");
must(saved.length === 1 && saved[0].s.seam.on === true, "ذخیرهٔ خودکار انجام نشد");
step("ذخیرهٔ خودکار در حافظهٔ مرورگر");

must(errors.length === 0, `خطای زمان اجرا: ${errors.join(" | ")}`);
console.log(`آزمون فایل تکی در jsdom: ${n} گام، بدون خطای زمان اجرا`);
w.close();
