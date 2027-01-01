"use client";

import { useEffect, useState } from "react";
import { fa } from "@/lib/format";
import type { EgressRow } from "@/lib/types";
import { useShared } from "./shell";
import { Ago, field } from "./ui";

const TOOL: Record<string, string> = {
  guard: "آشکارساز قطعی", dns: "پرسش DNS", httpx: "بررسی سایت (httpx)", crawler: "خزنده (Scrapy)", browser: "مرورگر (Chromium)", katana: "katana",
};
const VERDICT = {
  shutdown: "اینترنت بین‌الملل قطع است و شبکهٔ داخلی کار می‌کند. ثبت فعال است.",
  international: "اینترنت بین‌الملل وصل است. ثبت بسته است.",
  offline: "نه خارج پاسخ می‌دهد و نه DNS داخلی. مشکل از شبکهٔ خودتان است.",
  starting: "نخستین آزمون هنوز تمام نشده است.",
  "engine-off": "موتور روشن نیست؛ اطلاعات زیر، اگر باشد، قدیمی است.",
};
const RESULT: Record<string, string> = {
  ok: "وصل شد", NOERROR: "پاسخ داد", NXDOMAIN: "نام ناشناخته", timeout: "بی‌پاسخ", refused: "رد شد", blocked: "جلویش گرفته شد",
  fail: "نرسید", "tls-cut": "قطع پس از نام سایت", "no-route": "بی‌مسیر",
};
const WHY: Record<string, string> = {
  "foreign-service": "سرویس خارجی", "foreign-ip": "نشانی خارج از ایران", "private-ip": "نشانی خصوصی", "filtered-dns": "نشانی فیلترینگ",
};

export function NetworkView() {
  const { overview: { guard } } = useShared();
  const [tool, setTool] = useState("");
  const [result, setResult] = useState("");
  const [rows, setRows] = useState<EgressRow[] | null>(null);

  useEffect(() => {
    let live = true;
    const load = async () => {
      const reply = await fetch(`/api/egress?${new URLSearchParams({ tool, result })}`, { cache: "no-store" }).catch(() => null);
      if (live && reply?.ok) setRows(await reply.json());
    };
    void load();
    const every = setInterval(load, 4000);
    return () => {
      live = false;
      clearInterval(every);
    };
  }, [tool, result]);

  return (
    <>
      <h1 className="font-display text-3xl">اتصال‌ها</h1>
      <p className="mt-1 max-w-3xl">{VERDICT[guard.state]}{guard.checkedAt > 0 && <span className="text-soft"> آخرین آزمون <Ago at={guard.checkedAt} />.</span>}</p>
      {guard.background && <p className="text-glass">{guard.background}…</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">نشانه‌های خارجی</h2>
          <p className="text-sm text-soft">
            فقط دست‌دادن TLS با نشانی ثابت و سنجش گواهی؛ چیزی درخواست نمی‌شود. اگر {fa(guard.anchorsNeeded)} تا پاسخ درست بدهند، اینترنت بین‌الملل وصل است.
          </p>
          <ul className="mt-3 border-t border-line">
            {guard.anchors.map((a) => (
              <li key={a.host} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-1.5">
                <bdi>{a.host}</bdi>
                <span className={a.ok ? "font-semibold text-saffron-ink" : "text-soft"}>{a.ok ? "رسید، گواهی معتبر" : a.note === "بی‌پاسخ" || a.note.startsWith("پاسخ") ? a.note : "نرسید"}</span>
              </li>
            ))}
          </ul>
          {guard.intercepted && <p className="mt-2 text-sm">در این شبکه چیزی به‌جای هر نشانی‌ای پاسخ TCP می‌دهد. برای همین فقط گواهی TLS ملاک است.</p>}
        </section>
        <section>
          <h2 className="text-lg font-semibold">DNS</h2>
          <p className="text-sm text-soft">همهٔ ابزارها فقط از این‌ها می‌پرسند. DNS خارجی، حتی اگر روی سیستم تنظیم شده باشد، کنار گذاشته می‌شود.</p>
          <ul className="mt-3 border-t border-line">
            {guard.resolvers.map((r) => (
              <li key={r.server} className="flex justify-between gap-4 border-b border-line py-1.5">
                <span className="latin">{r.server}</span>
                <span className={r.alive ? "text-glass" : "text-soft"}>{r.alive ? "پاسخ می‌دهد" : "بی‌پاسخ"}</span>
              </li>
            ))}
            {guard.rejected.map((r) => (
              <li key={r.server} className="flex justify-between gap-4 border-b border-line py-1.5">
                <span className="latin line-through">{r.server}</span>
                <span className="text-madder">خارجی است؛ استفاده نمی‌شود</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="text-lg font-semibold">هر اتصالی که از این برنامه خارج شده یا جلویش گرفته شده</h2>
        <div className="mt-3 grid max-w-xl grid-cols-2 gap-2">
          <select aria-label="ابزار" value={tool} onChange={(e) => setTool(e.target.value)} className={field}>
            <option value="">همهٔ ابزارها</option>
            {Object.entries(TOOL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select aria-label="نتیجه" value={result} onChange={(e) => setResult(e.target.value)} className={field}>
            <option value="">همهٔ نتیجه‌ها</option>
            <option value="ok">وصل‌شده</option>
            <option value="blocked">جلویش گرفته شد</option>
            <option value="fail">نرسید</option>
          </select>
        </div>
        {rows?.length === 0 && <p className="mt-5 text-soft">با این شرط اتصالی ثبت نشده است.</p>}
        {!!rows?.length && (
          <div className="mt-4 overflow-x-auto border border-line bg-pane">
            <table className="w-full min-w-[42rem] text-sm">
              <thead><tr className="border-b border-line text-start text-soft">{["زمان", "ابزار", "مقصد", "نشانی", "نتیجه"].map((h) => <th key={h} className="px-3 py-2 text-start font-normal">{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.t}-${i}`} className="border-b border-line/60 last:border-0">
                    <td className="px-3 py-1.5 whitespace-nowrap">{new Date(r.t).toLocaleTimeString("fa-IR")}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{TOOL[r.tool] ?? r.tool}</td>
                    <td className="px-3 py-1.5"><bdi className="break-all">{r.host}</bdi></td>
                    <td className="px-3 py-1.5"><bdi>{r.ip ? `${r.ip}:${r.port}` : ""}</bdi></td>
                    <td className={`px-3 py-1.5 ${r.result === "blocked" ? "text-madder" : r.result === "ok" || r.result === "NOERROR" ? "text-glass" : "text-soft"}`}>
                      {RESULT[r.result] ?? r.result}{r.result === "blocked" && WHY[r.note] && `: ${WHY[r.note]}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
