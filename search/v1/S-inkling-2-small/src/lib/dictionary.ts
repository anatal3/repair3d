/**
 * Bundled tag dictionary — Persian + English, tech/news/general.
 * v1 ships ~800 normalized keys. In the offline bundle this is meant to be
 * enriched *before* shipping with Persian NER/news corpora (outbound build
 * step, no runtime model), as described in REUSE.md.
 */
export const ENGLISH_TERMS: string[] = [
  // Programming languages & runtimes
  "python","javascript","typescript","java","go","golang","rust","c++","c#","php","ruby","swift","kotlin","scala","perl","haskell","clojure","elixir","erlang","lua","dart","julia","matlab","fortran","cobol","lisp","prolog","bash","shell","powershell","nodejs","node","deno","bun","jvm","jdk","jre",".net","dotnet","wasm","webassembly",
  // Package & dependency ecosystems
  "pytorch","tensorflow","keras","jax","onnx","scikit-learn","sklearn","numpy","scipy","pandas","matplotlib","seaborn","sympy","pillow","sqlalchemy","django","flask","fastapi","aiohttp","requests","httpx","scrapy","selenium","playwright","beautifulsoup","lxml","npm","yarn","pnpm","pip","poetry","conda","maven","gradle","cocoapods","cargo","crates","composer","nuget","packagist","pypi","cratesio",
  // Databases & search
  "postgresql","postgres","mysql","mariadb","sqlite","oracle","mssql","sqlserver","mongodb","redis","memcached","elasticsearch","opensearch","solr","lucene","cassandra","scylla","couchdb","influxdb","timescaledb","clickhouse","duckdb","qdrant","milvus","weaviate","neo4j","arangodb","drizzle","prisma","knex","hibernate","sequelize","typeorm",
  // Infra, containers, cloud
  "linux","ubuntu","debian","fedora","centos","rhel","archlinux","alpine","opensuse","kali","mint","docker","podman","kubernetes","k8s","helm","istio","envoy","containerd","runc","crio","swarm","terraform","ansible","puppet","chef","saltstack","vagrant","nginx","apache","haproxy","traefik","caddy","bind","coredns","systemd","openvpn","wireguard","iptables","nftables","proxmox","kvm","qemu","vmware","hyperv","openstack","ceph","glusterfs","nfs","samba",
  // Networking & protocols
  "dns","dhcp","http","https","tls","ssl","ssh","sftp","ftp","smtp","imap","pop3","imap","ntp","snmp","ldap","radius","bgp","ospf","tcp","udp","quic","http2","http3","websocket","webrtc","cdn","proxy","reverse proxy","load balancer","nat","vlan","mtu","ipv4","ipv6","subnet","dnssec","doh","dot","mirror","repository","registry",
  // Web & frontend
  "react","vue","angular","svelte","next.js","nextjs","nuxt","remix","astro","gatsby","webpack","vite","esbuild","rollup","babel","eslint","prettier","tailwind","bootstrap","html","css","sass","less","graphql","rest","grpc","openapi","swagger","json","xml","yaml","markdown","pwa","spa","ssr",
  // Data & ML
  "artificial intelligence","machine learning","deep learning","neural network","transformer","llm","gpt","bert","embedding","fine-tuning","inference","dataset","corpus","tokenization","nlp","ocr","computer vision","data science","big data","hadoop","spark","airflow","kafka","flink","pandas","dask","ray","cuda","cudnn","rocm","blas","vulkan",
  // Security & systems
  "security","encryption","openssl","gpg","bcrypt","oauth","openid","jwt","saml","x509","pki","firewall","ids","ips","sandbox","vulnerability","penetration testing","malware","anti-bot","captcha","fingerprint",
  // OS concepts
  "kernel","bootloader","grub","initramfs","filesystem","ext4","btrfs","zfs","xfs","swap","cgroup","namespace","selinux","apparmor","package manager","apt","dpkg","dnf","rpm","pacman","apk","snap","flatpak","appimage",
  // Software & dev tools
  "git","gitlab","gitea","forgejo","svn","mercurial","mercurial","jenkins","gitlab ci","ci/cd","devops","observability","prometheus","grafana","loki","tempo","jaeger","open telemetry","elk","logstash","kibana","bug tracker","jira","redmine","mattermost","rocket.chat","wiki","confluence",
  // Education & docs
  "tutorial","documentation","handbook","wiki","manpage","howto","faq","course","lecture","textbook","reference","specification","rfc","standard","iso",
  // File & archive
  "torrent","magnet","archive","mirror","backup","snapshot","restore",
];

