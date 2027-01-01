"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ACTIVE, api, Button, JOB_LABEL, messageOf, Notice, num, Panel, when, type Gate, type Settings, type State } from "./shared";

export function JobsView({ state, refresh }: { state: State | null; refresh: () => void }) {
  const [error, setError] = useState("");
  const act = async (id: number, action: string) => {
    setError("");
    try { await api("job", { id, action }); refresh(); } catch (e) { setError(messageOf(e)); }
  };
  return (
    <div className="space-y-5">
      {error && <Notice tone="bad">{error}</Notice>}
      <Panel title="جستجوهای عمیق">
        {state && !state.jobs.length && <p className="text-muted">هنوز جستجوی عمیقی شروع نشده است.</p>}
        <ul className="divide-y divide-line">
          {state?.jobs.map((job) => (
            <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <b>«{job.query}»</b> — {JOB_LABEL[job.status] ?? job.status}
                <p className="text-[14px] text-muted">
                  {num(job.fetched)} صفحهٔ تازه از سقف {num(job.max_pages)} · {num(job.reused)} از نمایه · {num(job.failed)} باز نشد · {num(job.queued ?? 0)} در صف · یافته‌ها: {num(job.found)} · عمق {num(job.depth)}
                </p>
                {job.note && <p className="text-[14px] text-muted">{job.note}</p>}
              </div>
              <div className="flex gap-2">
                {ACTIVE.has(job.status) && <><Button onClick={() => act(job.id, "pause")}>توقف موقت</Button><Button onClick={() => act(job.id, "stop")}>پایان</Button></>}
                {["paused", "limit", "stopped"].includes(job.status) && <Button disabled={!state.gate.canWrite} onClick={() => act(job.id, "resume")}>ادامه</Button>}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

type Report = {
  connections: { kind: string; tool: string; target: string; address: string; outcome: string; count: number; last_at: number }[];
  connectionTotal: number; tools: Record<string, boolean>; browserError: string; browserSandbox: boolean | null;
  dictionary: { loaded: boolean; terms: number | null }; errors: string[]; gate: Gate;
  acceptance: { passed: number; total: number; ok: boolean; finishedAt: number; tests: { name: string; ok: boolean; seconds: number }[] } | null;
};

const LIMITS = [
  "آزمون‌ها با سایت‌های ساختگی روی همین دستگاه انجام شده‌اند؛ رفتار سایت‌های واقعی ایران و برتینا در زمان قطعی آزموده نشده است.",
  "برای تشخیص اینترنت بین‌المللی، حدود هر ۴۵ ثانیه یک دست‌دهی TLS با شش سایت خارجی (ویکی‌پدیا، دبیان، archive.org، CERN، OpenBSD و PostgreSQL) انجام می‌شود. این تنها تماس عمدی با خارج است. اگر فقط یکی باز باشد، فهرست سفید فرض می‌شود.",
  "اگر اینترنت بین‌المللی وسط خزش وصل شود، تا بررسی بعدی (حداکثر حدود یک دقیقه) ممکن است چند صفحه ثبت شده باشد.",
  "گواهی امنیتی سایت‌ها بررسی نمی‌شود تا گواهی منقضی باعث «خراب» اعلام شدن سایت نشود؛ مرورگر شما ممکن است هشدار بدهد.",
  "سایت‌های غیر ‎.ir که در فهرست نیستند، فقط اگر نشانی IP ایرانی داشته باشند باز می‌شوند.",
  "فایل‌ها دانلود نمی‌شوند؛ فقط نام و پیوندشان قابل جستجو است. متن داخل PDF و مانند آن جستجو نمی‌شود.",
];

export function ReportView() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = () => api<Report>("report").then(setReport).catch((e) => setError(messageOf(e)));
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);
  if (error && !report) return <Notice tone="bad">{error}</Notice>;
  if (!report) return <p className="text-muted">…</p>;
  return (
    <div className="space-y-5">
      <Panel title="آخرین بررسی اتصال">
        <p>{report.gate.message} <span className="text-muted">({when(report.gate.checkedAt)})</span></p>
        <ul className="mt-2 text-[14px]">
          {report.gate.probes.map((p, i) => <li key={i} className="url text-left"><span className={p.result === "ok" ? "text-good" : "text-muted"}>{p.result === "ok" ? "✓" : "✕"}</span> {p.role} · {p.host} {p.address} · {p.result}</li>)}
        </ul>
      </Panel>
      <Panel title="اتصال‌های خروجی">
        <p className="mb-2 text-[14px] text-muted">{num(report.connectionTotal)} اتصال ثبت شده؛ ۳۰۰ مورد آخر، گروه‌بندی‌شده. وقتی ثبت خاموش است، این فهرست فقط در حافظه می‌ماند و ذخیره نمی‌شود.</p>
        {report.connections.length ? (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-[13px]" dir="ltr">
              <thead className="sticky top-0 bg-white text-left"><tr>{["type", "tool", "target", "address / resolver", "outcome", "count"].map((h) => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{report.connections.map((c, i) => <tr key={i}><td className="px-2 py-1">{c.kind}</td><td className="px-2">{c.tool}</td><td className="px-2">{c.target}</td><td className="px-2">{c.address}</td><td className="px-2">{c.outcome}</td><td className="px-2">{c.count}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="text-muted">هنوز اتصالی ثبت نشده است.</p>}
      </Panel>
      <Panel title="ابزارها">
        <ul className="text-[14px]">
          {Object.entries(report.tools).map(([name, ok]) => <li key={name}><bdi>{name}</bdi>: <span className={ok ? "text-good" : "text-bad"}>{ok ? "آماده" : "در دسترس نیست"}</span></li>)}
          {report.browserError && <li className="url text-left text-bad">{report.browserError}</li>}
          {report.browserSandbox === false && <li className="text-warn">مرورگر پنهان بدون sandbox اجرا شده است، چون سیستم اجازهٔ آن را نداد.</li>}
          <li>فرهنگ برچسب‌ها: {report.dictionary.terms ? `${num(report.dictionary.terms)} واژه` : "هنگام اولین صفحه بارگذاری می‌شود"}</li>
        </ul>
      </Panel>
      {report.acceptance && (
        <Panel title={`آزمون پذیرش: ${num(report.acceptance.passed)} از ${num(report.acceptance.total)}`}>
          <details><summary className="cursor-pointer text-[14px] text-muted">اجرا در {when(report.acceptance.finishedAt)}</summary>
            <ul className="mt-2 text-[13px]" dir="ltr">{report.acceptance.tests.map((t) => <li key={t.name} className="text-left"><span className={t.ok ? "text-good" : "text-bad"}>{t.ok ? "✓" : "✕"}</span> {t.name} ({t.seconds}s)</li>)}</ul>
          </details>
        </Panel>
      )}
      <Panel title="محدودیت‌ها"><ul className="list-disc space-y-1 pe-2 ps-5">{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></Panel>
      {report.errors.length > 0 && <Panel title="خطاهای موتور"><pre className="url max-h-60 overflow-auto text-left text-[12px]">{report.errors.join("\n")}</pre></Panel>}
    </div>
  );
}

const FIELDS: [string, string][] = [
  ["depth", "عمق دنبال کردن پیوندها"], ["max_pages", "سقف صفحه در هر جستجو"], ["per_host_pages", "سقف صفحه از هر سایت"], ["stop_after", "توقف پس از چند صفحهٔ یافته"],
  ["host_delay", "فاصلهٔ درخواست‌ها به هر سایت (ثانیه)"], ["concurrency", "تعداد سایت هم‌زمان"], ["timeout", "مهلت پاسخ (ثانیه)"], ["rounds", "دورهای تلاش دوباره"],
  ["slow_seconds", "برچسب «کند» پس از (ثانیه)"], ["reuse_days", "صفحهٔ خوانده‌شده تا چند روز دوباره باز نشود"], ["recheck_minutes", "بررسی دوبارهٔ بی‌پاسخ‌ها پس از (دقیقه)"],
];
const SWITCHES: [string, string][] = [["background_verify", "بررسی خودکار سایت‌های پایگاه در پس‌زمینه"], ["respect_robots", "رعایت robots.txt سایت‌ها"]];

export function SettingsView({ state, refresh }: { state: State; refresh: () => void }) {
  const [form, setForm] = useState<Settings>(state.settings);
  const [message, setMessage] = useState<["good" | "bad", string] | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    try { setForm((await api<{ settings: Settings }>("settings", form)).settings); setMessage(["good", "ذخیره شد."]); refresh(); } catch (e) { setMessage(["bad", messageOf(e)]); }
  };
  return (
    <form onSubmit={save} className="space-y-5">
      <Panel title="جستجو و بررسی">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(([key, label]) => <label key={key} className="text-[14px]">{label}<input type="number" step="any" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 block w-full rounded-lg border border-line px-3 py-2" /></label>)}
        </div>
        <div className="mt-4 space-y-2">{SWITCHES.map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={Number(form[key]) === 1} onChange={(e) => setForm({ ...form, [key]: e.target.checked ? 1 : 0 })} className="size-4 accent-brand" />{label}</label>)}</div>
      </Panel>
      <Panel title="DNS داخلی">
        <input value={form.resolvers} onChange={(e) => setForm({ ...form, resolvers: e.target.value })} dir="ltr" aria-label="DNS" placeholder="178.22.122.100, 185.51.200.2" className="w-full rounded-lg border border-line px-3 py-2" />
        <p className="mt-2 text-[14px] text-muted">خالی یعنی DNS سیستم به‌همراه فهرست داخلی. DNSهای شناخته‌شدهٔ خارجی پذیرفته نمی‌شوند.</p>
        <p className="text-[14px]">در حال استفاده: <bdi className="url">{state.resolvers.join(", ")}</bdi></p>
      </Panel>
      {message && <Notice tone={message[0]}>{message[1]}</Notice>}
      <Button type="submit" kind="main" className="px-6 py-2.5">ذخیره</Button>
    </form>
  );
}
