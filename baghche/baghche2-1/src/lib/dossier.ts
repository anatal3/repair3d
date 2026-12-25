// Character dossier: what each face in the film is based on.
// "photo"     — modelled against authentic photographs (documented appearance)
// "age"       — the documented identity, regressed to an age for which no photograph is known
// "artistic"  — a named historical person without a known photograph: plausible artistic reconstruction
// "composite" — an unnamed character; not a portrait of any real individual
export type Basis = 'photo' | 'age' | 'artistic' | 'composite';
export interface Reference { src: string; captionFa: string; credit: string; url: string }
export interface DossierEntry {
  id: string; cast: string; group: 'jabbar' | 'named' | 'unnamed'; nameFa: string; nameEn: string; roleFa: string;
  basis: Basis; years?: number; notesFa: string; featuresFa?: string[]; refs?: Reference[];
}

export const BASIS_LABEL: Record<Basis, { fa: string; en: string; tone: string }> = {
  photo: { fa: 'بر پایه‌ی عکس مستند', en: 'Photograph-referenced', tone: 'emerald' },
  age: { fa: 'بازسازی سنی از چهره‌ی مستند', en: 'Age regression of the documented face', tone: 'sky' },
  artistic: { fa: 'بازآفرینی هنری (عکسی در دست نیست)', en: 'Artistic reconstruction — no photograph', tone: 'amber' },
  composite: { fa: 'شخصیت بی‌نام؛ چهره‌ی هیچ فرد واقعی نیست', en: 'Unnamed composite character', tone: 'stone' },
};

const PORTRAIT: Reference = {
  src: '/refs/baghcheban-portrait.jpg', captionFa: 'پرتره‌ی جبار باغچه‌بان در سال‌های پایانی عمر',
  credit: 'Wikimedia Commons — Public domain', url: 'https://commons.wikimedia.org/wiki/File:Jabbar_Baghtcheban.jpg',
};
const TABRIZ: Reference = {
  src: '/refs/baghcheh-atfal-tabriz.jpg', captionFa: 'کودکستان تبریز (باغچه‌ی اطفال)؛ باغچه‌بان در سمت راست با کت‌وشلوار تیره',
  credit: 'روزنامه‌ی اطلاعات، ۳۱ تیر ۱۳۵۵ — Wikimedia Commons, Public domain',
  url: 'https://commons.wikimedia.org/wiki/File:کودکستان_تبریز_-_روزنامه_اطلاعات،_۳۱_تیر_۱۳۵۵،_۲۸_هزار_روز_تاریخ_ایران_و_جهان،_ضمیمه_۱۱۶.jpg',
};
const TEHRAN: Reference = {
  src: '/refs/baghcheban-tehran-1319.jpg', captionFa: 'باغچه‌بان در میان شاگردان دبستان کرولال‌های تهران، ۱۳۱۹',
  credit: 'Wikimedia Commons — Public domain', url: 'https://commons.wikimedia.org/wiki/File:باغچه‌بان.jpg',
};

const ID_FEATURES = [
  'صورت کشیده و بیضی با پیشانی بلند و پهن',
  'بینی بلند با نوک گرد و پره‌های پهن',
  'گوش‌های بزرگ با نرمه‌ی بلند',
  'چشم‌های تیره و فرورفته زیر پلک‌های افتاده',
  'ابروهایی که در انتهای بیرونی رو به پایین می‌روند',
  'چانه‌ی گرد و محکم، دهان پهن',
];

