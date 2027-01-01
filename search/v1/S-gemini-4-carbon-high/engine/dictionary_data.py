"""Bilingual Persian & English dictionary for Aho-Corasick tagging.

Pre-enriched with:
1. Open-source software packages, AI/ML libraries, Linux distributions, and mirror ecosystems (Mirava / Chabokan)
2. Persian news & NER topical taxonomy (science, medicine, economy, universities, media, public services)
3. Arabic/Persian orthography & ZWNJ variants handled automatically via engine.normalizer
"""

from __future__ import annotations

# Mapping: canonical_tag -> list of Persian & English surface phrases
BILINGUAL_TAG_DICTIONARY: dict[str, list[str]] = {
    # AI, Deep Learning & Data Science
    "pytorch": ["pytorch", "torch", "torchvision", "torchaudio", "پایتورچ", "تورچ"],
    "tensorflow": ["tensorflow", "keras", "تنسورفلو", "کراس"],
    "هوش-مصنوعی": [
        "artificial intelligence", "machine learning", "deep learning", "neural network",
        "هوش مصنوعی", "یادگیری ماشین", "یادگیری عمیق", "شبکه عصبی", "پردازش زبان طبیعی",
        "بینایی ماشین", "مدل زبانی", "llm", "transformers", "huggingface", "هاگینگ فیس",
        "onnx", "ollama", "vllm", "llama.cpp",
    ],
    "علوم-داده": [
        "numpy", "scipy", "pandas", "scikit-learn", "sklearn", "matplotlib", "jupyter",
        "علوم داده", "تحلیل داده", "دیتاسایت", "مجموعه داده", "دیتاست", "نامپای", "پانداس", "ژوپیتر",
    ],
    "cuda-gpu": ["cuda", "cudnn", "nvidia", "rocm", "tensorrt", "کودا", "کارت گرافیک انویدیا"],

    # Programming Languages & Ecosystems
    "پایتون": ["python", "python3", "cpython", "pypi", "pip", "virtualenv", "poetry", "conda", "پایتون", "پای‌پای"],
    "جاوااسکریپت": [
        "javascript", "typescript", "nodejs", "node.js", "npm", "yarn", "pnpm", "bun", "deno",
        "جاوااسکریپت", "جاوا اسکریپت", "تایپ‌اسکریپت", "نود جی‌اس",
    ],
    "وب-فرانت": ["react", "nextjs", "next.js", "vuejs", "vue.js", "angular", "svelte", "tailwind", "ری‌اکت", "نکست", "ویو"],
    "زنگ-راست": ["rust", "rustlang", "cargo", "crates.io", "زبان راست", "کارگو"],
    "گولنگ": ["golang", "go proxy", "goproxy", "go modules", "گولنگ", "زبان گو"],
    "جاوا-اندروید": [
        "openjdk", "jdk", "jre", "maven", "gradle", "jitpack", "kotlin", "android sdk",
        "جاوا", "کاتلین", "اندروید", "میون", "گردل", "مایکت", "کافه‌بازار", "کافه بازار",
    ],
    "دات‌نت": ["dotnet", ".net core", "nuget", "csharp", "c#", "دات‌نت", "دات نت", "سی‌شارپ", "نوگت"],
    "پی‌اچ‌پی": ["php", "composer", "packagist", "laravel", "symfony", "wordpress", "پی‌اچ‌پی", "لاراول", "کامپوزر", "وردپرس"],
    "سی-پلاس‌پلاس": ["gcc", "clang", "cmake", "llvm", "glibc", "سی‌پلاس‌پلاس", "کامپایلر"],
    "آر-آماری": ["cran", "r-project", "rstudio", "بسته‌های r"],

    # Linux Distributions, Mirrors & Containers
    "مخزن-میرور": [
        "mirror", "mirrors", "package mirror", "repository mirror", "local mirror",
        "میرور", "آینه مخزن", "مخزن بسته", "مخزن داخلی", "کش مخزن", "مخازن لینوکس",
    ],
    "اوبونتو": ["ubuntu", "focal", "jammy", "noble", "apt-get", "deb-src", "اوبونتو", "مخزن اوبونتو"],
    "دبیان": ["debian", "bookworm", "bullseye", "trixie", "aptitude", "دبیان", "مخزن دبیان"],
    "آرچ-لینوکس": ["archlinux", "arch linux", "manjaro", "pacman", "chaotic-aur", "آرچ لینوکس", "مانجارو"],
    "رد-هت-فدورا": ["fedora", "centos", "almalinux", "rocky linux", "epel", "repomd.xml", "dnf", "فدورا", "سنت‌او‌اس", "آلمالینوکس", "راکی لینوکس"],
    "آلپاین": ["alpine linux", "apkindex", "آلپاین لینوکس"],
    "فری‌بی‌اس‌دی": ["freebsd", "openbsd", "netbsd", "فری‌بی‌اس‌دی"],
    "کالی-امنیت": ["kali linux", "parrot os", "nuclei", "امنیت سایبری", "کالی لینوکس", "تست نفوذ"],
    "داکر-کانتینر": [
        "docker", "dockerfile", "docker-compose", "containerd", "podman", "registry-mirrors",
        "داکر", "ریجستری داکر", "ایمیج داکر", "کانتینر", "هم‌داکر", "فوکر",
    ],
    "کوبرنتیز": ["kubernetes", "k8s", "kubectl", "helm", "quay", "کوبرنتیز", "کوبرنتیس", "هلم"],
    "مجازی‌سازی": ["proxmox", "vmware", "esxi", "qemu", "kvm", "virtualbox", "پروکس‌ماکس", "ماشین مجازی"],
    "گیت-سورس": ["git", "gitlab", "github mirror", "gitea", "گیت", "گیت‌لب", "گیت‌هاب", "مخزن کد", "کنترل نسخه"],
    "سی‌آی‌سی‌دی": ["ci/cd", "devops", "terraform", "ansible", "jenkins", "دواپس", "ترافورم", "انسیبل", "استقرار خودکار"],
    "پایگاه‌داده": [
        "postgresql", "postgres", "mysql", "mariadb", "mongodb", "redis", "sqlite", "elasticsearch",
        "پستگرس", "پایگاه داده", "بانک اطلاعاتی", "مای‌اس‌کیو‌ال", "ردیس", "مونگو",
    ],

    # Cloud, Networking & Infrastructure
    "ابری-هاستینگ": [
        "cloud hosting", "vps", "object storage", "s3-compatible", "paas", "iaas",
        "سرور ابری", "هاست ابری", "سرور مجازی", "فضای ابری", "دیتاسنتر", "میزبانی وب",
    ],
    "شبکه-دی‌ان‌اس": [
        "dns", "nameserver", "whois", "asn", "bgp", "latency", "ping", "cdn",
        "دی‌ان‌اس", "تبدیل نام دامنه", "ثبت دامنه", "رادار شبکه", "مانیتورینگ شبکه", "سی‌دی‌ان",
    ],
    "مستندات-فنی": [
        "documentation", "official docs", "api reference", "quickstart", "tutorial",
        "مستندات", "راهنمای فنی", "مرجع api", "آموزش برنامه‌نویسی", "داکیومنت",
    ],
    "دانلود-نرم‌افزار": [
        "software download", "driver", "drivers", "iso image", "firmware",
        "دانلود نرم‌افزار", "دانلود برنامه", "درایور", "فایل نصبی", "سیستم‌عامل", "سافت ۹۸", "دانلودها",
    ],

    # Persian News, Culture, Daily Intranet Services & NER Domains
    "اخبار-رسانه": [
        "news agency", "breaking news", "خبرگزاری", "اخبار ایران", "اخبار روز", "روزنامه",
        "گزارش خبری", "تحلیل سیاسی", "چندرسانه‌ای", "سرمقاله",
    ],
    "رادیو-پادکست": [
        "internet radio", "podcast", "live stream audio", "رادیو", "رادیو اینترنتی",
        "پادکست", "پخش زنده صوتی", "موج رادیویی", "موسیقی", "آهنگ",
    ],
    "ویدیو-فیلم": [
        "video streaming", "aparat", "آپارات", "ویدیو", "پخش آنلاین", "فیلم و سریال",
        "مستند", "پخش زنده", "انیمیشن", "زیرنویس فارسی", "تماشای آنلاین",
    ],
    "کتاب-نشریات": [
        "ebook", "audiobook", "digital library", "کتاب الکترونیک", "کتاب صوتی",
        "کتابخانه دیجیتال", "انتشارات", "رمان", "مقالات علمی", "پایان‌نامه", "فصلنامه",
    ],
    "دانشگاه-پژوهش": [
        "university", "academic", "research institute", "دانشگاه", "پژوهشگاه",
        "دانشکده", "هیئت علمی", "سمینار", "ژورنال علمی", "دانشگاه صنعتی", "ایرانداک",
    ],
    "آموزش-آنلاین": [
        "online course", "e-learning", "bootcamp", "آموزش آنلاین", "دوره آموزشی",
        "کلاس مجازی", "آکادمی", "یادگیری", "آزمون آنلاین", "مدرسه",
    ],
    "پزشکی-سلامت": [
        "medical", "healthcare", "hospital", "pharmacy", "پزشکی", "سلامت", "درمانگاه",
        "بیمارستان", "داروخانه", "نوبت‌دهی پزشک", "آزمایشگاه", "تجهیزات پزشکی", "دارو",
    ],
    "اقتصاد-بورس": [
        "stock market", "exchange", "banking", "اقتصاد", "بورس", "فرابورس", "بانک",
        "پرداخت الکترونیک", "شاپرک", "رمزارز", "نرخ ارز", "سرمایه‌گذاری", "بیمه",
    ],
    "فروشگاه-خرید": [
        "ecommerce", "online shop", "price comparison", "فروشگاه اینترنتی", "خرید آنلاین",
        "مقایسه قیمت", "کالای دیجیتال", "آگهی", "نیازمندی‌ها", "دیجی‌کالا", "ترب", "دیوار",
    ],
    "نقشه-حمل‌ونقل": [
        "navigation", "routing", "transit", "نقشه", "مسیریابی", "ترافیک", "تاکسی اینترنتی",
        "بلیط قطار", "بلیط هواپیما", "اتوبوس", "وضعیت راه‌ها", "هواشناسی",
    ],
    "دولت-خدمات‌عمومی": [
        "e-government", "public portal", "سامانه دولتی", "خدمات الکترونیک", "درگاه ملی",
        "فناوری اطلاعات", "شهرداری", "ثبت احوال", "قوه قضاییه", "پست",
    ],
    "پیام‌رسان-وبلاگ": [
        "messenger", "blogging", "forum", "وبلاگ", "انجمن تخصصی", "تالار گفتگو",
        "پیام‌رسان داخلی", "بله", "ایتا", "روبیکا", "سروش", "ویرگول",
    ],
}

from engine.dictionary_enrichment import ENRICHED_TAG_DICTIONARY  # noqa: E402

for _tag_key, _phrases in ENRICHED_TAG_DICTIONARY.items():
    if _tag_key in BILINGUAL_TAG_DICTIONARY:
        BILINGUAL_TAG_DICTIONARY[_tag_key].extend(_phrases)
    else:
        BILINGUAL_TAG_DICTIONARY[_tag_key] = list(_phrases)
