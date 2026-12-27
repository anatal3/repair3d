# اسکریپت‌های بازبینی (Audit scripts)

این پوشه بخشی از سایت گزارش نیست و در build نمی‌آید. فقط برای شفافیت این‌جاست: هر عددی که در گزارش آمده از این اسکریپت‌ها درآمده است.

These scripts were run against a clone of `anatal3/repair3d` (folder `olgoo`, commit `22dcb50`) placed in `/tmp/audit/repo`.
Both app versions were bundled for Node with esbuild into `/tmp/audit/lib_old.mjs` and `/tmp/audit/lib_new.mjs`; no file of the audited project was edited.
Paths inside the scripts point to `/tmp/audit`, so adjust them before re-running.

| File | What it measures |
| --- | --- |
| `hlib.mjs` | Independent PDF reader + content-stream interpreter and SVG reference parser (auditor's own code) |
| `h1.mjs` | A: byte identity A4/A3 old vs new. B: page size, scale, calibration square, footer ruler, cross-mark assembly, coverage and geometry vs `svg.ts` |
| `h2.mjs` | C: sweep of random paper sizes. C2: empty-tile fuzz. D: invalid paper input. E: narrow sheets, long names, 100+ sheets. F: no `CompressionStream` |
| `h4.mjs` | Old `A4` vs new custom 210x297: page content identity |
| `h3.mjs`, `h5.mjs`, `h6.mjs`, `h7.mjs`, `h10.mjs` | Drafting math: seam lengths, the three default warnings, standard sizes, fuzz for NaN / open / self-crossing outlines, seam-allowance cut line, shoulder drop |
| `h8.mjs`, `h9.mjs` | Chromium download vs Node output; list of dot positions for the renderer tests |
| `r1.py`, `r2.py` | MuPDF raster checks (square, dots) |
| `r3.py`, `r4.py` | PDFium raster checks and whole-page PDFium vs pdf.js comparison |
| `browser/e2e.mjs`, `browser/e2e2.mjs` | Real Chromium end-to-end run of the export dialog (old and new app) |
| `browser/pj*.mjs` | pdf.js rendering in Node |
| `results/*.json` | Raw results |
