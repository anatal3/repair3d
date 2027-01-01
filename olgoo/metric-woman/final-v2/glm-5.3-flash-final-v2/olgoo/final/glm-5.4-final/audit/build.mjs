// Bundles one source tree (old-v1 / base / final) into a Node module for measurement.
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const [, , name, root] = process.argv;
mkdirSync(".audit-build", { recursive: true });
const entry = `.audit-build/entry-${name}.ts`;
writeFileSync(entry, [
  "bezier", "draft", "scene", "audit", "seam", "fields", "format",
].map((m) => `export * as ${m} from "${root}/src/core/${m}";`).concat([
  `export * as pdf from "${root}/src/export/pdf";`,
  `export * as outline from "${root}/src/export/outline";`,
  `export * as svg from "${root}/src/export/svg";`,
]).join("\n"));
execFileSync("npx", ["esbuild", entry, "--bundle", "--platform=node", "--format=esm", "--outfile=.audit-build/" + name + ".mjs", "--log-level=warning"], { stdio: "inherit" });
console.log("built", name);
