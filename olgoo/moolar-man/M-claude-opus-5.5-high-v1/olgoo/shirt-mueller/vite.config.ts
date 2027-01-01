import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// خروجی تک‌فایل و آفلاین: dist/index.html
export default defineConfig({
  base: "./",
  plugins: [react(), viteSingleFile()],
});
