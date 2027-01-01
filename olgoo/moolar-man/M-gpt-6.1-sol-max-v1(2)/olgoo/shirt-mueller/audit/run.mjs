#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";
import {
  distance,
  length,
  edge,
  mark,
  widthAt,
  crossing,
  dense,
  center,
  along,
  bounds,
} from "./geometry.mjs";

const F = await tsImport("../src/core/fields.ts", import.meta.url);
const { buildDraft } = await tsImport("../src/core/draft.ts", import.meta.url);
const { planTiles, defaultPrintOptions } = await tsImport(
  "../src/export/tiles.ts",
  import.meta.url,
);
const { exportPdf } = await tsImport("../src/export/pdf.ts", import.meta.url);
const { exportSvg } = await tsImport("../src/export/svg.ts", import.meta.url);
const { assertExportable } = await tsImport(
  "../src/export/guard.ts",
  import.meta.url,
);
const { auditDraft } = await tsImport("../src/core/audit.ts", import.meta.url);
const {
  validateWorkspace,
  newProject,
  backupString,
  saveWorkspace,
  loadWorkspace,
} = await tsImport("../src/store/storage.ts", import.meta.url);
const out = fileURLToPath(new URL("./out/", import.meta.url));
mkdirSync(out, { recursive: true });
let assertions = 0,
  geometryRuns = 0;
const cases = [],
  boundary = [],
  pdfs = [],
  checks = [],
  parameterEdges = [];
function check(ok, message) {
  assertions++;
  assert.ok(ok, message);
}
function close(actual, target, tolerance, message) {
  check(
    Number.isFinite(actual) && Math.abs(actual - target) <= tolerance,
    `${message}: actual=${actual}, target=${target}, tolerance=${tolerance}`,
  );
}
const get = (d, id) => {
  const p = d.pieces.find((p) => p.id === id);
  check(!!p, `Piece exists: ${id}`);
  return p;
};

