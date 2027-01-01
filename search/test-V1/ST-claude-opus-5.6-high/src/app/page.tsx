import Link from "next/link";
import { readSummary, type Implementation } from "@/lib/analysis";

const TONE = ["bg-[#f3d3cd]", "bg-[#f6dfd2]", "bg-[#f6ecd0]", "bg-[#e6eed3]", "bg-[#c9e3cf]", "bg-[#9fd0b3]"];
const MARK = {
  pass: { text: "قبول", className: "text-accent" },
  partial: { text: "ناقص", className: "text-[#8a5a00]" },
  fail: { text: "رد", className: "font-bold text-[#a32d1c]" },
  none: { text: "اجرا نشد", className: "text-muted" },
};
const fa = (value: number) => value.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
const total = (item: Implementation) => Object.values(item.scores).reduce((sum, score) => sum + score, 0);

function NameCell({ item, base }: { item: Implementation; base: string }) {
  return (
    <th scope="row" className="sticky start-0 z-[1] border-b border-line bg-paper py-2 pe-4 text-start font-normal">
      <bdi className="block whitespace-nowrap text-[13px]" dir="ltr">{item.folder.replace(/^S-/, "")}</bdi>
      {item.id === base && <span className="text-xs font-bold text-accent">پایه‌ی پیشنهادی</span>}
    </th>
  );
}

export default function HomePage() {
  const { components, tests, implementations, base } = readSummary();
  const ranked = [...implementations].sort((a, b) => total(b) - total(a));
  const chosen = implementations.find((item) => item.id === base);
  return (
    <>
      <h1 className="text-3xl font-extrabold leading-snug">کدام پیاده‌سازی پایه‌ی نسخه‌ی نهایی باشد؟</h1>
      <p className="mt-3 max-w-3xl leading-8 text-muted">
        پیشنهاد: <bdi dir="ltr" className="font-bold text-ink">{chosen?.folder}</bdi>. همه‌ی اجراها با یک کیت مشترک و در شبکه‌ای بسته و ساختگی انجام شد. دلیل‌ها در{" "}
        <Link href="/report" className="text-accent underline underline-offset-4">گزارش کامل</Link> و ترتیب کار در{" "}
        <Link href="/plan" className="text-accent underline underline-offset-4">برنامه‌ی مونتاژ</Link> است. مونتاژ تا تأیید شما شروع نمی‌شود.
      </p>

      <h2 className="mt-12 text-xl font-bold">امتیاز هر بخش، از صفر تا پنج</h2>
      <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="جدول امتیازها">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 z-[1] bg-paper py-2 pe-4 text-start align-bottom font-bold">پوشه</th>
              {components.map((component) => (
                <th key={component.key} scope="col" className="min-w-16 px-1 py-2 text-center align-bottom text-xs font-normal leading-5 text-muted">{component.title}</th>
              ))}
              <th scope="col" className="px-2 py-2 text-center align-bottom font-bold">جمع</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((item) => (
              <tr key={item.id}>
                <NameCell item={item} base={base} />
                {components.map(({ key }) => (
                  <td key={key} className={`border-b-2 border-e-2 border-paper py-2 text-center tabular-nums ${TONE[Math.round(item.scores[key])]}`}>{fa(item.scores[key])}</td>
                ))}
                <td className="px-2 text-center font-bold tabular-nums">{fa(total(item))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-14 text-xl font-bold">نتیجه‌ی آزمون‌های مشترک</h2>
      <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="جدول آزمون‌ها">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky start-0 z-[1] bg-paper py-2 pe-4 text-start align-bottom font-bold">پوشه</th>
              {tests.map((test) => (
                <th key={test.key} scope="col" className="min-w-16 px-1 py-2 text-center align-bottom text-xs font-normal leading-5 text-muted">{test.title}</th>
              ))}
              <th scope="col" className="px-2 py-2 text-center align-bottom text-xs font-normal leading-5 text-muted">اوج حافظه (مگابایت)</th>
              <th scope="col" className="px-2 py-2 text-center align-bottom text-xs font-normal leading-5 text-muted">اولین نتیجه (ثانیه)</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((item) => (
              <tr key={item.id}>
                <NameCell item={item} base={base} />
                {tests.map(({ key }) => {
                  const mark = MARK[item.tests[key] ?? "none"];
                  return <td key={key} className={`border-b border-line px-1 py-2 text-center text-xs ${mark.className}`}>{mark.text}</td>;
                })}
                <td className="border-b border-line text-center tabular-nums">{item.ramMb === null ? "نامعلوم" : fa(item.ramMb)}</td>
                <td className="border-b border-line text-center tabular-nums">{item.firstResultS === null ? "پیدا نشد" : fa(item.firstResultS)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
