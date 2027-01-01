import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { publishStandalone } from "./publish.mjs";

const options = {
  root: fileURLToPath(new URL(".", import.meta.url)),
  configFile: false,
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: Infinity },
};
if (process.argv.includes("--dev")) {
  const server = await createServer({
    ...options,
    server: { host: "0.0.0.0" },
  });
  await server.listen();
  server.printUrls();
} else {
  await build(options);
  publishStandalone(
    fileURLToPath(new URL("./dist/index.html", import.meta.url)),
  );
}