function measure(d, tag) {
  geometryRuns++;
  const v = d.input.values,
    p = (id) => get(d, id),
    L = (id, e) => length(edge(p(id), e));
  const bw = length(mark(p("back"), "width-bw"));
  const cw = length(mark(p("front_left"), "width-cw"));
  const sw =
    length(mark(p("back"), "width-sw-back")) +
    length(mark(p("front_left"), "width-sw-front"));
  const placket =
    mark(p("placket_left"), "cf")[0].a.x -
    edge(p("placket_left"), "attach")[0].a.x;
  close(
    bw + sw + cw - v.chest / 2,
    v.half_chest_ease,
    0.1,
    tag + " half chest ease from drawn guides",
  );
  const girths = {};
  for (const level of ["chest", "waist", "hip"]) {
    const actual =
      2 * widthAt(p("back"), d.levels[level]) +
      widthAt(p("front_left"), d.levels[level]) +
      widthAt(p("front_right"), d.levels[level]) +
      2 * Math.abs(placket);
    const expected =
      v[level] +
      (level === "chest"
        ? 2 * v.half_chest_ease
        : level === "waist"
          ? v.waist_ease
          : 2 * v.half_hip_ease);
    close(actual, expected, 0.1, tag + " finished " + level);
    girths[level] = actual;
  }
  const bodyNeck =
    2 * L("yoke", "neck") +
    L("front_left", "neck") +
    L("front_right", "neck") +
    2 * Math.abs(placket);
  close(bodyNeck, v.neckline_girth, 0.2, tag + " neckline target");
  close(
    2 * L("collar_stand", "neck"),
    bodyNeck,
    0.2,
    tag + " collar stand / body",
  );
  const ac =
    L("back", "armhole") + L("yoke", "armhole") + L("front_left", "armhole");
  const cap = L("sleeve", "cap-front") + L("sleeve", "cap-back");
  close(cap, ac + v.cap_ease, 0.1, tag + " full cap / armhole");
  for (const pair of d.pairs) {
    const a = pair.a.reduce((n, r) => n + L(r.piece, r.edge), 0),
      b = pair.b.reduce((n, r) => n + L(r.piece, r.edge), 0);
    close(b, a + pair.ease, 0.1, tag + " paired seam " + pair.id);
  }
  const s = p("sleeve");
  close(
    along(edge(s, "cap-front"), center(mark(s, "cap-front"))),
    L("front_left", "armhole") -
      along(
        edge(p("front_left"), "armhole"),
        center(mark(p("front_left"), "arm-front")),
      ),
    0.1,
    tag + " front notch walked from underarm",
  );
  close(
    L("sleeve", "cap-back") -
      along(edge(s, "cap-back"), center(mark(s, "cap-back"))),
    L("back", "armhole") -
      along(edge(p("back"), "armhole"), center(mark(p("back"), "arm-back"))),
    0.1,
    tag + " back double notch walked from underarm",
  );
  const neckPath = edge(p("collar_stand"), "neck"),
    neckNotch = along(neckPath, center(mark(p("collar_stand"), "neck-notch")));
  close(
    neckPath[0].a.x > neckPath.at(-1).b.x
      ? length(neckPath) - neckNotch
      : neckNotch,
    L("yoke", "neck"),
    0.1,
    tag + " stand shoulder notch",
  );
  const intakes = s.marks
    .filter((m) => m.kind === "pleat")
    .reduce((n, m) => n + distance(m.segs[2].a, m.segs[2].b), 0);
  close(
    L("sleeve", "hem") - intakes,
    L("cuff", "attach"),
    0.1,
    tag + " cuff after pleats",
  );
  close(
    Math.abs(
      center(mark(p("cuff"), "buttonhole")).x -
        center(mark(p("cuff"), "button")).x,
    ),
    L("cuff", "attach"),
    0.05,
    tag + " actual buttoned cuff circumference",
  );
  close(
    center(mark(p("collar_stand"), "buttonhole")).x,
    mark(p("collar_stand"), "cf")[0].a.x,
    0.02,
    tag + " collar closure is on CF, not on extension",
  );
  for (const wearer of ["left", "right"]) {
    const body = p(`front_${wearer}`),
      pl = p(`placket_${wearer}`);
    const bm = body.marks.filter((m) => m.id.startsWith("button-")),
      pm = pl.marks.filter((m) => m.id.startsWith("button-"));
    check(
      bm.length === pm.length && bm.length > 0,
      tag + " button count matches placket",
    );
    const top = mark(body, "cf")[0].a.y;
    bm.forEach((m, i) => {
      close(
        center(m.segs).y,
        center(pm[i].segs).y + top,
        0.02,
        tag + " every button matches actual placket position",
      );
      if (i)
        close(
          center(m.segs).y - center(bm[i - 1].segs).y,
          v.button_spacing,
          0.02,
          tag + " actual button spacing",
        );
    });
    close(
      center(bm[0].segs).y - top,
      v.first_button,
      0.02,
      tag + " first button",
    );
    check(
      mark(body, "cf")[0].b.y - center(bm.at(-1).segs).y >=
        v.last_button_margin - 1e-6,
      tag + " last button hem clearance",
    );
  }
  for (const piece of d.pieces)
    for (const m of piece.marks) {
      if (m.kind === "button") {
        const b = bounds(m.segs);
        close(
          b.x1 - b.x0,
          v.button_diameter,
          0.02,
          tag + " actual button diameter",
        );
      }
      if (m.kind === "buttonhole")
        close(
          length(m.segs),
          v.buttonhole_length,
          0.02,
          tag + " actual buttonhole length",
        );
    }
  close(
    Math.abs(
      mark(p("sleeve_placket"), "fold-right")[0].a.x -
        mark(p("sleeve_placket"), "fold-left")[0].a.x,
    ),
    v.tower_width,
    0.02,
    tag + " tower nominal width between the two actual folding lines",
  );
  close(
    length(mark(s, "slit")),
    L("sleeve_placket", "attach"),
    0.05,
    tag + " actual tower attachment edge / slit",
  );
  close(
    length(mark(s, "slit")),
    L("sleeve_underlap", "attach"),
    0.05,
    tag + " underlap / slit",
  );
  check(
    length(mark(s, "biceps")) >= v.upper_arm + v.upper_arm_ease,
    tag + " biceps ease",
  );
  check(
    Math.abs(edge(s, "cap-front")[0].a.x) < edge(s, "cap-back")[0].b.x,
    tag + " front narrower than back",
  );
  check(v.half_hip_ease >= 8, tag + " conservative half hip ease");
  const abdomen = length(mark(p("front_left"), "width-abdomen"));
  check(
    abdomen >= cw - 0.000001 &&
      abdomen <=
        widthAt(p("front_left"), d.levels.waist) + Math.abs(placket) + 0.01,
    tag + " actual abdomen guide remains inside waist target",
  );
  const leftShoulder = edge(p("front_left"), "shoulder")[0],
    rightShoulder = edge(p("front_right"), "shoulder")[0];
  close(
    leftShoulder.a.x,
    -rightShoulder.a.x,
    0.000001,
    tag + " actual right front is geometrically mirrored",
  );
  for (const piece of d.pieces) {
    const finite = piece.net.concat(piece.cutPath).every((s) =>
      Object.values(s)
        .filter((x) => x && typeof x === "object")
        .every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)),
    );
    check(finite, tag + " finite " + piece.id);
    close(
      distance(piece.net[0].a, piece.net.at(-1).b),
      0,
      1e-6,
      tag + " closed net " + piece.id,
    );
    check(
      piece.net.every(
        (s, i) => distance(s.b, piece.net[(i + 1) % piece.net.length].a) < 1e-6,
      ),
      tag + " contiguous net " + piece.id,
    );
    close(
      distance(piece.cutPath[0].a, piece.cutPath.at(-1).b),
      0,
      1e-5,
      tag + " closed cut " + piece.id,
    );
    check(!crossing(piece.net), tag + " no net intersection " + piece.id);
    check(!crossing(piece.cutPath), tag + " no cut intersection " + piece.id);
    check(
      !piece.seamTight,
      tag + " no offset curvature singularity " + piece.id,
    );
    check(
      piece.cut > 0 && Number.isInteger(piece.cut),
      tag + " positive cut quantity " + piece.id,
    );
    check(
      piece.marks.some((m) => m.kind === "grain"),
      tag + " grainline " + piece.id,
    );
    if (piece.onFold)
      close(
        piece.box.x0,
        0,
        0.001,
        tag + " zero allowance at fold " + piece.id,
      );
  }
  for (const paper of ["A4", "A3", "custom"]) {
    const options = {
      ...defaultPrintOptions(d),
      paper,
      width: 350,
      height: 500,
      acknowledged: true,
    };
    const plan = planTiles(d, options);
    check(
      plan.pieces.length === d.pieces.length,
      tag + " no missing print piece " + paper,
    );
    for (const pp of plan.pieces) {
      check(
        pp.tiles.length === pp.cols * pp.rows,
        tag + " no missing intermediate tile " + pp.piece.id,
      );
      const last = pp.tiles.at(-1);
      check(
        pp.tiles[0].x <= pp.piece.box.x0 * 10 &&
          pp.tiles[0].y <= pp.piece.box.y0 * 10 &&
          last.x + last.width >= pp.piece.box.x1 * 10 &&
          last.y + last.height >= pp.piece.box.y1 * 10,
        tag + " bounding coverage " + pp.piece.id,
      );
    }
  }
  return {
    tag,
    bw,
    sw,
    cw,
    halfEase: bw + sw + cw - v.chest / 2,
    girths,
    bodyNeck,
    ac,
    cap,
    capHeight: edge(s, "cap-front")[0].a.y,
    pieces: d.pieces.length,
  };
}

