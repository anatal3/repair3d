"use client";

import { type FormEvent, useState } from "react";
import { EngineError, postJson, useEngine } from "@/lib/client";
import { num } from "@/lib/format";
import type { SettingsAnswer } from "@/lib/types";
import { useStatus } from "./status-provider";

type Field = { key: string; label: string; help?: string; unit?: string };

const groups: { title: string; fields: Field[] }[] = [
  {
    title: "جست‌وجوی عمیق",
    fields: [
      { key: "max_depth", label: "بیشترین عمق", unit: "پیوند", help: "چند پیوند پشت سر هم دنبال شود." },
      { key: "max_pages_per_search", label: "سقف هر جست‌وجو", unit: "صفحه", help: "بعد از این تعداد می‌ایستد؛ با یک دکمه ادامه پیدا می‌کند." },
      { key: "max_pages_per_site", label: "سقف هر سایت", unit: "صفحه", help: "تا یک سایت بزرگ همه‌ی وقت را نگیرد." },
      { key: "stop_after_hits", label: "کافی است وقتی پیدا شد در", unit: "صفحه" },
      { key: "max_page_mb", label: "بزرگ‌ترین صفحه", unit: "مگابایت", help: "فهرست بعضی مخزن‌ها ده‌ها مگابایت است." },
    ],
  },
  {
    title: "رعایت حال سایت‌ها",
    fields: [
      { key: "per_host_per_second", label: "درخواست از هر سایت", unit: "در ثانیه" },
      { key: "wave_size", label: "صفحه‌های هم‌زمان", unit: "صفحه", help: "از سایت‌های مختلف، در هر نوبت." },
    ],
  },
  {
    title: "صبر برای سایت‌های کند",
    fields: [
      { key: "quick_timeout_s", label: "مهلت نگاه اول", unit: "ثانیه", help: "سایتی که در این مهلت باز نشود رد نمی‌شود؛ به صف تلاش طولانی می‌رود." },
      { key: "long_timeout_s", label: "مهلت تلاش طولانی", unit: "ثانیه" },
      { key: "browser_timeout_s", label: "مهلت مرورگر", unit: "ثانیه" },
      { key: "slow_ms", label: "برچسب «کند» از", unit: "میلی‌ثانیه" },
    ],
  },
];

const switches: Field[] = [
  { key: "auto_verify", label: "بررسی خودکار سایت‌ها در پس‌زمینه", help: "وقتی جست‌وجویی در جریان نیست، سایت‌های پایگاه یکی‌یکی بررسی می‌شوند." },
  { key: "respect_robots", label: "رعایت robots.txt", help: "بعضی مخزن‌های بسته خزنده‌ها را منع کرده‌اند. اگر خاموش کنید، صفحه‌های عمومی آن‌ها هم خوانده می‌شود." },
];

function Form({ data, reload }: { data: SettingsAnswer; reload: () => Promise<void> }) {
  const { recording } = useStatus();
  const [values, setValues] = useState(data.values);
  const [dns, setDns] = useState(data.extra_dns.join("\n"));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      await postJson("/settings", { ...values, extra_dns: dns });
      await reload();
      setNote({ ok: true, text: "ذخیره شد. جست‌وجوهای تازه با همین مقدارها اجرا می‌شوند." });
    } catch (cause) {
      setNote({ ok: false, text: cause instanceof EngineError ? cause.message : "ذخیره نشد." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <fieldset disabled={!recording || busy} className="space-y-10">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="text-lg font-bold">{group.title}</h2>
            <div className="mt-3 divide-y divide-line border-y border-line">
              {group.fields.map(({ key, label, help, unit }) => {
                const [low, high] = data.ranges[key] as [number, number];
                return (
                  <div key={key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
                    <label htmlFor={key} className="flex-1 basis-60">
                      {label}
                      {help && <span className="block text-sm text-muted">{help}</span>}
                    </label>
                    <span className="flex items-center gap-2">
                      <input
                        id={key}
                        type="number"
                        required
                        min={low}
                        max={high}
                        value={String(values[key])}
                        onChange={(event) => setValues({ ...values, [key]: event.target.valueAsNumber })}
                        className="field w-28 text-center"
                        dir="ltr"
                      />
                      <span className="w-20 text-sm text-muted">{unit}</span>
                      <span className="w-28 text-xs text-muted">پیش‌فرض {num(Number(data.defaults[key]))}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <section>
          <h2 className="text-lg font-bold">رفتار</h2>
          <div className="mt-3 space-y-4">
            {switches.map(({ key, label, help }) => (
              <label key={key} className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1.5 size-4 accent-accent"
                  checked={Boolean(values[key])}
                  onChange={(event) => setValues({ ...values, [key]: event.target.checked })}
                />
                <span>
                  {label}
                  <span className="block max-w-[65ch] text-sm text-muted">{help}</span>
                </span>
              </label>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">DNS داخلی بیشتر</h2>
          <label className="mt-2 block">
            <span className="text-sm text-muted">
              هر خط یک نشانی IP. قبل از DNSهای داخلی همراه برنامه پرسیده می‌شوند. DNSهای خارجی مثل 8.8.8.8 پذیرفته نمی‌شوند.
            </span>
            <textarea className="field mt-2 min-h-24 max-w-sm font-mono text-sm" dir="ltr" value={dns} onChange={(e) => setDns(e.target.value)} />
          </label>
        </section>
      </fieldset>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button className="btn btn-main px-6" disabled={!recording || busy}>
          {busy ? "در حال ذخیره…" : "ذخیره"}
        </button>
        {!recording && <p className="text-sm text-muted">تا بین‌الملل وصل است تنظیمات هم ذخیره نمی‌شود.</p>}
        {note && (
          <p role="status" className={`text-sm ${note.ok ? "text-ok" : "text-bad"}`}>
            {note.text}
          </p>
        )}
      </div>
    </form>
  );
}

export function SettingsView() {
  const { data, error, refresh } = useEngine<SettingsAnswer>("/settings");
  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="mb-8 text-2xl font-black">تنظیمات</h1>
      {error && !data && <p className="text-bad">{error.message}</p>}
      {!error && !data && <p className="text-muted">در حال خواندن…</p>}
      {data && <Form data={data} reload={refresh} />}
    </main>
  );
}
