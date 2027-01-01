// پیش‌نمایش تصویری برای بازبینی چشمی: node audit/preview.mjs [size] [fit]
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), "shirt-prev-")), "core.mjs");
await build({ entryPoints: [join(here, "entry.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
const A = await import(pathToFileURL(out).href);
const size = Number(process.argv[2] ?? 50);
const fit = process.argv[3] ?? "regular";
const d = A.buildDraft(A.sizeRow("A", size).m, { ...A.DEFAULT_P, ...A.FIT_P[fit] }, { ...A.DEFAULT_S, size, fit, seam: { on: true, main: 1, curve: 1, hem: 1.5 } });
const scene = A.buildScene(d);
const layers = new Set(["seam", "guide", "marks", "grain", "label"]);
const sharp = (await import("sharp")).default;
for (const [name, sheets, density] of [["block", ["block"], 50], ["body", ["back", "yoke", "frontR", "frontL"], 30], ["sleeve", ["sleeve"], 45], ["small", ["small", "strips"], 60]]) {
  const svg = A.sceneToSvg(scene, { layers, sheets, title: name });
  writeFileSync(`/tmp/prev-${name}.svg`, svg);
  await sharp(Buffer.from(svg), { density }).flatten({ background: "#ffffff" }).png().toFile(join(here, `preview-${name}.png`));
}
console.log("ok");
