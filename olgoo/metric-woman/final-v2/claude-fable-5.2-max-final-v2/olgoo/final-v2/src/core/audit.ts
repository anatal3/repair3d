import { type P, at, d1, pathBox } from "./bezier";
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

/** ساق‌های پنس سینه باید درون قطعهٔ جلو بمانند؛ اگر هر جای خط دور (حلقه، پهلو، لبه، وسط جلو، یقه) را قطع کنند نوک پنس بیرون از قطعه افتاده است */
function dartLeavesPiece(d: Draft): boolean {
  const F = d.b.front;
  const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (const e of d.edges.front) {
    if (e.kind === "shoulder") continue; // ساق‌ها از خودِ سرشانه شروع می‌شوند
    for (const s of e.segs) {
      const k = s.k === "L" ? 1 : 24;
      for (let j = 0; j < k; j++) {
        const p = at(s, j / k);
        const q = at(s, (j + 1) / k);
        for (const top of [F.K, F.K2]) {
          if (side(top, F.BP, p) * side(top, F.BP, q) < -1e-12 && side(p, q, top) * side(p, q, F.BP) < -1e-12) return true;
        }
      }
    }
  }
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
      note: {
        wide: `پهنای آستین (${fa(s.W)}) برای حلقهٔ ${fa(b.AH)} زیاد است. آزادی بازو را کم کن یا گودی حلقه را بیشتر کن. این آستین را نبُر.`,
        narrow: `پهنای آستین (${fa(s.W)}) برای حلقهٔ ${fa(b.AH)} کم است و کاپ به طول حلقه نمی‌رسد. آزادی بازو را بیشتر کن یا دور بازو و دور حلقه را دوباره اندازه بگیر. این آستین را نبُر.`,
        sl: `قد آستین (${fa(s.len)}) برای ارتفاع کاپی که این حلقه لازم دارد کوتاه است. قد آستین را بیشتر کن یا آزادی بازو را زیاد کن تا کاپ کوتاه‌تر شود. این آستین را نبُر.`,
        miss: `حل‌کنندهٔ کاپ به طول حلقه نرسید (کاپ ${fa(s.capLenB + s.capLenF, 2)} در برابر حلقهٔ ${fa(b.AH, 2)}). دور بازو، آزادی بازو و خورد آستین را بررسی کن. این آستین را نبُر.`,
        ok: "",
      }[s.why],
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
  push({ id: "sh", group: "تعادل درزها", label: "سرشانه: پشت و جلو با پنس بسته", value: `${fa(shB, 2)} و ${fa(shF, 2)}`, target: fa(M.sh, 2), level: near(shB, shF) && near(shB, M.sh) ? "ok" : "bad" });
  /*
   * افت سرشانه از «گودی حلقه ÷ ۵» می‌آید و طول سرشانه از اندازهٔ بدن. اگر افت به طول سرشانه برسد مثلثی ساخته نمی‌شود
   * (سرشانه عمودی یا بلندتر از اندازه کشیده می‌شود)؛ چنین الگویی نباید بریده شود و پیام می‌گوید کدام اندازه‌ها را ببیند.
   */
  const over = Math.max(b.slopeB, b.slopeF);
  const deg = (r: number) => (Math.asin(Math.min(1, Math.max(-1, r))) * 180) / Math.PI;
  const depthFrom = `${M.hb === null ? "«دور سینه»" : "«دور بالاسینه»"}${fit.status === "ok" ? " و «دور حلقه آستین»" : " و «گودی اضافهٔ حلقه»"}`;
  push({
    id: "drop", group: "تعادل درزها", label: "شیب سرشانه (پشت و جلو)", value: over >= 1 ? "رسم‌نشدنی" : `${fa(deg(b.slopeB), 0)}° و ${fa(deg(b.slopeF), 0)}°`, target: "تا ۳۷°",
    level: over >= 1 - 1e-9 ? "bad" : over > 0.6 ? "warn" : "ok",
    note: over >= 1 - 1e-9
      ? `افت سرشانه (${fa(Math.max(b.dyb, b.dyf))} سانت) از طول سرشانه (${fa(M.sh)} سانت) بیشتر است و سرشانه قابل رسم نیست. اول «سرشانه» را دوباره اندازه بگیر؛ اگر درست بود ${depthFrom} خیلی بزرگ است. این الگو را نبُر.`
      : over > 0.6 ? `سرشانه خیلی سرازیر شده است (افت ${fa(Math.max(b.dyb, b.dyf))} روی طول ${fa(M.sh)}). «سرشانه» و ${depthFrom} را بررسی کن.` : undefined,
  });
  /*
   * کارور و پهنای پشت از روی خود منحنی خوانده می‌شوند، نه از فرمول.
   *   درست: باریک‌ترین جای کل حلقه روی خط اندازه است.
   *   هشدار: فقط سرِ شانه از خط تو افتاده (اندازه‌ها با هم نمی‌خوانند، ولی از نقطهٔ ۱۶/۶ تا زیر بغل درست است).
   *   خطا: نیمهٔ پایین حلقه هم به اندازه نمی‌رسد (زیر بغل از خط تو افتاده یا حل‌کننده نرسیده).
   */
  const halfTol = TOL / 2;
  const F = b.front;
  const chestMin = closedArmX(F.arm, F.BP, b.theta);
  const chestLow = closedArmX([F.arm[1]], F.BP, b.theta);
  const chestOk = Math.abs(chestMin - M.chest / 2) <= halfTol;
  // فقط سرِ شانه تو افتاده: باریک‌ترین جا خودِ سرِ شانه است (نه تورفتگی پایین‌تر از آن) و نیمهٔ پایین حلقه به خط می‌رسد
  const chestTip = !chestOk && F.S0.x < M.chest / 2 && chestMin >= F.S0.x - halfTol && chestLow >= M.chest / 2 - halfTol;
  push({
    id: "chest", group: "تعادل درزها", label: "کارور جلو با پنس بسته", value: fa(2 * chestMin, 2), target: fa(M.chest, 2), level: chestOk ? "ok" : chestTip ? "warn" : "bad",
    note: chestOk ? undefined : chestTip
      ? `سرِ شانهٔ جلو ${fa(M.chest / 2 - F.S0.x, 2)} سانت از خط کارور تو افتاده؛ از نقطهٔ ۱۶ تا زیر بغل حلقه به خط کارور می‌رسد ولی بالای حلقه تا سرِ شانه باریک‌تر می‌ماند. کارور جلو، سرشانه و دور گردن را دوباره اندازه بگیر.`
      : "حلقهٔ جلو با پنس بسته به اندازهٔ کارور نمی‌رسد: زیر بغل یا نوک سینه از خط کارور بیرون افتاده است. کارور جلو، فاصلهٔ سینه و دور سینه را دوباره اندازه بگیر و این الگو را نبُر.",
  });
  const B = b.back;
  const backMin = pathBox(B.arm).x0;
  const backLow = pathBox([B.arm[1]]).x0;
  const backOk = backMin >= B.C.x - halfTol;
  const backTip = !backOk && B.Sb.x < B.C.x && backMin >= B.Sb.x - halfTol && backLow >= B.C.x - halfTol;
  push({
    id: "bwid", group: "تعادل درزها", label: "پهنای پشت روی حلقه", value: fa(2 * (backMin - 0.5), 2), target: `دست‌کم ${fa(M.back, 2)}`, level: backOk ? "ok" : backTip ? "warn" : "bad",
    note: backOk ? undefined : backTip
      ? `سرِ شانهٔ پشت ${fa(B.C.x - B.Sb.x, 2)} سانت از خط پهنای پشت تو افتاده و بالای حلقه از پهنای پشت باریک‌تر می‌ماند. پهنای پشت، سرشانه و دور گردن را دوباره اندازه بگیر.`
      : "زیر بغل از خط پهنای پشت تو افتاده و جایی برای حلقهٔ پشت نمانده است. پهنای پشت و دور سینه را دوباره اندازه بگیر و این الگو را نبُر.",
  });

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

  // خط دوری که خودش را قطع کند قابل برش نیست؛ این ردیف فقط وقتی می‌آید که چنین شده باشد
  if (b.bw > 0 && dartLeavesPiece(d)) {
    push({
      id: "dart", group: "تعادل درزها", label: "پنس سینه درون قطعه", value: "نوک پنس بیرون افتاده", target: "درون قطعهٔ جلو", level: "bad",
      note: "ساق‌های پنس سینه خط دور جلو را قطع می‌کنند و نوک پنس بیرون از قطعه افتاده است. «سرشانه تا نوک سینه»، «فاصله سینه»، «کارور جلو» و قد برش را بررسی کن و این الگو را نبُر.",
    });
  }
  const crossed = (["back", "front", "sleeve"] as const).filter((k) => selfCrossing(d.edges[k]));
  if (crossed.length) {
    push({
      id: "geom", group: "تعادل درزها", label: "خط دور الگو", value: "خودش را قطع کرده", target: "بدون تقاطع", level: "bad",
      note: `خط دور ${crossed.map((k) => PIECE_FA[k]).join(" و ")} خودش را قطع می‌کند. اندازه‌ها با هم نمی‌خوانند؛ آن‌ها را بررسی کن و این الگو را نبُر.`,
    });
  }

  if (seamActive(d.S.seam)) {
    const r = Math.min(minRadius([b.back.neck]), minRadius([b.front.neck]), minRadius(b.back.arm), minRadius(b.front.arm));
    /*
     * وقتی جای دوخت به سمت مرکز انحنا می‌رود و از شعاع می‌گذرد (علامت‌دار)، آفست خام روی خودش می‌افتاد. خط برش حالا
     * پاک‌سازی می‌شود و معتبر می‌ماند (در آن نقطه گوشه‌دار)، پس این ردیف فقط هشدار است؛ اگر پاک‌سازی نتواند، ردیف «خط برش» خطا می‌دهد.
     */
    push({
      id: "sa", group: "تعادل درزها", label: "تنگ‌ترین منحنی و جای دوخت", value: scene.seamTight ? `تنگ: ${scene.seamTightAt.join("، ")}` : `شعاع ${fa(r)}`, target: `بیش از ${fa(d.S.seam.curve)}`,
      level: scene.seamTight ? "warn" : "ok",
      note: scene.seamTight ? `جای دوخت در ${scene.seamTightAt.join("، ")} از شعاع منحنی بیشتر است؛ لبهٔ برش در تنگ‌ترین جای آن گوشه‌دار شده و آن‌جا باید چرت بخورد. بهتر است جای دوخت همان لبه را کمتر کنی.` : undefined,
    });
    if (scene.seamBroken) {
      push({
        id: "cutline", group: "تعادل درزها", label: "خط برش با جای دوخت", value: "خودش را قطع کرده", target: "بدون تقاطع و زائده", level: "bad",
        note: "خط برش با این جای دوخت خودش را قطع می‌کند. جای دوخت و زاپاس لبه را کمتر کن یا اندازه‌ها را بررسی کن. این الگو را نبُر.",
      });
    }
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
  add(Math.max(b.slopeB, b.slopeF) >= 1 - 1e-9, "sh", "افت سرشانه از طول سرشانه بیشتر است: سرشانه خیلی کوتاه یا دور سینه و گودی حلقه خیلی بزرگ است.");
  add(b.front.S0.x < M.chest / 2 - 0.025, "chest", "سرِ شانهٔ جلو از خط کارور تو می‌افتد: کارور جلو برای این سرشانه و دور گردن بزرگ است.");
  add(b.back.Sb.x < b.back.C.x - 0.025, "back", "سرِ شانهٔ پشت از خط پهنای پشت تو می‌افتد: پهنای پشت برای این سرشانه و دور گردن بزرگ است.");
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