export const DOSSIER: DossierEntry[] = [
  {
    id: 'jabbar-75', cast: 'jabbarElder', group: 'jabbar', years: 75, nameFa: 'جبار باغچه‌بان — سالخوردگی', nameEn: 'Jabbar Baghcheban, late life',
    roleFa: 'مرجع اصلی هویت چهره (در خط داستانی فیلم دیده نمی‌شود)', basis: 'photo',
    notesFa: 'همه‌ی نسخه‌های جبار از همین چهره ساخته شده‌اند. تناسب‌های صورت با مقایسه‌ی مستقیم با پرتره تنظیم شده است: موی سفیدِ شانه‌شده به عقب، سبیل سفید و پر، کت روشن و کراوات تیره.',
    featuresFa: ID_FEATURES, refs: [PORTRAIT, TEHRAN],
  },
  {
    id: 'jabbar-41', cast: 'jabbarMature', group: 'jabbar', years: 41, nameFa: 'جبار باغچه‌بان — سال‌های تبریز', nameEn: 'Jabbar Baghcheban, Tabriz years',
    roleFa: 'آموزگار و بنیان‌گذار باغچه‌ی اطفال (صحنه‌های ۷ تا ۱۶)', basis: 'photo',
    notesFa: 'عکس گروهی کودکستان تبریز پوشش و ظاهر این دوره را نشان می‌دهد: موی تیره‌ی کوتاه با شقیقه‌های عقب‌رفته، سبیل تیره، کت‌وشلوار تیره، پیراهن سفید و کراوات. چون آن عکس کم‌جزئیات است، ریزه‌کاری‌های چهره از پرتره‌ی سالخوردگی گرفته و جوان شده است.',
    featuresFa: ID_FEATURES, refs: [TABRIZ, PORTRAIT],
  },
  {
    id: 'jabbar-27', cast: 'jabbarAdult', group: 'jabbar', years: 27, nameFa: 'جبار — آموزگار جوان', nameEn: 'Jabbar as a young teacher',
    roleFa: 'آموزگاری در قفقاز و مرند (صحنه‌های ۶ و ۷)', basis: 'age',
    notesFa: 'عکسی از این سن پیدا نکردیم. همان هویت چهره با ماکروی سنی جوان شده است؛ پوشش، برداشت هنری از لباس آموزگاران آن دوره است.', refs: [PORTRAIT],
  },
  {
    id: 'jabbar-15', cast: 'jabbarTeen', group: 'jabbar', years: 15, nameFa: 'جبار — نوجوانی', nameEn: 'Jabbar as a teenager',
    roleFa: 'شاگردیِ پدر در بنّایی و قنّادی (صحنه‌های ۴ و ۵)', basis: 'age',
    notesFa: 'عکسی از نوجوانی او شناخته نشده است. این چهره با پس‌بردن سنِ هویتِ مستند ساخته شده و ادعای سندیت ندارد.', refs: [PORTRAIT],
  },
  {
    id: 'jabbar-9', cast: 'jabbarChild', group: 'jabbar', years: 9, nameFa: 'جبار — کودکی', nameEn: 'Jabbar as a child',
    roleFa: 'کودک کنجکاو، مکتب و شعرِ روی دیوار (صحنه‌های ۱ تا ۳)', basis: 'age',
    notesFa: 'عکسی از کودکی او شناخته نشده است. ویژگی‌های شاخص چهره با شدت کمتر روی تناسب‌های کودکانه نشسته تا همان آدم دیده شود.', refs: [PORTRAIT],
  },
  {
    id: 'father', cast: 'father', group: 'named', nameFa: 'پدر جبار (استاد عسگر)', nameEn: "Jabbar's father, Asgar",
    roleFa: 'بنّا، گچ‌بر و قنّاد (صحنه‌های ۲، ۴ و ۵)', basis: 'artistic',
    notesFa: 'عکس معتبری از او نیافتیم؛ پس چهره‌ای «مستند» برایش نساخته‌ایم. این بازآفرینی با فرض شباهت خانوادگی (حدود نیمی از ویژگی‌های چهره‌ی جبار)، ریش و سبیل و کلاه نمدیِ استادکاران آن روزگار ساخته شده است.',
  },
  {
    id: 'akhund', cast: 'akhund', group: 'unnamed', nameFa: 'آموزگار مکتب', nameEn: 'The maktab teacher',
    roleFa: 'مکتب‌دار (صحنه‌ی ۳)', basis: 'composite',
    notesFa: 'در متن درس نامی از او نیست. چهره، سن و پوشش (عمامه، قبا، ریش سفید) برداشتی از مکتب‌دارانِ آن دوره است.',
  },
  {
    id: 'mother', cast: 'mother', group: 'unnamed', nameFa: 'مادرِ کودک ناشنوا', nameEn: 'The mother',
    roleFa: 'مادری که فرزندش را به باغچه‌ی اطفال می‌آورد (صحنه‌ی ۱۰)', basis: 'composite',
    notesFa: 'شخصیتی بی‌نام در متن درس. چهره‌ی هیچ زن مشخصی نیست.',
  },
  {
    id: 'deaf-child', cast: 'deafChild', group: 'unnamed', nameFa: 'کودک ناشنوا', nameEn: 'The deaf child',
    roleFa: 'نخستین شاگرد ناشنوا در فیلم (صحنه‌های ۱۰، ۱۳ و ۱۵)', basis: 'composite',
    notesFa: 'متن درس نامی از این کودک نمی‌برد؛ بنابراین این چهره، چهره‌نگاره‌ی هیچ‌یک از شاگردان واقعی باغچه‌بان نیست. کودکی است هوشیار و آرام، مثل بقیه‌ی هم‌کلاسی‌هایش.',
  },
  {
    id: 'boy', cast: 'boy', group: 'unnamed', nameFa: 'پسر کودکستانی', nameEn: 'Kindergarten boy',
    roleFa: 'از کودکان باغچه‌ی اطفال', basis: 'composite',
    notesFa: 'هر کودک از ترکیب تصادفیِ ولی ثابتِ ده‌ها ویژگی چهره ساخته می‌شود تا چهره‌ها تکراری نباشند. موی کوتاه پسرها از عکس کودکستان تبریز الهام گرفته است.', refs: [TABRIZ],
  },
  {
    id: 'girl', cast: 'girl', group: 'unnamed', nameFa: 'دختر کودکستانی', nameEn: 'Kindergarten girl',
    roleFa: 'از کودکان باغچه‌ی اطفال', basis: 'composite', notesFa: 'شخصیت بی‌نام؛ چهره‌ی هیچ کودک مشخصی نیست.',
  },
  {
    id: 'man', cast: 'man', group: 'unnamed', nameFa: 'مرد شهری', nameEn: 'Townsman',
    roleFa: 'رهگذران، اولیا و مردم تبریز', basis: 'composite', notesFa: 'مردان و زنان پس‌زمینه در سن، شکل صورت، رنگ پوست، ریش و سبیل با هم فرق دارند.',
  },
];