console.log(
  "Independent geometry: tables A/B, sizes 44..64, three fits, seam on/off",
);
for (const table of ["A", "B"])
  for (const size of F.SIZES)
    for (const fit of ["slim", "regular", "loose"]) {
      const input = F.defaultInputs(table, size, fit);
      const d = buildDraft(input);
      const tag = `${table}-${size}-${fit}`;
      cases.push(measure(d, tag));
      const netOnly = buildDraft({ ...input, seamOn: false });
      for (const p of d.pieces)
        check(
          JSON.stringify(p.net) === JSON.stringify(get(netOnly, p.id).net),
          tag + " seam layer cannot change net " + p.id,
        );
      measure(netOnly, tag + "-net-only");
    }
for (const fit of ["slim", "regular", "loose"])
  for (const chest of [111.9, 111.999, 112, 112.001, 112.1, 113]) {
    const input = F.setValue(F.defaultInputs("A", 56, fit), "chest", chest);
    const r = measure(buildDraft(input), `boundary-${fit}-${chest}`);
    boundary.push({ fit, chest, ...r });
  }
for (const fit of ["slim", "regular", "loose"]) {
  let input = F.defaultInputs("A", 50, fit);
  input = F.setValue(input, "waist", 112);
  input = F.setValue(input, "front_waist", input.values.back_waist + 1.5);
  input = F.setValue(input, "front_balance", 2);
  cases.push(measure(buildDraft(input), "belly-" + fit));
}
for (const k of ["seam_main", "seam_curve", "seam_hem"]) {
  const input = F.setValue(
    F.defaultInputs(),
    k,
    k === "seam_main" ? 1.5 : k === "seam_curve" ? 0.9 : 3,
  );
  cases.push(measure(buildDraft(input), "allowance-" + k));
}
for (const fit of ["slim", "regular", "loose"])
  for (const ease of [0.3, 1.5])
    cases.push(
      measure(
        buildDraft(F.setValue(F.defaultInputs("A", 50, fit), "cap_ease", ease)),
        `cap-ease-${fit}-${ease}`,
      ),
    );
