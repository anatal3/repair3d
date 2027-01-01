"use client";

import { useState, type FormEvent } from "react";
import { EngineError, post, usePolled } from "@/lib/client";
import { ago } from "@/lib/format";
import type { Override, Settings, SettingsAnswer } from "@/lib/types";
import { LimitFields, NumberField } from "./progress";
import { useEngine } from "./shell";
import { Button, Notice, PageTitle, Skeleton } from "./ui";

type NumberKey =
  | "workers" | "per_host_rate" | "parallel_checks" | "fast_timeout" | "crawl_timeout" | "long_timeout"
  | "browser_timeout" | "slow_ms" | "recheck_working_h" | "recheck_unknown_h";

const NUMBERS: { key: NumberKey; label: string; min: number; max: number }[] = [
  { key: "workers", label: "چند سایت هم‌زمان خوانده شود", min: 1, max: 16 },
  { key: "per_host_rate", label: "حداکثر درخواست در ثانیه برای هر سایت", min: 1, max: 10 },
  { key: "parallel_checks", label: "چند سایت هم‌زمان بررسی شود", min: 5, max: 200 },
  { key: "slow_ms", label: "از چند میلی‌ثانیه به بعد «کند» است", min: 1000, max: 60_000 },
  { key: "fast_timeout", label: "انتظار در تلاش اول (ثانیه)", min: 5, max: 60 },
  { key: "long_timeout", label: "انتظار در تلاش بلند (ثانیه)", min: 20, max: 300 },
  { key: "browser_timeout", label: "انتظار مرورگر (ثانیه)", min: 20, max: 300 },
  { key: "crawl_timeout", label: "انتظار هنگام خواندن صفحه‌ها (ثانیه)", min: 5, max: 120 },
  { key: "recheck_working_h", label: "بررسی دوبارهٔ سایت‌های سالم (ساعت)", min: 1, max: 720 },
  { key: "recheck_unknown_h", label: "بررسی دوبارهٔ سایت‌های نامشخص (ساعت)", min: 1, max: 720 },
];

type FlagKey = "background" | "use_browser" | "respect_robots" | "save_html" | "use_system_resolver";

const FLAGS: { key: FlagKey; label: string; hint: string }[] = [
  { key: "background", label: "بررسی خودکار در پس‌زمینه", hint: "هنگام قطعی، سایت‌های پایگاه آرام‌آرام بررسی می‌شوند." },
  { key: "use_browser", label: "مرورگر واقعی به‌عنوان آخرین راه", hint: "برای سایت‌هایی که فقط با جاوااسکریپت باز می‌شوند." },
  { key: "respect_robots", label: "رعایت robots.txt", hint: "صفحه‌ای که سایت خواسته خوانده نشود، خوانده نمی‌شود." },
  { key: "save_html", label: "ذخیرهٔ کد HTML صفحه‌ها", hint: "فضای بیشتری می‌گیرد. متن و پیوندها همیشه ذخیره می‌شوند." },
  { key: "use_system_resolver", label: "استفاده از DNS سیستم", hint: "فقط اگر نشانی آن داخل ایران یا در شبکهٔ محلی باشد." },
];

export function SettingsView() {
  const { data, error, refresh } = usePolled<SettingsAnswer>("/settings", {}, 60_000);
  return (
    <>
      <PageTitle title="تنظیمات">این بخش در فایل جداگانه‌ای ذخیره می‌شود و در هر وضعیتی قابل تغییر است.</PageTitle>
      {error && !data ? <Notice tone="bad">{error.message}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}
      {data ? <Form answer={data} onSaved={refresh} /> : null}
      <Overrides />
    </>
  );
}

