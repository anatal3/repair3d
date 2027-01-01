import {
  type P,
  type Seg,
  pt,
  line,
  cubic,
  reverse,
  pathLen,
  at,
  atLength,
  split,
  tAtY,
  pathBox,
  dist,
  mapSeg,
  rotate,
} from "./bezier";
import { type Inputs, rawWidths, classify } from "./fields";
import { seamPath } from "./seam";
import type {
  Draft,
  PatternPiece,
  Edge,
  EdgeKind,
  Mark,
  MarkKind,
  SeamPair,
} from "./types";
export type { Draft, Edge, PatternPiece } from "./types";

const E = (id: string, kind: EdgeKind, segs: Seg | Seg[]): Edge => ({
  id,
  kind,
  segs: Array.isArray(segs) ? segs : [segs],
});
const M = (
  id: string,
  kind: MarkKind,
  segs: Seg | Seg[],
  label?: string,
): Mark => ({ id, kind, segs: Array.isArray(segs) ? segs : [segs], label });
const rev = (s: Seg[]) => [...s].reverse().map(reverse);
function solve(
  fn: (v: number) => number,
  target: number,
  lo: number,
  hi: number,
) {
  if (fn(lo) > target || fn(hi) < target)
    throw new Error(
      "حل هندسی در محدوده مجاز ممکن نیست؛ اندازه‌ها و تعادل یقه یا آستین را بازبینی کنید.",
    );
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (fn(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
const poly = (points: P[]) =>
  points.map((p, i) => line(p, points[(i + 1) % points.length]));
function splitPathAtY(path: Seg[], y: number): [Seg[], Seg[]] {
  const top: Seg[] = [];
  for (let i = 0; i < path.length; i++) {
    const s = path[i];
    const t = tAtY(s, y);
    if (t !== null) {
      const [a, b] = split(s, t);
      return [
        [...top, a],
        [b, ...path.slice(i + 1)],
      ];
    }
    top.push(s);
  }
  throw new Error("خط یوک حلقه را قطع نمی‌کند.");
}
function notch(
  path: Seg[],
  fraction: number,
  id: string,
  double = false,
): Mark {
  const total = pathLen(path);
  const ticks: Seg[] = [];
  for (const delta of double ? [-0.22, 0.22] : [0]) {
    const { p, t } = atLength(path, total * fraction + delta);
    ticks.push(
      line(
        pt(p.x - t.y * 0.35, p.y + t.x * 0.35),
        pt(p.x + t.y * 0.35, p.y - t.x * 0.35),
      ),
    );
  }
  return M(id, "notch", ticks);
}
function grain(x: number, y: number, length: number, angle = 0): Mark {
  const head = Math.min(0.9, length / 4),
    wing = head / 2;
  const segs = [
    line(pt(x, y), pt(x, y + length)),
    line(pt(x, y), pt(x - wing, y + head)),
    line(pt(x, y), pt(x + wing, y + head)),
    line(pt(x, y + length), pt(x - wing, y + length - head)),
    line(pt(x, y + length), pt(x + wing, y + length - head)),
  ];
  return M(
    "grain",
    "grain",
    angle
      ? segs.map((s) =>
          mapSeg(s, (p) =>
            rotate(p, pt(x, y + length / 2), (angle * Math.PI) / 180),
          ),
        )
      : segs,
  );
}
interface PieceSpec extends Omit<
  PatternPiece,
  "net" | "cutPath" | "box" | "seamTight"
> {}
function finish(spec: PieceSpec, input: Inputs): PatternPiece {
  let edges = spec.edges;
  const points = edges.flatMap((e) =>
    e.segs.flatMap((s) => [s.a, at(s, 0.5), s.b]),
  );
  const area = points.reduce((n, p, i) => {
    const q = points[(i + 1) % points.length];
    return n + p.x * q.y - q.x * p.y;
  }, 0);
  if (area < 0)
    edges = [...edges].reverse().map((e) => ({ ...e, segs: rev(e.segs) }));
  const net = edges.flatMap((e) => e.segs);
  const v = input.values;
  const seam = {
    on: input.seamOn,
    main: v.seam_main,
    curve: v.seam_curve,
    hem: v.seam_hem,
  };
  const cut = input.seamOn
    ? seamPath(edges, seam)
    : { path: net, tight: false };
  const transform = (p: P) => (spec.mirrorX ? pt(-p.x, p.y) : p);
  const finalEdges = edges.map((e) => ({
    ...e,
    segs: e.segs.map((s) => mapSeg(s, transform)),
  }));
  const finalCut = cut.path.map((s) => mapSeg(s, transform));
  return {
    ...spec,
    edges: finalEdges,
    marks: spec.marks.map((m) => ({
      ...m,
      segs: m.segs.map((s) => mapSeg(s, transform)),
    })),
    label: transform(spec.label),
    net: spec.mirrorX ? net.map((s) => mapSeg(s, transform)) : net,
    cutPath: finalCut,
    box: pathBox(finalCut),
    seamTight: cut.tight,
  };
}
const colors = {
  body: "#427563",
  sleeve: "#487e70",
  collar: "#8b8063",
  detail: "#6f887b",
};
export function buildDraft(input: Inputs): Draft {
  const v = input.values;
  const pieces: PatternPiece[] = [];
  const pairs: SeamPair[] = [];
  const closure = (
    id: string,
    kind: "button" | "buttonhole",
    x: number,
    y: number,
    vertical = true,
  ): Mark => {
    if (kind === "buttonhole") {
      const h = v.buttonhole_length / 2;
      return M(
        id,
        kind,
        line(
          pt(x - (vertical ? 0 : h), y - (vertical ? h : 0)),
          pt(x + (vertical ? 0 : h), y + (vertical ? h : 0)),
        ),
      );
    }
    const r = v.button_diameter / 2,
      k = r * 0.5522847498307936;
    return M(id, kind, [
      cubic(pt(x + r, y), pt(x + r, y + k), pt(x + k, y + r), pt(x, y + r)),
      cubic(pt(x, y + r), pt(x - k, y + r), pt(x - r, y + k), pt(x - r, y)),
      cubic(pt(x - r, y), pt(x - r, y - k), pt(x - k, y - r), pt(x, y - r)),
      cubic(pt(x, y - r), pt(x + k, y - r), pt(x + r, y - k), pt(x + r, y)),
      line(pt(x - r * 0.35, y), pt(x + r * 0.35, y)),
      line(pt(x, y - r * 0.35), pt(x, y + r * 0.35)),
    ]);
  };
  const add = (spec: PieceSpec) => {
    const p = finish(spec, input);
    pieces.push(p);
    return p;
  };
  const common = {
    cut: 1,
    onFold: false,
    mirrored: false,
    mirrorX: false,
    interfacing: 0,
    note: "",
    color: colors.body,
  };
  const raw = rawWidths(v.chest);
  const ease = v.half_chest_ease;
  const bw = v.back_width + ease * v.back_ease_share;
  const sw = raw.sw + ease * v.scye_ease_share;
  // Preserve total chest width even when a measured back width replaces the estimate.
  const cw = v.chest / 2 + ease - bw - sw;
  const abw = Math.max(cw, v.waist / 4 - v.abdomen_deduction);
  const q = (v.chest + 2 * ease) / 4;
  const wq = (v.waist + v.waist_ease) / 4;
  const hq = (v.hip + 2 * v.half_hip_ease) / 4;
  const D = v.scye_depth + v.depth_ease - v.arm_depth_deduction;
  const W = v.back_waist + v.back_length_ease;
  const H = W + v.hip_depth;
  const L = v.shirt_length;
  const endY = L - v.hem_rise;
  const overlap = v.placket_width / 2;
  const Nw = v.neck_girth / 6;
  const shoulderL = v.shoulder_length;
  const bx = Math.sqrt(shoulderL ** 2 - v.shoulder_drop ** 2);
  const fx = Math.sqrt(shoulderL ** 2 - v.front_drop ** 2);
  if (
    ![bw, cw, q - bw, q - cw, bx, fx].every((n) => Number.isFinite(n) && n > 1)
  )
    throw new Error("عرض پشت، سینه یا شانه با اندازه‌ها سازگار نیست.");
  const nb = pt(
    Nw + v.back_neck_extra + (v.shoulder_drop / shoulderL) * v.shoulder_shift,
    -v.back_neck_rise - (bx / shoulderL) * v.shoulder_shift,
  );
  const sb = pt(nb.x + bx, nb.y + v.shoulder_drop);
  const nf = pt(
    Nw - (v.front_drop / shoulderL) * v.shoulder_shift,
    (fx / shoulderL) * v.shoulder_shift - (v.front_waist - v.back_waist),
  );
  const sf = pt(nf.x + fx, nf.y + v.front_drop);
  const nbCurve = cubic(
    pt(0, 0),
    pt(nb.x * 0.55, 0),
    pt(nb.x * 0.95, nb.y * 0.42),
    nb,
  );
  const frontNeck = (depth: number) =>
    cubic(
      nf,
      pt(nf.x, nf.y + (depth - nf.y) * v.neck_shape),
      pt(overlap + (nf.x - overlap) * v.neck_shape, depth),
      pt(overlap, depth),
    );
  const neckDepth = solve(
    (n) => pathLen([frontNeck(n)]),
    v.neckline_girth / 2 - pathLen([nbCurve]) - overlap,
    nf.y + 1,
    D - 2,
  );
  const nfCurve = frontNeck(neckDepth);
  const curve = v.armhole_shape;
  const qb = pt(bw - 0.6 * curve, D - v.scye_depth / 4);
  const qf = pt(cw - 0.7 * curve, D - sw / 4);
  const under = pt(q, D);
  const armB = [
    cubic(
      sb,
      pt(sb.x + 0.3 * curve, sb.y + (qb.y - sb.y) * 0.45),
      pt(qb.x, qb.y - 3 * curve),
      qb,
    ),
    cubic(qb, pt(qb.x, qb.y + 3 * curve), pt(q - 3 * curve, D), under),
  ];
  const armF = [
    cubic(
      sf,
      pt(sf.x - 0.1, sf.y + (qf.y - sf.y) * 0.5),
      pt(qf.x, qf.y - 3 * curve),
      qf,
    ),
    cubic(qf, pt(qf.x, qf.y + 2.7 * curve), pt(q - 3.5 * curve, D), under),
  ];
  const [yokeArm, backArm] = splitPathAtY(armB, v.yoke_depth);
  const yokeEnd = yokeArm[yokeArm.length - 1].b;
  const side = [
    cubic(
      under,
      pt(q, D + (W - D) * 0.42),
      pt(wq, W - (W - D) * 0.28),
      pt(wq, W),
    ),
    cubic(
      pt(wq, W),
      pt(wq, W + (H - W) * 0.32),
      pt(hq, H - (H - W) * 0.32),
      pt(hq, H),
    ),
    line(pt(hq, H), pt(hq, endY)),
  ];
  const backHem = cubic(
    pt(hq, endY),
    pt(hq * 0.7, L),
    pt(hq * 0.3, L),
    pt(0, L),
  );
  const frontHem = cubic(
    pt(hq, endY),
    pt(hq * 0.7, L + v.front_balance),
    pt(overlap + hq * 0.25, L + v.front_balance),
    pt(overlap, L + v.front_balance),
  );
  const levels = (front = false): Mark[] =>
    [D, W, H].map((y, i) =>
      M(
        `level-${["chest", "waist", "hip"][i]}`,
        "guide",
        line(pt(front ? overlap : 0, y), pt([q, wq, hq][i], y)),
        ["خط سینه", "خط کمر", "خط باسن"][i],
      ),
    );
  add({
    ...common,
    id: "back",
    name: "پشت",
    english: "Back",
    code: "01",
    category: "body",
    onFold: true,
    edges: [
      E("yoke", "seam", line(pt(0, v.yoke_depth), yokeEnd)),
      E("armhole", "armhole", backArm),
      E("side", "side", side),
      E("hem", "hem", backHem),
      E("cb", "fold", line(pt(0, L), pt(0, v.yoke_depth))),
    ],
    marks: [
      ...levels(),
      M("width-bw", "guide", line(pt(0, D), pt(bw, D))),
      M("width-sw-back", "guide", line(pt(bw, D), under)),
      grain(q * 0.43, W - 4, 19),
      notch(backArm, 0.55, "arm-back", true),
      M("side-waist", "notch", line(pt(wq - 0.35, W), pt(wq + 0.35, W))),
      M(
        "yoke-notch",
        "notch",
        line(
          pt(yokeEnd.x * 0.55, v.yoke_depth - 0.35),
          pt(yokeEnd.x * 0.55, v.yoke_depth + 0.35),
        ),
      ),
    ],
    label: pt(q * 0.48, W + 3),
    note: "۱ بار روی دولای بسته؛ بدون پیلی پشت. یوک جدا دوخته شود.",
  });
  add({
    ...common,
    id: "yoke",
    name: "یوک پشت",
    english: "Back yoke",
    code: "02",
    category: "body",
    cut: 2,
    onFold: true,
    color: "#648777",
    edges: [
      E("neck", "neck", nbCurve),
      E("shoulder", "shoulder", line(nb, sb)),
      E("armhole", "armhole", yokeArm),
      E("bottom", "seam", line(yokeEnd, pt(0, v.yoke_depth))),
      E("cb", "fold", line(pt(0, v.yoke_depth), pt(0, 0))),
    ],
    marks: [
      grain(q * 0.4, 2.5, 4.2, v.yoke_grain_angle),
      M(
        "yoke-notch",
        "notch",
        line(
          pt(yokeEnd.x * 0.55, v.yoke_depth - 0.35),
          pt(yokeEnd.x * 0.55, v.yoke_depth + 0.35),
        ),
      ),
    ],
    label: pt(q * 0.5, 5),
    note: "۲ بار روی دولای بسته؛ یوک بیرونی و داخلی، بدون لایی.",
  });
  for (const wearer of ["right", "left"] as const) {
    const left = wearer === "left";
    const bodyMarks: Mark[] = [
      ...levels(true),
      M("width-cw", "guide", line(pt(0, D), pt(cw, D))),
      M("width-abdomen", "guide", line(pt(0, W), pt(abw, W))),
      M("width-sw-front", "guide", line(pt(cw, D), under)),
      M("cf", "guide", line(pt(0, neckDepth), pt(0, L + v.front_balance))),
      grain(q * 0.52, W - 4, 19),
      notch(armF, 0.66, "arm-front"),
      M("side-waist", "notch", line(pt(wq - 0.35, W), pt(wq + 0.35, W))),
    ];
    for (
      let y = neckDepth + v.first_button;
      y < L + v.front_balance - v.last_button_margin;
      y += v.button_spacing
    )
      bodyMarks.push(
        closure(`button-${y}`, left ? "buttonhole" : "button", 0, y),
      );
    if (left && input.pocketOn) {
      const x = v.pocket_offset,
        y = D - 1,
        w = v.pocket_width,
        h = v.pocket_height;
      bodyMarks.push(
        M(
          "pocket-place",
          "pocket",
          poly([
            pt(x, y),
            pt(x + w, y),
            pt(x + w, y + h),
            pt(x + w / 2, y + h + v.pocket_point),
            pt(x, y + h),
          ]),
        ),
      );
    }
    add({
      ...common,
      id: `front_${wearer}`,
      name: left ? "جلوی چپ" : "جلوی راست",
      english: left ? "Left front / buttonholes" : "Right front / buttons",
      code: left ? "04" : "03",
      category: "body",
      mirrorX: !left,
      edges: [
        E("shoulder", "shoulder", line(nf, sf)),
        E("armhole", "armhole", armF),
        E("side", "side", side),
        E("hem", "hem", frontHem),
        E("placket", "seam", line(frontHem.b, nfCurve.b)),
        E("neck", "neck", reverse(nfCurve)),
      ],
      marks: bodyMarks,
      label: pt(q * 0.51, W + 3),
      note: `${left ? "سمت چپ پوشنده: جادکمه" : "سمت راست پوشنده: دکمه"}؛ سجاف دوختنی جدا، خط CF با لبه برش یکی نیست.`,
    });
  }
  const placketL = L + v.front_balance - neckDepth;
  for (const wearer of ["left", "right"] as const) {
    const left = wearer === "left";
    const pw = v.placket_width * (left ? 3 : 2);
    const corners = [pt(0, 0), pt(pw, 0), pt(pw, placketL), pt(0, placketL)];
    const marks: Mark[] = [
      M("cf", "guide", line(pt(overlap, 0), pt(overlap, placketL))),
      grain(pw * 0.6, placketL * 0.34, 12),
    ];
    for (let x = v.placket_width; x < pw - 0.01; x += v.placket_width)
      marks.push(M(`fold-${x}`, "fold", line(pt(x, 0), pt(x, placketL))));
    for (
      let y = v.first_button;
      y < placketL - v.last_button_margin;
      y += v.button_spacing
    )
      marks.push(
        closure(`button-${y}`, left ? "buttonhole" : "button", overlap, y),
      );
    add({
      ...common,
      id: `placket_${wearer}`,
      name: left ? "سجاف جادکمه" : "سجاف دکمه",
      english: left ? "Left placket" : "Right placket",
      code: left ? "05" : "06",
      category: "detail",
      interfacing: 1,
      color: colors.detail,
      edges: [
        E("neck", "neck", line(corners[0], corners[1])),
        E("free", "free", line(corners[1], corners[2])),
        E("hem", "hem", line(corners[2], corners[3])),
        E("attach", "seam", line(corners[3], corners[0])),
      ],
      marks,
      label: pt(pw * 0.5, placketL * 0.55),
      note: `نسخه مهندسی دوختنی جدا؛ به جلو دوباره امتداد سجاف اضافه نکنید. عرض اسمی پس از تا ${v.placket_width} سانتی‌متر است.`,
    });
  }
  const frontAc = pathLen(armF),
    backAc = pathLen(armB),
    Ac = frontAc + backAc;
  const capHeight = Ac / 3 - v.cap_deduction;
  if (capHeight < 5 || capHeight > v.sleeve_length - v.cuff_height - 15)
    throw new Error("ارتفاع تاج یا قد آستین نامعتبر است.");
  const capFront = (w: number) =>
    cubic(
      pt(-w, capHeight),
      pt(-w * 0.91, capHeight * 0.78),
      pt(-w * 0.45, 0),
      pt(0, 0),
    );
  const capBack = (w: number) =>
    cubic(
      pt(0, 0),
      pt(w * 0.5, 0),
      pt(w * 0.91, capHeight * 0.7),
      pt(w, capHeight),
    );
  const wf = solve(
    (w) => pathLen([capFront(w)]),
    frontAc + v.cap_ease * 0.4,
    0.2,
    60,
  );
  const wb = solve(
    (w) => pathLen([capBack(w)]),
    backAc + v.cap_ease * 0.6,
    0.2,
    60,
  );
  const cuffClosed = v.wrist + v.wrist_ease;
  const hemWidth = cuffClosed + 2 * v.pleat_intake;
  const hemCenter = (wb - wf) / 2;
  const sleeveEnd = v.sleeve_length - v.cuff_height;
  const sl = pt(hemCenter - hemWidth / 2, sleeveEnd),
    sr = pt(hemCenter + hemWidth / 2, sleeveEnd);
  const frontNotchFraction = (frontAc * 0.34) / (frontAc + v.cap_ease * 0.4);
  const backNotchFraction =
    (pathLen(yokeArm) + pathLen(backArm) * 0.55 + v.cap_ease * 0.6) /
    (backAc + v.cap_ease * 0.6);
  const sleeveMarks: Mark[] = [
    grain(0, capHeight + 5, sleeveEnd - capHeight - 12),
    M("biceps", "guide", line(pt(-wf, capHeight), pt(wb, capHeight))),
    notch([capFront(wf)], frontNotchFraction, "cap-front"),
    notch([capBack(wb)], backNotchFraction, "cap-back", true),
    M("shoulder-notch", "notch", line(pt(0, -0.4), pt(0, 0.4))),
    M(
      "cuff-quarter",
      "notch",
      line(
        pt(sl.x + cuffClosed / 4, sleeveEnd - 0.35),
        pt(sl.x + cuffClosed / 4, sleeveEnd + 0.35),
      ),
    ),
  ];
  const slitX = sr.x - v.slit_offset;
  sleeveMarks.push(
    M(
      "slit",
      "slit",
      line(pt(slitX, sleeveEnd), pt(slitX, sleeveEnd - v.slit_length)),
    ),
  );
  for (const f of [0.32, 0.55]) {
    const x = sl.x + hemWidth * f;
    sleeveMarks.push(
      M(`pleat-${f}`, "pleat", [
        line(pt(x, sleeveEnd - 4), pt(x, sleeveEnd)),
        line(
          pt(x + v.pleat_intake, sleeveEnd - 4),
          pt(x + v.pleat_intake, sleeveEnd),
        ),
        line(pt(x, sleeveEnd), pt(x + v.pleat_intake, sleeveEnd)),
      ]),
    );
  }
  add({
    ...common,
    id: "sleeve",
    name: "آستین",
    english: "Asymmetric sleeve",
    code: "07",
    category: "sleeve",
    cut: 2,
    mirrored: true,
    color: colors.sleeve,
    edges: [
      E("cap-front", "armhole", capFront(wf)),
      E("cap-back", "armhole", capBack(wb)),
      E("under-back", "seam", line(pt(wb, capHeight), sr)),
      E("hem", "seam", line(sr, sl)),
      E("under-front", "seam", line(sl, pt(-wf, capHeight))),
    ],
    marks: sleeveMarks,
    label: pt(hemCenter, capHeight + 16),
    note: "۲ بار قرینه؛ تک‌چرت جلو، دوچرت پشت. دو پیلی پیش از اتصال مچ بسته شود.",
  });
  const tw = v.tower_width * 2,
    th = v.slit_length + v.tower_extension;
  const towerPts = [
    pt(0, 0),
    pt(tw, 0),
    pt(tw, th - v.tower_width),
    pt(tw / 2, th),
    pt(0, th - v.tower_width),
  ];
  const towerEdges = poly(towerPts).map((s, i) => E(`edge-${i}`, "seam", s));
  towerEdges.splice(
    4,
    1,
    ...(dist(towerPts[4], pt(0, v.slit_length)) > 0.00001
      ? [E("tower-return", "seam", line(towerPts[4], pt(0, v.slit_length)))]
      : []),
    E("attach", "seam", line(pt(0, v.slit_length), pt(0, 0))),
  );
  add({
    ...common,
    id: "sleeve_placket",
    name: "پلاکت برجی آستین",
    english: "Tower placket",
    code: "08",
    category: "sleeve",
    cut: 2,
    mirrored: true,
    color: colors.detail,
    edges: towerEdges,
    marks: [
      M(
        "fold-left",
        "fold",
        line(pt(tw / 4, 0), pt(tw / 4, th - v.tower_width)),
      ),
      M(
        "fold-right",
        "fold",
        line(pt((tw * 3) / 4, 0), pt((tw * 3) / 4, th - v.tower_width)),
      ),
      M("center", "guide", line(pt(tw / 2, 0), pt(tw / 2, th))),
      M("slit-attach", "guide", line(pt(0, 0), pt(0, v.slit_length))),
      grain(tw * 0.7, 2, 7),
    ],
    label: pt(tw * 0.5, th * 0.46),
    note: "۲ بار قرینه؛ دو بال کناری به زیر تا می‌شوند، نه از محور نوک. عرض مرکزی بین خطوط تا، عرض اسمی برج است. شکل برج فرض مهندسی است.",
  });
  const uw = v.underlap_width * 2,
    uh = v.slit_length;
  add({
    ...common,
    id: "sleeve_underlap",
    name: "زیرپلاکت چاک",
    english: "Slit underlap",
    code: "09",
    category: "sleeve",
    cut: 2,
    mirrored: true,
    color: colors.detail,
    edges: poly([pt(0, 0), pt(uw, 0), pt(uw, uh), pt(0, uh)]).map((s, i) =>
      E(i === 3 ? "attach" : `edge-${i}`, i === 1 ? "free" : "seam", s),
    ),
    marks: [
      M("fold", "fold", line(pt(uw / 2, 0), pt(uw / 2, uh))),
      grain(uw * 0.7, 2, 6),
    ],
    label: pt(uw * 0.5, uh * 0.5),
    note: "۲ بار قرینه؛ نوار دولا برای لبه زیر چاک.",
  });
  const cuffL = cuffClosed + v.cuff_overlap,
    cuffH = v.cuff_height;
  add({
    ...common,
    id: "cuff",
    name: "مچ آستین",
    english: "Cuff",
    code: "10",
    category: "sleeve",
    cut: 4,
    interfacing: 2,
    color: colors.collar,
    edges: [
      E("attach", "seam", line(pt(0, 0), pt(cuffClosed, 0))),
      E("overlap", "seam", line(pt(cuffClosed, 0), pt(cuffL, 0))),
      E("end", "seam", line(pt(cuffL, 0), pt(cuffL, cuffH))),
      E("outer", "seam", line(pt(cuffL, cuffH), pt(0, cuffH))),
      E("start", "seam", line(pt(0, cuffH), pt(0, 0))),
    ],
    marks: [
      M("overlap", "guide", line(pt(cuffClosed, 0), pt(cuffClosed, cuffH))),
      M(
        "cuff-quarter",
        "notch",
        line(pt(cuffClosed / 4, -0.35), pt(cuffClosed / 4, 0.35)),
      ),
      closure("button", "button", v.cuff_overlap / 2, cuffH / 2, false),
      closure(
        "buttonhole",
        "buttonhole",
        cuffL - v.cuff_overlap / 2,
        cuffH / 2,
        false,
      ),
      grain(cuffL * 0.25, cuffH * 0.25, cuffH * 0.5, v.cuff_grain_angle),
    ],
    label: pt(cuffL * 0.5, cuffH * 0.53),
    note: "۴ برش تک‌لایه پارچه و ۲ برش لایی؛ امتداد روی‌هم‌گرد جزو طول اتصال دهانه نیست.",
  });
  const neckHalf = pathLen([nbCurve, nfCurve]) + overlap;
  const cfX = neckHalf;
  const lower = (cb: number): Seg[] => {
    const dx = cfX - cb;
    const quarter = pt(cb + dx / 4, 0);
    return [
      cubic(
        pt(cb, v.collar_roll),
        pt(cb + dx * 0.08, v.collar_roll),
        pt(cb + dx * 0.18, 0),
        quarter,
      ),
      cubic(
        quarter,
        pt(cb + dx * 0.55, 0),
        pt(cfX - dx * 0.1, v.collar_front_raise * 0.45),
        pt(cfX, v.collar_front_raise),
      ),
    ];
  };
  // Only the CB position is varied; CF remains fixed during length correction.
  const span = solve(
    (s) => pathLen(lower(cfX - s)),
    neckHalf,
    neckHalf - 3,
    neckHalf + 3,
  );
  const cbAdjustment = cfX - span;
  const move = (s: Seg) =>
    s.k === "L"
      ? line(pt(s.a.x - cbAdjustment, s.a.y), pt(s.b.x - cbAdjustment, s.b.y))
      : cubic(
          pt(s.a.x - cbAdjustment, s.a.y),
          pt(s.c1.x - cbAdjustment, s.c1.y),
          pt(s.c2.x - cbAdjustment, s.c2.y),
          pt(s.b.x - cbAdjustment, s.b.y),
        );
  const standBottom = lower(cbAdjustment).map(move);
  const standTop = [
    cubic(
      pt(0, v.collar_roll - v.stand_height),
      pt(span * 0.35, -v.stand_height),
      pt(span * 0.8, v.collar_front_raise - v.stand_front_height),
      pt(span, v.collar_front_raise - v.stand_front_height),
    ),
  ];
  const bl = standBottom[0].a,
    br = standBottom[standBottom.length - 1].b;
  const tl = standTop[0].a,
    tr = standTop[0].b,
    ov = v.stand_overlap;
  add({
    ...common,
    id: "collar_stand",
    name: "پایه یقه",
    english: "Collar stand",
    code: "11",
    category: "collar",
    cut: 2,
    onFold: true,
    interfacing: 1,
    color: colors.collar,
    edges: [
      E("neck", "neck", standBottom),
      E("extension", "seam", line(br, pt(br.x + ov, br.y))),
      E(
        "front",
        "seam",
        cubic(
          pt(br.x + ov, br.y),
          pt(br.x + ov + 0.2, br.y - 1),
          pt(tr.x + ov, tr.y),
          tr,
        ),
      ),
      E("collar", "seam", rev(standTop)),
      E("cb", "fold", line(tl, bl)),
    ],
    marks: [
      M("cf", "guide", line(br, tr)),
      {
        ...closure("buttonhole", "buttonhole", span, (br.y + tr.y) / 2, false),
        label: "چپ: جادکمه؛ راست: دکمه",
      },
      grain(span * 0.25, tl.y + 0.6, 1.7, v.collar_grain_angle),
      notch(standBottom, pathLen([nbCurve]) / neckHalf, "neck-notch"),
    ],
    label: pt(span * 0.52, (bl.y + tl.y) / 2),
    note: "۲ بار روی دولای بسته + ۱ لایی روی دولا؛ چپ پوشنده جادکمه و راست دکمه، علامت فقط به همان سمت منتقل شود.",
  });
  const leafBottom = standTop.map((s) =>
    s.k === "C"
      ? cubic(
          pt(s.a.x, s.a.y + v.stand_height),
          pt(s.c1.x, s.c1.y + v.stand_height),
          pt(s.c2.x, s.c2.y + v.stand_height),
          pt(s.b.x, s.b.y + v.stand_height),
        )
      : s,
  );
  const ca = leafBottom[0].a,
    cb = leafBottom[0].b;
  const tip = pt(cb.x + v.collar_tip, cb.y - v.collar_width);
  const ctop = pt(0, ca.y - v.collar_width);
  add({
    ...common,
    id: "collar",
    name: "برگردان یقه",
    english: "Collar leaf",
    code: "12",
    category: "collar",
    cut: 2,
    onFold: true,
    interfacing: 1,
    color: colors.collar,
    edges: [
      E("stand", "seam", leafBottom),
      E("tip", "seam", line(cb, tip)),
      E(
        "outer",
        "seam",
        cubic(tip, pt(span * 0.7, tip.y - 0.2), pt(span * 0.2, ctop.y), ctop),
      ),
      E("cb", "fold", line(ctop, ca)),
    ],
    marks: [
      grain(span * 0.3, ctop.y + 0.8, 2, v.collar_grain_angle),
      notch(leafBottom, 0.5, "stand-notch"),
    ],
    label: pt(span * 0.55, ca.y - v.collar_width * 0.5),
    note: "۲ بار روی دولای بسته + ۱ لایی روی دولا؛ جبران ضخامت و رول پارچه با متقال، نه ادعای تأیید چاپی.",
  });
  if (input.pocketOn) {
    const pw = v.pocket_width,
      ph = v.pocket_height;
    add({
      ...common,
      id: "pocket",
      name: "جیب سینه",
      english: "Chest pocket",
      code: "13",
      category: "detail",
      color: colors.detail,
      edges: poly([
        pt(0, 0),
        pt(pw, 0),
        pt(pw, ph),
        pt(pw / 2, ph + v.pocket_point),
        pt(0, ph),
      ]).map((s, i) => E(`edge-${i}`, i === 0 ? "hem" : "seam", s)),
      marks: [grain(pw * 0.4, 2, 6)],
      label: pt(pw * 0.5, ph * 0.55),
      note: "۱ برش تک‌لایه؛ روی جلوی چپ پوشنده، دهانه یک سانتی‌متر بالای خط سینه.",
    });
  }
  const ref = (piece: string, edge: string) => ({ piece, edge });
  pairs.push(
    {
      id: "yoke",
      name: "اتصال پشت به یوک",
      a: [ref("back", "yoke")],
      b: [ref("yoke", "bottom")],
      ease: 0,
    },
    ...["right", "left"].flatMap((wearer) => [
      {
        id: `shoulder-${wearer}`,
        name: `سرشانه ${wearer === "left" ? "چپ" : "راست"}`,
        a: [ref("yoke", "shoulder")],
        b: [ref(`front_${wearer}`, "shoulder")],
        ease: 0,
      },
      {
        id: `side-${wearer}`,
        name: `درز پهلوی ${wearer === "left" ? "چپ" : "راست"}`,
        a: [ref("back", "side")],
        b: [ref(`front_${wearer}`, "side")],
        ease: 0,
      },
      {
        id: `placket-${wearer}`,
        name: `اتصال سجاف ${wearer === "left" ? "جادکمه" : "دکمه"}`,
        a: [ref(`front_${wearer}`, "placket")],
        b: [ref(`placket_${wearer}`, "attach")],
        ease: 0,
      },
    ]),
    {
      id: "cap-front",
      name: "تاج جلو به حلقه جلو",
      a: [ref("front_left", "armhole")],
      b: [ref("sleeve", "cap-front")],
      ease: v.cap_ease * 0.4,
    },
    {
      id: "cap-back",
      name: "تاج پشت به حلقه پشت و یوک",
      a: [ref("yoke", "armhole"), ref("back", "armhole")],
      b: [ref("sleeve", "cap-back")],
      ease: v.cap_ease * 0.6,
    },
    {
      id: "underarm",
      name: "دو درز زیر آستین",
      a: [ref("sleeve", "under-front")],
      b: [ref("sleeve", "under-back")],
      ease: 0,
    },
    {
      id: "collar-leaf",
      name: "پایه یقه به برگردان",
      a: [ref("collar_stand", "collar")],
      b: [ref("collar", "stand")],
      ease: 0,
    },
  );
  const figure = classify(v.chest, v.waist);
  return {
    input,
    pieces,
    pairs,
    levels: { chest: D, waist: W, hip: H },
    widths: { bw, sw, cw, abw, rawBw: raw.bw, rawSw: raw.sw, rawCw: raw.cw },
    targets: {
      chest: v.chest + 2 * ease,
      waist: v.waist + v.waist_ease,
      hip: v.hip + 2 * v.half_hip_ease,
      neckline: v.neckline_girth,
      sleeveCap: Ac + v.cap_ease,
      cuffOpening: cuffClosed,
    },
    derived: {
      armhole: Ac,
      frontArmhole: frontAc,
      backArmhole: backAc,
      capHeight,
      sleeveWidth: wf + wb,
      neckDepth,
      collarCbAdjustment: cbAdjustment,
      frontWaistLength: W - nf.y,
    },
    notes: [
      `جدول مستقل ${input.table}، سایز ${input.size}؛ ستون‌های آزادی‌دار جدول A وارد فرمول خام نشده‌اند.`,
      "سجاف‌ها دوختنیِ جدا هستند؛ مقادیر تا از سند، تبدیل به قطعه جدا فرض مهندسی است.",
      "هندسه منحنی‌ها، بلوک شکم‌دار و فرم نوک یقه بازسازی مهندسی‌اند؛ معادل تطبیق کامل با بلوک چاپی مولر نیستند.",
      ...(figure.id === "belly" || figure.id === "stocky"
        ? [
            "اندام شکم‌دار/توپر: اندازه قد جلو و تعادل شکم را روی بدن ثبت کنید؛ توزیع مساوی عرض‌ها و اضافه قد جلو فرض آزمایشی است.",
          ]
        : []),
    ],
  };
}