export const PERSIAN_TERMS: string[] = [
  // فناوری و رایانه
  "پایتون","جاوا","جاوا اسکریپت","تایپ‌اسکریپت","هوش مصنوعی","یادگیری ماشین","یادگیری عمیق","شبکه عصبی","داده‌کاوی","پردازش زبان طبیعی","بینایی ماشین","رایانش ابری","محاسبات ابری","رایانش لبه","اینترنت اشیا","بلاکچین","رمزارز","امنیت سایبری","رمزنگاری","فایروال",
  "سیستم عامل","هسته","لینوکس","اوبونتو","دبیان","فدورا","سنت‌او‌اس","آرچ لینوکس","آلپاین","کالی لینوکس","ویندوز","مک","کرنل","راه‌انداز","بوت","سیستم‌فایل","کراس‌کامپایل","ماشین مجازی","داکر","کوبرنتیز",
  "برنامه‌نویسی","توسعه نرم‌افزار","کد منبع","کامپایلر","مفسر","باگ","رفع اشکال","اشکال‌زدایی","کتابخانه","چارچوب","فریم‌ورک","رابط برنامه‌نویسی","مخزن","گیت","کنترل نسخه","کامیت","شاخه","ادغام","استقرار","به‌روزرسانی",
  "سامانه","سرور","دامنه","میزبانی","هاست","هاستینگ","سرور مجازی","سرور اختصاصی","ابر ملی","مرکز داده","دیتاسنتر","پهنای باند","ترافیک","روتر","سوئیچ","مودم","آی‌پی","آدرس آی‌پی","پورت","نام دامنه",
  "پیوند","لینک","بارگذاری","دانلود","آپلود","بارگیری","جستجو","جستجوگر","موتور جستجو","ایندکس","خزنده","کرال","نشانه‌گذاری","برچسب","کلیدواژه","فراداده","نمایه‌سازی","بازیابی اطلاعات","خزش وب",
  "شبکه اجتماعی","پیام‌رسان","رایانامه","ایمیل","وب‌سایت","پرتال","درگاه","سامانه یکپارچه","دولت الکترونیک","خدمات الکترونیکی","شهروند الکترونیک","ثبت‌نام","احراز هویت","رمز عبور","گذرواژه","نام کاربری",
  // علمی و آموزشی
  "دانشگاه","دانشکده","آموزش","آموزش عالی","آموزش مجازی","یادگیری الکترونیکی","درس","دوره","جزوه","کتاب","مقاله","پرینت","پایان‌نامه","تحقیق","پژوهش","آزمایشگاه","المپیاد","کنکور","آزمون","نمره",
  "ریاضی","فیزیک","شیمی","زیست‌شناسی","نجوم","زمین‌شناسی","مهندسی","پزشکی","داروسازی","حقوق","اقتصاد","مدیریت","حسابداری","آمار","ادبیات","فلسفه","تاریخ","جغرافیا","هنر","موسیقی",
  // خبری و رسانه‌ای
  "خبر","خبرگزاری","روزنامه","نشریه","مجله","هفته‌نامه","گزارش","گزارشگر","تیتر","مصاحبه","گفتگو","تحلیل","یادداشت","سرمقاله","ویدیو","فیلم","تصویر","عکس","پادکست","رادیو","تلویزیون","پخش زنده",
  "ورزش","فوتبال","والیبال","بسکتبال","کشتی","شنا","دو و میدانی","تیم ملی","لیگ","جام","قهرمانی","بازی","مجموعه ورزشی","سلامت","بهداشت","درمان","بیمارستان","دارو","بیماری","واکسن",
  // اقتصادی و بازار
  "بورس","فرابورس","سهام","شاخص","بازار","فروش","خرید","قیمت","نرخ","ارز","دلار","طلا","سکه","بانک","بانک مرکزی","پرداخت","کارت","کارت به کارت","شتاب","شاپرک","حواله","قبض","سرمایه‌گذاری","وام","تسهیلات","تورم","صادرات","واردات","گمرک","مالیات",
  "فروشگاه","فروشگاه اینترنتی","خرید آنلاین","تحویل سریع","سبد خرید","تخفیف","آگهی","دسته‌بندی","برند","گارانتی",
  // سرگرمی و فرهنگ
  "سینما","تئاتر","کنسرت","موسیقی سنتی","فیلم کوتاه","انیمیشن","سریال","طنز","آشپزی","خوراک","گردشگری","سفر","هتل","بلیط","قطار","هواپیما","مجلە خودرو","خودرو","موبایل","لپ‌تاپ","تبلت",
  "آشپزی","حجاب","فرهنگ","هنر","ادبیات فارسی","شعر","داستان","رمان","کارتون","کمیک",
  // اداری و خدماتی
  "دفترخانه","شهرداری","ثبت احوال","ثبت اسناد","پلیس","راهور","گذرنامه","روادید","ویزا","بیمه","تأمین اجتماعی","بازنشستگان","مالیات بر ارزش افزوده","عوارض","یارانه","سهام عدالت","سازمان امور مالیاتی","قوه قضاییه","دیوان عدالت",
  // عمومی روزمره
  "آب و هوا","هواشناسی","تقویم","اوقات شرعی","اذان","قبله","قرآن","حدیث","دین","معنویت","خانواده","کودک","آموزش و پرورش","کنکور سراسری","استخدامی","آگهی استخدام","کار","شغل",
  "دموکراسی","مجلس","انتخابات","دولت","وزارت","استانداری","فرمانداری","دهیاری","بخشداری","شورا",
  // برندها و سرویس‌های داخلی
  "آپارات","روبیکا","ایتا","بله","کافه بازار","دیجی‌کالا","ترب","دیوار","شیپور","اسنپ","تپسی","ایرانسل","همراه اول","رایتل","شاتل","مخابرات","پارس‌پک","ایران سرور","زومیت","دیجیاتو","کوئرا","کتابراه","فیدیبو","برتینا",
];
