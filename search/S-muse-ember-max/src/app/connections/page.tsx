"use client";

import { useEffect, useState } from "react";
import { api, faNum, faDate, Card, Empty } from "@/components/ui";

interface Conn {
  id: number;
  url: string;
  resolver: string | null;
  purpose: string;
  status: number | null;
  ok: boolean;
  detail: string | null;
  createdAt: string;
}

const PURPOSE_FA: Record<string, string> = {
  verify: "بررسی",
  crawl: "خزش",
  bertina: "برتینا",
  import: "درون‌ریزی",
  gate: "گیت قطعی",
  asset: "دارایی",
};

export default function ConnectionsPage() {
  const [conns, setConns] = useState<Conn[]>([]);

  const load = async () => {
    const data = await api("/api/connections?limit=200");
    setConns(data.connections);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">گزارش اتصالات</h1>

      <Card title={`همهٔ اتصالات خروجی (${faNum(conns.length)} مورد آخر)`}>
        <p className="text-xs text-zinc-500 mb-3 leading-relaxed">
          هر اتصالی که این برنامه برقرار می‌کند — بررسی، خزش، برتینا، درون‌ریزی، دارایی‌ها و حتی
          بررسی گیت — اینجا ثبت می‌شود. هیچ اتصال پنهانی وجود ندارد.
        </p>
        {conns.length === 0 ? (
          <Empty text="هنوز اتصالی ثبت نشده است." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">هدف</th>
                  <th className="text-right py-2 px-2">URL</th>
                  <th className="text-right py-2 px-2">DNS استفاده‌شده</th>
                  <th className="text-right py-2 px-2">وضعیت</th>
                  <th className="text-right py-2 px-2">زمان</th>
                </tr>
              </thead>
              <tbody>
                {conns.map((c) => (
                  <tr key={c.id} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                    <td className="py-2 px-2 text-zinc-300">{PURPOSE_FA[c.purpose] ?? c.purpose}</td>
                    <td className="py-2 px-2 text-xs text-sky-400 break-all" dir="ltr">
                      {c.url}
                    </td>
                    <td className="py-2 px-2 text-[11px] text-zinc-500" dir="ltr">
                      {c.resolver ?? "—"}
                    </td>
                    <td className="py-2 px-2 text-xs">
                      {c.ok ? (
                        <span className="text-emerald-400">موفق {c.status ? `(${faNum(c.status)})` : ""}</span>
                      ) : (
                        <span className="text-red-400">
                          ناموفق {c.detail ? `(${c.detail})` : ""}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-zinc-500 text-xs">{faDate(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="محدودیت‌های صادقانه">
        <ul className="text-sm text-zinc-400 space-y-2 list-disc pr-5 leading-relaxed">
          <li>
            تجزیهٔ نتایج برتینا به ساختار HTML آن وابسته است؛ اگر برتینا قالبش را عوض کند، استخراج
            لینک ممکن است ناقص شود (در گزارش اتصالات دیده می‌شود).
          </li>
          <li>
            استخراج متن سبک است (حذف تگ‌ها و boilerplate) و به‌اندازهٔ trafilatura کامل نیست؛
            محتوای جاوااسکریپت‌محور (SPA) خوانده نمی‌شود چون مرورگر headless در باندل آفلاین نیست.
          </li>
          <li>
            تشخیص فیلترینگ بر اساس IPهای مسدود 10.10.34.34–36 و اثرهای صفحهٔ مسدود است؛ فیلترینگ
            در سطح IP یا TLS ممکن است از چشم موتور پنهان بماند و «ناشناخته» گزارش شود — هرگز «مرده»
            گزارش نمی‌شود.
          </li>
          <li>
            DNS داخلی ممکن است برای دامنه‌های خارجی پاسخ نادرست بدهد؛ به همین دلیل تلاش‌ها با چند
            DNS داخلی و هر دو طرح http/https انجام می‌شود.
          </li>
          <li>
            گیت قطعی بر اساس برقراری واقعی اتصال TCP به میزبان خارجی است؛ اگر شبکه‌ای «نیمه‌باز»
            باشد ممکن است تشخیص دیرهنگام رخ دهد. بررسی دستی در نوار بالا همیشه در دسترس است.
          </li>
          <li>
            خزش به robots.txt احترام می‌گذارد؟ نه به‌صورت کامل — نرخ محدود (تأخیر بین درخواست‌ها)
            رعایت می‌شود و فقط محتوای عمومی خوانده می‌شود؛ هیچ دور زدنی از ورود، کپچا یا ضدربات
            انجام نمی‌شود.
          </li>
        </ul>
      </Card>
    </div>
  );
}
