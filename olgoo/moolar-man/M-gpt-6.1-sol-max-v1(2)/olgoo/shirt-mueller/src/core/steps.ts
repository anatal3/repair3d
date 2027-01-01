export const STEPS = [
  {
    id: "measure",
    title: "اندازه‌گیری",
    description:
      "اندازه‌های بدن را بدون آزادی وارد کنید. جدول A و B مستقل‌اند؛ گردن، مچ و بازو در A فرض آغازین هستند و باید اندازه‌گیری شوند.",
    pieces: [],
    formula: "Bwl = Bh / 4 · Sd = Cg / 10 + 12",
  },
  {
    id: "foundation",
    title: "خطوط پایه",
    description:
      "خطوط سینه، کمر و باسن را از مهره گردن پایین بیاورید. آزادی عمق و قد بالاتنه جدا از اندازه بدن اضافه می‌شود.",
    pieces: ["back", "front_left"],
    formula: "Ad = Sd + depth ease − deduction",
  },
  {
    id: "back",
    title: "پشت و یوک",
    description:
      "پشت روی دولای بسته و یوک در دو لایه ترسیم می‌شود. خط یوک از حلقه بریده و بدون تغییر طول به پشت منتقل می‌شود.",
    pieces: ["back", "yoke"],
    formula: "Bw + Sw + Cw = Cg / 2 + half ease",
  },
  {
    id: "front",
    title: "جلو و سرشانه",
    description:
      "شانه ۲ سانتی‌متر به جلو منتقل می‌شود. طول شانه‌ها و پهلوها پس از انتقال از خود منحنی‌ها کنترل می‌شود. اصلاح شکم فرض مهندسی است.",
    pieces: ["front_right", "front_left", "yoke"],
    formula: "Finished girth = body girth + selected ease",
  },
  {
    id: "sleeve",
    title: "آستین و مچ",
    description:
      "محیط حلقه شامل یوک اندازه‌گیری می‌شود. دو نیمه تاج مستقل حل می‌شوند؛ جلو باریک‌تر است. پیش از دوخت مچ، دو پیلی را ببندید.",
    pieces: ["sleeve", "cuff"],
    formula: "Ch = measured Ac / 3 − k",
  },
  {
    id: "placket",
    title: "سجاف و چاک",
    description:
      "چپ و راست از دید پوشنده است: جادکمه روی چپ، دکمه روی راست. سجاف‌ها جدا دوخته می‌شوند؛ امتداد یکپارچه دوباره به جلو اضافه نکنید.",
    pieces: [
      "placket_left",
      "placket_right",
      "sleeve_placket",
      "sleeve_underlap",
    ],
    formula: "Left = 3 × Pw · Right = 2 × Pw · overlap = Pw / 2",
  },
  {
    id: "collar",
    title: "یقه و جیب",
    description:
      "پایه یقه از طول واقعی تنه ساخته می‌شود؛ طول فقط با جابه‌جایی CB اصلاح می‌شود. برگردان به لبه بالای پایه تطبیق داده می‌شود.",
    pieces: ["collar_stand", "collar", "pocket"],
    formula: "2 × stand seam = measured body neckline",
  },
  {
    id: "audit",
    title: "کنترل و چاپ",
    description:
      "خط خالص، درزها، دهانه‌ها و خط برش را ممیزی کنید. چاپ با مقیاس ۱۰۰٪، بدون Fit to Page. ابتدا مربع ۱۰ سانتی‌متری را با خط‌کش کنترل کنید.",
    pieces: [],
    formula: "1 mm = 72 / 25.4 pt",
  },
];
