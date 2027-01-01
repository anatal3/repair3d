"use client";

import { useState, type FormEvent } from "react";
import { Failure, PageTitle, useShell } from "./shell";
import { fa, moment, useEngine } from "@/lib/client";

type Settings = Record<string, number | boolean | string[]>;
type Data = { settings: Settings; defaults: Settings; limits: Record<string, [number, number]> };
type Override = { kind: "delete" | "wrong_tag" | "mark_working"; scope: "url" | "domain"; target: string; tag: string; at: number };

const NUMBERS: [string, [string, string, string][]][] = [
  [
    "تا کجا بگردد",
    [
      ["max_depth", "بیشترین عمق", "چند پیوند پایین‌تر از نقطه‌ی شروع"],
      ["max_pages", "سقف صفحه در هر جست‌وجو", "پس از آن می‌ایستد و می‌توانید «عمیق‌تر بگرد» را بزنید"],
      ["max_pages_per_site", "سقف صفحه در هر سایت", "تا یک سایت بزرگ همه‌ی وقت را نگیرد"],
      ["stop_after_sites", "پس از پیدا شدن در چند سایت بایستد", ""],
    ],
  ],
  [
    "فشار روی سایت‌ها",
    [
      ["concurrency", "اتصال هم‌زمان در کل", ""],
      ["per_host", "اتصال هم‌زمان به هر سایت", ""],
      ["delay", "فاصله میان درخواست‌ها به هر سایت (ثانیه)", "اگر سایت کند شود، خودکار بیشتر می‌شود"],
    ],
  ],
  [
    "صبر",
    [
      ["slow_after", "از چند ثانیه به بعد «کند» است", ""],
      ["first_timeout", "صبر در دور سریع (ثانیه)", ""],
      ["patient_timeout", "صبر در دور صبورانه (ثانیه)", "هرچه بیشتر باشد، احتمال «بی‌پاسخ» خواندن یک سایت کند کمتر است"],
      ["browser_timeout", "صبر در مرورگر (ثانیه)", ""],
    ],
  ],
];
const SWITCHES: [string, string, string][] = [
  ["auto_verify", "بررسی خودکار سایت‌ها در پس‌زمینه", "سایت‌های تازه و آن‌هایی که وقت بررسی دوباره‌شان رسیده"],
  ["obey_robots", "رعایت robots.txt", "صفحه‌هایی که سایت خواسته خوانده نشوند، خوانده نمی‌شوند و تعدادشان گفته می‌شود"],
  ["use_bertina", "پرسیدن از برتینا", "برای هر واژه فقط یک صفحه‌ی نتیجه خوانده می‌شود. robots.txt برتینا از ربات‌ها خواسته به ‎/search‎ نروند؛ اگر نمی‌خواهید، خاموشش کنید"],
  ["use_system_resolver", "استفاده از دی‌ان‌اس سیستم", "اگر خارجی باشد، خودکار کنار گذاشته می‌شود"],
];
const KIND: Record<Override["kind"], string> = { delete: "حذف‌شده", wrong_tag: "برچسب اشتباه", mark_working: "باز می‌شود، به گفته‌ی شما" };

export function SettingsView() {
  const { data, error, refresh } = useEngine<Data>("/settings");
  return (
    <>
      <PageTitle>تنظیمات</PageTitle>
      {error && !data && <Failure error={error} />}
      {data && <Form key={JSON.stringify(data.settings)} data={data} onSaved={refresh} />}
      <Overrides />
    </>
  );
}

function Form({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const { send, canRecord } = useShell();
  const [values, setValues] = useState(data.settings);
  const set = (key: string, value: Settings[string]) => setValues((old) => ({ ...old, [key]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (await send("/settings", values, "تنظیمات ذخیره شد")) onSaved();
  };

  return (
    <form onSubmit={save} className="grid gap-10">
      {NUMBERS.map(([title, fields]) => (
        <fieldset key={title}>
          <legend className="mb-2 text-lg font-bold">{title}</legend>
          <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {fields.map(([key, label, note]) => {
              const [low, high] = data.limits[key];
              return (
                <div key={key} className="grid grid-cols-[minmax(0,1fr)_7rem] items-start gap-4">
                  <label htmlFor={key}>
                    {label}
                    {note && <span className="block text-sm leading-6 text-ink-2">{note}</span>}
                  </label>
                  <input id={key} type="number" dir="ltr" required min={low} max={high} step={key === "delay" ? 0.1 : 1} value={String(values[key])} onChange={(event) => set(key, event.target.valueAsNumber || 0)} className="field" />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-lg font-bold">رفتار</legend>
        {SWITCHES.map(([key, label, note]) => (
          <label key={key} className="flex max-w-[75ch] cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 shrink-0" checked={Boolean(values[key])} onChange={(event) => set(key, event.target.checked)} />
            <span>
              {label}
              <span className="block text-sm leading-6 text-ink-2">{note}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="max-w-md">
        <label htmlFor="resolvers" className="text-lg font-bold">
          سرورهای دی‌ان‌اس داخلی
        </label>
        <p className="text-sm text-ink-2">هر سرور در یک خط. سرور خارجی پذیرفته نمی‌شود و در صفحه‌ی اتصال‌ها گزارش می‌شود.</p>
        <textarea id="resolvers" dir="ltr" rows={8} className="field mt-2 font-mono" value={(values.resolvers as string[]).join("\n")} onChange={(event) => set("resolvers", event.target.value.split("\n"))} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-main" disabled={!canRecord}>
          ذخیره
        </button>
        <button type="button" className="btn" onClick={() => setValues(data.defaults)}>
          مقدارهای پیش‌فرض
        </button>
        {!canRecord && <span className="text-sm text-ink-2">فقط وقتی قطعی تأیید شده باشد ذخیره می‌شود.</span>}
      </div>
    </form>
  );
}

function Overrides() {
  const { data } = useEngine<{ overrides: Override[] }>("/overrides", 15000);
  if (!data) return null;
  return (
    <section className="mt-14 border-t border-line pt-6">
      <h2 className="text-lg font-bold">تصمیم‌های همیشگی شما</h2>
      {data.overrides.length === 0 ? (
        <p className="text-ink-2">هنوز سایتی را حذف نکرده‌اید و برچسبی را اشتباه ندانسته‌اید.</p>
      ) : (
        <>
          <p className="text-ink-2">{fa(data.overrides.length)} تصمیم. حذف و برچسب اشتباه برگشت ندارند.</p>
          <ul className="mt-2">
            {data.overrides.map((item, index) => (
              <li key={index} className="flex flex-wrap items-baseline gap-x-4 border-t border-line py-2 first:border-t-0">
                <span className="font-medium">
                  {KIND[item.kind]}
                  {item.tag && ` #${item.tag}`}
                </span>
                <span className="ltr break-all text-ink-2">{item.target}</span>
                <span className="text-sm text-ink-2">
                  {item.scope === "url" ? "این صفحه" : "کل سایت"}، {moment(item.at)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
