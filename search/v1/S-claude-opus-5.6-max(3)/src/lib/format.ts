import type { SiteStatus } from "./types";

const numbers = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
const relative = new Intl.RelativeTimeFormat("fa", { numeric: "auto" });
const dates = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" });

export const num = (value: number) => numbers.format(value);

export const seconds = (ms: number) =>
  ms < 1000 ? `${num(Math.max(1, Math.round(ms)))} میلی‌ثانیه` : `${num(ms / 1000)} ثانیه`;

export const dateTime = (stamp: number) => dates.format(new Date(stamp * 1000));

export function ago(stamp: number): string {
  const delta = stamp - Date.now() / 1000;
  const size = Math.abs(delta);
  if (size < 60) return delta < 0 ? "همین حالا" : "تا یک دقیقه‌ی دیگر";
  if (size < 3600) return relative.format(Math.round(delta / 60), "minute");
  if (size < 86400) return relative.format(Math.round(delta / 3600), "hour");
  return relative.format(Math.round(delta / 86400), "day");
}

export function bytes(value: number): string {
  if (value < 1024) return `${num(value)} بایت`;
  if (value < 1024 ** 2) return `${num(value / 1024)} کیلوبایت`;
  return `${num(value / 1024 ** 2)} مگابایت`;
}

export const statusLabel: Record<SiteStatus, string> = {
  working: "سالم",
  unknown: "نامشخص",
  filtered: "فیلتر",
  unreachable: "بی‌پاسخ",
  unverified: "بررسی‌نشده",
};

export const flagLabel: Record<string, string> = {
  slow: "کند",
  incomplete: "ناقص",
  cut: "فهرست خیلی بزرگ",
};
