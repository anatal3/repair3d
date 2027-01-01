/**
 * بارکردن هستهٔ یک نسخهٔ الگوکش (پوشهٔ src) به‌صورت یک باندل ESM بدون مرورگر.
 * مسیر نسخه پارامتر است، پس یک آزمونِ واحد روی نسخهٔ پایه و نسخهٔ نهایی اجرا می‌شود.
 */
import { build } from "esbuild";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MODULES = ["core/fields", "core/bezier", "core/draft", "core/seam", "core/audit", "core/scene", "core/steps", "core/format", "export/svg", "export/pdf", "export/outline"];

export async function loadApp(srcDir) {
  let root = path.resolve(srcDir);
  // هم پوشهٔ خودِ برنامه و هم پوشهٔ src آن پذیرفته می‌شود
  try {
    statSync(path.join(root, "src", "core", "draft.ts"));
    root = path.join(root, "src");
  } catch {
    /* root خودش پوشهٔ src است */
  }
  const tmp = mkdtempSync(path.join(os.tmpdir(), "olkesh-audit-"));
  const entry = path.join(tmp, "entry.ts");
  writeFileSync(
    entry,
    MODULES.map((m) => `export * as ${m.split("/")[1]}$ from "${root}/${m}";`).join("\n") +
      "\nexport const APP_SRC = " + JSON.stringify(root) + ";\n",
  );
  const outfile = path.join(tmp, "app.mjs");
  await build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    outfile,
    logLevel: "silent",
    external: ["react", "react-dom", "@fontsource-variable/vazirmatn"],
  });
  const mod = await import(pathToFileURL(outfile).href);
  const app = {};
  for (const m of MODULES) app[m.split("/")[1]] = mod[`${m.split("/")[1]}$`];
  app.dispose = () => rmSync(tmp, { recursive: true, force: true });
  return app;
}
