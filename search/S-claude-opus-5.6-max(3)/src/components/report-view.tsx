"use client";

import type { ReactNode } from "react";
import { useEngine } from "@/lib/client";
import { ago, bytes, dateTime, num } from "@/lib/format";
import type { OutgoingRow, Report } from "@/lib/types";
import { useStatus } from "./status-provider";

const toolLabel: Record<string, string> = {
  guard: "نگهبان اتصال",
  probe: "آزمایش باز بودن سایت",
  dns: "پرسش DNS",
  dnsx: "پرسش DNS (dnsx)",
  httpx: "بررسی سایت (httpx)",
  katana: "خواندن صفحه (katana)",
  browser: "مرورگر",
};

const outcomeLabel: Record<string, string> = {
  connected: "وصل شد",
  answered: "پاسخ داد",
  verified: "پاسخ داد، هویت تأیید شد",
  intercepted: "شبکه به‌جای نشانی ناموجود پاسخ داد",
  timeout: "پاسخ نداد",
  unreachable: "در دسترس نبود",
  certificate: "گواهی جعلی",
  "connect-timeout": "پاسخ نداد",
  "connect-refused": "ارتباط را رد کرد",
  "connect-error": "ارتباط برقرار نشد",
  "blocked-by-rule": "برنامه اجازه نداد (سرویس خارجی)",
  "closed-international": "برنامه اجازه نداد (بین‌الملل وصل بود)",
  "private-address": "برنامه اجازه نداد (نشانی شبکه‌ی خانگی)",
  "dns-nxdomain": "DNS نشانی نداشت",
  "dns-nodata": "DNS نشانی نداشت",
  "dns-filtered": "DNS به صفحه‌ی فیلترینگ فرستاد",
  "dns-fail": "DNS پاسخ نداد",
};