for (const field of F.FIELDS)
  for (const value of [field.min, field.max]) {
    const input = F.setValue(F.defaultInputs(), field.key, value);
    let d, error;
    try {
      d = buildDraft(input);
    } catch (e) {
      error = e;
    }
    if (!d) {
      check(error instanceof Error, "parameter edge fails safely");
      parameterEdges.push({
        field: field.key,
        value,
        status: "construction-blocked",
        reason: error.message,
      });
      continue;
    }
    const failures = auditDraft(d).filter((r) => r.status === "fail");
    if (failures.length) {
      assert.throws(
        () =>
          assertExportable(
            d,
            d.pieces.map((p) => p.id),
            true,
          ),
        "unsafe parameter edge blocked",
      );
      assertions++;
      parameterEdges.push({
        field: field.key,
        value,
        status: "export-blocked",
        reason: failures.map((r) => r.id).join(","),
      });
    } else {
      measure(d, `parameter-${field.key}-${value}`);
      assertExportable(
        d,
        d.pieces.map((p) => p.id),
        true,
      );
      parameterEdges.push({ field: field.key, value, status: "measured-pass" });
    }
  }
const before = boundary.find((r) => r.fit === "regular" && r.chest === 112),
  after = boundary.find((r) => r.fit === "regular" && r.chest === 112.001);
close(after.bw - before.bw, 0.3001, 0.0001, "112 jump back");
check(after.cw < before.cw, "112 front compensates for back jump");
close(
  after.girths.chest - before.girths.chest,
  0.001,
  0.0001,
  "112 total chest remains continuous",
);
close(F.defaultInputs("A", 54).values.height, 182, 0, "A height not B");
close(F.defaultInputs("B", 54).values.height, 181, 0, "B height not A");
close(F.defaultInputs("A", 54).values.waist, 98, 0, "A waist not B");
close(F.defaultInputs("B", 54).values.waist, 100, 0, "B waist not A");
check(
  F.evidenceFor(F.defaultInputs("A", 50), "neck_girth").kind === "assumption",
  "A neck is not falsely presented as table value",
);
check(
  F.evidenceFor(F.defaultInputs("B", 50), "neck_girth").kind === "document",
  "B neck source is explicit",
);

