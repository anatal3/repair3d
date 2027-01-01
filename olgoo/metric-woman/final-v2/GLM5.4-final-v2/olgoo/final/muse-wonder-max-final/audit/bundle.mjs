import { build } from "esbuild";
await build({ entryPoints: ["src/core/draft.ts","src/core/fields.ts","src/core/scene.ts","src/core/audit.ts","src/core/seam.ts","src/core/bezier.ts","src/core/format.ts","src/export/pdf.ts","src/export/svg.ts"], outdir: "audit/lib", format: "esm", bundle: true, platform: "node", logLevel: "silent" });
console.log("bundled");
