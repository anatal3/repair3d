"use client";

import type { ReactNode } from "react";
import { Failure, PageTitle, useShell } from "./shell";
import { ago, fa, useEngine } from "@/lib/client";

type Row = { tool: string; host: string; ip: string; port: number; outcome: string; where: string };
type Data = {
  recent: (Row & { at: number; bytes: number })[];
  stored: (Row & { hits: number; bytes: number; last_at: number })[];
  totals: { outcome: string; hits: number; hosts: number }[];
  resolvers: { server: string; asked: number; answered: number }[];
  refusedResolvers: string[];
  foreignProbes: { host: string; ips: string[] }[];
  domesticProbes: string[];
  blocked: string[];
};

const OUTCOME: Record<string, string> = {
  connected: "وصل شد",
  refused: "سرور نپذیرفت",
  "no answer": "پاسخ نداد",
  "broken off": "میانه قطع شد",
  "connect-failed": "وصل نشد",
  "dns-no-answer": "نشانی پیدا نشد",
  "dns-filtered": "به صفحه‌ی فیلترینگ می‌رفت",
  "gate-closed": "جلویش گرفته شد: قطعی تأیید نشده",
  "blocked-foreign-service": "جلویش گرفته شد: سرویس خارجی",
  "foreign-asset": "جلویش گرفته شد: فایل از سرور خارجی",
  "private-address": "جلویش گرفته شد: نشانی خصوصی",
  "incomplete-name": "جلویش گرفته شد: نام ناقص",
  answered: "دی‌ان‌اس پاسخ داد",
};
const WHERE: Record<string, string> = { iran: "ایران", foreign: "خارج", local: "شبکه‌ی خودتان", "": "" };
const TOOL: Record<string, string> = { gate: "سنجش شبکه", httpx: "httpx", katana: "katana", browser: "مرورگر", crawler: "خزنده" };

export function ConnectionsView() {
  const { status } = useShell();
  const { data, error } = useEngine<Data>("/connections", 5000);
  const gate = status?.gate;
  const rows = data?.recent.length ? data.recent : [];

  return (
    <>
      <PageTitle note="همه‌ی ابزارها فقط از یک دروازه‌ی محلی به سایت‌ها وصل می‌شوند و هر اتصال همان‌جا ثبت می‌شود. تنها پرسش‌های دی‌ان‌اس‌اند که مستقیم به سرورهای همین صفحه می‌روند.">
        اتصال‌ها
      </PageTitle>
      {error && !data && <Failure error={error} />}
      {data && (
        <div className="grid gap-10">
          <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
            <Block title="تنها تماس با خارج">
              <p>
                برای فهمیدن اینکه اینترنت بین‌الملل قطع است، راهی جز امتحان کردن نیست. هر بار با این {fa(data.foreignProbes.length)} سرور فقط
                یک دست‌دادن امن انجام می‌شود و هیچ صفحه‌ای خواسته نمی‌شود. اگر دو تا پاسخ بدهند، برنامه خاموش می‌ماند.
              </p>
              <ul className="mt-3 grid gap-1">
                {data.foreignProbes.map((probe) => (
                  <li key={probe.host} className="flex justify-between gap-4">
                    <span className="ltr">{probe.host}</span>
                    <span className="text-sm text-ink-2">{gate?.foreign_ok?.includes(probe.host) ? "پاسخ داد" : "پاسخ نداد"}</span>
                  </li>
                ))}
              </ul>
            </Block>
            <Block title="دی‌ان‌اس">
              <p>نام سایت‌ها هم‌زمان از همه‌ی این سرورها پرسیده می‌شود. سرور خارجی به هیچ شکلی پذیرفته نمی‌شود.</p>
              <ul className="mt-3 grid gap-1">
                {data.resolvers.map(({ server, asked, answered }) => (
                  <li key={server} className="flex justify-between gap-4">
                    <span className="ltr">{server}</span>
                    <span className="text-sm text-ink-2">
                      {asked ? `${fa(answered)} پاسخ از ${fa(asked)} پرسش` : "هنوز پرسیده نشده"}
                    </span>
                  </li>
                ))}
              </ul>
              {data.refusedResolvers.length > 0 && (
                <p className="mt-3 border-s-4 border-anar ps-3">
                  کنار گذاشته شد، چون داخلی نیست: <span className="ltr">{data.refusedResolvers.join(", ")}</span>
                </p>
              )}
            </Block>
          </div>

          {data.totals.length > 0 && (
            <Block title="جمع ثبت‌شده در این قطعی">
              <dl className="flex flex-wrap gap-x-8 gap-y-2">
                {data.totals.map((total) => (
                  <div key={total.outcome}>
                    <dt className="text-sm text-ink-2">{OUTCOME[total.outcome] ?? total.outcome}</dt>
                    <dd className="font-bold">{fa(total.hits)}</dd>
                  </div>
                ))}
              </dl>
            </Block>
          )}

          <Block title="تازه‌ترین اتصال‌ها">
            {rows.length === 0 ? (
              <p className="text-ink-2">از زمان روشن شدن موتور، اتصالی نبوده است.</p>
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[42rem] text-[0.95rem]">
                  <thead className="text-start text-sm text-ink-2">
                    <tr>
                      {["سایت", "نشانی", "کجا", "ابزار", "نتیجه", "زمان"].map((name) => (
                        <th key={name} scope="col" className="border-b border-line py-2 pe-4 text-start font-medium">
                          {name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 80).map((row, index) => (
                      <tr key={`${row.at}-${index}`} className="border-b border-line align-baseline">
                        <td className="max-w-64 truncate py-1.5 pe-4 text-start">
                          <span className="ltr">{row.host}</span>
                        </td>
                        <td className="pe-4 text-start">
                          <span className="ltr">{row.ip ? `${row.ip}:${row.port}` : ""}</span>
                        </td>
                        <td className={`pe-4 ${row.where === "foreign" ? "font-bold text-anar" : ""}`}>{WHERE[row.where] ?? ""}</td>
                        <td className="pe-4">{TOOL[row.tool] ?? row.tool}</td>
                        <td className="pe-4">{OUTCOME[row.outcome] ?? row.outcome}</td>
                        <td className="whitespace-nowrap text-ink-2">{ago(row.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Block>

          <details>
            <summary className="text-lg font-bold">سرویس‌هایی که همیشه جلویشان گرفته می‌شود</summary>
            <p className="ltr mt-2 block max-w-[80ch] leading-7">{data.blocked.join("  ")}</p>
          </details>
        </div>
      )}
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="mb-1 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
