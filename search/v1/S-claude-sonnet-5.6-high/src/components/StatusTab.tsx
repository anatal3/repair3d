"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./shared";

type Log = { at: string; via: string; host: string; address: string; url: string; outcome: string };
type Full = {
  settings: Record<string, string | number | boolean | string[]>;
  systemResolvers: string[];
  systemResolverForeign: boolean;
  tools: { chromium: string | null; httpx: string | null; dnsx: string | null; katana: string | null; tagger: { ok: boolean; terms: number; error: string } };
  memoryLog: Log[];
  log: Log[];
};

const LABELS: Record<string, string> = {
  resolvers: "DNSها (داخلی یا system)",
  maxDepth: "حداکثر عمق",
  maxPages: "حداکثر صفحه در هر جستجو",
  maxPagesPerSite: "حداکثر صفحه از هر سایت",
  concurrency: "درخواست هم‌زمان",
  delayMs: "فاصله‌ی درخواست‌ها به یک سایت (ms)",
  timeoutMs: "مهلت اول (ms)",
  longTimeoutMs: "مهلت طولانی (ms)",
  slowMs: "آستانه‌ی «کند» (ms)",
  autoVerify: "بررسی خودکار پس‌زمینه",
  respectRobots: "رعایت robots.txt",
  renderJs: "مرورگر بدون‌سر",
  useExternalTools: "httpx / dnsx / katana",
};

export default function StatusTab() {
  const [data, setData] = useState<Full | null>(null);
  const [form, setForm] = useState<Record<string, string | boolean>>({});
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<Full>("/api/status?full"));
    } catch (e) {
      setMessage((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 6000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  if (!data) return <p className="text-sm text-stone-500">{message || "در حال بارگذاری…"}</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/settings", form);
      setForm({});
      setMessage("ذخیره شد.");
      load();
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  const { tools } = data;
  const rows: [string, string][] = [
    ["برچسب‌گذار (pyahocorasick)", tools.tagger.ok ? `${tools.tagger.terms} عبارت` : `غیرفعال: ${tools.tagger.error.slice(-120)}`],
    ["Chromium", tools.chromium ?? "نصب نیست"],
    ["httpx", tools.httpx ?? "نصب نیست"],
    ["dnsx", tools.dnsx ?? "نصب نیست"],
    ["katana", tools.katana ?? "نصب نیست"],
    ["DNS سیستم", data.systemResolvers.join("، ") + (data.systemResolverForeign ? " — خارجی است و استفاده نمی‌شود" : "")],
  ];
  const seen = new Set<string>();
  const log = [...data.memoryLog, ...data.log].filter((l) => {
    const key = `${new Date(l.at).getTime()}${l.via}${l.address}${l.url}`;
    return seen.has(key) ? false : !!seen.add(key);
  });

  return (
    <section className="space-y-4">
      <dl className="card grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[14rem_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-semibold">{k}</dt>
            <dd dir="auto" className="break-all text-stone-600">{v}</dd>
          </div>
        ))}
      </dl>
      <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
        {Object.entries(data.settings).map(([key, value]) =>
          typeof value === "boolean" ? (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={(form[key] as boolean) ?? value} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
              {LABELS[key] ?? key}
            </label>
          ) : (
            <label key={key} className="flex flex-col gap-1 text-sm">
              {LABELS[key] ?? key}
              <input className="field" dir="ltr" value={(form[key] as string) ?? String(Array.isArray(value) ? value.join(", ") : value)} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </label>
          ),
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button className="btn btn-primary" disabled={!Object.keys(form).length}>ذخیره تنظیمات</button>
          <span role="status" className="text-sm text-stone-600">{message}</span>
        </div>
      </form>
      <div className="card overflow-x-auto">
        <h2 className="mb-2 font-bold">همه‌ی اتصال‌های خروجی (آخرین موارد)</h2>
        <table className="w-full text-left text-xs" dir="ltr">
          <thead className="text-stone-500">
            <tr><th className="p-1">time</th><th className="p-1">via</th><th className="p-1">host</th><th className="p-1">address</th><th className="p-1">outcome</th></tr>
          </thead>
          <tbody>
            {log.slice(0, 200).map((l, i) => (
              <tr key={i} className="border-t border-stone-100" title={l.url}>
                <td className="p-1 whitespace-nowrap">{new Date(l.at).toLocaleTimeString("en-GB")}</td>
                <td className="p-1">{l.via}</td>
                <td className="p-1">{l.host}</td>
                <td className="p-1">{l.address}</td>
                <td className="p-1">{l.outcome}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!log.length && <p className="text-sm text-stone-500">هنوز اتصالی ثبت نشده است.</p>}
      </div>
    </section>
  );
}
