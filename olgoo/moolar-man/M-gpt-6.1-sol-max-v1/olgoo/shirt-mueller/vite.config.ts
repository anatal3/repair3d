import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "node:path";
export default defineConfig({
  root: path.resolve(process.cwd(), "olgoo/shirt-mueller"),
  plugins: [react(), viteSingleFile()],
  base: "./",
  build: { outDir: "dist", emptyOutDir: true, target: "es2020", cssCodeSplit: false, assetsInlineLimit: 10000000 },
});
