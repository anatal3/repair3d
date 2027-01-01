"use client";

import { usePolled } from "@/lib/client";
import { ZONE, ago, fa } from "@/lib/format";
import type { ConnectionsAnswer, Probe } from "@/lib/types";
import { useEngine } from "./shell";
import { Notice, PageTitle, Skeleton } from "./ui";

const LIMITS = [
  "«پیدا نشد» فقط دربارهٔ صفحه‌هایی است که خوانده شده‌اند، نه دربارهٔ کل یک سایت.",
  "سایتی که پشت کپچا، ورود یا سیستم ضدربات است خوانده نمی‌شود و «نامشخص» می‌ماند. ممکن است در مرورگر شما باز شود؛ در این صورت «برای من باز می‌شود» را بزنید.",
  "صفحهٔ واسطهٔ ناشناختهٔ یک شرکت اینترنتی ممکن است اول «کار می‌کند» شمرده شود، تا وقتی همان صفحه برای چند سایت دیگر هم دیده شود.",
  "فایل‌ها (zip، apk، pdf و مانند آن) دانلود نمی‌شوند؛ فقط نام و نشانی‌شان نمایه می‌شود. متن داخل PDF جست‌وجو نمی‌شود.",
  "صفحه‌هایی که سایت در robots.txt بسته است، پیش‌فرض خوانده نمی‌شوند.",
  "برچسب‌ها از واژه‌نامه می‌آیند، نه از فهم متن؛ گاهی واژهٔ کم‌ربطی برچسب می‌شود.",
  "اگر فقط یک سایت خارجی باز شود، قطعی فرض می‌شود. برای «وصل بودن» باید دست‌کم دو نشانی در دو کشور پاسخ معتبر بدهند.",
  "وصل شدن دوبارهٔ اینترنت بین‌الملل با حدود نیم دقیقه تأخیر فهمیده می‌شود؛ بررسی‌های همان نیم دقیقه ثبت شده‌اند.",
  "صفحه‌های داخلی هر سایت پس از ۱۴ روز و فقط در یک جست‌وجوی تازه دوباره خوانده می‌شوند. صفحهٔ اول هر سایت زودتر تازه می‌شود.",
  "اگر فیلترشکن روشن باشد، اینترنت بین‌الملل وصل به حساب می‌آید و چیزی ثبت نمی‌شود.",
];

