import { type P, type Seg, at, dist, pathLen, arcLen, pathBox } from "./bezier";
import type { Draft, PatternPiece } from "./types";
import { FIT_LABEL, inputErrors } from "./fields";
export const MUSLIN =
  "پیش از برش پارچه اصلی، نمونه متقال بدوزید و تعادل، حرکت و اندازه‌ها را روی بدن کنترل کنید.";
export interface AuditRow {
  id: string;
  label: string;
  status: "pass" | "fail" | "warning";
  actual?: number;
  target?: number;
  delta?: number;
  tolerance?: number;
  unit?: string;
  detail: string;
}
export const edgeOf = (p: PatternPiece, id: string): Seg[] =>
  p.edges.find((e) => e.id === id)?.segs ?? [];
export const markOf = (p: PatternPiece, id: string): Seg[] =>
  p.marks.find((m) => m.id === id)?.segs ?? [];
const markCenter = (path: Seg[]): P => ({
  x: path.reduce((n, s) => n + (s.a.x + s.b.x) / 2, 0) / path.length,
  y: path.reduce((n, s) => n + (s.a.y + s.b.y) / 2, 0) / path.length,
});
function distanceAlong(path: Seg[], point: P): number {
  let best = Infinity,
    answer = NaN,
    offset = 0;
  for (const seg of path) {
    let bestT = 0;
    for (let i = 0; i <= 48; i++) {
      const t = i / 48,
        error = dist(at(seg, t), point);
      if (error < best) {
        best = error;
        bestT = t;
        answer = offset + arcLen(seg, 0, t);
      }
    }
    let lo = Math.max(0, bestT - 1 / 48),
      hi = Math.min(1, bestT + 1 / 48);
    for (let i = 0; i < 36; i++) {
      const a = lo + (hi - lo) / 3,
        b = hi - (hi - lo) / 3;
      if (dist(at(seg, a), point) < dist(at(seg, b), point)) hi = b;
      else lo = a;
    }
    const t = (lo + hi) / 2,
      error = dist(at(seg, t), point);
    if (error < best) {
      best = error;
      answer = offset + arcLen(seg, 0, t);
    }
    offset += pathLen([seg]);
  }
  return answer;
}
export function samplePath(path: Seg[], resolution = 0.12): P[] {
  const points: P[] = [];
  path.forEach((s) => {
    const count =
      s.k === "L"
        ? 1
        : Math.max(8, Math.min(80, Math.ceil(pathLen([s]) / resolution)));
    for (let i = 0; i < count; i++) {
      const p = at(s, i / count);
      if (!points.length || dist(points[points.length - 1], p) > 1e-7)
        points.push(p);
    }
  });
  if (path.length) points.push(path[path.length - 1].b);
  return points;
}
export function selfIntersection(path: Seg[]): boolean {
  const p = samplePath(path, 0.22);
  const cross = (a: P, b: P, c: P) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < p.length - 1; i++)
    for (let j = i + 2; j < p.length - 1; j++) {
      if (i === 0 && j === p.length - 2) continue;
      const a = p[i],
        b = p[i + 1],
        c = p[j],
        d = p[j + 1];
      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) - 1e-7 ||
        Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1e-7 ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) - 1e-7 ||
        Math.max(c.y, d.y) < Math.min(a.y, b.y) - 1e-7
      )
        continue;
      const ab = cross(a, b, c),
        ac = cross(a, b, d),
        cd = cross(c, d, a),
        ce = cross(c, d, b);
      if (ab * ac < -1e-12 && cd * ce < -1e-12) return true;
      if ([ab, ac, cd, ce].every((n) => Math.abs(n) < 1e-8)) {
        const x = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? "x" : "y";
        if (
          Math.min(Math.max(a[x], b[x]), Math.max(c[x], d[x])) -
            Math.max(Math.min(a[x], b[x]), Math.min(c[x], d[x])) >
          1e-6
        )
          return true;
      }
    }
  return false;
}
export function scanWidth(piece: PatternPiece, y: number): number {
  const points = samplePath(piece.net, 0.07),
    xs: number[] = [];
  const scan = y + 1e-5;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    if ((a.y <= scan && b.y > scan) || (b.y <= scan && a.y > scan))
      xs.push(a.x + ((b.x - a.x) * (scan - a.y)) / (b.y - a.y));
  }
  if (xs.length < 2) return NaN;
  return Math.max(...xs) - Math.min(...xs);
}
export function auditDraft(d: Draft): AuditRow[] {
  const rows: AuditRow[] = [];
  const v = d.input.values;
  const p = (id: string) => {
    const out = d.pieces.find((p) => p.id === id);
    if (!out) throw new Error(`قطعه یافت نشد: ${id}`);
    return out;
  };
  const measure = (id: string, edge: string) => pathLen(edgeOf(p(id), edge));
  const check = (
    id: string,
    label: string,
    actual: number,
    target: number,
    tolerance = 0.1,
    detail = "",
    unit = "cm",
  ) =>
    rows.push({
      id,
      label,
      actual,
      target,
      delta: actual - target,
      tolerance,
      status:
        Number.isFinite(actual) && Math.abs(actual - target) <= tolerance
          ? "pass"
          : "fail",
      detail,
      unit,
    });
  const condition = (
    id: string,
    label: string,
    ok: boolean,
    detail: string,
    actual?: number,
    target?: number,
  ) =>
    rows.push({
      id,
      label,
      status: ok ? "pass" : "fail",
      detail,
      actual,
      target,
    });
  condition(
    "inputs",
    "اعتبار ورودی‌ها",
    inputErrors(d.input).length === 0,
    inputErrors(d.input).join("؛ ") ||
      "همه ورودی‌ها متناهی و در بازه عملیاتی هستند.",
  );
  const bw = pathLen(markOf(p("back"), "width-bw"));
  const sw =
    pathLen(markOf(p("back"), "width-sw-back")) +
    pathLen(markOf(p("front_left"), "width-sw-front"));
  const cw = pathLen(markOf(p("front_left"), "width-cw"));
  check(
    "half-ease",
    "تراز آزادی نصف سینه",
    bw + sw + cw - v.chest / 2,
    v.half_chest_ease,
    0.1,
    "اندازه‌گیری سه خط راهنمای رسم‌شده؛ نه استفاده از جمع فرمول‌ها.",
  );
  const placketHalf = () => {
    const pl = p("placket_left");
    const cf = markOf(pl, "cf")[0];
    const attach = edgeOf(pl, "attach")[0];
    return Math.abs(cf.a.x - attach.a.x);
  };
  for (const level of ["chest", "waist", "hip"] as const) {
    const actual =
      2 * scanWidth(p("back"), d.levels[level]) +
      scanWidth(p("front_left"), d.levels[level]) +
      scanWidth(p("front_right"), d.levels[level]) +
      2 * placketHalf();
    check(
      `girth-${level}`,
      `دور تمام‌شده ${level === "chest" ? "سینه" : level === "waist" ? "کمر" : "باسن"}`,
      actual,
      d.targets[level],
      0.1,
      "تقاطع افقی با خط خالص قطعات؛ روی‌هم‌گرد و تا فقط یک بار شمرده می‌شوند.",
    );
  }
  const [min, max] =
    d.input.fit === "slim"
      ? [4, 6]
      : d.input.fit === "regular"
        ? [6.5, 8.5]
        : [8.9, 9.1];
  condition(
    "fit-range",
    `بازه فرم ${FIT_LABEL[d.input.fit]}`,
    v.half_chest_ease >= min && v.half_chest_ease <= max,
    `بازه انتخابی ${min} تا ${max} روی نصف سینه.`,
  );
  condition(
    "hip-min",
    "حد محافظه‌کارانه آزادی باسن",
    v.half_hip_ease >= 8,
    "حد سند: ۸ سانتی‌متر روی نصف دور. عمومی بودن این حد مولر تأیید نشده است.",
    v.half_hip_ease,
    8,
  );
  const actualAbdomen = pathLen(markOf(p("front_left"), "width-abdomen"));
  condition(
    "abdomen",
    "عدم فرورفتگی عرض شکم",
    actualAbdomen >= cw - 1e-7 &&
      actualAbdomen <=
        scanWidth(p("front_left"), d.levels.waist) + placketHalf() + 0.01,
    "عرض شکم از راهنمای واقعی خوانده شده؛ از Cw کمتر نیست و داخل پهنای هدف کمر قرار دارد. ناسازگاری در این بلوک بدون ساسون، نیازمند اصلاح آزادی کمر است.",
    actualAbdomen,
    cw,
  );
  const bodyNeck =
    2 * measure("yoke", "neck") +
    measure("front_left", "neck") +
    measure("front_right", "neck") +
    2 * placketHalf();
  const collarNeck = 2 * measure("collar_stand", "neck");
  check(
    "neck-target",
    "دور خط یقه تنه",
    bodyNeck,
    d.targets.neckline,
    0.2,
    "اندازه واقعی هلال یقه یوک و دو جلو، به‌اضافه قسمت تمام‌شده سجاف‌ها.",
  );
  check(
    "neck-stand",
    "انطباق پایه یقه و تنه",
    collarNeck,
    bodyNeck,
    0.2,
    "امتداد ۱٫۵ سانتی‌متری هم‌پوشانی وارد طول اتصال نشده است.",
  );
  const actualArm =
    measure("yoke", "armhole") +
    measure("back", "armhole") +
    measure("front_left", "armhole");
  const actualCap =
    measure("sleeve", "cap-front") + measure("sleeve", "cap-back");
  check(
    "cap-total",
    "کاپ آستین و خورد انتخابی",
    actualCap,
    actualArm + v.cap_ease,
    0.1,
    "جلو و پشت در ردیف‌های مستقل نیز کنترل می‌شوند.",
  );
  d.pairs.forEach((pair) => {
    const a = pair.a.reduce((n, r) => n + measure(r.piece, r.edge), 0);
    const b = pair.b.reduce((n, r) => n + measure(r.piece, r.edge), 0);
    check(
      `seam-${pair.id}`,
      pair.name,
      b,
      a + pair.ease,
      0.1,
      "طول کمان واقعی لبه‌های متناظر؛ نسخه‌های داخلی/بیرونی از یک قطعه بریده می‌شوند.",
    );
  });
  const sleeve = p("sleeve");
  const frontBodyDistance =
    measure("front_left", "armhole") -
    distanceAlong(
      edgeOf(p("front_left"), "armhole"),
      markCenter(markOf(p("front_left"), "arm-front")),
    );
  const frontCapDistance = distanceAlong(
    edgeOf(sleeve, "cap-front"),
    markCenter(markOf(sleeve, "cap-front")),
  );
  check(
    "notch-front",
    "تطبیق تک‌چرت جلوی آستین",
    frontCapDistance,
    frontBodyDistance,
    0.1,
    "فاصله کمانی چرت‌ها از زیر بغل؛ خورد بالاتر از چرت نگه داشته می‌شود.",
  );
  const backBodyDistance =
    measure("back", "armhole") -
    distanceAlong(
      edgeOf(p("back"), "armhole"),
      markCenter(markOf(p("back"), "arm-back")),
    );
  const backCapDistance =
    measure("sleeve", "cap-back") -
    distanceAlong(
      edgeOf(sleeve, "cap-back"),
      markCenter(markOf(sleeve, "cap-back")),
    );
  check(
    "notch-back",
    "تطبیق دوچرت پشت آستین",
    backCapDistance,
    backBodyDistance,
    0.1,
    "سهم یوک در محیط حلقه لحاظ شده و فاصله از زیر بغل اندازه‌گیری می‌شود.",
  );
  const standNeck = edgeOf(p("collar_stand"), "neck");
  const standNotchDistance = distanceAlong(
    standNeck,
    markCenter(markOf(p("collar_stand"), "neck-notch")),
  );
  check(
    "notch-neck",
    "چرت سرشانه روی پایه یقه",
    standNeck[0].a.x > standNeck[standNeck.length - 1].b.x
      ? pathLen(standNeck) - standNotchDistance
      : standNotchDistance,
    measure("yoke", "neck"),
    0.1,
    "از CB تا چرت سرشانه، برابر هلال یقه پشت.",
  );
  const pleatIntake = sleeve.marks
    .filter((m) => m.kind === "pleat")
    .reduce((n, m) => n + dist(m.segs[2].a, m.segs[2].b), 0);
  check(
    "cuff-opening",
    "دهانه آستین پس از دو پیلی",
    measure("sleeve", "hem") - pleatIntake,
    measure("cuff", "attach"),
    0.1,
    "گودی پیلی از فاصله خطوط تا روی هندسه خوانده می‌شود؛ روی‌هم‌گرد مچ آزاد است.",
  );
  const centerOf = (path: Seg[]): P => {
    const b = pathBox(path);
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  };
  const cuffButton = centerOf(markOf(p("cuff"), "button"));
  const cuffHole = centerOf(markOf(p("cuff"), "buttonhole"));
  check(
    "cuff-closure",
    "دور مچ بسته‌شده روی دکمه",
    Math.abs(cuffHole.x - cuffButton.x),
    measure("cuff", "attach"),
    0.05,
    "فاصله واقعی مرکز دکمه تا جادکمه، نه طول مستطیلِ دارای روی‌هم‌گرد.",
  );
  const standHole = centerOf(markOf(p("collar_stand"), "buttonhole"));
  check(
    "stand-closure",
    "بست پایه یقه روی CF",
    standHole.x,
    markOf(p("collar_stand"), "cf")[0].a.x,
    0.02,
    "مرکز بست روی CF است؛ امتداد هم‌پوشانی، دور یقه بسته را بزرگ نمی‌کند.",
  );
  for (const wearer of ["left", "right"]) {
    const body = p(`front_${wearer}`),
      pl = p(`placket_${wearer}`);
    const marks = body.marks.filter((m) => m.id.startsWith("button-"));
    const plMarks = pl.marks.filter((m) => m.id.startsWith("button-"));
    const top = markOf(body, "cf")[0].a.y;
    const error =
      marks.length === plMarks.length
        ? Math.max(
            ...marks.map((m, i) =>
              Math.abs(centerOf(m.segs).y - centerOf(plMarks[i].segs).y - top),
            ),
          )
        : Infinity;
    check(
      `buttons-${wearer}`,
      `تراز دکمه‌های جلو و سجاف ${wearer === "left" ? "چپ" : "راست"}`,
      error,
      0,
      0.02,
      "هم‌ترازی همه مراکز از هندسه خوانده می‌شود، حتی با اضافه قد جلو.",
    );
    check(
      `first-button-${wearer}`,
      `فاصله اولین بست ${wearer === "left" ? "چپ" : "راست"}`,
      centerOf(marks[0].segs).y - top,
      v.first_button,
      0.02,
    );
  }
  const buttonDiameters = d.pieces.flatMap((piece) =>
    piece.marks
      .filter((m) => m.kind === "button")
      .map((m) => {
        const b = pathBox(m.segs);
        return Math.abs(b.x1 - b.x0 - v.button_diameter);
      }),
  );
  check(
    "button-diameters",
    "قطر واقعی همه دکمه‌ها",
    Math.max(...buttonDiameters),
    0,
    0.02,
    "بیشترین خطای قطر دایره‌های رسم‌شده نسبت به قطر انتخابی.",
  );
  const holeErrors = d.pieces.flatMap((piece) =>
    piece.marks
      .filter((m) => m.kind === "buttonhole")
      .map((m) => Math.abs(pathLen(m.segs) - v.buttonhole_length)),
  );
  check(
    "buttonhole-lengths",
    "طول واقعی همه جادکمه‌ها",
    Math.max(...holeErrors),
    0,
    0.02,
    "بیشترین خطا نسبت به طول جادکمه انتخابی؛ علامت‌ها خطوط دوخت/برش بدنه نیستند.",
  );
  const slit = pathLen(markOf(sleeve, "slit"));
  check(
    "tower-width",
    "عرض مرکزی برج بین دو خط تا",
    Math.abs(
      markOf(p("sleeve_placket"), "fold-right")[0].a.x -
        markOf(p("sleeve_placket"), "fold-left")[0].a.x,
    ),
    v.tower_width,
    0.02,
    "دو بال به زیر تا می‌شوند؛ محور نوک خط تا نیست. دوخت و ضخامت با متقال کنترل شود.",
  );
  check(
    "slit-tower",
    "چاک و طول اتصال برج",
    measure("sleeve_placket", "attach"),
    slit,
    0.05,
  );
  check(
    "slit-underlap",
    "چاک و زیرپلاکت",
    measure("sleeve_underlap", "attach"),
    slit,
    0.05,
  );
  const biceps = pathLen(markOf(sleeve, "biceps"));
  condition(
    "biceps",
    "حداقل آزادی بازو",
    biceps >= v.upper_arm + v.upper_arm_ease,
    "عرض بازو از خط واقعی بازو خوانده شده؛ اگر کم باشد ارتفاع تاج یا حلقه را اصلاح کنید.",
    biceps,
    v.upper_arm + v.upper_arm_ease,
  );
  condition(
    "asymmetric",
    "عدم تقارن آستین",
    Math.abs(edgeOf(sleeve, "cap-front")[0].a.x) <
      edgeOf(sleeve, "cap-back")[0].b.x,
    "نیمه جلو باریک‌تر از پشت و محور از مرکز هندسی جابه‌جا است.",
  );
  for (const piece of d.pieces) {
    const closed =
      dist(piece.net[0].a, piece.net[piece.net.length - 1].b) < 1e-5 &&
      piece.net.every(
        (s, i) => dist(s.b, piece.net[(i + 1) % piece.net.length].a) < 1e-5,
      );
    condition(
      `closed-${piece.id}`,
      `بستگی ${piece.name}`,
      closed,
      "همه سرهای خط خالص به هم متصل‌اند.",
    );
    condition(
      `net-${piece.id}`,
      `خط خالص ${piece.name}`,
      !selfIntersection(piece.net),
      "آزمون عددی تقاطع مسیر، نمونه‌برداری حداکثر ۸۰ تکه در هر بزیه.",
    );
    condition(
      `cut-${piece.id}`,
      `خط برش ${piece.name}`,
      !selfIntersection(piece.cutPath) && !piece.seamTight,
      "تقاطع و شعاع بحرانی پس از افست مستقل جای دوخت.",
    );
  }
  rows.push({
    id: "physical",
    label: "تأیید تن‌خور و نسخه چاپی مرجع",
    status: "warning",
    detail:
      "اجرا و ممیزی هندسی، تأیید تن‌خور نیست. مختصات منحنی‌ها و بلوک شکم‌دار با نسخه چاپی رسمی تطبیق داده نشده‌اند. " +
      MUSLIN,
  });
  return rows;
}
export const canExport = (rows: AuditRow[]) =>
  rows.length > 0 && !rows.some((r) => r.status === "fail");
