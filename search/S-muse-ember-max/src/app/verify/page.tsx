"use client";

import { useEffect, useState } from "react";
import { api, faNum, faDate, Card, Btn, Empty } from "@/components/ui";

interface Job {
  id: number;
  scope: string;
  status: string;
  total: number;
  done: number;
  message: string | null;
  createdAt: string;
}

const SCOPE_FA: Record<string, string> = {
  unverified: "تأییدنشده‌ها",
  all: "همهٔ سایت‌ها",
  unreachable: "دسترس‌ناپذیرها و ناشناخته‌ها",
};

const STATUS_FA: Record<string, string> = {
  running: "در حال بررسی",
  paused: "متوقف",
  done: "پایان",
  cancelled: "لغو شده",
};

export default function VerifyPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [scope, setScope] = useState("unverified");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api("/api/verify");
    setJobs(data.jobs);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const start = async () => {
    setBusy(true);
    setMsg("");
    try {
      await api("/api/verify", { method: "POST", body: JSON.stringify({ scope }) });
      setMsg("بررسی گروهی شروع شد.");
      await load();
    } catch (e) {
      setMsg(`خطا: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const control = async (id: number, action: string) => {
    await api(`/api/verify/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">بررسی وضعیت</h1>
      {msg && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-zinc-300">
          {msg}
        </div>
      )}

      <Card title="بررسی گروهی">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-zinc-500 block mb-1">دامنهٔ بررسی</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            >
              {Object.entries(SCOPE_FA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <Btn variant="primary" onClick={start} disabled={busy}>
            شروع بررسی
          </Btn>
        </div>
        <div className="text-xs text-zinc-500 mt-3 leading-relaxed space-y-1">
          <p>
            اولویت: هرگز سایتی که باز می‌شود «مرده» گزارش نمی‌شود. تلاش‌ها: https و http، با و بدون
            www، چند DNS داخلی، مهلت‌های طولانی، سپس TLS آزاد.
          </p>
          <p>
            <b className="text-emerald-400">فعال:</b> محتوای خود سایت به هر شکل باز شود (حتی کند یا
            ناقص — برچسب «کند»/«ناقص» می‌خورد).{" "}
            <b className="text-amber-400">ناشناخته:</b> سرور پاسخ می‌دهد ولی محتوا خوانده نمی‌شود
            (ضدربات، کپچا، ورود، 403، خطای سرور).{" "}
            <b className="text-red-400">دسترس‌ناپذیر:</b> پس از همهٔ تلاش‌ها هیچ پاسخی نیست — نگه
            داشته می‌شود و دوباره بررسی می‌شود.{" "}
            <b className="text-purple-400">فیلترشده:</b> صفحه/آدرس فیلترینگ (10.10.34.0/24 یا iframe
            تزریقی) حتی با HTTP 200 — هرگز «فعال» شمرده نمی‌شود.
          </p>
          <p>
            دلیل، زمان بارگذاری و زمان هر بررسی در تاریخچه ذخیره می‌شود. «فعال دستی» بر موتور
            اولویت دارد.
          </p>
        </div>
      </Card>

      <Card title="کارهای بررسی">
        {jobs.length === 0 ? (
          <Empty text="هنوز کاری ثبت نشده است." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">دامنه</th>
                  <th className="text-right py-2 px-2">وضعیت</th>
                  <th className="text-right py-2 px-2">پیشرفت</th>
                  <th className="text-right py-2 px-2">زمان شروع</th>
                  <th className="text-right py-2 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => {
                  const pct =
                    j.total > 0 ? Math.round((j.done / j.total) * 100) : 0;
                  return (
                    <tr key={j.id} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                      <td className="py-2 px-2">{SCOPE_FA[j.scope] ?? j.scope}</td>
                      <td className="py-2 px-2 text-zinc-400">{STATUS_FA[j.status] ?? j.status}</td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2">
                          <div className="w-32 h-2 bg-zinc-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-amber-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs text-zinc-500">
                            {faNum(j.done)} / {faNum(j.total)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-zinc-500 text-xs">{faDate(j.createdAt)}</td>
                      <td className="py-2 px-2">
                        <div className="flex gap-1">
                          {j.status === "running" && (
                            <Btn onClick={() => control(j.id, "pause")}>توقف</Btn>
                          )}
                          {j.status === "paused" && (
                            <Btn variant="success" onClick={() => control(j.id, "resume")}>
                              ادامه
                            </Btn>
                          )}
                          {(j.status === "running" || j.status === "paused") && (
                            <Btn variant="danger" onClick={() => control(j.id, "cancel")}>
                              لغو
                            </Btn>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
