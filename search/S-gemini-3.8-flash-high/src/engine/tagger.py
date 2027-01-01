"""
Keyword tagging engine using pyahocorasick.
Builds an Aho-Corasick automaton over normalized Persian and English dictionaries,
persists it to disk for sub-millisecond loading, and tags crawled pages.
"""

import os
import pickle
import ahocorasick
from normalizer import normalize_persian_text

AUTOMATON_FILE = os.path.join(os.path.dirname(__file__), '../../data/tagger_automaton.pickle')

# Built-in Persian and English keywords (Software, mirrors, education, infra, medicine, news, science)
SEED_DICTIONARY = {
    # Tech & AI
    "pytorch": "پایتورچ",
    "torch": "تورچ",
    "tensorflow": "تنسورفلو",
    "python": "پایتون",
    "deep learning": "یادگیری عمیق",
    "machine learning": "یادگیری ماشین",
    "artificial intelligence": "هوش مصنوعی",
    "هوش مصنوعی": "هوش مصنوعی",
    "یادگیری ماشین": "یادگیری ماشین",
    "یادگیری عمیق": "یادگیری عمیق",
    "پایتون": "پایتون",
    "پایتورچ": "پایتورچ",
    "cuda": "کودا",
    "gpu": "پردازش گرافیکی",
    "numpy": "نام‌پای",
    "pandas": "پانداس",
    "scikit-learn": "سایکیت لرن",
    "opencv": "بینایی ماشین",
    " بینایی ماشین": "بینایی ماشین",
    "پردازش تصویر": "پردازش تصویر",
    "پردازش متن": "پردازش زبان طبیعی",
    "nlp": "پردازش زبان طبیعی",
    "keras": "کراس",
    "huggingface": "هاگینگ فیس",
    "fastapi": "فست ای پی آی",
    "django": "جنگو",
    "react": "ری‌اکت",
    "next.js": "نکست جی اس",
    "node.js": "نود جی اس",
    "docker": "داکر",
    "kubernetes": "کوبرنتیس",
    "linux": "لینوکس",
    "ubuntu": "اوبونتو",
    "debian": "دبیان",
    "arch linux": "آرچ لینوکس",
    "لینوکس": "لینوکس",
    "اوبونتو": "اوبونتو",
    "دبیان": "دبیان",
    "git": "گیت",
    "gitlab": "گیت‌لب",
    "github": "گیت‌هاب",
    "postgresql": "پستگرس",
    "sqlite": "اس‌کیولایت",
    "nginx": "ان‌جین‌ایکس",
    "c++": "سی پلاس پلاس",
    "golang": "گو لنگ",
    "rust": "راست",
    "برنامه‌نویسی": "برنامه‌نویسی",
    "توسعه وب": "توسعه وب",
    "الگوریتم": "الگوریتم",
    "داده ساختار": "ساختمان داده",
    "پایگاه داده": "پایگاه داده",
    
    # Mirrors & Package Managers
    "pypi": "مخزن پایتون",
    "pip": "مدیر بسته پیپ",
    "npm": "مخزن ان‌پی‌ام",
    "apt": "مخزن اوبونتو",
    "conda": "آناکوندا",
    "docker hub": "مخزن داکر",
    "mirror": "میرور و مخزن",
    "آینه نرم‌افزار": "میرور و مخزن",
    "مخزن بسته": "میرور و مخزن",
    "دانلود نرم‌افزار": "دانلود نرم‌افزار",
    
    # Universities & Education
    "دانشگاه تهران": "دانشگاه تهران",
    "دانشگاه صنعتی شریف": "دانشگاه شریف",
    "دانشگاه شریف": "دانشگاه شریف",
    "دانشگاه امیرکبیر": "دانشگاه امیرکبیر",
    "دانشگاه علم و صنعت": "دانشگاه علم و صنعت",
    "دانشگاه شهید بهشتی": "دانشگاه شهید بهشتی",
    "دانشگاه شیراز": "دانشگاه شیراز",
    "دانشگاه اصفهان": "دانشگاه اصفهان",
    "دانشگاه تبریز": "دانشگاه تبریز",
    "دانشگاه فردوسی مشهد": "دانشگاه فردوسی",
    "آموزش عالی": "آموزش عالی",
    "کتابخانه ملی": "کتابخانه ملی",
    "مقاله علمی": "مقالات علمی",
    "پایان‌نامه": "پایان‌نامه",
    "سازمان سنجش": "کنکور و سنجش",
    "فرادرس": "آموزش آنلاین",
    "مکتب‌خونه": "آموزش آنلاین",
    
    # Iranian Infrastructure & Tech Services
    "ابر آروان": "زیرساخت ابری",
    "آسیاتک": "ارائه‌دهنده اینترنت",
    "شاتل": "ارائه‌دهنده اینترنت",
    "همراه اول": "اپراتور موبایل",
    "ایرانسل": "اپراتور موبایل",
    "رایتل": "اپراتور موبایل",
    "مخابرات ایران": "مخابرات",
    "شکن": "سامانه تحریم‌شکن داخلی",
    "الکترو": "سامانه تحریم‌شکن داخلی",
    "نشان": "مسیریاب و نقشه",
    "بلد": "مسیریاب و نقشه",
    "اسنپ": "خدمات آنلاین",
    "تپسی": "خدمات آنلاین",
    "آپارات": "ویدیو و رسانه",
    "روبیکا": "پیام‌رسان و رسانه",
    "ایتا": "پیام‌رسان داخلی",
    "بله": "پیام‌رسان بانکی",
    "سروش": "پیام‌رسان داخلی",
    "دیجیکالا": "فروشگاه آنلاین",
    "کافه بازار": "فروشگاه نرم‌افزار اندروید",
    "مایکت": "فروشگاه نرم‌افزار اندروید",
    
    # Banking & Public Services
    "بانک ملی": "خدمات بانکی",
    "بانک ملت": "خدمات بانکی",
    "بانک صادرات": "خدمات بانکی",
    "بانک تجارت": "خدمات بانکی",
    "بانک سامان": "خدمات بانکی",
    "شاپرک": "پرداخت الکترونیک",
    "درگاه ملی خدمات دولت": "دولت هوشمند",
    "دولت همراه": "دولت هوشمند",
    "سامانه ثنا": "قوه قضائیه",
    "سجام": "بورس و سهام",
    "بیمه سلامت": "بیمه و درمان",
    "تأمین اجتماعی": "تأمین اجتماعی",
    "امور مالیاتی": "مالیات",
    "سازمان ثبت احوال": "خدمات هویتی",
    "شهرداری": "خدمات شهری",
    
    # News & Culture
    "خبرگزاری": "اخبار",
    "ایرنا": "اخبار رسمی",
    "ایسنا": "اخبار دانشجویی",
    "مهر": "اخبار",
    "تسنیم": "اخبار",
    "فارس": "اخبار",
    "دیجیاتو": "اخبار فناوری",
    "زومیت": "اخبار فناوری",
    "ویکی‌پدیا": "دانشنامه",
    "لغت‌نامه دهخدا": "فرهنگ لغت",
    "واژه‌یاب": "فرهنگ لغت",
    
    # Medical & Science
    "وزارت بهداشت": "سلامت و درمان",
    "دانشگاه علوم پزشکی": "پزشکی و درمان",
    "بیمارستان": "درمان و سلامت",
    "داروخانه": "دارو و درمان",
    "نظام پزشکی": "پزشکی",
    "فیزیک": "علوم پایه",
    "شیمی": "علوم پایه",
    "ریاضیات": "علوم پایه",
    "زیست‌شناسی": "علوم پایه",
    "هوافضا": "هوا و فضا",
    "انرژی اتمی": "فناوری هسته‌ای",
}


