"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtTime } from "./api";
import type { StatusPayload } from "./ModeBanner";

interface Settings {
  resolvers: { name: string; servers: string[] }[];
  probeTargets: string[];
  probeTimeoutMs: number;
  httpTimeoutMs: number;
  httpLongTimeoutMs: number;
  slowThresholdMs: number;
  crawlMaxDepth: number;
  crawlMaxPages: number;
  perHostDelayMs: number;
  recheckIntervalHours: number;
  concurrency: number;
  toolsDir: string;
}

interface TestRun {
  pass: boolean;
  results: { name: string; pass: boolean; expected: string; got: string; detail?: string; ms: number }[];
  connections: { host: string; port: number | null; protocol: string; purpose: string; outcome: string | null; ms: number | null }[];
  note: string;
}

interface Conn {
  recent: { id: number; host: string; ip: string | null; port: number | null; protocol: string; purpose: string; resolver: string | null; outcome: string | null; ms: number | null; at: string }[];
  summary: { protocol: string; purpose: string; c: number }[];
}

const NUM_FIELDS: { key: keyof Settings; label: string }[] = [
  { key: "httpTimeoutMs", label: "زمان انتظار HTTP اول (ms)" },
  { key: "httpLongTimeoutMs", label: "زمان انتظار طولانی برای تلاش مجدد (ms)" },
  { key: "slowThresholdMs", label: "آستانهٔ «کند» (ms)" },
  { key: "crawlMaxDepth", label: "عمق پیش‌فرض جستجوی عمیق" },
  { key: "crawlMaxPages", label: "حداکثر صفحه در هر جستجوی عمیق" },
  { key: "perHostDelayMs", label: "فاصلهٔ ادب بین درخواست‌ها به یک میزبان (ms)" },
  { key: "recheckIntervalHours", label: "فاصلهٔ بازبینی پایه (ساعت)" },
  { key: "concurrency", label: "هم‌زمانی بررسی/خزش" },
  { key: "probeTimeoutMs", label: "زمان انتظار کاوش قطعی (ms)" },
];