function expectedCommands(path) {
  const out = [];
  let last = null;
  for (const s of path) {
    if (!last || distance(last, s.a) > 1e-6)
      out.push({ op: "m", c: [s.a.x, s.a.y] });
    out.push(
      s.k === "L"
        ? { op: "l", c: [s.b.x, s.b.y] }
        : { op: "c", c: [s.c1.x, s.c1.y, s.c2.x, s.c2.y, s.b.x, s.b.y] },
    );
    last = s.b;
  }
  return out;
}
function firstPath(stream) {
  const commands = [];
  for (const line of stream.split(/\r?\n/)) {
    const m = line.match(/^([\d.eE+\- ]+) ([mlc])$/);
    if (m) commands.push({ op: m[2], c: m[1].trim().split(/\s+/).map(Number) });
    if (line === "S" && commands.length) return commands;
  }
  return commands;
}
function auditPdf(bytes, d, options, tag) {
  const text = Buffer.from(bytes).toString("latin1");
  const k = 72 / 25.4;
  const boxes = [
    ...text.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g),
  ].map((m) => [Number(m[1]) / k, Number(m[2]) / k]);
  let width =
    options.paper === "A4" ? 210 : options.paper === "A3" ? 297 : options.width;
  let height =
    options.paper === "A4"
      ? 297
      : options.paper === "A3"
        ? 420
        : options.height;
  if (options.landscape) [width, height] = [height, width];
  check(boxes.length > 2, tag + " parsed actual MediaBoxes");
  boxes.forEach(([w, h]) => {
    close(w, width, 0.001, tag + " actual page width");
    close(h, height, 0.001, tag + " actual page height");
  });
  const streams = [
    ...text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g),
  ].map((m) => m[1]);
  const square = streams.some((s) =>
    [...s.matchAll(/([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re/g)].some(
      (m) =>
        Math.abs(Math.abs(Number(m[3])) / k - 100) < 0.001 &&
        Math.abs(Math.abs(Number(m[4])) / k - 100) < 0.001,
    ),
  );
  check(square, tag + " actual PDF calibration rectangle is 100mm x 100mm");
  const visible = new Map();
  let tiles = 0,
    maxCoordinateError = 0;
  for (const stream of streams) {
    const match = stream.match(/% OLGOO-TILE (\{[^\n]+\})/);
    if (!match) continue;
    const meta = JSON.parse(match[1]);
    tiles++;
    const tail = stream.slice(stream.indexOf(match[0]) + match[0].length);
    const rect = tail.match(
      /([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re\s+W\s+n/,
    );
    check(!!rect, tag + " actual clip path on tile");
    const clip = {
      x: Number(rect[1]) / k,
      y: height - Number(rect[2]) / k,
      w: Number(rect[3]) / k,
      h: Math.abs(Number(rect[4])) / k,
    };
    close(clip.x, meta.m, 0.001, tag + " clip origin x");
    close(clip.y, meta.top, 0.001, tag + " clip origin y");
    close(clip.w, meta.cw, 0.001, tag + " clip width");
    close(clip.h, meta.ch, 0.001, tag + " clip height");
    const p = get(d, meta.piece),
      expected = expectedCommands(d.input.seamOn ? p.cutPath : p.net),
      actual = firstPath(tail);
    check(
      actual.length === expected.length,
      tag + " no missing printed curve " + p.id,
    );
    actual.forEach((cmd, i) => {
      const exp = expected[i];
      check(cmd.op === exp.op, tag + " path opcode");
      for (let j = 0; j < cmd.c.length; j += 2) {
        const x = (cmd.c[j] / k - meta.m + meta.x) / 10,
          y = (height - cmd.c[j + 1] / k - meta.top + meta.y) / 10;
        const err = Math.max(
          Math.abs(x - exp.c[j]),
          Math.abs(y - exp.c[j + 1]),
        );
        maxCoordinateError = Math.max(err, maxCoordinateError);
        check(err < 0.00001, tag + " actual vector coordinate 1:1");
      }
    });
    if (!visible.has(meta.piece)) visible.set(meta.piece, []);
    visible.get(meta.piece).push({
      x0: meta.x,
      y0: meta.y,
      x1: meta.x + clip.w,
      y1: meta.y + clip.h,
    });
  }
  check(
    boxes.length === tiles + 2,
    tag + " actual pages and tile metadata agree",
  );
  for (const id of options.ids) {
    const p = get(d, id),
      clips = visible.get(id);
    check(!!clips?.length, tag + " piece not missing " + id);
    for (const q of dense([
      ...p.cutPath,
      ...p.net,
      ...p.marks.flatMap((m) => m.segs),
    ])) {
      check(
        clips.some(
          (c) =>
            q.x * 10 >= c.x0 - 0.001 &&
            q.x * 10 <= c.x1 + 0.001 &&
            q.y * 10 >= c.y0 - 0.001 &&
            q.y * 10 <= c.y1 + 0.001,
        ),
        tag + " actual cut, net and annotation ink covered " + id,
      );
    }
  }
  return {
    tag,
    pages: boxes.length,
    width,
    height,
    pieces: visible.size,
    calibrationMm: 100,
    maxCoordinateErrorCm: maxCoordinateError,
  };
}
console.log("Generating and independently reading PDF vector streams");
for (const fixture of [
  { tag: "A4", paper: "A4", landscape: false },
  { tag: "A3", paper: "A3", landscape: true },
  {
    tag: "custom-350x500",
    paper: "custom",
    width: 350,
    height: 500,
    landscape: false,
  },
  {
    tag: "custom-148x210",
    paper: "custom",
    width: 148,
    height: 210,
    landscape: false,
  },
  {
    tag: "custom-210x148",
    paper: "custom",
    width: 210,
    height: 148,
    landscape: false,
  },
  {
    tag: "large-B64-loose",
    paper: "custom",
    width: 700,
    height: 1000,
    landscape: false,
    table: "B",
    size: 64,
    fit: "loose",
  },
  {
    tag: "custom-148x210-margin20",
    paper: "custom",
    width: 148,
    height: 210,
    landscape: false,
    margin: 20,
    name: "W".repeat(120),
  },
  {
    tag: "custom-210x148-margin12",
    paper: "custom",
    width: 210,
    height: 148,
    landscape: false,
    margin: 12,
  },
]) {
  const d = buildDraft(
    F.defaultInputs(
      fixture.table ?? "A",
      fixture.size ?? 50,
      fixture.fit ?? "regular",
    ),
  );
  const options = { ...defaultPrintOptions(d), ...fixture, acknowledged: true };
  const { bytes } = exportPdf(d, fixture.name ?? "پیراهن آزمون مستقل", options);
  writeFileSync(out + `pattern-${fixture.tag}.pdf`, bytes);
  pdfs.push(auditPdf(bytes, d, options, fixture.tag));
}
const d = buildDraft(F.defaultInputs());
const svg = exportSvg(
  d,
  "پیراهن آزمون",
  d.pieces.map((p) => p.id),
  true,
);
writeFileSync(out + "pattern.svg", svg);
check(
  (svg.match(/data-cut-count=/g) ?? []).length === 13,
  "SVG includes all pieces and cut quantities",
);
const dimensions = svg.match(
  /width="([\d.]+)mm" height="([\d.]+)mm" viewBox="0 0 ([\d.]+) ([\d.]+)"/,
);
close(
  Number(dimensions[1]) / Number(dimensions[3]),
  10,
  1e-9,
  "SVG physical x scale",
);
close(
  Number(dimensions[2]) / Number(dimensions[4]),
  10,
  1e-9,
  "SVG physical y scale",
);
check(
  svg.includes('id="calibration"') && svg.includes('width="10" height="10"'),
  "SVG 100mm calibration",
);
check(
  !svg.includes("<script") && !svg.includes('href="http'),
  "SVG no external runtime dependencies",
);

for (const test of [
  [
    "no-consent",
    () =>
      assertExportable(
        d,
        d.pieces.map((p) => p.id),
        false,
      ),
  ],
  ["empty-selection", () => assertExportable(d, [], true)],
  ["unknown-selection", () => assertExportable(d, ["not-a-piece"], true)],
  [
    "invalid-hip-ease",
    () =>
      assertExportable(
        buildDraft(F.setValue(F.defaultInputs(), "half_hip_ease", 7)),
        d.pieces.map((p) => p.id),
        true,
      ),
  ],
  [
    "wrong-fit-ease",
    () =>
      assertExportable(
        buildDraft(
          F.setValue(F.defaultInputs("A", 50, "slim"), "half_chest_ease", 7.5),
        ),
        d.pieces.map((p) => p.id),
        true,
      ),
  ],
  [
    "tiny-paper",
    () =>
      planTiles(d, {
        ...defaultPrintOptions(d),
        paper: "custom",
        width: 100,
        height: 100,
      }),
  ],
  [
    "overlap-invalid",
    () => planTiles(d, { ...defaultPrintOptions(d), overlap: 100 }),
  ],
  [
    "calibration-does-not-fit",
    () =>
      planTiles(d, {
        ...defaultPrintOptions(d),
        paper: "custom",
        width: 210,
        height: 148,
        margin: 20,
      }),
  ],
  [
    "malformed-backup",
    () =>
      validateWorkspace({
        version: 1,
        activeId: "x",
        projects: [{ id: "x", name: "bad", input: {} }],
      }),
  ],
  ["unsupported-backup", () => validateWorkspace({ version: 2, projects: [] })],
]) {
  assert.throws(test[1], test[0]);
  assertions++;
  checks.push({ id: test[0], pass: true });
}
const p = newProject();
const workspace = { version: 1, activeId: p.id, projects: [p] };
assert.deepEqual(
  validateWorkspace(JSON.parse(backupString(workspace))),
  workspace,
  "backup round-trip preserves every value",
);
assertions++;
assert.throws(
  () =>
    validateWorkspace({
      ...workspace,
      projects: [{ ...p, name: "bad\nname" }],
    }),
  "Control characters cannot corrupt printed labels",
);
assertions++;
assert.throws(
  () => backupString({ ...workspace, projects: [{ ...p, name: "" }] }),
  "Invalid workspace cannot be labeled a valid backup",
);
assertions++;
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
};
saveWorkspace(workspace);
assert.deepEqual(
  loadWorkspace().workspace,
  workspace,
  "Validated save/load roundtrip",
);
assertions++;
const previous = memory.get("olgoo:shirt-mueller:v1");
assert.throws(() =>
  saveWorkspace({ ...workspace, projects: [{ ...p, name: "" }] }),
);
assertions++;
check(
  memory.get("olgoo:shirt-mueller:v1") === previous,
  "Invalid name never overwrites the previous saved project",
);
memory.set("olgoo:shirt-mueller:v1", "{bad-data");
check(
  !!loadWorkspace().error &&
    memory.get("olgoo:shirt-mueller:v1") === "{bad-data",
  "Corrupted storage remains intact for raw recovery",
);
delete globalThis.localStorage;
const noPocket = buildDraft({ ...F.defaultInputs(), pocketOn: false });
check(
  noPocket.pieces.length === 12 &&
    !noPocket.pieces.some((p) => p.id === "pocket"),
  "optional piece data-driven",
);
const report = {
  generated: new Date().toISOString(),
  assertions,
  standardCombinations: 66,
  seamModes: 2,
  geometryCases: geometryRuns,
  parameterEdges,
  failed: 0,
  cases,
  boundary,
  pdfs,
  negativeGuards: checks,
  limits: [
    "No printed-book coordinate comparison",
    "No fabric toile or wearer fitting",
    "No physical printer measurement",
    "Intersection checks are numerical sampling, not an analytic proof",
  ],
};
writeFileSync(out + "results.json", JSON.stringify(report, null, 2));
writeFileSync(
  out + "provenance.json",
  JSON.stringify(
    {
      generated: report.generated,
      labels: F.ORIGIN_LABEL,
      presets: ["A", "B"].map((table) => {
        const input = F.defaultInputs(table, 50, "regular");
        return {
          table,
          size: 50,
          fit: "regular",
          parameters: F.FIELDS.map((f) => ({
            key: f.key,
            label: f.label,
            value: input.values[f.key],
            ...F.evidenceFor(input, f.key),
          })),
        };
      }),
    },
    null,
    2,
  ),
);
writeFileSync(
  out + "summary.md",
  `# Independent Shirt Audit\n\nGenerated: ${report.generated}\n\n- Assertions executed: ${assertions}\n- Standard combinations: 66, each with and without seam allowance\n- Geometry executions: ${report.geometryCases}\n- Failed assertions: 0\n- PDF files actually generated and parsed: ${pdfs.length}\n\n| PDF | Pages | Size (mm) | Pieces | Max coordinate error (cm) |\n| --- | ---: | --- | ---: | ---: |\n${pdfs.map((p) => `| ${p.tag} | ${p.pages} | ${p.width} x ${p.height} | ${p.pieces} | ${p.maxCoordinateErrorCm.toExponential(3)} |`).join("\n")}\n\nLimitations: ${report.limits.join("; ")}.\n\nSew a toile before cutting final fabric.\n`,
);
console.log(
  JSON.stringify(
    {
      assertions,
      standardCombinations: 66,
      geometryCases: report.geometryCases,
      pdfs: pdfs.map((p) => ({ tag: p.tag, pages: p.pages })),
      failed: 0,
    },
    null,
    2,
  ),
);
