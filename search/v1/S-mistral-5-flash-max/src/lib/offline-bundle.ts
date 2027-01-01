import type { Site } from "./types";

/**
 * Pre-shutdown snapshot. These are public list entries, not health claims.
 * The complete upstream snapshots can be imported with engine/offline_import.py.
 * Every entry deliberately starts as unverified.
 */
export const offlineSites: Site[] = [
  ["https://iran.chabokan.net/", "iran.chabokan.net", "چابکان ایران", "chabokan"],
  ["https://radio.9craft.ir/", "radio.9craft.ir", "رادیو ۹کرافت", "9craft"],
  ["https://mirror.shatel.ir/", "mirror.shatel.ir", "آینه شاتل", "Mirava"],
  ["https://repo-portal.ito.gov.ir/repo", "repo-portal.ito.gov.ir", "مخزن سازمان فناوری اطلاعات", "Mirava"],
  ["https://repo.iut.ac.ir/", "repo.iut.ac.ir", "مخزن دانشگاه صنعتی اصفهان", "Mirava"],
  ["https://mirror.iranserver.com/", "mirror.iranserver.com", "آینه ایران‌سرور", "Mirava"],
  ["https://mirror.mobinhost.com/", "mirror.mobinhost.com", "آینه مبین‌هاست", "Mirava"],
  ["https://liara.ir/mirrors", "liara.ir", "آینه‌های لیارا", "Mirava"],
  ["https://ir.archive.ubuntu.com/ubuntu", "ir.archive.ubuntu.com", "آینه اوبونتو ایران", "Mirava"],
  ["https://ubuntu.pishgaman.net/", "ubuntu.pishgaman.net", "آینه پیشگامان", "Mirava"],
  ["https://mirrors.pardisco.co/", "mirrors.pardisco.co", "مخازن پردیسکو", "Mirava"],
  ["https://mirror.kargadan.ir/", "mirror.kargadan.ir", "آینه کرگدن", "Mirava"],
  ["https://mirrors.hyperclouds.ir/", "mirrors.hyperclouds.ir", "آینه هایپرکلادز", "Mirava"],
  ["https://scorpian.ir/", "scorpian.ir", "ایران‌گیت", "Mirava"],
  ["https://www.digikala.com/", "digikala.com", "دیجی‌کالا", "iran-hosted-domains"],
  ["https://www.aparat.com/", "aparat.com", "آپارات", "iran-hosted-domains"],
  ["https://bale.ai/", "bale.ai", "بله", "iran-hosted-domains"],
  ["https://rubika.ir/", "rubika.ir", "روبیکا", "iran-hosted-domains"],
  ["https://snapp.ir/", "snapp.ir", "اسنپ", "iran-hosted-domains"],
  ["https://divar.ir/", "divar.ir", "دیوار", "iran-hosted-domains"],
  ["https://cafebazaar.ir/", "cafebazaar.ir", "کافه‌بازار", "iran-hosted-domains"],
  ["https://telewebion.com/", "telewebion.com", "تلوبیون", "iran-hosted-domains"],
].map(([url, domain, title, source], index) => ({
  id: -(index + 1),
  url,
  domain,
  title,
  status: "unverified" as const,
  reason: "ورودی فهرست پیش از قطعی؛ هنوز بررسی نشده است",
  loadTime: null,
  lastCheckedAt: null,
  source,
  tags: [],
  manualWorking: false,
}));

export const sourceLabels: Record<string, string> = {
  chabokan: "chabokan.net",
  "9craft": "radio.9craft.ir",
  Mirava: "MiravaOrg/Mirava",
  "iran-hosted-domains": "bootmortis/iran-hosted-domains",
  user: "افزوده‌شده توسط شما",
  bertina: "search.bertina.ir",
  discovered: "لینک صفحه تأییدشده",
};
