import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const application = fileURLToPath(new URL(".", import.meta.url));
const host = resolve(application, "../..");

export function publishStandalone(source, publishHost = false) {
  const html = readFileSync(source, "utf8");
  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) {
    throw new Error("Offline output still contains an external script.");
  }
  const targets = [
    resolve(application, "offline.html"),
    resolve(application, "public/offline.html"),
    resolve(application, "dist/index.html"),
  ];
  if (publishHost) {
    targets.push(resolve(host, "public/offline.html"));
    targets.push(resolve(host, "dist/offline.html"));
  }
  for (const target of targets) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, html);
  }
  console.log(
    `Published self-contained offline application to ${targets.length} locations.`,
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  publishStandalone(resolve(host, "dist/index.html"), true);
}
