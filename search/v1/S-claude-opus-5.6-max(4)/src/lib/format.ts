import type { NetStateName, SiteStatus } from "./types";

const number = new Intl.NumberFormat("fa-IR");
const decimal = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const moment = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" });

export const fa = (value: number) => number.format(value);

export function ago(seconds: number | null | undefined): string {
  if (!seconds) return "هنوز نه";
  const passed = Math.max(0, Date.now() / 1000 - seconds);
  if (passed < 60) return "همین حالا";
  if (passed < 3600) return `${fa(Math.floor(passed / 60))} دقیقه پیش`;
  if (passed < 86_400) return `${fa(Math.floor(passed / 3600))} ساعت پیش`;
  return moment.format(seconds * 1000);
}

export function loadTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "";
  return ms < 1000 ? `${fa(ms)} میلی‌ثانیه` : `${decimal.format(ms / 1000)} ثانیه`;
}

export function duration(seconds: number): string {
  if (seconds < 60) return `${fa(seconds)} ثانیه`;
  return `${fa(Math.floor(seconds / 60))} دقیقه`;
}

/** Readable address: Persian paths decoded, scheme dropped. */
export function shortUrl(url: string): string {
  const bare = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  try {
    return decodeURI(bare);
  } catch {
    return bare;
  }
}

export const STATUS: Record<SiteStatus, string> = {
  working: "کار می‌کند",
  unknown: "نامشخص",
  unreachable: "پاسخ نمی‌دهد",
  filtered: "فیلتر",
  unverified: "بررسی‌نشده",
};

export const NET: Record<NetStateName, string> = {
  checking: "در حال تشخیص وضعیت اینترنت",
  international: "اینترنت بین‌الملل وصل است",
  domestic: "قطعی تأیید شد، شبکهٔ داخلی برقرار است",
  offline: "شبکهٔ داخلی هم پاسخ نمی‌دهد",
};

export const ZONE: Record<string, string> = {
  ir: "داخل ایران",
  local: "شبکهٔ محلی",
  foreign: "خارج از ایران",
  other: "نامعلوم",
  "": "نامعلوم",
};

export function sourceName(source: string): string {
  if (source.startsWith("dir:")) return `فهرست ${source.slice(4)}`;
  const names: Record<string, string> = {
    bootmortis: "iran-hosted-domains",
    chocolate4u: "Iran-v2ray-rules",
    mirava: "Mirava",
    chabokan: "چابکان",
    "9craft": "رادیو ناین‌کرفت",
    "awesome-iran": "awesome-iran",
    bertina: "برتینا",
    link: "پیوند در صفحه‌های باز",
    user: "افزودهٔ شما",
  };
  return names[source] ?? source;
}
