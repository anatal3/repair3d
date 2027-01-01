export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function persianNumber(value: number | string) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

export function formatRelativeTime(value: string | null) {
  if (!value) return "هنوز بررسی نشده";
  const date = new Date(value);
  return new Intl.DateTimeFormat("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(date);
}

export function normalizePersian(value: string) {
  return value
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200f\u200e]/g, " ")
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export const statusLabels = {
  working: "فعال",
  unknown: "نامشخص",
  unreachable: "دسترس‌ناپذیر",
  filtered: "فیلترشده",
  unverified: "بررسی‌نشده",
} as const;
