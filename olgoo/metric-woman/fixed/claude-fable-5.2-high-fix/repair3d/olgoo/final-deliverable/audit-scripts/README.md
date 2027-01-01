# audit-scripts

Run from a checkout where this folder sits next to the three project folders (see build.sh for paths).

- build.sh — bundles old-v1, pristine new-v2 and the fixed project for Node (needs esbuild).
- lib.mjs — independent PDF parser + content-stream interpreter (device millimetres).
- t1_print.mjs — page size, 1:1 scale, square, ruler, assembly, lost ink, A4/A3 parity with old-v1.
- t2_findings.mjs — reproduces each reviewer finding in the drafting core.
- t3_extra.mjs — seam allowance, notches, grain line, BBox, off-page ink, tape, text size, layout map.
- t4_engines.mjs — MuPDF + pdf.js: page bounds, pixel-measured square, dots (npm i mupdf pdfjs-dist @napi-rs/canvas).
- t5_dialog.tsx / run_t5.sh — server-renders ExportDialog to read the PDF button state.
- t6_armhole.mjs — armhole curve vs across-back / across-chest.
- t7_tape.mjs — tape graduations before/after.
- t8_nocompress.mjs — same checks with CompressionStream removed (uncompressed PDF).
- t9_dom.tsx / t9_run.mjs — jsdom (not a real browser): types sizes into the real ExportDialog, clicks the PDF button, measures the file; mounts the report site.
- t10_browser.mjs — real Chromium via Playwright: signs up, creates a pattern, opens the export dialog, downloads A4/A3/custom PDFs from the standalone old-v1 and fixed builds (expects them built in /tmp/e2e/{v1,final}) and measures them; also screenshots the report site.
- results/ — raw output of every script ("final" = fixed code, "before" = pristine new-v2).