class PersianAhoCorasickTagger:
    """Aho-Corasick tagger with persistent automaton storage."""
    
    def __init__(self, automaton_path: str = AUTOMATON_FILE):
        self.automaton_path = automaton_path
        self.automaton = None
        self.load_or_build()

    def build_automaton(self):
        """Constructs and builds automaton from normalized dictionary."""
        A = ahocorasick.Automaton()
        for phrase, tag in SEED_DICTIONARY.items():
            norm_phrase = normalize_persian_text(phrase)
            if norm_phrase:
                # Store tuple of (standardized tag, original matched keyword)
                A.add_word(norm_phrase, (tag, norm_phrase))
        A.make_automaton()
        self.automaton = A

        # Persist to disk
        os.makedirs(os.path.dirname(self.automaton_path), exist_ok=True)
        with open(self.automaton_path, 'wb') as f:
            pickle.dump(self.automaton, f)

    def load_or_build(self):
        """Loads automaton from disk or builds if missing."""
        if os.path.exists(self.automaton_path):
            try:
                with open(self.automaton_path, 'rb') as f:
                    self.automaton = pickle.load(f)
                return
            except Exception:
                pass
        self.build_automaton()

    def tag_text(self, text: str, suppressed_tags: set = None) -> list[str]:
        """
        Scans normalized text in O(n) time and returns detected #tags.
        suppressed_tags: set of tags disabled by user 'Wrong tag' action.
        """
        if not self.automaton or not text:
            return []

        norm_text = normalize_persian_text(text)
        tags_found = set()
        suppressed = {normalize_persian_text(t) for t in (suppressed_tags or set())}

        for end_index, (tag, original_term) in self.automaton.iter(norm_text):
            if tag not in suppressed and normalize_persian_text(tag) not in suppressed:
                tags_found.add(tag)

        # Sort for consistency
        return sorted(list(tags_found))


# Global singleton instance
_tagger_instance = None

def get_tagger() -> PersianAhoCorasickTagger:
    global _tagger_instance
    if _tagger_instance is None:
        _tagger_instance = PersianAhoCorasickTagger()
    return _tagger_instance
