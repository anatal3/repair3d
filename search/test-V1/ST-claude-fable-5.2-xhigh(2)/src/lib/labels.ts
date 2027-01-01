/** Labels shared by server and client components (kept out of the "use client" module on purpose). */
export const TOPIC_LABELS: Record<string, string> = {
  base: "پایه: opus-5.6-max(3)",
  sources: "سه منبعِ بخش ۲ برنامه",
  "tls-policy": "سیاست راستی‌آزمایی گواهی",
  "probe-policy": "سیاست کاوش اتصال بین‌الملل",
  "drop-postgresql": "حذف PostgreSQL",
  "drop-node": "حذف Node از بستهٔ نهایی",
  other: "موضوع دیگر",
};
export const CHOICE_LABELS: Record<string, string> = { approve: "تأیید", reject: "رد", question: "پرسش / نیاز به توضیح" };
