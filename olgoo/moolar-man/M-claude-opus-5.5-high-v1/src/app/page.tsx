/**
 * میزبان Next.js برای برنامهٔ آفلاین تک‌فایل olgoo/shirt-mueller (ساخته‌شده با Vite).
 * فایل ساخته‌شده در public/shirt-mueller/index.html کپی شده و این‌جا تمام‌صفحه نمایش داده می‌شود.
 */
export default function HomePage() {
  return (
    <main style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div dir="rtl" style={{ padding: "4px 12px", fontSize: 12, background: "#0F1622", color: "#C9D3E0", fontFamily: "Tahoma, sans-serif" }}>
        نسخهٔ تک‌فایل و آفلاین:{" "}
        <a href="/shirt-mueller/index.html" download="shirt-mueller.html" style={{ color: "#FFCB2E" }}>
          دریافت shirt-mueller.html
        </a>{" "}
        · <a href="/shirt-mueller/index.html" target="_blank" rel="noreferrer" style={{ color: "#FFCB2E" }}>باز کردن در برگهٔ جدا</a>
      </div>
      <iframe src="/shirt-mueller/index.html" title="الگوی پیراهن مردانه — مولر و زون" style={{ flex: 1, border: 0, width: "100%" }} />
    </main>
  );
}
