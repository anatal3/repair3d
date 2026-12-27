// usage: node t9_run.mjs   (needs: npm i jsdom; bundles t9_dom.tsx with esbuild)
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { JSDOM, VirtualConsole } from "jsdom";
import { HERE, parsePdf } from "./lib.mjs";
const ROOT = path.resolve(HERE, "..");
const SRC = path.join(ROOT, "repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src");
fs.writeFileSync(path.join(HERE, "build/t9.tsx"), fs.readFileSync(path.join(HERE, "t9_dom.tsx"), "utf8").replaceAll("SRC/", SRC + "/").replaceAll("ROOT/", ROOT + "/"));
execSync(`"${ROOT}/node_modules/.bin/esbuild" "${HERE}/build/t9.tsx" --bundle --format=cjs --platform=node --jsx=automatic --log-level=error --outfile="${HERE}/build/t9.cjs"`);
const vc = new VirtualConsole(); const errors = []; vc.on("jsdomError", (e) => { if (!/Not implemented: navigation/.test(e.message)) errors.push(e.message.split("\n")[0]); });
const dom = new JSDOM("<!doctype html><html lang=fa dir=rtl><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true, virtualConsole: vc });
const w = dom.window; const captured = [];
w.HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
w.HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
w.scrollTo = () => {};
w.URL.createObjectURL = (b) => { captured.push(b); return "blob:test"; }; w.URL.revokeObjectURL = () => {};
globalThis.URL.createObjectURL = w.URL.createObjectURL; globalThis.URL.revokeObjectURL = () => {};
w.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
for (const k of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "Node", "Event", "MouseEvent", "KeyboardEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "localStorage", "location", "history", "MutationObserver", "matchMedia"]) { try { Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true }); } catch {} }
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const cerr = console.error; const reactErrors = []; console.error = (...a) => { reactErrors.push(String(a[0]).slice(0, 160)); };
const mod = await import(path.join(HERE, "build/t9.cjs"));
const out = await (mod.run ?? mod.default.run)(captured, (bytes) => { const p = parsePdf(bytes); return { pages: p.pages.length, sizes: [...new Set(p.pages.map((q) => `${q.wMm.toFixed(3)}x${q.hMm.toFixed(3)}`))] }; });
console.error = cerr;
console.log(out.join("\n")); console.log("jsdom errors:", errors.length, errors.slice(0, 3).join(" | "), "| console.error calls:", reactErrors.length, reactErrors.slice(0, 3).join(" | "));
process.exit(0);