function Form({ answer, onSaved }: { answer: SettingsAnswer; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Settings>(answer.settings);
  const [servers, setServers] = useState(answer.settings.resolvers.join("\n"));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const saved = await post<SettingsAnswer>("/settings", { ...draft, resolvers: servers.split(/[\s,]+/).filter(Boolean) });
      setDraft(saved.settings);
      setServers(saved.settings.resolvers.join("\n"));
      setMessage({ tone: "ok", text: "ذخیره شد." });
      await onSaved();
    } catch (failure) {
      setMessage({ tone: "bad", text: failure instanceof EngineError ? failure.message : "ذخیره نشد" });
    }
    setBusy(false);
  };

  return (
    <form onSubmit={save} className="space-y-10">
      <section>
        <h2 className="font-bold">محدودیت‌های جست‌وجوی عمیق</h2>
        <LimitFields value={draft} onChange={(limits) => setDraft({ ...draft, ...limits })} />
      </section>
      <section>
        <h2 className="font-bold">سرعت و زمان انتظار</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {NUMBERS.map((field) => (
            <NumberField
              key={field.key}
              label={field.label}
              min={field.min}
              max={field.max}
              value={draft[field.key]}
              onChange={(number) => setDraft({ ...draft, [field.key]: number })}
            />
          ))}
        </div>
      </section>
      <section>
        <h2 className="font-bold">رفتار</h2>
        <div className="mt-2 divide-y divide-line">
          {FLAGS.map((flag) => (
            <label key={flag.key} className="flex gap-3 py-3">
              <input
                type="checkbox"
                checked={draft[flag.key]}
                onChange={(event) => setDraft({ ...draft, [flag.key]: event.target.checked })}
                className="mt-1.5 size-5 shrink-0 accent-lapis"
              />
              <span>
                <span className="font-medium">{flag.label}</span>
                <span className="block text-sm text-soft">{flag.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </section>
      <section>
        <label className="block">
          <span className="block font-bold">DNSهای داخلی، هر خط یکی</span>
          <textarea
            dir="ltr"
            rows={8}
            value={servers}
            onChange={(event) => setServers(event.target.value)}
            className="url mt-2 w-full max-w-md rounded-lg border border-line bg-card p-3"
          />
        </label>
        <p className="max-w-[70ch] text-sm text-soft">
          همهٔ ابزارها فقط از این‌ها استفاده می‌کنند. نشانی بیرون از محدودهٔ ایران پذیرفته نمی‌شود.
          {answer.refused_resolvers.length ? (
            <>
              {" "}
              DNS سیستم شما (<span className="url">{answer.refused_resolvers.join(", ")}</span>) خارجی است و کنار گذاشته شده.
            </>
          ) : null}
        </p>
      </section>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-4 border-t border-line bg-paper px-4 py-3">
        <Button type="submit" look="primary" disabled={busy}>
          {busy ? "در حال ذخیره…" : "ذخیره"}
        </Button>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
    </form>
  );
}

const KINDS = { delete: "حذف شده", wrong_tag: "برچسب اشتباه", working: "باز می‌شود" };

function Overrides() {
  const { canWrite } = useEngine();
  const { data, refresh } = usePolled<Override[]>("/overrides", {}, 10_000);
  const [problem, setProblem] = useState("");
  const undo = async (id: number) => {
    setProblem("");
    try {
      await post(`/overrides/${id}/undo`);
      await refresh();
    } catch (failure) {
      setProblem(failure instanceof EngineError ? failure.message : "انجام نشد");
    }
  };
  return (
    <section className="mt-14">
      <h2 className="font-bold">تصمیم‌های شما</h2>
      <p className="max-w-[70ch] text-sm text-soft">همیشگی‌اند و بر نظر موتور مقدم‌اند. فقط خودتان می‌توانید برشان گردانید.</p>
      {problem ? <p role="alert" className="text-sm text-bad">{problem}</p> : null}
      {data?.length ? (
        <ul className="mt-2 divide-y divide-line">
          {data.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <span className="font-medium">{KINDS[item.kind]}</span>
              {item.tag ? <bdi>#{item.tag}</bdi> : null}
              <span className="url">{item.target}</span>
              <span className="text-sm text-soft">{ago(item.at)}</span>
              <Button small look="quiet" className="ms-auto" disabled={!canWrite} onClick={() => undo(item.id)}>
                برگرداندن
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-soft">هنوز تصمیمی ثبت نشده است.</p>
      )}
    </section>
  );
}
