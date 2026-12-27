import { type P, type Seg, at, d1, dist, pathBox, rotate } from "./bezier";
import { type Draft, type Edge, closedArmX, minRadius, sewnWidth } from "./draft";
import { fa } from "./format";
import { type Scene, PIECE_FA } from "./scene";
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

/** آیا مسیر بسته خودش را قطع می‌کند؟ هر منحنی به ۲۴ وتر شکسته می‌شود؛ فقط تقاطع واقعی شمرده می‌شود، نه تماس. */
function selfCrossingSegs(segs: Seg[]): boolean {
  const p: P[] = [];
  for (const s of segs) {
    for (let j = 0, k = s.k === "L" ? 1 : 24; j < k; j++) {
      const q = at(s, j / k);
      if (!p.length || dist(p[p.length - 1], q) > 1e-6) p.push(q);
    }
  }
  const n = p.length;
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // دو وتر همسایه در نقطهٔ شروع
      const d = p[(j + 1) % n];
      if (side(p[i], p[i + 1], p[j]) * side(p[i], p[i + 1], d) < -1e-10 && side(p[j], d, p[i]) * side(p[j], d, p[i + 1]) < -1e-10) return true;
    }
  }
  return false;
}
const selfCrossing = (edges: Edge[]): boolean => selfCrossingSegs(edges.flatMap((e) => e.segs));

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
    const tooWide = s.W >= b.AH + E.cap;
    push({
      id: "cap", group: "حلقه و آستین", label: "خورد آستین", value: "جور نشد", target: fa(E.cap, 1), level: "bad",
      note: tooWide
        ? `پهنای آستین (${fa(s.W)}) برای حلقهٔ ${fa(b.AH)} زیاد است. آزادی بازو را کم کن یا گودی حلقه را بیشتر کن. این آستین را نبُر.`
        : `کاپ آستین با این اندازه‌ها به طول حلقهٔ پشت (${fa(b.back.armLen)}) و جلو (${fa(b.front.armLen)}) نرسید. دور بازو، آزادی بازو، قد آستین و گودی حلقه را بررسی کن. این آستین را نبُر.`,
    });
  } else {
    const ease = s.capLenB + s.capLenF - b.AH;
    const capMatch =
      near(ease, E.cap) &&
      near(s.capLenB, b.back.armLen + 0.6 * E.cap) &&
      near(s.capLenF, b.front.armLen + 0.4 * E.cap);
    push({
      id: "cap", group: "حلقه و آستین", label: "خورد آستین", value: fa(ease, 2), target: fa(E.cap, 2), level: capMatch ? "ok" : "bad",
      note: capMatch ? undefined : "طول کاپ پشت یا جلو با حلقهٔ متناظرش نخواند. آزادی بازو و گودی حلقه را بررسی کن.",
    });
    const r = s.h / b.AH;
    push({
      id: "ratio", group: "حلقه و آستین", label: "ارتفاع کاپ به حلقه", value: `${fa(s.h, 1)} (${fa(r * 100, 0)}٪)`, target: "۲۲٪ تا ۳۴٪",
      level: r >= 0.22 && r <= 0.34 ? "ok" : "warn",
      note: r < 0.22 ? `کاپ کوتاه است و زیر بغل چین می‌افتد. ${fit.status === "off" && M.ah > b.AH ? "تطبیق حلقه را روشن کن یا آزادی بازو را کم کن." : "آزادی بازو را کم کن یا گودی حلقه را بیشتر کن."}` : r > 0.34 ? "کاپ بلند است و حرکت دست را محدود می‌کند. آزادی بازو را بیشتر کن." : undefined,
      action: r < 0.22 && fit.status === "off" && M.ah > b.AH ? "fitArm" : undefined,
    });
  }

  // ——— تعادل درزها ———
  if (b.dyf >= M.sh || b.dyb >= M.sh + E.sd) {
    const overFront = b.dyf >= M.sh;
    push({
      id: "shDrop",
      group: "تعادل درزها",
      label: "افت سرشانه نسبت به طول سرشانه",
      value: fa(overFront ? b.dyf : b.dyb, 2),
      target: `کمتر از ${fa(overFront ? M.sh : M.sh + E.sd, 1)}`,
      level: "bad",
      note: "افت سرشانه از طول سرشانه کمتر نیست و خط سرشانه رسم‌شدنی نیست. «سرشانه»، «دور سینه» (یا «دور بالاسینه») و «گودی اضافهٔ حلقه» را بررسی کن.",
    });
  }
  const shB = Math.hypot(b.back.k1.x - b.back.N.x, b.back.k1.y - b.back.N.y) + Math.hypot(b.back.Sb.x - b.back.k2.x, b.back.Sb.y - b.back.k2.y);
  const shF = Math.hypot(b.front.K.x - b.front.H.x, b.front.K.y - b.front.H.y) + Math.hypot(b.front.S.x - b.front.K2.x, b.front.S.y - b.front.K2.y);
  push({ id: "sh", group: "تعادل درزها", label: "سرشانه: پشت و جلو با پنس بسته", value: `${fa(shB, 2)} و ${fa(shF, 2)}`, target: fa(M.sh, 2), level: near(shB, shF) && near(shF, M.sh) ? "ok" : "bad" });

  // پهنای پشت روی حلقه: اگر سر شانهٔ پشت داخل خط پهنای پشت افتاده باشد، منحنی نمی‌تواند از آن بیرون‌تر بیاید
  const backMinX = pathBox(b.back.arm).x0;
  const backArmW = 2 * backMinX;
  if (backMinX < b.back.C.x - TOL) {
    const belowBody = backArmW < M.back - TOL;
    const uInside = b.U.x < b.back.C.x - TOL;
    push({
      id: "backWidth",
      group: "تعادل درزها",
      label: "پهنای پشت روی حلقه",
      value: fa(backArmW, 2),
      target: belowBody ? `دست‌کم ${fa(M.back, 2)}` : fa(2 * b.back.C.x, 2),
      level: "warn",
      note: uInside
        ? "پهلو (زیر بغل) از خط پهنای پشت باریک‌تر است و حلقهٔ پشت از پهنای پشت تنگ‌تر شده است. «پهنای پشت»، «دور سینه» و «آزادی سینه» را بررسی کن."
        : belowBody
          ? "سرِ شانهٔ پشت از خط پهنای پشت داخل‌تر افتاده و حلقهٔ پشت از پهنای پشت تنگ‌تر شده است. «پهنای پشت»، «سرشانه» و «دور گردن» را بررسی کن."
          : "سرِ شانهٔ پشت از خط پهنای پشت (نقطهٔ ۶) داخل‌تر افتاده و آزادی نیم‌سانتی بالای حلقهٔ پشت کم شده است. «پهنای پشت»، «سرشانه» و «دور گردن» را بررسی کن.",
    });
  }

  // از روی خود منحنی، نه از فرمول: باریک‌ترین جای حلقهٔ جلو وقتی پنس سینه بسته است
  const chest = 2 * closedArmX(b.front.arm, b.front.BP, b.theta);
  const uClosedX = rotate(b.U, b.front.BP, -b.theta).x;
  const chestNote = near(chest, M.chest)
    ? undefined
    : chest > M.chest + TOL
      ? "نوک سینه بسیار بالاتر از خط کارور است و با بستن پنس، کارور جلو از اندازهٔ بدن بیشتر می‌شود. «سرشانه تا نوک سینه»، «کارور جلو» و «گودی حلقه» را بررسی کن."
      : uClosedX < M.chest / 2 - TOL / 2
        ? "نقطهٔ زیر بغل پس از بستن پنس سینه از خط کارور داخل‌تر می‌افتد. «کارور جلو»، «دور سینه» و «آزادی سینه» را بررسی کن."
        : "سرِ شانهٔ جلو از خط کارور تو افتاده و الگو در کارور به اندازهٔ بدن نمی‌رسد. «کارور جلو»، «سرشانه» و «دور گردن» را دوباره اندازه بگیر.";
  push({
    id: "chest", group: "تعادل درزها", label: "کارور جلو با پنس بسته", value: fa(chest, 2), target: fa(M.chest, 2), level: near(chest, M.chest) ? "ok" : "bad",
    note: chestNote,
  });

  // گوشهٔ حلقه در سرشانه: جمع دو زاویه باید ۱۸۰ باشد تا حلقه در درز سرشانه نشکند.
  const ang = (ax: number, ay: number, bx: number, by: number) => {
    const den = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (den < 1e-12) return 90;
    return (Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / den))) * 180) / Math.PI;
  };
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

  // خط دوری که خودش را قطع کند قابل برش نیست؛ این ردیف فقط وقتی می‌آید که چنین شده باشد
  const crossed = (["back", "front", "sleeve"] as const).filter((k) => selfCrossing(d.edges[k]));
  if (crossed.length) {
    push({
      id: "geom", group: "تعادل درزها", label: "خط دور الگو", value: "خودش را قطع کرده", target: "بدون تقاطع", level: "bad",
      note: `خط دور ${crossed.map((k) => PIECE_FA[k]).join(" و ")} خودش را قطع می‌کند. اندازه‌ها با هم نمی‌خوانند؛ آن‌ها را بررسی کن و این الگو را نبُر.`,
    });
  }

  if (seamActive(d.S.seam)) {
    const r = Math.min(minRadius([b.back.neck]), minRadius([b.front.neck]), minRadius(b.back.arm), minRadius(b.front.arm));
    const cutCrossed = scene.items.some((it) => it.t === "path" && it.layer === "seam" && it.stroke === "cut" && selfCrossingSegs(it.segs));
    const badSa = scene.seamTight || r <= d.S.seam.curve || cutCrossed;
    push({
      id: "sa", group: "تعادل درزها", label: "تنگ‌ترین منحنی و جای دوخت", value: cutCrossed ? "تقاطع خط برش" : `شعاع ${fa(r)}`, target: `بیش از ${fa(d.S.seam.curve)}`,
      level: badSa ? "bad" : "ok",
      note: cutCrossed
        ? "خط برشِ جای دوخت خودش را قطع کرده است. مقدار جای دوخت یا اندازه‌ها را بررسی کن."
        : scene.seamTight || r <= d.S.seam.curve
          ? "جای دوخت یقه و حلقه از شعاع منحنی بیشتر است و لبهٔ برش می‌شکند. آن را ۱ سانت یا کمتر کن."
          : undefined,
    });
  }
  return rows;
}

/** ناسازگاری اندازه‌های بدن با هم؛ معمولاً یعنی یک اندازه اشتباه گرفته یا جابه‌جا نوشته شده است. */
export function checkBody(d: Draft): { key: string; msg: string }[] {
  const { M, E, b } = d;
  const out: { key: string; msg: string }[] = [];
  const add = (c: boolean, key: string, msg: string) => c && out.push({ key, msg });
  add(b.dyf >= M.sh || b.dyb >= M.sh + E.sd, "sh", "افت سرشانه از طول سرشانه بیشتر یا برابر است؛ «سرشانه»، «دور سینه» (یا «دور بالاسینه») و «گودی اضافهٔ حلقه» را بررسی کن.");
  add(M.back > M.bust / 2, "back", "پهنای پشت از نصف دور سینه بیشتر است.");
  add(M.chest > M.bust / 2, "chest", "کارور جلو از نصف دور سینه بیشتر است.");
  add(b.back.Sb.x < M.back / 2 - TOL, "back", "سرِ شانهٔ پشت از خط پهنای پشت داخل‌تر افتاده است؛ «پهنای پشت»، «سرشانه» و «دور گردن» را بررسی کن.");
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