export function ReportView() {
  const { status } = useEngine();
  const { data, error } = usePolled<ConnectionsAnswer>("/connections", {}, 5000);
  return (
    <>
      <PageTitle title="گزارش اتصال‌ها و محدودیت‌ها">
        هر اتصالی که این برنامه به بیرون از کامپیوتر شما برقرار می‌کند اینجا شمرده می‌شود.
      </PageTitle>
      {error && !data ? <Notice tone="bad">{error.message}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}
      {data ? (
        <div className="space-y-12">
          <section>
            <h2 className="font-bold">آزمون وضعیت اینترنت</h2>
            <p className="max-w-[72ch] text-sm text-soft">
              این تنها بسته‌هایی است که برنامه عمداً به خارج می‌فرستد، تقریباً هر نیم دقیقه یک بار: یک دست‌دادن امن (TLS) به نشانی ثابت، بدون پرسش DNS و
              بدون درخواست صفحه. اگر دست‌کم {fa(data.net.quorum)} تا گواهی معتبر بدهند، اینترنت بین‌الملل وصل است و کار
              متوقف می‌شود. آخرین آزمون: {ago(data.net.checked_at)}.
            </p>
            <div className="mt-3 grid gap-x-10 gap-y-6 md:grid-cols-2">
              <Probes title="نشانی‌های خارجی" rows={data.net.international} />
              <Probes title="DNSهای داخلی" rows={data.net.domestic} />
            </div>
          </section>

          <section>
            <h2 className="font-bold">خلاصهٔ اتصال‌ها</h2>
            {data.groups.length ? (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead className="text-soft">
                    <tr className="border-b border-line">
                      {["ابزار", "برای چه", "مقصد", "تعداد مقصد", "دفعات", "پاسخ‌گرفته"].map((head) => (
                        <th key={head} scope="col" className="py-2 pe-4 text-start font-medium">
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.groups.map((row) => (
                      <tr key={`${row.tool}${row.purpose}${row.zone}`} className="border-b border-line">
                        <td className="py-2 pe-4">
                          <span className="url">{row.tool}</span>
                        </td>
                        <td className="py-2 pe-4">{row.purpose}</td>
                        <td className={`py-2 pe-4 ${row.zone === "foreign" ? "font-semibold text-bad" : ""}`}>{ZONE[row.zone] ?? row.zone}</td>
                        <td className="py-2 pe-4 tabular-nums">{fa(row.hosts)}</td>
                        <td className="py-2 pe-4 tabular-nums">{fa(row.n)}</td>
                        <td className="py-2 pe-4 tabular-nums">{fa(row.ok)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-soft">هنوز هیچ اتصالی ثبت نشده است.</p>
            )}
            {data.groups.length ? (
              <p className="mt-2 max-w-[72ch] text-sm text-soft">
                «خارج از ایران» یعنی آزمون وضعیت اینترنت، یا دامنه‌ای از پایگاه که به نشانی خارجی اشاره می‌کند و امتحان شده
                است. «نامعلوم» یعنی ابزار نشانی مقصد را گزارش نکرده است.
              </p>
            ) : null}
          </section>

          {data.recent.length ? (
            <details>
              <summary className="w-fit font-bold">{fa(data.recent.length)} مقصد آخر</summary>
              <ul className="mt-2 divide-y divide-line text-sm">
                {data.recent.map((row) => (
                  <li key={`${row.tool}${row.purpose}${row.host}${row.ip}`} className="flex flex-wrap gap-x-4 py-1.5">
                    <span className="url font-medium">{row.host}</span>
                    {row.ip && row.ip !== row.host ? <span className="url text-soft">{row.ip}</span> : null}
                    <span className="text-soft">
                      {row.purpose}، {ZONE[row.zone] ?? row.zone}، {fa(row.n)} بار، {ago(row.last_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <section>
            <h2 className="font-bold">محدودیت‌ها</h2>
            <ul className="mt-2 max-w-[75ch] list-disc space-y-2 ps-5">
              {LIMITS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          {status ? (
            <section>
              <h2 className="font-bold">اجزای نصب‌شده</h2>
              <dl className="mt-2 max-w-xl divide-y divide-line text-sm">
                {(
                  [
                    ["dnsx", "پرسش از هر DNS داخلی", status.tools.dnsx],
                    ["httpx", "باز کردن و بررسی سایت‌ها", status.tools.httpx],
                    ["katana", "خواندن صفحه‌ها و پیوندها", status.tools.katana],
                    [
                      "Chromium",
                      status.browser_sandbox === false
                        ? "آخرین راه برای باز کردن سایت؛ این سیستم اجازهٔ sandbox نداد"
                        : "آخرین راه برای باز کردن سایت",
                      status.tools.browser,
                    ],
                    ["pyahocorasick", `برچسب‌زنی با ${fa(status.terms)} واژه`, status.terms > 0],
                  ] as const
                ).map(([name, use, there]) => (
                  <div key={name} className="flex flex-wrap items-baseline gap-x-4 py-2">
                    <dt className="w-32 font-medium">
                      <span className="url">{name}</span>
                    </dt>
                    <dd className="text-soft">{use}</dd>
                    <dd className={`ms-auto ${there ? "text-ok" : "text-bad"}`}>{there ? "نصب است" : "نصب نیست"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function Probes({ title, rows }: { title: string; rows: Probe[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <ul className="mt-1 divide-y divide-line text-sm">
          {rows.map((row) => (
            <li key={row.target} className="flex items-baseline gap-3 py-1.5">
              <span className="url">{row.target}</span>
              {row.place !== "DNS داخلی" ? <span className="text-soft">{row.place}</span> : null}
              <span className={`ms-auto whitespace-nowrap ${row.ok ? "text-ok" : "text-soft"}`}>{row.note}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-soft">در این وضعیت پرسیده نشد.</p>
      )}
    </div>
  );
}
