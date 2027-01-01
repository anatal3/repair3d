// DOM-level test (jsdom, not a real browser): drives the real ExportDialog and mounts the report site + embedded app.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ExportDialog } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/studio/ExportDialog";
import { buildDraft } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/draft";
import { buildScene } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/scene";
import { auditDraft } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/audit";
import { DEFAULT_E, DEFAULT_M, DEFAULT_S } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/fields";
import RootApp from "/home/user/sandbox/src/App";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const setValue = (el: HTMLInputElement, v: string) => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(el, v); el.dispatchEvent(new window.Event("input", { bubbles: true })); };
const byText = (root: ParentNode, sel: string, txt: string) => [...root.querySelectorAll<HTMLElement>(sel)].find((e) => (e.textContent ?? "").includes(txt));

export async function run(captured: Blob[], measure: (b: Uint8Array) => { pages: number; sizes: string[] }) {
  const out: string[] = [];
  // ——— 1. ExportDialog ———
  const host = document.createElement("div"); document.body.appendChild(host);
  const d = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S); const sc = buildScene(d); const au = auditDraft(d, sc);
  const layers = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula"]) as never;
  const root = createRoot(host);
  await act(async () => { root.render(<ExportDialog draft={d} scene={sc} audit={au} layers={layers} title="آزمون" client="مشتری" onClose={() => {}} />); });
  const pdfBtn = () => byText(host, "button", "گرفتن PDF") as HTMLButtonElement;
  const shownCount = () => /([۰-۹]+) برگ:/.exec(host.textContent ?? "")?.[1].replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
  const getPdf = async () => { const n = captured.length; await act(async () => { pdfBtn().click(); }); for (let i = 0; i < 200 && captured.length === n; i++) await act(async () => { await tick(25); }); if (captured.length === n) return null; return measure(new Uint8Array(await captured[captured.length - 1].arrayBuffer())); };
  // A4 (default radio)
  let r = await getPdf(); out.push(`dialog A4: shown ${shownCount()} sheets | file ${r?.pages} pages, sizes ${r?.sizes.join(" & ")}`);
  // custom
  await act(async () => { (byText(host, "label", "دلخواه")!.querySelector("input") as HTMLInputElement).click(); });
  const fields = () => [...host.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]')];
  out.push(`dialog custom, empty fields: button disabled = ${pdfBtn().disabled}`);
  for (const [w, h] of [["148", "210"], ["210", "148"], ["۲۱۰٫۵", "۲۹۷٫۳"], ["300", "200"], ["215/9", "279.4"]]) {
    await act(async () => { setValue(fields()[0], w); setValue(fields()[1], h); });
    r = await getPdf(); out.push(`dialog custom "${w}" x "${h}": button disabled = ${pdfBtn().disabled} | shown ${shownCount()} sheets | file ${r?.pages} pages, sizes ${r?.sizes.join(" & ")}`);
  }
  await act(async () => { byText(host, "button", "جابه‌جایی")!.click(); });
  r = await getPdf(); out.push(`dialog after swap button: fields "${fields()[0].value}" x "${fields()[1].value}" | file ${r?.pages} pages, sizes ${r?.sizes.join(" & ")}`);
  const bad = [["100", "210"], ["148", "209"], ["5001", "300"], ["abc", "210"], ["", "210"], ["-210", "297"], ["1,500", "900"], ["210mm", "297"], ["0", "0"], ["147.99", "210"], ["5000.01", "5000"]];
  // pass 1: only read the button state (no forcing, so React's own DOM state is what we see)
  let enabled = 0; for (const [w, h] of bad) { await act(async () => { setValue(fields()[0], w); setValue(fields()[1], h); }); if (!pdfBtn().disabled) { enabled++; out.push(`  !! invalid "${w}" x "${h}": button enabled`); } }
  out.push(`dialog invalid sizes: ${bad.length} typed, button enabled: ${enabled}`);
  // pass 2: force-enable the button in the DOM and click anyway
  let made = 0; for (const [w, h] of bad) { await act(async () => { setValue(fields()[0], w); setValue(fields()[1], h); }); const n = captured.length; await act(async () => { pdfBtn().removeAttribute("disabled"); pdfBtn().click(); await tick(60); }); if (captured.length !== n) made++; }
  out.push(`dialog invalid sizes, button forced on and clicked: ${bad.length} tried, files made: ${made}`);
  await act(async () => { root.unmount(); }); host.remove();
  // ——— 2. report site + embedded app ———
  const host2 = document.createElement("div"); document.body.appendChild(host2); const root2 = createRoot(host2);
  await act(async () => { root2.render(<RootApp />); });
  out.push(`site report view: h1 = ${!!host2.querySelector("h1")}, table rows = ${host2.querySelectorAll("tbody tr").length}, cards = ${host2.querySelectorAll("ul li h3").length}, diff lines = ${host2.querySelectorAll("pre span").length}`);
  await act(async () => { byText(host2, "button", "قابل بررسی نبود")!.click(); });
  out.push(`site filter "قابل بررسی نبود": table rows = ${host2.querySelectorAll("tbody tr").length}`);
  const n0 = captured.length; await act(async () => { byText(host2, "button", "پروژهٔ نهایی")!.click(); });
  const zip = captured.length > n0 ? new Uint8Array(await captured[captured.length - 1].arrayBuffer()) : null;
  out.push(`site zip button: blob ${zip?.length} bytes, starts with PK = ${zip ? zip[0] === 0x50 && zip[1] === 0x4b : false}`);
  await act(async () => { byText(host2, "button", "باز کردن برنامهٔ اصلاح‌شده")!.click(); });
  out.push(`site app view: mounted = ${!host2.textContent!.includes("برنامه در این مرورگر باز نشد")}, inputs = ${host2.querySelectorAll("input").length}, back button = ${!!byText(host2, "button", "بازگشت به گزارش")}, text sample = "${(host2.querySelector("h1,h2")?.textContent ?? "").slice(0, 40)}"`);
  await act(async () => { byText(host2, "button", "بازگشت به گزارش")!.click(); });
  out.push(`site back to report: h1 = ${!!host2.querySelector("h1")}`);
  return out;
}