export default function SettingsView() {
  const [s, setS] = useState<Settings | null>(null);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [resolversText, setResolversText] = useState("");
  const [probeText, setProbeText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [tests, setTests] = useState<TestRun | null>(null);
  const [testing, setTesting] = useState(false);
  const [conn, setConn] = useState<Conn | null>(null);
  const [overrides, setOverrides] = useState<{ id: number; kind: string; target: string; value: string | null; createdAt: string }[]>([]);
  const [sources, setSources] = useState<{ id: number; kind: string; url: string; label: string | null; lastExtractedAt: string | null; lastResult: string | null; linksFound: number }[]>([]);

  const load = useCallback(async () => {
    const [a, b, c, d, e] = await Promise.all([api<{ settings: Settings }>("/api/settings"), api<StatusPayload>("/api/status"), api<Conn>("/api/connections"), api<{ overrides: typeof overrides }>("/api/overrides"), api<{ sources: typeof sources }>("/api/sources")]);
    setS(a.settings);
    setResolversText(a.settings.resolvers.map((r) => `${r.name}: ${r.servers.join(", ")}`).join("\n"));
    setProbeText(a.settings.probeTargets.join("\n"));
    setStatus(b);
    setConn(c);
    setOverrides(d.overrides);
    setSources(e.sources);
  }, []);
  useEffect(() => {
    void load().catch((e) => setMsg(String(e.message)));
  }, [load]);

  const save = async () => {
    if (!s) return;
    const resolvers = resolversText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [name, rest] = l.split(":");
        return { name: name.trim(), servers: (rest ?? "").split(",").map((x) => x.trim()).filter(Boolean) };
      });
    const probeTargets = probeText.split("\n").map((l) => l.trim()).filter(Boolean);
    try {
      await api("/api/settings", { method: "POST", body: JSON.stringify({ ...s, resolvers, probeTargets }) });
      setMsg("ذخیره شد.");
      await load();
    } catch (e) {
      setMsg((e as { message: string }).message);
    }
  };

  const runTests = async () => {
    setTesting(true);
    setTests(null);
    try {
      setTests(await api<TestRun>("/api/tests/acceptance"));
    } catch (e) {
      setMsg((e as { message: string }).message);
    } finally {
      setTesting(false);
    }
  };

  const toggleScheduler = async () => {
    if (!status) return;
    await api("/api/settings", { method: "POST", body: JSON.stringify({ schedulerEnabled: !status.scheduler.enabled }) });
    await load();
  };

  const reextract = async (id: number) => {
    try {
      const r = await api<{ note: string }>("/api/sources", { method: "POST", body: JSON.stringify({ id }) });
      setMsg(r.note);
      await load();
    } catch (e) {
      setMsg((e as { message: string }).message);
    }
  };

  if (!s) return <div className="text-sm text-slate-500">در حال بارگذاری…</div>;
  return (
    <div className="space-y-6">
      {msg && <div className="rounded-lg bg-slate-50 p-2 text-sm">{msg}</div>}

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">آزمون‌های پذیرش (صفحات ساختگی محلی؛ هیچ‌چیز وارد پایگاه واقعی نمی‌شود)</h2>
        <button onClick={runTests} disabled={testing} className="mt-2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{testing ? "در حال اجرا (حدود ۳۰ ثانیه)…" : "اجرای آزمون‌ها"}</button>
        {tests && (
          <div className="mt-3 space-y-1 text-sm">
            <div className={`font-bold ${tests.pass ? "text-emerald-700" : "text-rose-700"}`}>{tests.pass ? "همهٔ آزمون‌ها قبول شد ✅" : "برخی آزمون‌ها رد شد ❌"}</div>
            {tests.results.map((r, i) => (
              <div key={i} className={`rounded-lg border p-2 ${r.pass ? "border-emerald-200" : "border-rose-300 bg-rose-50"}`}>
                <div>{r.pass ? "✅" : "❌"} {r.name} <span className="text-xs text-slate-500">({r.ms} ms)</span></div>
                <div className="text-xs text-slate-600">انتظار: <span className="ltr">{r.expected}</span> · نتیجه: <span className="ltr">{r.got}</span>{r.detail ? ` · ${r.detail}` : ""}</div>
              </div>
            ))}
            <details className="text-xs text-slate-600">
              <summary>اتصال‌های خروجی در این آزمون ({tests.connections.length})</summary>
              {tests.connections.map((c, i) => (
                <div key={i} className="ltr">{c.protocol} {c.host}:{c.port} {c.purpose} → {c.outcome} ({c.ms} ms)</div>
              ))}
            </details>
            <div className="text-xs text-slate-500">{tests.note}</div>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">وضعیت سامانه</h2>
        {status && (
          <div className="mt-2 grid gap-2 text-sm md:grid-cols-2">
            <div>حالت: <b>{status.connectivity.mode === "shutdown" ? "قطعی (ثبت فعال)" : "اتصال بین‌الملل (قفل)"}</b> · آخرین کاوش {fmtTime(status.connectivity.checkedAt)}</div>
            <div>کاوش قطعی: {status.connectivity.details.map((d) => `${d.target} ${d.reachable ? "✔" : "✘"}`).join(" · ")}</div>
            <div>ابزارهای خارجی: {Object.entries(status.tools).map(([k, v]) => `${k}: ${v ? "✔" : "— (Node fallback)"}`).join(" · ")}</div>
            <div>واژه‌نامهٔ برچسب‌گذاری: {status.dictionarySize} مدخل · برچسب‌های متمایز ثبت‌شده: {status.tagsDistinct}</div>
            <div>پایگاه اولیه: {status.seed.message || "—"}</div>
            <div>
              زمان‌بند بازبینی: {status.scheduler.enabled ? "فعال" : "غیرفعال"} {status.scheduler.busy ? "(مشغول)" : ""} · آخرین اجرا {fmtTime(status.scheduler.lastRun)}{" "}
              <button onClick={toggleScheduler} className="rounded border px-2 py-0.5 text-xs">{status.scheduler.enabled ? "غیرفعال کن" : "فعال کن"}</button>
            </div>
            <div className="ltr md:col-span-2 text-xs text-slate-500">resolvers: {status.resolvers.join(", ")}</div>
          </div>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">تنظیمات</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          {NUM_FIELDS.map((f) => (
            <label key={f.key} className="text-sm">
              {f.label}
              <input type="number" value={Number(s[f.key])} onChange={(e) => setS({ ...s, [f.key]: Number(e.target.value) })} className="ltr mt-1 w-full rounded-lg border px-2 py-1" />
            </label>
          ))}
          <label className="text-sm">
            پوشهٔ ابزارهای خارجی (httpx, dnsx, katana)
            <input value={s.toolsDir} onChange={(e) => setS({ ...s, toolsDir: e.target.value })} className="ltr mt-1 w-full rounded-lg border px-2 py-1" />
          </label>
          <label className="text-sm md:col-span-2">
            DNSهای داخلی (هر خط: نام: آی‌پی‌ها با کاما؛ «system» = DNS سیستم). هیچ DNS خارجی استفاده نمی‌شود.
            <textarea value={resolversText} onChange={(e) => setResolversText(e.target.value)} rows={6} className="ltr mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs" />
          </label>
          <label className="text-sm md:col-span-2">
            هدف‌های کاوش قطعی (IP:port؛ تنها اتصال خارجی عمدی برنامه، فقط TCP connect برای تشخیص قطعی)
            <textarea value={probeText} onChange={(e) => setProbeText(e.target.value)} rows={3} className="ltr mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs" />
          </label>
        </div>
        <button onClick={save} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">ذخیره</button>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">منابع کشف</h2>
        <p className="text-xs text-slate-500">فقط: پایگاه اولیه، پیوندهای صفحات راستی‌آزمایی‌شده، منابعی که شما اضافه می‌کنید و برتینا.</p>
        <div className="mt-2 space-y-1 text-sm">
          {sources.map((src) => (
            <div key={src.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
              <span className="rounded bg-slate-100 px-1.5 text-xs">{src.kind}</span>
              <span className="ltr">{src.url}</span>
              <span className="text-xs text-slate-500">{src.label} · {src.linksFound} پیوند · {fmtTime(src.lastExtractedAt)} · {src.lastResult ?? "هنوز استخراج نشده"}</span>
              {src.kind === "directory" && <button onClick={() => reextract(src.id)} className="rounded border px-2 py-0.5 text-xs">استخراج دوباره</button>}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">بازنویسی‌های دائمی شما ({overrides.length})</h2>
        <div className="mt-2 max-h-60 overflow-auto text-xs">
          {overrides.map((o) => (
            <div key={o.id} className="ltr">{o.kind} · {o.target} {o.value ? `· #${o.value}` : ""} · {fmtTime(o.createdAt)}</div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-bold">گزارش همهٔ اتصال‌های خروجی</h2>
        {conn && (
          <>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              {conn.summary.map((x, i) => (
                <span key={i} className="rounded bg-slate-100 px-2 py-0.5">{x.protocol}/{x.purpose}: {x.c}</span>
              ))}
            </div>
            <div className="mt-2 max-h-80 overflow-auto font-mono text-[11px] ltr">
              {conn.recent.map((c) => (
                <div key={c.id}>{new Date(c.at).toISOString()} {c.protocol} {c.host}{c.ip ? ` (${c.ip})` : ""}:{c.port ?? ""} [{c.purpose}] via {c.resolver ?? "-"} → {c.outcome} {c.ms != null ? `${c.ms}ms` : ""}</div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
