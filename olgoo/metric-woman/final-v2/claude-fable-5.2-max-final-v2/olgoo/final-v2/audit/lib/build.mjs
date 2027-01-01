/**
 * کنترل ساخت: tsc --noEmit و vite build روی همین پوشه، تا ادعای «بدون خطا ساخته می‌شود» هم از همان فرمان ممیزی بیاید.
 * خروجی vite در یک پوشهٔ موقت ساخته و پاک می‌شود؛ چیزی در پروژه نمی‌ماند.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** فایل یک بسته را در node_modules همین پوشه یا پوشه‌های بالاتر پیدا می‌کند (مستقل از نقشهٔ exports بسته) */
function findBin(root, rel) {
  for (let dir = root; ; dir = dirname(dir)) {
    const file = join(dir, "node_modules", rel);
    if (existsSync(file)) return file;
    if (dirname(dir) === dir) return null;
  }
}

export function buildCheck(root) {
  const run = (rel, args) => {
    const file = findBin(root, rel);
    if (!file) return { code: null, out: `${rel} پیدا نشد (npm install اجرا نشده است)` };
    const r = spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: "utf8", timeout: 300000 });
    return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
  };
  const tsc = run("typescript/bin/tsc", ["--noEmit", "-p", "tsconfig.json"]);
  const out = mkdtempSync(join(tmpdir(), "olgoo-build-"));
  const vite = run("vite/bin/vite.js", ["build", "--outDir", out, "--emptyOutDir", "--logLevel", "error"]);
  const html = join(out, "index.html");
  const kb = existsSync(html) ? Math.round(statSync(html).size / 1024) : 0;
  rmSync(out, { recursive: true, force: true });
  return {
    tsc: tsc.code, tscErrors: tsc.code === 0 ? 0 : (tsc.out.match(/error TS\d+/g) ?? []).length || (tsc.code === null ? null : 1), tscOut: tsc.out.slice(0, 400),
    vite: vite.code, viteOut: vite.out.slice(0, 400), kb,
  };
}
