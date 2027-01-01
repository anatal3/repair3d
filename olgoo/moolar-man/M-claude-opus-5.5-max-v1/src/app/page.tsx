export const metadata = { title: "الگوکش پیراهن مردانه — روش مولر" };

/** برنامهٔ اصلی همان خروجی تک‌فایل و آفلاین olgoo/shirt-mueller است که این‌جا از public سرو می‌شود؛ پشتیبان سروری از /api/backups. */
export default function HomePage() {
  return (
    <main className="h-dvh w-full">
      <iframe src="/shirt-mueller/index.html" title="الگوکش پیراهن مردانه به روش مولر" className="block h-full w-full border-0" />
    </main>
  );
}
