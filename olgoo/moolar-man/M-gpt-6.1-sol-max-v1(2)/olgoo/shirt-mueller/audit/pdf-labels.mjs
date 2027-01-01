#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";
import { DOMMatrix, ImageData, Path2D, createCanvas } from "@napi-rs/canvas";
Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { defaultInputs } = await tsImport(
  "../src/core/fields.ts",
  import.meta.url,
);
const { buildDraft } = await tsImport("../src/core/draft.ts", import.meta.url);
const out = fileURLToPath(new URL("./out/", import.meta.url));
const report = JSON.parse(readFileSync(out + "results.json", "utf8"));
const K = 72 / 25.4;
const normalize = (s) =>
  s.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک");
const results = [];
let checkedLabels = 0,
  checkedSamples = 0,
  headerPages = 0;
for (const fixture of report.pdfs) {
  const path = out + `pattern-${fixture.tag}.pdf`;
  const bytes = readFileSync(path),
    raw = bytes.toString("latin1");
  const streams = [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(
    (m) => m[1],
  );
  const tiles = streams
    .map((s) => {
      const m = s.match(/% OLGOO-TILE (\{[^\n]+\})/);
      return m ? { ...JSON.parse(m[1]), stream: s } : null;
    })
    .filter(Boolean);
  assert.ok(
    tiles.every((t) => !/^[-\d. ]+ cm$/m.test(t.stream)),
    "No hidden page scale transform",
  );
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;
  const metadata = await pdf.getMetadata(),
    subject = JSON.parse(metadata.info.Subject);
  const input = {
    ...defaultInputs(subject.table, subject.size, subject.fit),
    values: subject.values,
  };
  const draft = buildDraft(input);
  const labelGroups = new Map(),
    clips = new Map();
  for (let i = 3; i <= pdf.numPages; i++) {
    const tile = tiles[i - 3];
    assert.ok(tile, "Each page has a matching piece ID");
    const page = await pdf.getPage(i),
      viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const header = content.items.filter(
      (t) =>
        t.str?.trim() &&
        Math.abs((viewport.height - t.transform[5]) / K - (tile.m + 2)) < 0.02,
    );
    const headerBoxes = header.map((t) => ({
      x0: t.transform[4] / K,
      x1: (t.transform[4] + t.width) / K,
      height: t.height,
    }));
    assert.ok(
      headerBoxes.every(
        (b) =>
          b.x0 >= tile.m - 0.02 && b.x1 <= viewport.width / K - tile.m + 0.02,
      ),
      "Actual header text stays inside page margins",
    );
    const english = headerBoxes.filter((b) => Math.abs(b.height - 7) < 0.02),
      title = headerBoxes.filter((b) => Math.abs(b.height - 10) < 0.02);
    if (english.length && title.length)
      assert.ok(
        Math.min(...title.map((b) => b.x0)) >=
          Math.max(...english.map((b) => b.x1)) + 1,
        "Project title does not collide with sheet identity",
      );
    const all = normalize(content.items.map((t) => t.str ?? "").join(" "));
    const piece = draft.pieces.find((p) => p.id === tile.piece);
    assert.ok(piece);
    assert.ok(
      all.includes("OLGOO") && all.includes("1:1"),
      "Printed sheet has its identity and scale",
    );
    assert.ok(
      all.replace(/\s/g, "").includes(piece.name.replace(/\s/g, "")),
      "Printed sheet has its Persian piece name",
    );
    headerPages++;
    if (!clips.has(piece.id)) clips.set(piece.id, []);
    clips.get(piece.id).push({
      x0: tile.x,
      y0: tile.y,
      x1: tile.x + tile.cw,
      y1: tile.y + tile.ch,
    });
    const expected = [
      0,
      5,
      ...(piece.interfacing ? [9] : []),
      ...(piece.id === "collar_stand" ? [13] : []),
    ];
    for (const item of content.items) {
      if (!item.str?.trim() || !item.transform) continue;
      const baseline =
        (viewport.height - item.transform[5]) / K - tile.top + tile.y;
      const offset = expected.find(
        (n) => Math.abs(baseline - (piece.label.y * 10 + n)) < 0.02,
      );
      if (offset === undefined) continue;
      const style = content.styles[item.fontName] ?? {};
      const height = Math.abs(item.height ?? item.transform[3]);
      const x0 = item.transform[4] / K - tile.m + tile.x,
        x1 = x0 + item.width / K;
      const y0 = baseline - (Math.max(style.ascent ?? 1, 1) * height) / K;
      const y1 =
        baseline + (Math.max(-(style.descent ?? -0.3), 0.3) * height) / K;
      const key = piece.id + ":" + offset;
      if (!labelGroups.has(key)) labelGroups.set(key, []);
      const signature =
        normalize(item.str) + "|" + x0.toFixed(2) + "|" + baseline.toFixed(2);
      if (!labelGroups.get(key).some((t) => t.signature === signature))
        labelGroups
          .get(key)
          .push({ signature, text: normalize(item.str), x0, x1, y0, y1 });
    }
  }
  for (const id of clips.keys()) {
    const piece = draft.pieces.find((p) => p.id === id),
      rects = clips.get(id);
    const expected = [
      0,
      5,
      ...(piece.interfacing ? [9] : []),
      ...(piece.id === "collar_stand" ? [13] : []),
    ];
    for (const offset of expected) {
      const runs = labelGroups.get(id + ":" + offset);
      assert.ok(
        runs?.length,
        `${fixture.tag}: missing printed label ${id}:${offset}`,
      );
      checkedLabels++;
      const text = runs.map((r) => r.text).join(" ");
      if (offset === 0)
        assert.ok(
          text.replace(/\s/g, "").includes(piece.name.replace(/\s/g, "")),
          `${fixture.tag}: wrong piece title`,
        );
      if (offset === 5)
        assert.ok(
          text.includes("برش") &&
            new RegExp(`(?<!\\d)${piece.cut}(?!\\d)`).test(text),
          `${fixture.tag}: wrong cutting quantity`,
        );
      if (offset === 9)
        assert.ok(
          text.includes("لایی") &&
            new RegExp(`(?<!\\d)${piece.interfacing}(?!\\d)`).test(text),
          `${fixture.tag}: wrong interfacing quantity`,
        );
      for (const box of runs) {
        const nx = Math.max(2, Math.ceil((box.x1 - box.x0) / 1)),
          ny = Math.max(2, Math.ceil(box.y1 - box.y0));
        for (let y = 0; y <= ny; y++)
          for (let x = 0; x <= nx; x++) {
            const px = box.x0 + ((box.x1 - box.x0) * x) / nx,
              py = box.y0 + ((box.y1 - box.y0) * y) / ny;
            assert.ok(
              rects.some(
                (c) =>
                  px >= c.x0 - 0.02 &&
                  px <= c.x1 + 0.02 &&
                  py >= c.y0 - 0.02 &&
                  py <= c.y1 + 0.02,
              ),
              `${fixture.tag}: printed label clipped: ${id}:${offset} at ${px},${py}`,
            );
            checkedSamples++;
          }
      }
    }
  }
  for (const pageIndex of fixture.tag === "A4"
    ? [1, 2, 3, 10, 44, 46, 50]
    : fixture.tag === "custom-210x148"
      ? [1, 2]
      : []) {
    if (pageIndex > pdf.numPages) continue;
    const page = await pdf.getPage(pageIndex),
      vp = page.getViewport({ scale: 1.25 });
    const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp })
      .promise;
    writeFileSync(
      out + `pdf-${fixture.tag}-page-${pageIndex}.png`,
      canvas.toBuffer("image/png"),
    );
  }
  results.push({
    fixture: fixture.tag,
    pages: pdf.numPages,
    pieces: clips.size,
    checkedLabelLines: [...labelGroups.keys()].length,
  });
  await pdf.destroy();
}
const summary = {
  generated: new Date().toISOString(),
  failed: 0,
  checkedLabels,
  checkedSamples,
  headerPages,
  results,
  method:
    "Actual PDF.js text transforms, embedded-font ascent/descent bounds, and union of actual tile clipping rectangles. Bounds are conservative and sampled at <=1 mm.",
};
writeFileSync(out + "pdf-label-results.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
