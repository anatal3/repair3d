"""
Seed database of Iranian domestic domains compiled before shutdown.
Derived from:
- bootmortis/iran-hosted-domains
- MiravaOrg/Mirava (mirror and educational lists)
- chocolate4u/Iran-v2ray-rules (direct domestic domain classifications)
- https://iran.chabokan.net/
- https://radio.9craft.ir/
- https://search.bertina.ir/
"""

SEED_DOMAINS = [
    # Package Mirrors, Linux & Developer Infrastructure (Includes PyTorch, Python, Ubuntu mirrors)
    {"domain": "repo.iut.ac.ir", "title": "مخزن نرم‌افزارهای لینوکس و پایتون دانشگاه اصفهان (شامل PyTorch و PyPI)"},
    {"domain": "mirror.rasanegar.com", "title": "آینه و مخزن نرم‌افزارهای متن‌باز رسا نگار"},
    {"domain": "ubuntu.pishgaman.ir", "title": "مخزن رسمی اوبونتو و دبیان پیشگامان"},
    {"domain": "mirror.alwy.ir", "title": "آینه بسته‌های پایتون و لینوکس الوی"},
    {"domain": "repo.pypi.ir", "title": "آینه و مخزن پکیج‌های پایتون و هوش مصنوعی ایران"},
    {"domain": "mirror.faraafzar.ir", "title": "میرور بسته‌های نرم‌افزاری و ایمیج داکر فراافزار"},

    # Domestic Search Engines & Directory Sources
    {"domain": "search.bertina.ir", "title": "موتور جستجوی برتینا (Bertina Search Engine)"},
    {"domain": "iran.chabokan.net", "title": "پایگاه خدمات اینترانت و هاستینگ چابکان"},
    {"domain": "radio.9craft.ir", "title": "رادیو و مخزن ارتباطات آزاد ۹‌کرفت"},

    # Universities & Research Institutes
    {"domain": "sharif.edu", "title": "دانشگاه صنعتی شریف - دانشکده مهندسی کامپیوتر و هوش مصنوعی"},
    {"domain": "ut.ac.ir", "title": "پورتال مرکزی دانشگاه تهران"},
    {"domain": "aut.ac.ir", "title": "دانشگاه صنعتی امیرکبیر (پلی‌تکنیک تهران)"},
    {"domain": "iust.ac.ir", "title": "دانشگاه علم و صنعت ایران"},
    {"domain": "sbu.ac.ir", "title": "دانشگاه شهید بهشتی"},
    {"domain": "shirazu.ac.ir", "title": "دانشگاه شیراز - آزمایشگاه سیستم‌های نرم‌افزاری"},
    {"domain": "iut.ac.ir", "title": "دانشگاه صنعتی اصفهان"},
    {"domain": "modares.ac.ir", "title": "دانشگاه تربیت مدرس"},
    {"domain": "sanjesh.org", "title": "سازمان سنجش و سنجش آموزش کشور"},

    # DNS, Intranet & Developer Tooling
    {"domain": "shecan.ir", "title": "شکن - تحریم‌شکن اینترانت ملی"},
    {"domain": "electro.ir", "title": "الکترو - خدمات تحریم‌شکن داخلی"},
    {"domain": "arvancloud.ir", "title": "ابر آروان - زیرساخت یکپارچه ابری"},

    # Telecommunications & ISPs
    {"domain": "mci.ir", "title": "همراه اول - اپراتور اول ارتباطی"},
    {"domain": "irancell.ir", "title": "ایرانسل - خدمات دیجیتال و ارتباطی"},
    {"domain": "rightel.ir", "title": "رایتل - اپراتور ارتباطی"},
    {"domain": "tci.ir", "title": "شرکت مخابرات ایران"},
    {"domain": "shatel.ir", "title": "گروه شرکت‌های شاتل"},
    {"domain": "asiatech.ir", "title": "شرکت آسیاتک - اینترنت و دیتاسنتر"},

    # Domestic Platforms, Maps & Media
    {"domain": "aparat.com", "title": "آپارات - اشتراک و پخش ویدیو"},
    {"domain": "neshan.org", "title": "مسیریاب و نقشه نشان"},
    {"domain": "balad.ir", "title": "نقشه و مسیریاب بلد"},
    {"domain": "cafebazaar.ir", "title": "کافه بازار - بازارچه اندروید ایران"},
    {"domain": "myket.ir", "title": "مایکت - استور برنامه‌ها و بازی‌ها"},
    {"domain": "bale.ai", "title": "پیام‌رسان بانکی بله"},
    {"domain": "eitaa.com", "title": "پیام‌رسان ایتا"},
    {"domain": "rubika.ir", "title": "روبیکا - سوپراپلیکیشن چندرسانه‌ای"},

    # Banking & Public Services
    {"domain": "my.gov.ir", "title": "پنجره ملی خدمات دولت هوشمند"},
    {"domain": "bmi.ir", "title": "بانک ملی ایران"},
    {"domain": "bankmellat.ir", "title": "بانک ملت"},
    {"domain": "shaparak.ir", "title": "شبکه الکترونیکی پرداخت کارت (شاپرک)"},
    {"domain": "tamin.ir", "title": "سازمان تأمین اجتماعی"},
    {"domain": "behdasht.gov.ir", "title": "وزارت بهداشت، درمان و آموزش پزشکی"},

    # News & Reference
    {"domain": "irna.ir", "title": "خبرگزاری جمهوری اسلامی (ایرنا)"},
    {"domain": "isna.ir", "title": "خبرگزاری دانشجویان ایران (ایسنا)"},
    {"domain": "digiato.com", "title": "دیجیاتو - دنیای علم و فناوری"},
    {"domain": "zoomit.ir", "title": "زومیت - اخبار فناوری و سخت‌افزار"},
]


def seed_initial_database(db_path: str = None):
    """Seeds the initial domestic catalog. All entries start as 'unverified'."""
    from db import add_or_update_site, DEFAULT_DB_PATH
    actual_path = db_path or DEFAULT_DB_PATH

    count = 0
    for item in SEED_DOMAINS:
        res = add_or_update_site(
            domain=item["domain"],
            title=item["title"],
            status="unverified",
            status_reason="بارگذاری اولیه پیش از شات‌داون (در انتظار راستی‌آزمایی)",
            db_path=actual_path
        )
        if res != -1:
            count += 1
    return count
