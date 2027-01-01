import type { Draft } from "./draft";
import { COLLAR_SPECS } from "./fields";
import { fa, faRaw } from "./format";
import type { Piece } from "./scene";
import { seamActive } from "./seam";

export interface Step {
  id: string;
  piece: Piece;
  title: string;
  body: string;
  rows: { k: string; f: string; v: string }[];
}

export function buildSteps(d: Draft): Step[] {
  const { M, E, S, b, s, collar, cuff, pocket } = d;
  const st: Step[] = [
    {
      id: "b1",
      piece: "back",
      title: "خطوط افقی پایه و کادر مولر",
      body: "از مهرهٔ پشت گردن (W) مقادیر عمق حلقه (Sd)، قد کمر (Bwl)، خط باسن و قد پیراهن (Lg) را عمودی پایین ببر و خطوط افقی را گونیا کن.",
      rows: [
        { k: "عمق حلقه (Sd)", f: `${faRaw(M.cg)} ÷ ۱۰ + ۱۲ + ${faRaw(E.eSd)}`, v: fa(b.sd, 2) },
        { k: "قد کمر (Bwl)", f: `${faRaw(M.bh)} ÷ ۴ + ${faRaw(E.eBwl)}`, v: fa(b.bwl, 2) },
        { k: "قد پیراهن (Lg)", f: M.lg ? "مقدار دستی" : `½×${faRaw(M.bh)} − ۱۴٫۵`, v: fa(b.lg, 1) },
        { k: "تیپ اندام", f: "بر مبنای Cg − Wg", v: b.figureType === "belly" ? "شکم‌دار" : b.figureType === "stocky" ? "چهارشانه/توپر" : "نرمال" },
      ],
    },
    {
      id: "b2",
      piece: S.hasBackYoke ? "yoke" : "back",
      title: "یقهٔ پشت، شیب سرشانه و جابه‌جایی ۲ سانت",
      body: "عرض گردن (Nw = ⅙ دور گردن) و ۱٫۷ سانت بالا را علامت بزن. سرشانه با افت ۲ سانت (۲٫۳ در شکم‌دار) کشیده شده، سپس ۲ سانت به سمت جلو (بالا در پشت) منتقل و یوک جدا می‌شود.",
      rows: [
        { k: "عرض گردن (Nw)", f: `${faRaw(M.neck_girth)} ÷ ۶`, v: fa(b.nw, 2) },
        { k: "طول سرشانه", f: "پس از جابه‌جایی ۲ سانت", v: fa(b.shLen, 2) },
        { k: "پهنای یوک", f: S.hasBackYoke ? "از مهره گردن" : "غیرفعال", v: S.hasBackYoke ? fa(E.yokeDepth, 1) : "—" },
      ],
    },
    {
      id: "b3",
      piece: "back",
      title: "عرض پشت، حلقهٔ پشت و تراز پهلو",
      body: `روی خط سینه Bw (${M.cg <= 112 ? "Cg ≤ ۱۱۲: 0.2Cg−1" : "Cg > ۱۱۲: 0.1Cg+10.5"} + آزادی) را جدا کن. پهلو در وسط کادر نصف سینه قرار می‌گیرد.`,
      rows: [
        { k: "Bw تمام‌شده", f: `${fa(b.bwRaw, 2)} + ${faRaw(E.eBw)}`, v: fa(b.bw, 2) },
        { k: "عرض پشت تا پهلو", f: "¼ Cg + ¼ آزادی کل", v: fa(b.U_back.x, 2) },
        { k: "طول کل حلقهٔ پشت", f: "یوک + پشت پایین", v: fa(b.backArmLen, 2) },
      ],
    },
    {
      id: "b4",
      piece: "back",
      title: "کمر، ساسون پشت، پیلی و هلال پایین",
      body: "در صورت انتخاب برش جذب/معمولی، کمر از درز پهلو و ساسون پشت شکل می‌گیرد. زیر یوک پیلی جعبه به عمق تعیین‌شده روی دولای پشت می‌نشیند و کنار پهلو بالا می‌آید.",
      rows: [
        { k: "ساسون کمر پشت", f: "در خط ½ Bw + ۱", v: fa(b.backDartW, 2) },
        { k: "پیلی پشت زیر یوک", f: "دولای بسته CB", v: fa(b.cbPleatHalf * 2, 1) },
        { k: "بالاآمدگی هلال پهلو", f: "تراز پایین", v: fa(E.hemCurve, 1) },
      ],
    },
    {
      id: "f1",
      piece: "frontRight",
      title: "تراز جلو، خط کارور (Cw) و اصلاح شکم‌دار",
      body: b.bellyDelta > 0
        ? "در اندام شکم‌دار، ¼ اختلاف کمر و سینه به وسط جلو (CF) و ⅛ به هر درز پهلو اضافه می‌شود تا دکمه‌ها روی شکم نکشند."
        : "روی خط سینه از CF به اندازهٔ Cw داخل بیا و خط کارور جلو را عمود کن. عمق حلقهٔ جلو برابر Ad است.",
      rows: [
        { k: "Cw تمام‌شده", f: `${fa(b.cwRaw, 2)} + ${faRaw(E.eCw)}`, v: fa(b.cw, 2) },
        { k: "عمق نهایی حلقه (Ad)", f: `${fa(b.sd, 2)} − ${faRaw(b.sd - b.ad)}`, v: fa(b.ad, 2) },
        ...(b.bellyCF > 0 ? [{ k: "افزونهٔ CF شکم‌دار", f: "¼ اختلاف کمر/سینه", v: fa(b.bellyCF, 2) }] : []),
      ],
    },
    {
      id: "f2",
      piece: "frontRight",
      title: "هلال یقهٔ جلو، جابه‌جایی شانه و حلقهٔ جلو",
      body: "سرشانهٔ جلو ۲ سانت به پایین منتقل شده و طول سرشانهٔ پشت دقیقاً به جلو منتقل می‌شود. حلقه از ¼ Sw عبور می‌کند.",
      rows: [
        { k: "گودی یقهٔ جلو", f: "تطبیق با دور گردن + آزادی", v: fa(b.fnd, 2) },
        { k: "طول هلال جلو", f: "طول منحنی پس از جابه‌جایی", v: fa(b.frontNeckLen, 2) },
        { k: "حلقهٔ جلو", f: "عبور از ¼ Sw", v: fa(b.frontArmLen, 2) },
      ],
    },
    {
      id: "f3",
      piece: "frontLeft",
      title: "سجاف چپ/راست و چیدمان دکمه‌ها",
      body: "در پیراهن مردانه، جادکمه سمت چپ پوشنده (۱٫۵ هم‌پوشانی + ۳×۳ سجاف) و دکمه سمت راست (۱٫۵ + ۲×۳) است. دکمهٔ اول ۶ سانت پایین‌تر از هلال یقه و بقیه با گام ۹٫۵ سانت می‌نشینند.",
      rows: [
        { k: "هم‌پوشانی و عرض سجاف", f: S.placketType === "topstitched" ? "رودوز" : S.placketType === "concealed" ? "مخفی" : "استاندارد", v: `${fa(b.placketOverlap, 1)} / ${fa(b.placketW, 1)}` },
        { k: "تعداد دکمه‌های جلو", f: `اول ${fa(E.buttonTop)}، گام ${fa(E.buttonStep)}`, v: `${fa(b.buttonsY.length, 0)} عدد (+۱ پایه یقه)` },
      ],
    },
    {
      id: "s1",
      piece: "sleeve",
      title: "آستین یک‌تکه و ارتفاع تاج (Ch)",
      body: "تاج آستین از فرمول Ac/3 منهای کسر انتخابی (۶ برای تاج تخت جذب؛ ۴٫۶ معمولی) ساخته می‌شود و عرض نیمهٔ پشت از جلو پهن‌تر است.",
      rows: [
        { k: "کل محیط حلقه (Ac)", f: `${fa(b.backArmLen, 2)} + ${fa(b.frontArmLen, 2)}`, v: fa(b.Ac, 2) },
        { k: "ارتفاع تاج (Ch)", f: `Ac/3 − ${faRaw(E.sleeveCapDeduct)}`, v: fa(s.Ch, 2) },
        { k: "طول کاپ پشت / جلو", f: `خورد ۶۰٪ به ۴۰٪ (${fa(E.sleeveCapEase)})`, v: `${fa(s.capLenB, 2)} / ${fa(s.capLenF, 2)}` },
      ],
    },
    {
      id: "s2",
      piece: "sleevePlacket",
      title: "چاک آستین، پیلی‌ها و پلاکت برجی",
      body: "قد آستین به اندازهٔ ⅔ پهنای مچ کوتاه می‌شود. چاک ۱۲ سانتی در وسط نیمهٔ پشت قرار می‌گیرد؛ روکش برجی با سرپیکان ۲ سانتی و زیرلایه طراحی می‌شوند.",
      rows: [
        { k: "دهانه پایین آستین", f: `مچ ${fa(s.cuffLen)} + پیلی ${fa(E.sleevePleatTotal)} + ۰٫۵`, v: fa(s.SlHw, 2) },
        { k: "روکش برجی / زیرلایه", f: "دو برابر تمام‌شده", v: "۵٫۰×۱۶ / ۳٫۰×۱۴" },
      ],
    },
    {
      id: "s3",
      piece: "cuff",
      title: "مچ یک‌دکمه‌ای",
      body: "طول مچ برابر دور مچ دست به‌اضافهٔ آزادی و ۲ سانت هم‌پوشانی (۱ راست + ۱ چپ) با گوشه‌های پخ ۱٫۵ سانت است.",
      rows: [
        { k: "طول × پهنای مچ", f: `${faRaw(M.wrg)} + ${faRaw(E.cuffEase)} + ۲`, v: `${fa(cuff.len, 1)} × ${fa(cuff.width, 1)}` },
      ],
    },
    {
      id: "c1",
      piece: "collarStand",
      title: "پایهٔ یقه و کنترل طول با هلال تنه",
      body: "روی خط مبنا نصف طول کل هلال یقه کشیده می‌شود؛ در CB خمش ۰٫۷ و در CF هم‌پوشانی ۱٫۵ و بالابردن ۱٫۴ اعمال می‌گردد. اختلاف طول در سمت CB اصلاح می‌شود.",
      rows: [
        { k: "نیمه هلال یقهٔ تنه", f: "پشت + جلو", v: fa(b.bodyHalfNeck, 2) },
        { k: "طول دوخت پایه یقه", f: "تنظیم‌شده در CB", v: fa(collar.standLowerLen, 2) },
        { k: "ارتفاع پایه یقه", f: COLLAR_SPECS[S.collarStyle].label, v: fa(collar.standH, 1) },
      ],
    },
    {
      id: "c2",
      piece: "collarLeaf",
      title: `برگردان یقه (${COLLAR_SPECS[S.collarStyle].label})`,
      body: "بالای پایه یقه به اندازهٔ رول ۱٫۲ سانت بالا رفته و برگردان یقه با زاویه و طول نوک مدل انتخابی و درز برابر با بالای پایه یقه ترسیم می‌شود.",
      rows: [
        { k: "عرض برگردان در CB", f: COLLAR_SPECS[S.collarStyle].ref, v: fa(collar.leafH, 1) },
        { k: "طول نوک یقه", f: "شکل برگردان", v: fa(collar.pointLen, 1) },
        { k: "درز اتصال برگردان", f: "هم‌طول با بالای پایه", v: fa(collar.leafLowerLen, 2) },
      ],
    },
  ];
  if (S.hasPocket) {
    st.push({
      id: "p1",
      piece: "pocket",
      title: "جیب سینه",
      body: "جیب وصله‌ای در سمت چپ پوشنده با فاصلهٔ ۶ سانت از CF و ۱ سانت بالای خط سینه نصب می‌شود.",
      rows: [{ k: "ابعاد جیب", f: "پهنا × ارتفاع کنار / نوک", v: `${fa(pocket.w)} × ${fa(pocket.hSide)} / ${fa(pocket.hTip)}` }],
    });
  }
  if (seamActive(S.seam)) {
    st.push({
      id: "x1",
      piece: "back",
      title: "لایهٔ مستقل جای دوخت",
      body: "تمام فرمول‌های بالا روی خط خالص دوخت اجرا شدند. جای دوخت در لایهٔ مستقل بیرونی افزوده شده و دولاها بدون جای دوخت می‌مانند.",
      rows: [
        { k: "درزهای اصلی", f: "سرشانه و پهلو", v: fa(S.seam.main, 1) },
        { k: "منحنی‌ها", f: "یقه و حلقه", v: fa(S.seam.curve, 1) },
        { k: "پایین لباس", f: "لبهٔ پایین", v: fa(S.seam.hem, 1) },
      ],
    });
  }
  return st;
}
