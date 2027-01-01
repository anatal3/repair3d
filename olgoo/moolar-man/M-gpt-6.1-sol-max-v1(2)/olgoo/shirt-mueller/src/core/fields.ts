export type Origin = "document" | "source" | "assumption";
export type Fit = "slim" | "regular" | "loose";
export type SizeTable = "A" | "B";
export interface Evidence {
  kind: Origin;
  note: string;
  url?: string;
}
export const ORIGIN_LABEL: Record<Origin, string> = {
  document: "سند",
  source: "منبع",
  assumption: "فرض",
};
export const SOURCES = {
  measurements:
    "https://www.muellerundsohn.com/allgemein/massnehmen-und-massberechnung-bei-herren/",
  conductor:
    "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/",
  shirt:
    "https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/",
  pocket:
    "https://www.muellerundsohn.com/allgemein/schnittkonstruktion-safari-hemd/",
  sleeve: "https://www.werdedesigner.com/basiswissen/",
  book: "https://www.muellerundsohn.com/en/shop/fundamentals-menswear/",
  transcript: "https://dokumen.pub/fundamentals-menswear.html",
};
export interface Field {
  key: string;
  label: string;
  symbol: string;
  min: number;
  max: number;
  step?: number;
  group: "body" | "balance" | "ease" | "detail" | "seam";
  evidence: Evidence;
}
const doc = (note: string): Evidence => ({ kind: "document", note });
const assumption = (note: string): Evidence => ({ kind: "assumption", note });
const source = (note: string, url: string): Evidence => ({
  kind: "source",
  note,
  url,
});
export const FIELDS: Field[] = [
  {
    key: "height",
    label: "قد کل",
    symbol: "Bh",
    min: 145,
    max: 210,
    group: "body",
    evidence: doc("قد بدن از جدول انتخاب‌شده؛ بدون کفش."),
  },
  {
    key: "chest",
    label: "دور سینه",
    symbol: "Cg",
    min: 72,
    max: 160,
    group: "body",
    evidence: doc("اندازه بدن، بدون آزادی و جای دوخت."),
  },
  {
    key: "waist",
    label: "دور کمر",
    symbol: "Wg",
    min: 58,
    max: 170,
    group: "body",
    evidence: doc("در اندام شکم‌دار از برجسته‌ترین بخش شکم اندازه بگیرید."),
  },
  {
    key: "hip",
    label: "دور باسن",
    symbol: "Hg",
    min: 76,
    max: 170,
    group: "body",
    evidence: doc("روی برجسته‌ترین قسمت باسن، افقی اندازه بگیرید."),
  },
  {
    key: "neck_girth",
    label: "دور گردن بدن",
    symbol: "Neg",
    min: 30,
    max: 56,
    group: "body",
    evidence: doc("با دور خط یقه متفاوت است. جدول A این ستون را ندارد."),
  },
  {
    key: "sleeve_length",
    label: "قد آستین با مچ",
    symbol: "Slg",
    min: 45,
    max: 85,
    group: "body",
    evidence: doc("از استخوان سرشانه تا مچ؛ پهنای مچ از این مقدار کم می‌شود."),
  },
  {
    key: "wrist",
    label: "دور مچ بدن",
    symbol: "Wrg",
    min: 13,
    max: 28,
    group: "body",
    evidence: doc("فقط در جدول B موجود است؛ مقدار آغازین A یک فرض مستقل است."),
  },
  {
    key: "upper_arm",
    label: "دور بازو",
    symbol: "Bg",
    min: 23,
    max: 58,
    group: "body",
    evidence: doc("فقط در جدول B موجود است؛ برای کنترل حداقل گشادی آستین."),
  },
  {
    key: "back_waist",
    label: "قد بالاتنه پشت بدن",
    symbol: "Bwl",
    min: 32,
    max: 58,
    group: "balance",
    evidence: doc(
      "شروع از Bh/4؛ اندازه مستقیم بدن ارجح است. آزادی جدا اضافه می‌شود.",
    ),
  },
  {
    key: "front_waist",
    label: "قد بالاتنه جلو بدن",
    symbol: "Fwl",
    min: 32,
    max: 62,
    group: "balance",
    evidence: assumption(
      "اندازه مستقیم از کنار گردن تا کمر جلو؛ مقدار شروع برابر قد پشت است. اختلاف جلو/پشت، ارتفاع شانه جلو را اصلاح می‌کند؛ اعتبار تن‌خور نیازمند متقال است.",
    ),
  },
  {
    key: "scye_depth",
    label: "عمق حلقه بدن",
    symbol: "Sd",
    min: 17,
    max: 34,
    group: "balance",
    evidence: doc(
      "شروع از Cg/10 + 12؛ با اندازه مستقیم و نوار مقوایی مقایسه شود.",
    ),
  },
  {
    key: "back_width",
    label: "نیم‌عرض پشت بدن",
    symbol: "Bw",
    min: 14,
    max: 31,
    group: "balance",
    evidence: doc(
      "نصف عرض کتف اندازه‌گیری‌شده. شروع از فرمول قطعه‌ای با مرز ۱۱۲.",
    ),
  },
  {
    key: "neckline_girth",
    label: "هدف دور خط یقه",
    symbol: "Ng",
    min: 33,
    max: 62,
    group: "balance",
    evidence: doc(
      "دور خط یقه، نه دور گردن. مقدار B از همان جدول؛ در A برابر گردن + ۳٫۵، فرض قابل ویرایش است.",
    ),
  },
  {
    key: "shirt_length",
    label: "قد پیراهن",
    symbol: "Lg",
    min: 60,
    max: 100,
    group: "balance",
    evidence: source(
      "Bh/2 - 14؛ متن قابل جست‌وجوی کتاب بازه ۱۳ تا ۱۵ را ذکر می‌کند؛ نسخه چاپی تطبیق نشده است.",
      SOURCES.transcript,
    ),
  },
  {
    key: "front_balance",
    label: "اضافه قد جلوی شکم",
    symbol: "Fb",
    min: -2,
    max: 6,
    group: "balance",
    evidence: assumption(
      "اضافه قد در وسط جلو، صفر در پهلو. بلوک مهندسی آزمایشی است، نه بازتولید بلوک رسمی شکم‌دار.",
    ),
  },
  {
    key: "shoulder_length",
    label: "طول خالص سرشانه",
    symbol: "Sh",
    min: 11,
    max: 22,
    group: "balance",
    evidence: assumption(
      "شروع از Cg/10 + 5.5 برای لباس، نه طول شانه بدن؛ با اندازه واقعی و متقال اصلاح شود.",
    ),
  },
  {
    key: "shoulder_drop",
    label: "افت سرشانه",
    symbol: "Shd",
    min: 1,
    max: 6,
    group: "balance",
    evidence: source(
      "افت ۲ سانتی‌متر در نمونه پیراهن گشاد رسمی؛ تعمیم به این بلوک قابل ویرایش است.",
      "https://www.muellerundsohn.com/allgemein/grundschnitt-weites-hemd/",
    ),
  },
  {
    key: "front_drop",
    label: "افت شانه جلو",
    symbol: "Fsh",
    min: 1,
    max: 7,
    group: "balance",
    evidence: assumption(
      "۳٫۵ سانتی‌متر برای شروع تعادل جلو؛ عدد عمومی رسمی برای این بلوک در دسترس نیست.",
    ),
  },
  {
    key: "shoulder_shift",
    label: "انتقال شانه به جلو",
    symbol: "ΔSh",
    min: 0,
    max: 3,
    group: "balance",
    evidence: doc(
      "۲ سانتی‌متر، عمود بر خط شانه؛ طول دو شانه عیناً برابر می‌ماند.",
    ),
  },
  {
    key: "back_neck_rise",
    label: "بالاآمدگی یقه پشت",
    symbol: "Bn",
    min: 1,
    max: 4,
    group: "balance",
    evidence: source(
      "۲ سانتی‌متر در ترسیم رسمی پیراهن گشاد؛ در اینجا به‌عنوان مقدار آغازین استفاده شده است.",
      "https://www.muellerundsohn.com/allgemein/grundschnitt-weites-hemd/",
    ),
  },
  {
    key: "back_neck_extra",
    label: "افزونه عرض یقه پشت",
    symbol: "Bnx",
    min: 0,
    max: 1.5,
    group: "balance",
    evidence: assumption(
      "یک سانتی‌متر، اقتباس از نمونه شکم‌دار؛ برای این بلوک با تنظیم طول یقه همراه است.",
    ),
  },
  {
    key: "hip_depth",
    label: "فاصله کمر تا باسن",
    symbol: "Hd",
    min: 16,
    max: 24,
    group: "balance",
    evidence: assumption(
      "۲۰ سانتی‌متر؛ با فاصله اندازه‌گیری‌شده روی بدن جایگزین شود.",
    ),
  },
  {
    key: "hem_rise",
    label: "بالاآمدگی پایین پهلو",
    symbol: "Hr",
    min: 0,
    max: 5,
    group: "balance",
    evidence: assumption(
      "۳ سانتی‌متر برای هلال پایین پیراهن؛ پهلوهای جلو و پشت هم‌طول‌اند.",
    ),
  },
  {
    key: "neck_shape",
    label: "ضریب قوس یقه جلو",
    symbol: "Nc",
    min: 0.35,
    max: 0.75,
    step: 0.01,
    group: "balance",
    evidence: assumption(
      "ضریب کنترل بزیه ۰٫۵۵۲۳؛ گودی جلو عددی حل می‌شود تا هدف دور خط یقه حفظ شود.",
    ),
  },
  {
    key: "armhole_shape",
    label: "ضریب قوس حلقه",
    symbol: "Acv",
    min: 0.75,
    max: 1.2,
    step: 0.01,
    group: "balance",
    evidence: assumption(
      "کنترل انحنای بزیه؛ مختصات کامل بلوک رسمی چاپی تطبیق نشده است.",
    ),
  },
  {
    key: "half_chest_ease",
    label: "آزادی نصف سینه",
    symbol: "Ec/2",
    min: 4,
    max: 9,
    group: "ease",
    evidence: doc("جذب: ۴ تا ۶؛ معمولی: ۶٫۵ تا ۸٫۵؛ آزاد: حدود ۹ سانتی‌متر."),
  },
  {
    key: "waist_ease",
    label: "آزادی کل کمر",
    symbol: "Ew",
    min: 6,
    max: 26,
    group: "ease",
    evidence: assumption(
      "به‌ترتیب ۱۰، ۱۴ و ۱۸ برای سه فرم؛ هدف صریح دور تمام‌شده و قابل ویرایش است.",
    ),
  },
  {
    key: "half_hip_ease",
    label: "آزادی نصف باسن",
    symbol: "Eh/2",
    min: 0,
    max: 14,
    group: "ease",
    evidence: doc(
      "حد محافظه‌کارانه سند: حداقل ۸ روی نصف دور، معادل ۱۶ روی کل. عمومی بودن این حد از منبع اولیه تأیید نشده است.",
    ),
  },
  {
    key: "back_ease_share",
    label: "سهم آزادی پشت",
    symbol: "rBw",
    min: 0.15,
    max: 0.4,
    step: 0.01,
    group: "ease",
    evidence: assumption(
      "توزیع مهندسی آزادی: ۲۷٪ پشت، ۶۰٪ حلقه، باقی سینه. جمع همیشه کنترل می‌شود.",
    ),
  },
  {
    key: "scye_ease_share",
    label: "سهم آزادی حلقه",
    symbol: "rSw",
    min: 0.4,
    max: 0.7,
    step: 0.01,
    group: "ease",
    evidence: assumption(
      "با سهم پشت باید کمتر از ۱ باشد؛ باقیمانده سهم سینه است.",
    ),
  },
  {
    key: "depth_ease",
    label: "آزادی عمق حلقه",
    symbol: "Ed",
    min: 1,
    max: 5,
    group: "ease",
    evidence: source(
      "۲ برای جذب و ۳ برای معمولی/آزاد، از جدول متن عمومی کتاب؛ تطبیق نسخه چاپی نشده است.",
      SOURCES.transcript,
    ),
  },
  {
    key: "arm_depth_deduction",
    label: "کسر عمق نهایی حلقه",
    symbol: "Ad−",
    min: 0,
    max: 1,
    group: "ease",
    evidence: doc("از عمق نهایی همراه آزادی، صفر تا یک سانتی‌متر کم می‌شود."),
  },
  {
    key: "back_length_ease",
    label: "آزادی قد بالاتنه",
    symbol: "Eb",
    min: 0,
    max: 3,
    group: "ease",
    evidence: source(
      "۱ برای جذب و ۲ برای معمولی/آزاد در جدول پیراهن کتاب؛ با اندازه بدن مخلوط نمی‌شود.",
      SOURCES.transcript,
    ),
  },
  {
    key: "cap_deduction",
    label: "کسر ارتفاع تاج",
    symbol: "Ch−",
    min: 3,
    max: 8,
    group: "ease",
    evidence: assumption(
      "Ch = Ac/3 - k. فقط k=6 برای جذب تخت در سند است؛ معمولی k=5 و آزاد k=6 انتخاب مهندسی در بازه ۴ تا ۶ متن عمومی کتاب‌اند.",
    ),
  },
  {
    key: "cap_ease",
    label: "خورد کل تاج آستین",
    symbol: "Ecap",
    min: 0,
    max: 1.5,
    group: "ease",
    evidence: assumption(
      "پیش‌فرض صفر برای دوخت تخت پیراهن؛ هر نیمه جداگانه به حلقه خودش تطبیق داده می‌شود.",
    ),
  },
  {
    key: "upper_arm_ease",
    label: "حداقل آزادی بازو",
    symbol: "Ebic",
    min: 3,
    max: 10,
    group: "ease",
    evidence: assumption(
      "حداقل ۵ سانتی‌متر روی کل بازو برای پارچه بدون کش؛ کنترل هندسی، نه تضمین حرکت.",
    ),
  },
  {
    key: "yoke_depth",
    label: "عمق یوک",
    symbol: "Yk",
    min: 7,
    max: 14,
    group: "detail",
    evidence: doc(
      "نمونه ۱۰ سانتی‌متری سند؛ با بلوک ۷ سانتی‌متری کتاب یکی نیست.",
    ),
  },
  {
    key: "yoke_grain_angle",
    label: "زاویه راه‌پارچه یوک",
    symbol: "Yk°",
    min: 0,
    max: 90,
    step: 90,
    group: "detail",
    evidence: assumption(
      "۹۰ درجه نسبت به CB؛ یوک عرضی. صفر یعنی موازی CB. طرح پارچه و جهت مقاومت با نمونه کنترل شود.",
    ),
  },
  {
    key: "cuff_grain_angle",
    label: "زاویه راه‌پارچه مچ",
    symbol: "Cf°",
    min: 0,
    max: 90,
    step: 90,
    group: "detail",
    evidence: assumption(
      "۹۰ درجه نسبت به ارتفاع مچ، یعنی موازی ضلع بلند. برای هماهنگی راه و طرح قابل ویرایش است.",
    ),
  },
  {
    key: "collar_grain_angle",
    label: "زاویه راه‌پارچه یقه",
    symbol: "Cl°",
    min: 0,
    max: 90,
    step: 90,
    group: "detail",
    evidence: assumption(
      "۹۰ درجه نسبت به CB برای پایه و برگردان؛ انتخاب برش عرضی، نه ادعای قاعده قطعی مولر.",
    ),
  },
  {
    key: "placket_width",
    label: "عرض نهایی سجاف",
    symbol: "Pw",
    min: 2.4,
    max: 4,
    group: "detail",
    evidence: doc(
      "۳ سانتی‌متر؛ هم‌پوشانی نصف این عرض است. روش دوختنی جدا در این برنامه فرض مهندسی است.",
    ),
  },
  {
    key: "first_button",
    label: "فاصله اولین دکمه",
    symbol: "B1",
    min: 4,
    max: 9,
    group: "detail",
    evidence: doc(
      "۶ سانتی‌متر پایین‌تر از یقه روی CF؛ نمونه رسمی ۱۰ ژوئیه ۲۰۲۳.",
    ),
  },
  {
    key: "button_spacing",
    label: "فاصله دکمه‌ها",
    symbol: "Bp",
    min: 7,
    max: 11,
    group: "detail",
    evidence: doc(
      "۹٫۵ سانتی‌متر؛ صفحه رسمی دیگری ۹٫۲ دارد، عدد ۹٫۵ مطابق مرجع مشخص انتخاب شد.",
    ),
  },
  {
    key: "cuff_height",
    label: "پهنای تمام‌شده مچ",
    symbol: "Chf",
    min: 4,
    max: 9,
    group: "detail",
    evidence: source(
      "۶ سانتی‌متر در مدل رسمی ۶۰۳۷؛ یک انتخاب مدل، نه قاعده همه پیراهن‌ها.",
      SOURCES.shirt,
    ),
  },
  {
    key: "button_diameter",
    label: "قطر دکمه",
    symbol: "Bd",
    min: 0.7,
    max: 1.4,
    group: "detail",
    evidence: assumption(
      "۱ سانتی‌متر برای شروع؛ دایره چاپ‌شده قطر واقعی انتخابی است، نه فقط نماد مرکز.",
    ),
  },
  {
    key: "buttonhole_length",
    label: "طول جادکمه",
    symbol: "Bl",
    min: 0.8,
    max: 1.8,
    group: "detail",
    evidence: assumption(
      "۱٫۲ سانتی‌متر؛ حداقل ۱ میلی‌متر بیشتر از قطر دکمه. ضخامت دکمه و پارچه با نمونه کنترل شود.",
    ),
  },
  {
    key: "last_button_margin",
    label: "فاصله آخرین دکمه از پایین",
    symbol: "Bend",
    min: 3,
    max: 10,
    group: "detail",
    evidence: assumption(
      "حداقل ۵ سانتی‌متر از پایین CF؛ همان حد برای بدنه و سجاف جدا استفاده می‌شود.",
    ),
  },
  {
    key: "wrist_ease",
    label: "آزادی دور مچ",
    symbol: "Ewr",
    min: 3,
    max: 7,
    group: "detail",
    evidence: assumption(
      "۴ سانتی‌متر روی دور بسته مچ؛ روی هم‌گرد جدا از طول اتصال است.",
    ),
  },
  {
    key: "cuff_overlap",
    label: "روی‌هم‌گرد مچ",
    symbol: "Co",
    min: 1.5,
    max: 3,
    group: "detail",
    evidence: assumption(
      "۲٫۵ سانتی‌متر امتداد آزاد؛ جزو طول دوخت دهانه آستین نیست.",
    ),
  },
  {
    key: "pleat_intake",
    label: "گودی هر پیلی آستین",
    symbol: "Pi",
    min: 1,
    max: 3.5,
    group: "detail",
    evidence: doc(
      "دو پیلی، هرکدام ۲٫۵ سانتی‌متر؛ روی هندسه دهانه رسم می‌شوند.",
    ),
  },
  {
    key: "slit_length",
    label: "طول چاک آستین",
    symbol: "Vs",
    min: 9,
    max: 17,
    group: "detail",
    evidence: source(
      "۱۲ سانتی‌متر در مدل رسمی ۶۰۳۷؛ برج و زیرپلاکت، بازسازی مهندسی‌اند.",
      SOURCES.shirt,
    ),
  },
  {
    key: "tower_width",
    label: "عرض تمام‌شده برج",
    symbol: "Tw",
    min: 1.8,
    max: 3.5,
    group: "detail",
    evidence: assumption("۲٫۵ سانتی‌متر؛ الگوی باز با خط تا، چاک و سقف مثلثی."),
  },
  {
    key: "slit_offset",
    label: "فاصله چاک از لبه پشت آستین",
    symbol: "Vx",
    min: 2,
    max: 6,
    group: "detail",
    evidence: assumption(
      "۳٫۵ سانتی‌متر از انتهای پشت دهانه؛ مستقل از عبارت ناقص ۲٫۵ سانتی‌متری سند است.",
    ),
  },
  {
    key: "tower_extension",
    label: "امتداد بالای برج",
    symbol: "Te",
    min: 2,
    max: 4,
    group: "detail",
    evidence: assumption(
      "۳ سانتی‌متر بالاتر از چاک؛ شکل سقف مهندسی و قابل تغییر است.",
    ),
  },
  {
    key: "underlap_width",
    label: "عرض تمام‌شده زیرپلاکت",
    symbol: "Uw",
    min: 1,
    max: 2,
    group: "detail",
    evidence: assumption("۱٫۵ سانتی‌متر، عرض باز دو برابر با خط تای میانی."),
  },
  {
    key: "stand_height",
    label: "ارتفاع پایه یقه پشت",
    symbol: "Cs",
    min: 2.5,
    max: 4.5,
    group: "detail",
    evidence: source(
      "۳٫۲ سانتی‌متر در مدل رسمی ۶۰۳۷؛ پایه جدا و برگردان جدا.",
      SOURCES.shirt,
    ),
  },
  {
    key: "stand_front_height",
    label: "ارتفاع پایه یقه جلو",
    symbol: "Csf",
    min: 2,
    max: 3.5,
    group: "detail",
    evidence: source(
      "۲٫۷ سانتی‌متر در مدل ۶۰۳۷؛ برش عرضی جلو ساده‌سازی مهندسی دارد.",
      SOURCES.shirt,
    ),
  },
  {
    key: "collar_roll",
    label: "بالاآمدگی پایه یقه",
    symbol: "Cr",
    min: 0.3,
    max: 1.2,
    group: "detail",
    evidence: doc(
      "۰٫۷ سانتی‌متر در CB؛ منحنی از نقطه یک‌چهارم خط مبنا می‌گذرد.",
    ),
  },
  {
    key: "collar_front_raise",
    label: "بالاآمدگی یقه جلو",
    symbol: "Cfr",
    min: 0.7,
    max: 2,
    group: "detail",
    evidence: doc(
      "۱٫۴ سانتی‌متر از نمونه یقه تاکسیدو؛ در پایه جدا قابل ویرایش است.",
    ),
  },
  {
    key: "collar_width",
    label: "پهنای برگردان یقه",
    symbol: "CwL",
    min: 3.5,
    max: 6,
    group: "detail",
    evidence: source(
      "۴٫۲ سانتی‌متر در مدل ۶۰۳۷؛ فرم نوک و اتصال این برنامه مهندسی و نیازمند متقال است.",
      SOURCES.shirt,
    ),
  },
  {
    key: "collar_tip",
    label: "بیرون‌رفت نوک یقه",
    symbol: "Ct",
    min: 0.5,
    max: 3.5,
    group: "detail",
    evidence: assumption("۱٫۵ سانتی‌متر؛ فرم یقه باز با امکان تغییر مستقیم."),
  },
  {
    key: "stand_overlap",
    label: "روی‌هم‌گرد پایه یقه",
    symbol: "Cso",
    min: 1,
    max: 2,
    group: "detail",
    evidence: doc("۱٫۵ سانتی‌متر؛ از طول دوخت اصلی یقه جداست."),
  },
  {
    key: "pocket_width",
    label: "عرض جیب",
    symbol: "PkW",
    min: 10,
    max: 16,
    group: "detail",
    evidence: source(
      "۱۱٫۵ سانتی‌متر از نمونه سافاری رسمی؛ به‌عنوان اندازه مدل در این پیراهن انتخاب شده است.",
      SOURCES.pocket,
    ),
  },
  {
    key: "pocket_height",
    label: "قد جیب",
    symbol: "PkH",
    min: 10,
    max: 17,
    group: "detail",
    evidence: source(
      "قد جانبی ۱۱ سانتی‌متر در نمونه سافاری؛ نوک ۲ سانتی‌متری اینجا فرض است.",
      SOURCES.pocket,
    ),
  },
  {
    key: "pocket_offset",
    label: "فاصله جیب از وسط جلو",
    symbol: "PkX",
    min: 5,
    max: 9,
    group: "detail",
    evidence: source(
      "۶ سانتی‌متر از CF؛ دهانه ۱ سانتی‌متر بالای خط سینه. روی جلوی چپ پوشنده.",
      SOURCES.pocket,
    ),
  },
  {
    key: "pocket_point",
    label: "ارتفاع نوک پایین جیب",
    symbol: "PkP",
    min: 0,
    max: 3,
    group: "detail",
    evidence: assumption("۲ سانتی‌متر برای نوک پنج‌ضلعی؛ صفر برای جیب تخت."),
  },
  {
    key: "abdomen_deduction",
    label: "کسر عرض شکم",
    symbol: "Ab−",
    min: 0.5,
    max: 1,
    group: "balance",
    evidence: doc(
      "از Wg/4 مقدار ۰٫۵ تا ۱ کم می‌شود؛ مقدار مؤثر از Cw کمتر نمی‌شود.",
    ),
  },
  {
    key: "seam_main",
    label: "جای دوخت عمومی",
    symbol: "SA",
    min: 0.5,
    max: 2,
    group: "seam",
    evidence: assumption(
      "۱ سانتی‌متر؛ فقط در لایه مستقل پس از اتمام تمام محاسبات خالص.",
    ),
  },
  {
    key: "seam_curve",
    label: "جای دوخت منحنی‌ها",
    symbol: "SAc",
    min: 0.5,
    max: 1.5,
    group: "seam",
    evidence: assumption("۰٫۷ سانتی‌متر برای یقه و حلقه؛ قابل ویرایش مستقل."),
  },
  {
    key: "seam_hem",
    label: "جای تو پایین لباس",
    symbol: "SAh",
    min: 1,
    max: 3.5,
    group: "seam",
    evidence: assumption(
      "۲ سانتی‌متر افست هندسی؛ روش تا زدن و جمع‌شدگی پارچه با متقال کنترل شود.",
    ),
  },
];
export const FIELD_MAP = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
export const BODY_KEYS = FIELDS.filter((f) => f.group === "body").map(
  (f) => f.key,
);
export const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64];
const TABLE_A = {
  height: [168, 171, 174, 177, 180, 182, 184, 186, 188, 190, 192],
  waist: [78, 82, 86, 90, 94, 98, 104, 110, 116, 122, 126],
  hip: [90, 94, 98, 102, 106, 110, 116, 120, 124, 128, 132],
  sleeve_length: [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71],
};
const TABLE_B = {
  height: [176, 177, 178, 179, 180, 181, 182, 183, 184, 184, 184],
  waist: [78, 82, 86, 90, 95, 100, 105, 110, 115, 120, 125],
  hip: [90, 94, 98, 102, 105, 108, 111, 114, 117, 120, 123],
  sleeve_length: [62.5, 63, 63.5, 64, 64.5, 65, 65.5, 66, 66.5, 66.5, 66.5],
  neck_girth: [37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47],
  neckline_girth: [
    40.5, 41.5, 42.5, 43.5, 44.5, 45.5, 46.5, 47.5, 48.5, 49.5, 50.5,
  ],
  upper_arm: [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
  wrist: [16.5, 16.8, 17.1, 17.4, 17.7, 18, 18.3, 18.6, 18.9, 19.2, 19.5],
};
export interface Inputs {
  version: 1;
  table: SizeTable;
  size: number;
  fit: Fit;
  values: Record<string, number>;
  edited: string[];
  seamOn: boolean;
  pocketOn: boolean;
}
export interface Seam {
  on: boolean;
  main: number;
  curve: number;
  hem: number;
}
export const FIT_LABEL: Record<Fit, string> = {
  slim: "جذب",
  regular: "معمولی",
  loose: "آزاد",
};
export const FIT_DEFAULTS: Record<Fit, Record<string, number>> = {
  slim: {
    half_chest_ease: 5.5,
    waist_ease: 10,
    depth_ease: 2,
    back_length_ease: 1,
    cap_deduction: 6,
  },
  regular: {
    half_chest_ease: 7.5,
    waist_ease: 14,
    depth_ease: 3,
    back_length_ease: 2,
    cap_deduction: 5,
  },
  loose: {
    half_chest_ease: 9,
    waist_ease: 18,
    depth_ease: 3,
    back_length_ease: 2,
    cap_deduction: 6,
  },
};
export const rawWidths = (cg: number) => {
  const bw = cg <= 112 ? cg * 0.2 - 1 : cg * 0.1 + 10.5;
  const sw = cg * 0.1 + 2;
  return { bw, sw, cw: cg <= 112 ? cg * 0.2 - 1 : cg / 2 - bw - sw };
};
export function defaultInputs(
  table: SizeTable = "A",
  size = 50,
  fit: Fit = "regular",
): Inputs {
  const i = SIZES.indexOf(size);
  if (i < 0) throw new Error("سایز استاندارد نامعتبر است.");
  const t = table === "A" ? TABLE_A : TABLE_B;
  const chest = size * 2;
  const v: Record<string, number> = { chest };
  Object.entries(t).forEach(([key, values]) => {
    v[key] = values[i];
  });
  if (table === "A") {
    v.neck_girth = chest * 0.25 + 15;
    v.neckline_girth = v.neck_girth + 3.5;
    v.wrist = 10 + chest * 0.075;
    v.upper_arm = chest * 0.3 + 3;
  }
  Object.assign(v, {
    back_waist: v.height / 4,
    front_waist: v.height / 4,
    scye_depth: chest / 10 + 12,
    back_width: rawWidths(chest).bw,
    shirt_length: Math.round((v.height / 2 - 14) * 10) / 10,
    front_balance: 0,
    shoulder_length: chest / 10 + 5.5,
    shoulder_drop: 2,
    front_drop: 3.5,
    shoulder_shift: 2,
    back_neck_rise: 2,
    back_neck_extra: 1,
    hip_depth: 20,
    hem_rise: 3,
    neck_shape: 0.5523,
    armhole_shape: 1,
    half_hip_ease: 8,
    back_ease_share: 0.27,
    scye_ease_share: 0.6,
    arm_depth_deduction: 0.5,
    cap_ease: 0,
    upper_arm_ease: 5,
    yoke_depth: 10,
    yoke_grain_angle: 90,
    cuff_grain_angle: 90,
    collar_grain_angle: 90,
    placket_width: 3,
    first_button: 6,
    button_spacing: 9.5,
    button_diameter: 1,
    buttonhole_length: 1.2,
    last_button_margin: 5,
    cuff_height: 6,
    wrist_ease: 4,
    cuff_overlap: 2.5,
    pleat_intake: 2.5,
    slit_length: 12,
    tower_width: 2.5,
    slit_offset: 3.5,
    tower_extension: 3,
    underlap_width: 1.5,
    stand_height: 3.2,
    stand_front_height: 2.7,
    collar_roll: 0.7,
    collar_front_raise: 1.4,
    collar_width: 4.2,
    collar_tip: 1.5,
    stand_overlap: 1.5,
    pocket_width: 11.5,
    pocket_height: 11,
    pocket_offset: 6,
    pocket_point: 2,
    abdomen_deduction: 0.75,
    seam_main: 1,
    seam_curve: 0.7,
    seam_hem: 2,
    ...FIT_DEFAULTS[fit],
  });
  return {
    version: 1,
    table,
    size,
    fit,
    values: v,
    edited: [],
    seamOn: true,
    pocketOn: true,
  };
}
export function evidenceFor(input: Inputs, key: string): Evidence {
  if (input.edited.includes(key))
    return assumption(
      "اندازه یا انتخاب شخصی کاربر؛ قابل بازگشت به مقدار آغازین.",
    );
  if (
    input.table === "A" &&
    ["neck_girth", "neckline_girth", "upper_arm", "wrist"].includes(key)
  )
    return assumption(
      (
        {
          neck_girth:
            "شروع از Cg/4 + 15، یک برآورد خطی حول نمونه سینه ۱۰۰ و گردن ۴۰؛ داده جدول A یا قاعده مولر نیست. پیش از برش، گردن را اندازه بگیرید.",
          neckline_girth:
            "هدف آغازین برابر گردن + ۳٫۵ است؛ انتخابی برای شروع حل هندسی، نه سایز تجاری یقه یا ستون جدول A. با هدف دور یقه بسته و متقال تنظیم شود.",
          upper_arm:
            "شروع از 0.3 Cg + 3 برای پر کردن فیلد بازوی ناموجود در A؛ برآورد مهندسی و قابل جایگزینی با اندازه واقعی، نه داده جدول B.",
          wrist:
            "شروع از 10 + 0.075 Cg برای فیلد مچ ناموجود در A؛ برآورد مهندسی برای شروع و کنترل دهانه، نه عدد جدول B. اندازه واقعی ارجح است.",
        } as Record<string, string>
      )[key],
    );
  if (key === "cap_deduction" && input.fit === "slim")
    return doc("کسر ۶ سانتی‌متری فقط برای تاج تخت جذب، طبق سند پیوست.");
  return FIELD_MAP[key]?.evidence ?? assumption("پارامتر مهندسی.");
}
export function setValue(input: Inputs, key: string, value: number): Inputs {
  const values = { ...input.values, [key]: value };
  const edited = [...new Set([...input.edited, key])];
  if (key === "chest") {
    if (!edited.includes("back_width")) values.back_width = rawWidths(value).bw;
    if (!edited.includes("scye_depth")) values.scye_depth = value / 10 + 12;
  }
  if (key === "height" && !edited.includes("back_waist"))
    values.back_waist = value / 4;
  if (key === "height" && !edited.includes("front_waist"))
    values.front_waist = value / 4;
  return { ...input, values, edited };
}
export function setFit(input: Inputs, fit: Fit): Inputs {
  return {
    ...input,
    fit,
    values: { ...input.values, ...FIT_DEFAULTS[fit] },
    edited: input.edited.filter((k) => !(k in FIT_DEFAULTS[fit])),
  };
}
export function classify(chest: number, waist: number) {
  const delta = chest - waist;
  return delta < 0
    ? { id: "belly", label: "شکم‌دار" }
    : delta <= 6
      ? { id: "stocky", label: "توپر" }
      : delta < 8
        ? { id: "transition", label: "میانی" }
        : delta <= 10
          ? { id: "normal", label: "نرمال" }
          : { id: "athletic", label: "ورزشی" };
}
export function inputErrors(input: Inputs): string[] {
  const errors: string[] = [];
  FIELDS.forEach((f) => {
    const n = input.values[f.key];
    if (!Number.isFinite(n) || n < f.min || n > f.max)
      errors.push(`${f.label}: خارج از بازه ${f.min} تا ${f.max}`);
  });
  const v = input.values;
  if (v.back_ease_share + v.scye_ease_share >= 0.99)
    errors.push("جمع سهم آزادی پشت و حلقه باید کمتر از ۱ باشد.");
  if (
    v.back_waist + v.back_length_ease + v.hip_depth + 1 >=
    v.shirt_length - v.hem_rise
  )
    errors.push("قد پیراهن در پهلو باید از خط باسن پایین‌تر باشد.");
  if (v.yoke_depth >= v.scye_depth - 3)
    errors.push("یوک باید بالاتر از خط سینه باشد.");
  if (v.tower_extension < v.tower_width)
    errors.push("امتداد بالای برج نباید از عرض تمام‌شده برج کمتر باشد.");
  if (v.buttonhole_length < v.button_diameter + 0.1 - 1e-8)
    errors.push("طول جادکمه باید حداقل ۱ میلی‌متر از قطر دکمه بیشتر باشد.");
  if (v.neckline_girth <= v.neck_girth)
    errors.push("دور هدف خط یقه باید از دور گردن بدن بیشتر باشد.");
  return errors;
}
