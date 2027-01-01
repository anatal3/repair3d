"use client";

import { useState } from "react";
import { EngineError, post } from "@/lib/client";
import { duration, fa, shortUrl } from "@/lib/format";
import type { LastSearch, Limits, LiveSearch } from "@/lib/types";
import { useEngine } from "./shell";
import { Button } from "./ui";

const FIELDS: { key: keyof Limits; label: string; min: number; max: number }[] = [
  { key: "max_depth", label: "حداکثر عمق پیوندها", min: 1, max: 30 },
  { key: "max_pages", label: "حداکثر صفحه در این جست‌وجو", min: 10, max: 200_000 },
  { key: "max_pages_per_site", label: "حداکثر صفحه از هر سایت", min: 5, max: 20_000 },
  { key: "stop_after_sites", label: "پس از یافتن در چند سایت بایستد", min: 1, max: 500 },
];

const STATE = { running: "در حال جست‌وجوی عمیق", paused: "نگه داشته شد", done: "جست‌وجو تمام شد", stopped: "متوقف شد" };
const TONE = { ok: "text-ok", warn: "text-warn", hit: "font-semibold text-lapis", info: "text-soft" };

export function Progress({ search, onChange }: { search: LiveSearch | LastSearch; onChange: () => void }) {
  const { active } = useEngine();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [limits, setLimits] = useState<Limits | null>(null);
  const { stats } = search;
  const found = stats.found_sites ?? stats.found_hosts.length;
  const running = search.state === "running";
  const events = "events" in search ? search.events : [];

  const send = async (action: "pause" | "resume" | "stop") => {
    setBusy(true);
    setProblem("");
    try {
      await post(`/search/${search.id}/${action}`, action === "resume" && limits ? { limits } : {});
      setLimits(null);
      onChange();
    } catch (error) {
      setProblem(error instanceof EngineError ? error.message : "انجام نشد");
    }
    setBusy(false);
  };

  const numbers = [
    ["صفحهٔ خوانده‌شده", fa(stats.pages)],
    ["سایت بررسی‌شده", fa(stats.sites)],
    ["پیدا شد در", `${fa(stats.found_pages)} صفحه از ${fa(found)} سایت`],
    ["عمیق‌ترین لایه", fa(stats.deepest)],
    ["زمان", duration(stats.seconds)],
  ];

  return (
    <section aria-label="پیشرفت جست‌وجو" className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          {running ? <span aria-hidden className="size-2.5 rounded-full bg-lapis pulse" /> : null}
          {STATE[search.state]}
        </h2>
        {search.message ? <p className="text-sm text-soft">{search.message}</p> : null}
        <div className="ms-auto flex gap-2">
          {running ? (
            <>
              <Button small disabled={busy} onClick={() => send("pause")}>
                نگه‌دار
              </Button>
              <Button small disabled={busy} onClick={() => send("stop")}>
                پایان
              </Button>
            </>
          ) : (
            <Button small look="primary" disabled={busy || !active} onClick={() => send("resume")}>
              {search.state === "paused" ? "ادامه" : "عمیق‌تر بگرد"}
            </Button>
          )}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-soft">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-soft">
        برتینا: {stats.bertina || "در انتظار پاسخ"}
        {stats.silent ? `، ${fa(stats.silent)} سایت در نوبت بررسی کامل است` : ""}
        {stats.robots ? `، ${fa(stats.robots)} صفحه به خواست خود سایت (robots.txt) خوانده نشد` : ""}
      </p>
      {problem ? <p role="alert" className="mt-2 text-sm text-bad">{problem}</p> : null}

      {events.length ? (
        <details className="mt-3 text-sm" open={running && !found}>
          <summary className="w-fit text-lapis">آنچه اکنون می‌گذرد</summary>
          <ul className="mt-2 space-y-0.5">
            {events.slice(0, 8).map((event, index) => (
              <li key={`${event.at}-${index}`} className="flex gap-2">
                <span className={`shrink-0 ${TONE[event.kind]}`}>{event.text}</span>
                {event.url ? <span className="url truncate text-soft" dir="ltr">{shortUrl(event.url)}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {!running ? (
        <details className="mt-3 text-sm">
          <summary className="w-fit text-lapis">محدودیت‌های ادامهٔ جست‌وجو</summary>
          <LimitFields value={limits ?? search.limits} onChange={setLimits} />
        </details>
      ) : null}
    </section>
  );
}

/** Whole number typed with Latin or Persian digits; an unusable value falls back on blur. */
export function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const type = (typed: string) => {
    const digits = typed.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0)).replace(/\D/g, "");
    setDraft(digits);
    if (digits) onChange(Number(digits));
  };
  const settle = () => {
    onChange(Math.min(max, Math.max(min, value)));
    setDraft(null);
  };
  return (
    <label className="block text-sm">
      <span className="text-soft">{label}</span>
      <input
        inputMode="numeric"
        dir="ltr"
        value={draft ?? String(value)}
        onChange={(event) => type(event.target.value)}
        onBlur={settle}
        className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-card px-3 text-base"
      />
      <span className="text-soft">
        از {fa(min)} تا {fa(max)}
      </span>
    </label>
  );
}

export function LimitFields({ value, onChange }: { value: Limits; onChange: (limits: Limits) => void }) {
  return (
    <div className="mt-3 grid gap-4 sm:grid-cols-2">
      {FIELDS.map((field) => (
        <NumberField
          key={field.key}
          label={field.label}
          min={field.min}
          max={field.max}
          value={value[field.key]}
          onChange={(number) => onChange({ ...value, [field.key]: number })}
        />
      ))}
    </div>
  );
}
