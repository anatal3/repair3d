"use client";

import { useState } from "react";
import type { OverrideRow } from "@/lib/types";
import { useShared } from "./shell";
import { Button, button, field, tagText } from "./ui";

type Values = Record<string, unknown>;

const GROUPS: { title: string; note?: string; items: [key: string, label: string, unit?: string][] }[] = [
  {
    title: "کاوش عمیق",
    note: "پیش‌فرض هر جستجوی تازه. در صفحهٔ جستجو هم برای همان واژه قابل تغییر است.",
    items: [
      ["max_depth", "بیشترین عمق پیوند"],
      ["max_pages", "بیشترین تعداد صفحه"],
      ["max_pages_per_site", "بیشترین صفحه از هر سایت"],
      ["stop_after_hits", "توقف پس از چند نتیجه"],
    ],
  },
  {
    title: "ملایمت با سایت‌ها",
    items: [
      ["crawl_delay", "فاصلهٔ درخواست‌ها به یک سایت", "ثانیه"],
      ["per_host_concurrency", "درخواست هم‌زمان به یک سایت"],
      ["crawl_concurrency", "درخواست هم‌زمان در کل"],
    ],
  },
  {
    title: "بررسی سایت‌ها",
    note: "مهلت کوتاه‌تر، سایت‌های کند را به‌اشتباه «بی‌پاسخ» نشان می‌دهد.",
    items: [
      ["probe_timeout", "مهلت دور نخست", "ثانیه"],
      ["probe_timeout_long", "مهلت دور دوم", "ثانیه"],
      ["browser_timeout", "مهلت مرورگر", "ثانیه"],
      ["slow_ms", "«کند» یعنی بیش از", "میلی‌ثانیه"],
      ["recheck_hours_working", "بازبینی کارکننده‌ها هر", "ساعت"],
      ["recheck_hours_unknown", "بازبینی نامشخص‌ها هر", "ساعت"],
      ["recheck_minutes_unreachable", "نخستین بازبینی بی‌پاسخ‌ها پس از", "دقیقه"],
    ],
  },
];
const TOGGLES: [key: string, label: string][] = [
  ["background_verify", "وقتی کاری نیست، سایت‌های بررسی‌نشده را آرام بررسی کن"],
  ["obey_robots", "خواستهٔ سایت‌ها در robots.txt را رعایت کن"],
  ["use_system_resolvers", "از DNS سیستم هم استفاده کن، اگر داخلی باشد"],
];
const LISTS: [key: string, label: string, note: string][] = [
  ["resolvers", "DNSهای داخلی", "هر کدام در یک خط. نشانی‌های خارج از ایران خودبه‌خود کنار گذاشته می‌شوند."],
  ["allow_private", "محدوده‌های خصوصی مجاز", "اگر سایتی در شبکهٔ ملی نشانی 10.x دارد، محدوده‌اش را بنویسید؛ مثلاً 10.20.0.0/16"],
];
const DECISION = { delete: "حذف", wrong_tag: "برچسب نادرست", working: "کارکننده است" };

export function SettingsView({ initial, decisions }: { initial: Values; decisions: OverrideRow[] }) {
  const { act, say, locked } = useShared();
  const [values, setValues] = useState(initial);
  const [rows, setRows] = useState(decisions);
  const set = (key: string, value: unknown) => setValues((v) => ({ ...v, [key]: value }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (await act("/api/settings", "PUT", values)) say("ذخیره شد. موتور با تنظیمات تازه دوباره راه می‌افتد و کارهای نیمه‌تمام را ادامه می‌دهد.");
  };
  const undo = async (id: number) => {
    if (await act(`/api/overrides?id=${id}`, "DELETE")) setRows((all) => all.filter((r) => r.id !== id));
  };
  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form onSubmit={save} className="space-y-9">
        <h1 className="font-display text-3xl">تنظیمات</h1>
        {GROUPS.map((group) => (
          <fieldset key={group.title}>
            <legend className="text-lg font-semibold">{group.title}</legend>
            {group.note && <p className="text-sm text-soft">{group.note}</p>}
            <div className="mt-2 border-t border-line">
              {group.items.map(([key, label, unit]) => (
                <label key={key} className="grid grid-cols-[minmax(0,1fr)_7rem_4.5rem] items-center gap-3 border-b border-line py-2">
                  {label}
                  <input type="number" step={key === "crawl_delay" ? 0.1 : 1} min={0} value={String(values[key] ?? "")} onChange={(e) => set(key, e.target.value)} className={field} />
                  <span className="text-sm text-soft">{unit}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset>
          <legend className="text-lg font-semibold">رفتار</legend>
          {TOGGLES.map(([key, label]) => (
            <label key={key} className="flex min-h-10 items-center gap-3">
              <input type="checkbox" checked={Boolean(values[key])} onChange={(e) => set(key, e.target.checked)} className="size-4 accent-[var(--glass)]" />
              {label}
            </label>
          ))}
        </fieldset>
        {LISTS.map(([key, label, note]) => (
          <div key={key}>
            <label htmlFor={key} className="text-lg font-semibold">{label}</label>
            <p className="text-sm text-soft">{note}</p>
            <textarea id={key} dir="ltr" rows={key === "resolvers" ? 7 : 2} className={`${field} mt-2 py-2`}
              value={((values[key] as string[]) ?? []).join("\n")} onChange={(e) => set(key, e.target.value.split("\n"))} />
          </div>
        ))}
        <button className={`${button("solid")} px-8`}>ذخیره</button>
      </form>
      <section>
        <h2 className="text-lg font-semibold">تصمیم‌های شما</h2>
        <p className="text-sm text-soft">موتور هیچ‌وقت این‌ها را تغییر نمی‌دهد. فقط خودتان می‌توانید لغوشان کنید.</p>
        {rows.length === 0 && <p className="mt-3">هنوز چیزی را حذف یا اصلاح نکرده‌اید.</p>}
        <ul className="mt-3 border-t border-line">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
              <span className="min-w-0">
                <span className="text-sm text-soft">{DECISION[r.kind]}{r.tag && <> <bdi>{tagText(r.tag)}</bdi></>}</span>
                <span className="latin block break-all">{r.target}</span>
              </span>
              <Button look="quiet" disabled={locked} onClick={() => undo(r.id)}>لغو</Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