const limits = [
  "برای فهمیدن قطع بودن بین‌الملل، باید چیزی در خارج امتحان شود. برنامه یک تا سه بار در دقیقه با چند سرور دانشگاهی و گنو/BSD فقط یک اتصال TLS باز می‌کند و می‌بندد. نه درخواست وب می‌فرستد و نه از DNS خارجی می‌پرسد. این تنها اتصال خارجی خود برنامه است.",
  "اگر هنگام قطعی یکی از همین سرورها استثنا شود، برنامه گمان می‌کند بین‌الملل وصل است و کار نمی‌کند. آن سرور در بالای همین صفحه «وصل» دیده می‌شود و باید از engine/config/guard_anchors.json برداشته شود.",
  "سایت‌هایی که در خارج میزبانی می‌شوند ولی پیوندشان در صفحه‌ای داخلی هست هم یک بار امتحان می‌شوند. گوگل، شبکه‌های اجتماعی و CDN، فونت و API خارجی هرگز امتحان نمی‌شوند.",
  "«پیدا نشد» فقط درباره‌ی صفحه‌هایی است که خوانده شده. درباره‌ی بقیه‌ی همان سایت چیزی نمی‌گوید.",
  "متن داخل PDF، تصویر، ویدیو و فایل‌های بسته خوانده نمی‌شود. نام و پیوند فایل‌ها در صفحه‌ی فهرست جست‌وجو می‌شود.",
  "صفحه‌های پشت ورود یا کپچا خوانده نمی‌شوند. صفحه‌هایی هم که سایت در robots.txt بسته باشد باز نمی‌شوند، مگر این رفتار را در تنظیمات خاموش کنید.",
  "اگر فیلترینگ به‌جای نشان دادن صفحه، اتصال را بی‌صدا قطع کند، از سایت خاموش قابل تشخیص نیست و «بی‌پاسخ» یا «نامشخص» ثبت می‌شود.",
  "مرورگر فقط برای صفحه‌هایی به کار می‌رود که بدون اسکریپت خالی‌اند. پیوندی که اسکریپت به یک صفحه‌ی معمولی اضافه کند دیده نمی‌شود.",
  "صفحه‌ی نتیجه‌های برتینا از خارج ایران کامل قابل آزمایش نبود. اگر نتیجه‌ای از آن نیامد، جست‌وجو با پیوندهای پایگاه ادامه پیدا می‌کند.",
];

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-bold">{title}</h2>
      {note && <p className="mt-1 max-w-[75ch] text-sm text-muted">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Mark({ ok, yes = "وصل", no = "قطع" }: { ok: boolean; yes?: string; no?: string }) {
  return <span className={`text-sm font-bold ${ok ? "text-ok" : "text-muted"}`}>{ok ? yes : no}</span>;
}

function Outgoing() {
  const { data, error } = useEngine<{ rows: OutgoingRow[]; saved: boolean }>("/outgoing", 8000);
  if (error && !data) return <p className="text-bad">{error.message}</p>;
  if (!data) return <p className="text-muted">در حال خواندن…</p>;
  if (data.rows.length === 0) return <p className="text-muted">هنوز هیچ اتصالی برقرار نشده است.</p>;
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead className="border-b border-line text-muted">
          <tr>
            {["مقصد", "بخش برنامه", "نتیجه", "دفعات", "دریافت / ارسال", "آخرین بار"].map((head) => (
              <th key={head} className="px-4 py-2.5 text-start font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {data.rows.map((row) => (
            <tr key={`${row.tool}-${row.host}-${row.ip}-${row.port}-${row.outcome}`}>
              <td className="px-4 py-2" dir="ltr">
                <span className="font-mono text-xs break-all">{row.host}</span>
                {row.ip && (
                  <span className="block font-mono text-xs text-muted">
                    {row.ip}:{row.port}
                  </span>
                )}
              </td>
              <td className="px-4 py-2">{toolLabel[row.tool] ?? row.tool}</td>
              <td className="px-4 py-2">{outcomeLabel[row.outcome] ?? row.outcome}</td>
              <td className="px-4 py-2">{num(row.hits)}</td>
              <td className="px-4 py-2 whitespace-nowrap text-muted">
                {row.bytes_in || row.bytes_out ? `${bytes(row.bytes_in)} / ${bytes(row.bytes_out)}` : "بدون داده"}
              </td>
              <td className="px-4 py-2 whitespace-nowrap text-muted">{ago(row.last_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Acceptance({ report }: { report: Report["acceptance"] }) {
  if (!report) return <p className="text-muted">هنوز اجرا نشده است. فرمان: engine/tests/run.sh</p>;
  const groups = [...new Set(report.tests.map((t) => t.group))];
  return (
    <>
      <p className="text-sm text-muted">
        <strong className={report.failed ? "text-bad" : "text-ok"}>
          {num(report.passed)} آزمون از {num(report.passed + report.failed)} قبول شد.
        </strong>{" "}
        اجرا در {dateTime(report.ran_at)}،{" "}
        {report.isolated ? "در شبکه‌ای جدا که هیچ راهی به بیرون نداشت" : "بدون جدا کردن شبکه"}.
      </p>
      <div className="mt-3 space-y-2">
        {groups.map((group) => {
          const tests = report.tests.filter((t) => t.group === group);
          const failed = tests.filter((t) => !t.ok).length;
          return (
            <details key={group} className="panel px-4 py-3" open={failed > 0}>
              <summary className="cursor-pointer font-medium">
                {group}{" "}
                <span className={`text-sm ${failed ? "text-bad" : "text-muted"}`}>
                  {failed ? `${num(failed)} رد شد` : tests.length === 1 ? "قبول" : `هر ${num(tests.length)} قبول`}
                </span>
              </summary>
              <ul className="mt-2 divide-y divide-line text-sm">
                {tests.map((test) => (
                  <li key={test.title} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2">
                    <span>{test.title}</span>
                    <span className="flex items-baseline gap-3">
                      <bdi dir="ltr" className="font-mono text-xs break-all text-muted">
                        {test.got}
                      </bdi>
                      <Mark ok={test.ok} yes="قبول" no="رد" />
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </>
  );
}

export function ReportView() {
  const { status } = useStatus();
  const { data: report } = useEngine<Report>("/report");
  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <h1 className="text-2xl font-black">گزارش</h1>

      <Section
        title="وضعیت اتصال"
        note="اگر حتی یکی از این سرورهای خارجی هویتش را با گواهی معتبر ثابت کند، بین‌الملل وصل حساب می‌شود و پایگاه فقط‌خواندنی می‌ماند."
      >
        {status ? (
          <div className="grid gap-6 md:grid-cols-2">
            <ul className="panel divide-y divide-line px-4 text-sm">
              {status.guard.evidence.map((item) => (
                <li key={item.host} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span>
                    {item.name}
                    <span className="block text-right font-mono text-xs text-muted" dir="ltr">
                      {item.host}
                    </span>
                  </span>
                  <Mark ok={item.ok} />
                </li>
              ))}
              {status.guard.evidence.length === 0 && <li className="py-2.5 text-muted">در حال بررسی…</li>}
            </ul>
            <ul className="panel divide-y divide-line px-4 text-sm">
              {status.resolvers.map((item) => (
                <li key={item.server} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span>
                    DNS{" "}
                    <bdi dir="ltr" className="font-mono text-xs">
                      {item.server}
                    </bdi>
                    {status.system_dns.includes(item.server) && <span className="text-muted"> (سیستم)</span>}
                  </span>
                  <span className="text-muted">
                    {item.ok + item.fail === 0
                      ? "هنوز پرسیده نشده"
                      : item.ok
                        ? `${num(item.ms ?? 0)} میلی‌ثانیه`
                        : "پاسخ نمی‌دهد"}
                  </span>
                </li>
              ))}
              {status.refused_dns.map((server) => (
                <li key={server} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span>
                    DNS سیستم{" "}
                    <bdi dir="ltr" className="font-mono text-xs">
                      {server}
                    </bdi>
                  </span>
                  <span className="text-bad">خارجی است؛ استفاده نمی‌شود</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-muted">در حال خواندن…</p>
        )}
      </Section>

      <Section
        title="همه‌ی اتصال‌های بیرونی"
        note="هر ابزاری که به شبکه وصل می‌شود از یک دروازه‌ی محلی می‌گذرد و همین‌جا دیده می‌شود. وقتی بین‌الملل وصل است این فهرست فقط در حافظه می‌ماند و با بستن برنامه پاک می‌شود."
      >
        <Outgoing />
      </Section>

      <Section title="محدودیت‌ها">
        <ol className="max-w-[75ch] list-[persian] space-y-2 ps-5 text-sm">
          {limits.map((text) => (
            <li key={text}>{text}</li>
          ))}
          {status?.browser_sandbox === false && (
            <li>سیستم‌عامل اجازه‌ی جعبه‌ی امن مرورگر را نداده و مرورگر بدون آن اجرا می‌شود. راه حل در README آمده است.</li>
          )}
        </ol>
      </Section>

      <Section title="آزمون‌های پذیرش">
        <Acceptance report={report?.acceptance ?? null} />
      </Section>

      <Section title="بخش‌های نصب‌شده">
        {status && (
          <ul className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            {Object.entries(status.tools).map(([name, ok]) => (
              <li key={name}>
                <span className="font-mono text-xs">{name}</span> <Mark ok={ok} yes="نصب است" no="نصب نیست" />
              </li>
            ))}
            <li>
              واژه‌نامه{" "}
              <span className="text-muted">
                {status.dictionary.ready
                  ? `${num(status.dictionary.size)} واژه، بارگذاری در ${num(status.dictionary.load_ms)} میلی‌ثانیه`
                  : status.dictionary.error || "در حال آماده شدن"}
              </span>
            </li>
          </ul>
        )}
        {status && status.errors.length > 0 && (
          <ul className="mt-4 space-y-1 text-sm text-bad">
            {status.errors.map((item) => (
              <li key={`${item.at}-${item.error}`} dir="ltr" className="font-mono text-xs">
                {item.where}: {item.error}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </main>
  );
}
