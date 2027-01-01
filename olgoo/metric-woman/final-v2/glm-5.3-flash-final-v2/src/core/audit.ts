import { type P, type Seg, at, d1, polyOf } from "./bezier";
import { type Draft, type Edge, closedArmX, minRadius, sewnWidth } from "./draft";
import { fa } from "./format";
import { type Piece, type Scene, PIECE_FA } from "./scene";
import { seamActive } from "./seam";

export type Level = "ok" | "warn" | "bad";
export interface AuditRow {
  id: string;
  group: "دورها" | "حلقه و آستین" | "تعادل درزها";
  label: string;
  value: string;
  target: string;
  level: Level;
  /** چه شد و چه باید کرد؛ فقط وقتی لازم است */
  note?: string;
  action?: "fitArm" | "enableCb";
}

const TOL = 0.05; // نیم میلی‌متر
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;

/** آیا خط دور یک قطعه خودش را قطع می‌کند؟ هر منحنی به ۲۴ وتر شکسته می‌شود؛ فقط تقاطع واقعی شمرده می‌شود، نه تماس. */
function selfCrossing(edges: Edge[]): boolean {
  const p: P[] = [];
  for (const e of edges) for (const s of e.segs) for (let j = 0, k = s.k === "L" ? 1 : 24; j < k; j++) p.push(at(s, j / k));
  const n = p.length;
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // دو وتر همسایه در نقطهٔ شروع
      const d = p[(j + 1) % n];
      if (side(p[i], p[i + 1], p[j]) * side(p[i], p[i + 1], d) < -1e-12 && side(p[j], d, p[i]) * side(p[j], d, p[i + 1]) < -1e-12) return true;
    }
  }
  return false;
}

/** آیا مسیر رسم‌شدهٔ جای دوخت خودش را قطع می‌کند؟ */
function cutCross(segs: Seg[]): boolean {
  const pts: P[] = [];
  for (const s of segs) {
    const p = polyOf(s, 20);
    if (pts.length && Math.hypot(pts[pts.length - 1].x - p[0].x, pts[pts.length - 1].y - p[0].y) > 0.02) {
      if (openCrossing(pts)) return true;
      pts.length = 0;
    }
    if (!pts.length) pts.push(p[0]);
    pts.push(...p.slice(1));
  }
  return openCrossing(pts);
}

/** آیا چندضلعیِ باز خودش را قطع می‌کند؟ */
function openCrossing(pts: P[]): boolean {
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i + 1 < pts.length; i++)
    for (let j = i + 2; j + 1 < pts.length; j++)
      if (side(pts[i], pts[i + 1], pts[j]) * side(pts[i], pts[i + 1], pts[j + 1]) < -1e-12 && side(pts[j], pts[j + 1], pts[i]) * side(pts[j], pts[j + 1], pts[i + 1]) < -1e-12) return true;
  return false;
}

