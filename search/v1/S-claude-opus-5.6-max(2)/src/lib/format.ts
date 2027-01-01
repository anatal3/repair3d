import type { Status } from "@/db/schema";

export const fa = (n: number) => n.toLocaleString("fa-IR");

export const STATUS_LABEL: Record<Status, string> = {
  working: "کارکننده",
  unknown: "نامشخص",
  filtered: "فیلتر",
  unreachable: "بی‌پاسخ",
  unverified: "بررسی‌نشده",
};

export const FLAG_LABEL: Record<string, string> = {
  slow: "کند",
  incomplete: "ناقص",
  tls: "گواهی نامعتبر",
  unstable: "ناپایدار",
  manual: "تأیید دستی",
};

export const KIND_LABEL: Record<string, string> = {
  url: "در نشانی همین صفحه",
  title: "در عنوان صفحه",
  section: "در همین بخش صفحه",
  text: "در متن صفحه",
  file: "نام فایلی در این صفحه",
  words: "همهٔ واژه‌ها در صفحه",
  link: "فقط در نام یک پیوند",
};

export function seconds(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 1000) return `${fa(ms)} میلی‌ثانیه`;
  return `${(ms / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} ثانیه`;
}

export function ago(at: number | null): string {
  if (!at) return "هیچ‌وقت";
  const gap = Math.round((Date.now() - at) / 1000);
  if (gap < 0) return `${fa(Math.max(1, Math.round(-gap / 60)))} دقیقهٔ دیگر`;
  if (gap < 10) return "همین حالا";
  if (gap < 60) return `${fa(gap)} ثانیه پیش`;
  if (gap < 3600) return `${fa(Math.round(gap / 60))} دقیقه پیش`;
  if (gap < 86_400) return `${fa(Math.round(gap / 3600))} ساعت پیش`;
  return `${fa(Math.round(gap / 86_400))} روز پیش`;
}

export const clock = (at: number) => new Date(at).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "medium" });

export function readable(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}