/** کنترل نهایی (جایگزین auditHTML): همهٔ عددها از روی هندسهٔ کشیده‌شده خوانده می‌شوند، نه از روی فرمول ورودی. */
export function auditDraft(d: Draft, scene: Scene): AuditRow[] {
  const { M, E, b, s, fit } = d;
  const rows: AuditRow[] = [];
  const push = (r: AuditRow) => rows.push(r);

  /*
   * دور سینه روی خط حلقه (y = D)
   *   girth(y) = 2 · [ xپهلو(y) − پنس‌کمرپشت(y) ] + 2 · [ xپهلو(y) − پنس‌کمرجلو(y) ]
   * xپهلو(y) تقاطع واقعی منحنی پهلو با تراز y است و ضریب ۲ برای دو نیمهٔ راست و چپ.
   * در y = D هیچ پنس کمری باز نیست، پس حاصل باید دقیقاً «دور سینه + آزادی» شود.
   * پنس سینهٔ سرشانه عمداً کم نمی‌شود: دهانهٔ آن فضای برجستگی سینه است و قرارداد متریک
   * عرض کادر را روی همین خط می‌سنجد. فرمول قدیمی 2*(Qb+Qb) از ورودی حساب می‌کرد، نه از الگو.
   */
  const girth = (y: number) => 2 * sewnWidth(d, "back", y) + 2 * sewnWidth(d, "front", y);
  const gB = girth(b.D);
  push({ id: "gB", group: "دورها", label: "دور سینه روی خط حلقه", value: fa(gB, 2), target: fa(M.bust + E.eb, 2), level: near(gB, M.bust + E.eb) ? "ok" : "bad" });

  // دور واقعی همان‌جا که سینه برجسته است: پهلو کمی تو رفته و پنس کمر پشت شروع شده است.
  const gBP = girth(b.front.BP.y);
  const real = gBP - M.bust;
  push({
    id: "gBP", group: "دورها", label: "دور واقعی در تراز نوک سینه", value: fa(gBP, 2), target: `بیش از ${fa(M.bust + 3, 1)}`,
    level: real >= 3 ? "ok" : real >= 0 ? "warn" : "bad",
    note: real >= 3 ? undefined : `آزادی واقعی روی نوک سینه فقط ${fa(real)} سانت است. آزادی سینه یا آزادی کمر را بیشتر کن.`,
  });

  // کمر از فرمول بسته: پشت (پهلو − تورفتگی وسط پشت − پنس) و جلو (پهلو − پنس)، هر کدام دو نیمه
  const gW = 2 * (b.Wp.x - b.cb - b.wdB) + 2 * (b.Wp.x - b.wdF);
  const gWm = girth(b.bl);
  push({ id: "gW", group: "دورها", label: "دور کمر با پنس بسته", value: fa(gWm, 2), target: fa(M.waist + E.ew, 2), level: near(gW, gWm) && near(gWm, M.waist + E.ew) ? "ok" : "bad" });
  const gH = girth(b.hipY);
  push({ id: "gH", group: "دورها", label: "دور باسن", value: fa(gH, 2), target: fa(M.hip + E.eh, 2), level: near(gH, M.hip + E.eh) ? "ok" : "bad" });
  const neck = 2 * (b.back.neckLen + b.front.neckLen);
  push({
    id: "neck", group: "دورها", label: "دور یقه", value: fa(neck, 2), target: `از ${fa(M.neck, 1)} تا ${fa(M.neck + 2, 1)}`,
    level: neck >= M.neck - 0.5 && neck <= M.neck + 2 ? "ok" : "warn",
    note: neck < M.neck - 0.5 ? "یقه از دور گردن کوچک‌تر است؛ گودی یقه را بیشتر کن." : neck > M.neck + 2 ? "یقه از گردن بازتر است. اگر یقهٔ باز نمی‌خواهی، گودی را کم کن." : undefined,
  });

  // ——— fitArm ———
  if (fit.status === "ok") {
    const odd = fit.ed < 0 || fit.ed > 7;
    push({
      id: "fit", group: "حلقه و آستین", label: "تطبیق حلقه با بدن", value: `گودی ${fa(fit.ed, 2)}`, target: `حلقه ${fa(fit.target, 1)}`,
      level: odd ? "warn" : "ok",
      note: odd ? "برای رسیدن به این دور حلقه، گودی غیرعادی شد. دور حلقه را دوباره اندازه بگیر." : undefined,
    });
  } else if (fit.status !== "off") {
    push({
      id: "fit", group: "حلقه و آستین", label: "تطبیق حلقه با بدن", value: "انجام نشد", target: `حلقه ${fa(fit.target, 1)}`, level: "bad",
      note: fit.status === "invalid"
        ? "جست‌وجو همگرا نشد. قد بالاتنه و دور سینه را بررسی کن. الگو با گودی دستی خودت کشیده شده است."
        : `${fit.status === "low" ? "کوچک‌ترین" : "بزرگ‌ترین"} حلقهٔ ممکن با این قد بالاتنه ${fa(fit.got)} سانت است و به ${fa(fit.target)} نمی‌رسد. الگو با گودی دستی خودت (${fa(fit.ed)}) کشیده شده است.`,
    });
  }
  const gap = b.AH - M.ah;
  push({
    id: "ah", group: "حلقه و آستین", label: "دور حلقهٔ الگو", value: fa(b.AH, 2), target: `بدن ${fa(M.ah, 1)}`,
    level: Math.abs(gap) <= 1 ? "ok" : "warn",
    note: Math.abs(gap) <= 1 ? undefined : `حلقهٔ الگو ${fa(Math.abs(gap))} سانت ${gap < 0 ? "کوچک‌تر" : "بزرگ‌تر"} از اندازهٔ بدن است.`,
    action: Math.abs(gap) > 1 && fit.status === "off" ? "fitArm" : undefined,
  });

  if (!s.ok) {
    push({
      id: "cap", group: "حلقه و آستین", label: "خورد آستین", value: "جور نشد", target: fa(E.cap, 1), level: "bad",
      note: `پهنای آستین (${fa(s.W)}) برای حلقهٔ ${fa(b.AH)} زیاد است. آزادی بازو را کم کن یا گودی حلقه را بیشتر کن. این آستین را نبُر.`,
    });
  } else {
    const ease = s.capLenB + s.capLenF - b.AH;
    push({ id: "cap", group: "حلقه و آستین", label: "خورد آستین", value: fa(ease, 2), target: fa(E.cap, 2), level: near(ease, E.cap) ? "ok" : "bad" });
    const r = s.h / b.AH;
    push({
      id: "ratio", group: "حلقه و آستین", label: "ارتفاع کاپ به حلقه", value: `${fa(s.h, 1)} (${fa(r * 100, 0)}٪)`, target: "۲۲٪ تا ۳۴٪",
      level: r >= 0.22 && r <= 0.34 ? "ok" : "warn",
      note: r < 0.22 ? `کاپ کوتاه است و زیر بغل چین می‌افتد. ${fit.status === "off" && M.ah > b.AH ? "تطبیق حلقه را روشن کن یا آزادی بازو را کم کن." : "آزادی بازو را کم کن یا گودی حلقه را بیشتر کن."}` : r > 0.34 ? "کاپ بلند است و حرکت دست را محدود می‌کند. آزادی بازو را بیشتر کن." : undefined,
      action: r < 0.22 && fit.status === "off" && M.ah > b.AH ? "fitArm" : undefined,
    });
  }

  // ——— تعادل درزها ———
  const shB = Math.hypot(b.back.k1.x - b.back.N.x, b.back.k1.y - b.back.N.y) + Math.hypot(b.back.Sb.x - b.back.k2.x, b.back.Sb.y - b.back.k2.y);
  const shF = Math.hypot(b.front.K.x - b.front.H.x, b.front.K.y - b.front.H.y) + Math.hypot(b.front.S.x - b.front.K2.x, b.front.S.y - b.front.K2.y);
  push({ id: "sh", group: "تعادل درزها", label: "سرشانه: پشت و جلو با پنس بسته", value: `${fa(shB, 2)} و ${fa(shF, 2)}`, target: fa(M.sh, 2), level: near(shB, shF) ? "ok" : "bad" });
  // از روی خود منحنی، نه از فرمول: باریک‌ترین جای حلقهٔ جلو وقتی پنس سینه بسته است
  const chest = 2 * closedArmX(b.front.arm, b.front.BP, b.theta);
  push({
    id: "chest", group: "تعادل درزها", label: "کارور جلو با پنس بسته", value: fa(chest, 2), target: fa(M.chest, 2), level: near(chest, M.chest) ? "ok" : "bad",
    note: near(chest, M.chest)
      ? undefined
      : b.chestTipInside
        ? `سر شانهٔ جلو در حالت پنس‌بسته ${fa(M.chest / 2 - b.chestTipShort, 1)} سانت داخل خط کارور است و الگو در کارور به اندازهٔ بدن نمی‌رسد. سرشانه (${fa(M.sh, 1)})، کارور (${fa(M.chest, 1)}) و دور گردن را دوباره اندازه بگیر.`
        : `باریک‌ترین جای حلقهٔ جلو با پنس بسته ${fa(b.chestShort, 2)} سانت کم دارد؛ دهانهٔ پنس سینه (${fa(b.bw, 1)}) برای این کارور و این سینه بزرگ است. «اصلاح پنس سینه» را کم کن یا کارور و دور سینه را دوباره اندازه بگیر.`,
  });

  // حلقهٔ پشت نباید از خط پهنای پشت تو بیفتد
  if (b.backDip > 0.05 || b.backTipInside) {
    push({
      id: "backArm", group: "تعادل درزها", label: "حلقهٔ پشت و پهنای پشت", value: b.backTipInside ? "سرشانه داخل خط پهنا" : `${fa(b.backDip, 2)} تنگ‌تر`, target: fa(b.back.C.x, 2), level: "bad",
      note: `حلقهٔ پشت ${b.backTipInside ? "سرشانهٔ پشت از خط پهنای پشت تو افتاده و هیچ منحنی‌ای نمی‌تواند حلقه را به پهنای پشت برساند" : `${fa(b.backDip, 2)} سانت از خط پهنای پشت (${fa(b.back.C.x, 2)}) تو رفته`}. پهنای پشت (${fa(M.back, 1)})، سرشانه (${fa(M.sh, 1)}) و دور گردن را دوباره اندازه بگیر.`,
    });
  }

  // افت سرشانه از طول سرشانه: چنین الگویی کشیدنی نیست
  if (b.dyf > M.sh) {
    push({
      id: "drop", group: "تعادل درزها", label: "افت سرشانه", value: `${fa(b.dyf, 2)} از ${fa(M.sh, 2)}`, target: "کمتر از طول سرشانه", level: "bad",
      note: `افت سرشانه (${fa(b.dyf, 2)} سانت) از طول سرشانه (${fa(M.sh, 2)} سانت) بیشتر است و سرشانه باید عمود بیفتد؛ چنین الگویی کشیدنی نیست. دور سینه، «گودی اضافهٔ حلقه» و سرشانه (${fa(M.sh, 1)}) را بررسی کن.`,
    });
  }

  // گوشهٔ حلقه در سرشانه: جمع دو زاویه باید ۱۸۰ باشد تا حلقه در درز سرشانه نشکند.
  const ang = (ax: number, ay: number, bx: number, by: number) =>
    (Math.acos((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) * 180) / Math.PI;
  const tb = d1(b.back.arm[0], 0);
  const tf = d1(b.front.arm[0], 0);
  const true180 = ang(tb.x, tb.y, b.back.N.x - b.back.Sb.x, b.back.N.y - b.back.Sb.y) + ang(tf.x, tf.y, b.front.K2.x - b.front.S.x, b.front.K2.y - b.front.S.y);
  push({ id: "true", group: "تعادل درزها", label: "صافی حلقه روی درز سرشانه", value: `${fa(true180, 1)}°`, target: "۱۸۰°", level: Math.abs(true180 - 180) < 2 ? "ok" : "warn" });

  /*
   * شیب پهلو: بیرون‌رفتگی از کمر تا باسن = flare. اگر درز وسط پشت روشن باشد، موتور بخشی از گشادی را
   * به وسط پشت (cb) و اگر جا بماند به دو پنس می‌دهد. princessNeeded یعنی با هر دو سقف هم جا نشد.
   */
  const steep = d.maxSlope > 18;
  const cbOn = b.cb > 0.01;
  const left = b.princessNeeded > 0.01;
  const hasFlare = b.flare > 0;
  let slopeNote: string | undefined;
  if (b.flare < 0) {
    slopeNote = `باسن (${fa(M.hip + E.eh)}) از کمر الگو باریک‌تر است و پهلو از کمر به داخل می‌رود. اندازهٔ باسن و کمر را بررسی کن.`;
  } else if (d.S.cbSeam && left) {
    slopeNote = `حتی با ${cbOn ? `${fa(b.cb)} سانت درز وسط پشت و ` : ""}پنس‌های پرشده، ${fa(b.princessNeeded)} سانت گیر کمر باقی مانده؛ از برش عصایی یا دو پنس استفاده کن.`;
  } else if (steep) {
    slopeNote = `پهلو از کمر تا باسن ${fa(b.flare)} سانت بیرون می‌رود. ${d.S.cbSeam ? "" : "درز وسط پشت را روشن کن تا بخشی از آن به وسط پشت برود، یا از برش عصایی استفاده کن. "}در پارچهٔ خشک یک درز پهلو این‌قدر گشادی را نمی‌کشد.`;
  } else if (cbOn) {
    slopeNote = `${fa(b.cb)} سانت از گشادی پهلو به درز وسط پشت رفت${b.dartExtra > 0.01 ? ` و ${fa(b.dartExtra)} سانت هم به پنس‌های کمر` : ""}. پشت را دو تکه ببر.`;
  }
  push({
    id: "slope", group: "تعادل درزها", label: "تندترین شیب پهلو", value: `${fa(d.maxSlope, 1)}°`, target: "تا ۱۸°", level: steep ? "warn" : "ok",
    note: slopeNote,
    action: steep && !cbOn && !d.S.cbSeam && hasFlare ? "enableCb" : undefined,
  });

  // خط دور و خط برش نباید خودشان را قطع کنند؛ هر دو از روی خودِ مسیرهای رسم‌شده می‌خوانیم
  const crossed = (["back", "front", "sleeve"] as const).filter((k) => selfCrossing(d.edges[k]));
  if (crossed.length) {
    push({
      id: "geom", group: "تعادل درزها", label: "خط دور الگو", value: "خودش را قطع کرده", target: "بدون تقاطع", level: "bad",
      note: `خط دور ${crossed.map((k) => PIECE_FA[k]).join(" و ")} خودش را قطع می‌کند. اندازه‌ها با هم نمی‌خوانند؛ آن‌ها را بررسی کن و این الگو را نبُر.`,
    });
  }
  if (seamActive(d.S.seam)) {
    const cutBad = (["back", "front", "sleeve"] as Piece[]).filter((k) =>
      scene.items.some((it) => it.piece === k && it.t === "path" && it.stroke === "cut" && cutCross(it.segs)),
    );
    if (cutBad.length) {
      push({
        id: "cut", group: "تعادل درزها", label: "خط برش با جای دوخت", value: "خودش را قطع کرده", target: "بدون تقاطع", level: "bad",
        note: `لبهٔ برش ${cutBad.map((k) => PIECE_FA[k]).join(" و ")} با این جای دوخت خودش را قطع می‌کند و بریدنش ممکن نیست. جای دوخت منحنی‌ها یا جای دوخت لبه‌ها را کم کن؛ اگر درست نشد، اندازه‌های بدن را بررسی کن.`,
      });
    }
  }

  if (seamActive(d.S.seam)) {
    const r = Math.min(minRadius([b.back.neck]), minRadius([b.front.neck]), minRadius(b.back.arm), minRadius(b.front.arm));
    push({
      id: "sa", group: "تعادل درزها", label: "تنگ‌ترین منحنی و جای دوخت", value: `شعاع ${fa(r)}`, target: `بیش از ${fa(d.S.seam.curve)}`,
      level: scene.seamTight || r <= d.S.seam.curve ? "bad" : "ok",
      note: scene.seamTight || r <= d.S.seam.curve ? "جای دوخت یقه و حلقه از شعاع منحنی بیشتر است و لبهٔ برش می‌شکند. آن را ۱ سانت یا کمتر کن." : undefined,
    });
  }
  return rows;
}

/** ناسازگاری اندازه‌های بدن با هم؛ معمولاً یعنی یک اندازه اشتباه گرفته یا جابه‌جا نوشته شده است. */
export function checkBody(d: Draft): { key: string; msg: string }[] {
  const { M, E, b } = d;
  const out: { key: string; msg: string }[] = [];
  const add = (c: boolean, key: string, msg: string) => c && out.push({ key, msg });
  add(M.back > M.bust / 2, "back", "پهنای پشت از نصف دور سینه بیشتر است.");
  add(M.chest > M.bust / 2, "chest", "کارور جلو از نصف دور سینه بیشتر است.");
  add(M.bps > M.chest, "bps", "فاصلهٔ سینه از کارور جلو بیشتر است.");
  add(M.sbp < M.bl * 0.5, "sbp", "سرشانه تا نوک سینه از نصف قد بالاتنه کمتر است.");
  add(M.sbp + 5.5 > M.bl, "sbp", "نوک سینه خیلی نزدیک کمر است؛ پنس کمر جلو کوتاه می‌ماند.");
  add(M.wrist + E.ec > M.arm + E.ea, "wrist", "مچ آستین از بازو پهن‌تر است.");
  add(M.waist > M.hip + 10, "waist", "دور کمر خیلی بیشتر از باسن است.");
  add(M.hb !== null && M.hb > M.bust, "hb", "دور بالاسینه از دور سینه بیشتر است.");
  add(b.back.C.x >= b.Qb - 2, "back", "پهنای پشت تقریباً به پهلو می‌رسد و جایی برای حلقه نمی‌ماند.");
  add(b.front.C.x >= b.Qb - 2, "chest", "کارور جلو با دهانهٔ پنس تقریباً به پهلو می‌رسد و جایی برای حلقه نمی‌ماند.");
  add(b.D > b.bl - 4, "bl", "گودی حلقه به خط کمر خیلی نزدیک است و پنس کمر جا نمی‌گیرد.");
  add(M.dress < M.bl || M.shirt < M.bl, "dress", "یکی از قدها از قد بالاتنه کوتاه‌تر است.");
  return out;
}

/** فرمول‌هایی که عددشان تجربی یا سلیقه‌ای است و باید روی متقال دیده شوند. */
export const MUSLIN: { id: string; title: string; how: string }[] = [
  { id: "square", title: "مقیاس چاپ", how: "هر دو ضلع مربع ۱۰×۱۰ را اندازه بگیر. اختلاف بیش از ۱ میلی‌متر یعنی چاپ روی ۱۰۰٪ نبوده است." },
  { id: "depth", title: "گودی حلقه: سینه ÷ ۵ + آزادی", how: "دور حلقهٔ دوخته را با اندازهٔ بدن بسنج. بالا آوردن دست تا ۹۰ درجه نباید تنه را بالا بکشد." },
  { id: "dart", title: "دهانهٔ پنس سینه از جدول", how: "جدول برای کاپ B است. اگر بالای سینه یا جلوی حلقه کیسه افتاد، «اصلاح پنس سینه» را کم یا زیاد کن." },
  { id: "bp", title: "جای نوک سینه و پایان پنس", how: "نوک پنس دوخته باید ۲ تا ۲٫۵ سانت مانده به نوک سینه تمام شود." },
  { id: "slope", title: "افت سرشانه: حلقه ÷ ۵", how: "چین مورب از گردن به سمت بازو یعنی شیب شانهٔ بدن با الگو فرق دارد." },
  { id: "bustease", title: "آزادی واقعی در تراز نوک سینه", how: "پارچه روی نوک سینه نباید بکشد؛ عدد آن در کنترل نهایی هست." },
  { id: "split", title: "تقسیم کاهش کمر: ۴۵٪ پهلو و ۵۵٪ پنس", how: "اگر پشت کمر کیسه دارد، «اختلاف پنس کمر» را بیشتر کن." },
  { id: "hip", title: "منحنی پهلو از کمر تا باسن", how: "موج یا کشیدگی روی باسن یعنی بخشی از گشادی باید به وسط پشت یا برش عصایی برود." },
  { id: "balance", title: "تعادل قد جلو و پشت", how: "خط کمر و لبهٔ پایین باید افقی بایستند. برای سینهٔ برجسته شاید ۱ تا ۱٫۵ سانت قد جلو لازم باشد." },
  { id: "capease", title: "خورد آستین و تقسیم ۶۰ به ۴۰", how: "خورد باید بدون چین جا برود. پارچهٔ خشک خورد کمتری می‌خواهد." },
];
