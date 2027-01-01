"use client";

import { useEffect, useState } from "react";
import { api, faNum, faDate, Card, Btn, Empty } from "@/components/ui";

interface FoundHit {
  url: string;
  title: string;
  snippet: string;
}

interface Job {
  id: number;
  term: string;
  status: string;
  depthLimit: number;
  pageLimit: number;
  pagesScanned: number;
  found: FoundHit[];
  message: string | null;
  createdAt: string;
}

const JOB_STATUS_FA: Record<string, string> = {
  running: "در حال خزش",
  paused: "متوقف",
  done: "پایان",
  cancelled: "لغو شده",
};

export default function SearchPage() {
  const [term, setTerm] = useState("");
  const [depth, setDepth] = useState(3);
  const [pageLimit, setPageLimit] = useState(200);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api("/api/search");
    setJobs(data.jobs);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const start = async () => {
    if (!term.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await api("/api/search", {
        method: "POST",
        body: JSON.stringify({ term: term.trim(), depth, pageLimit }),
      });
      setActiveId(r.jobId);
      setMsg("جستجو شروع شد. اول پایگاه داده، سپس برتینا و لینک‌های اولیه.");
      await load();
    } catch (e) {
      setMsg(`خطا: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const control = async (id: number, action: string) => {
    await api(`/api/search/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ action }),
    });
    await load();
  };

  const active = jobs.find((j) => j.id === activeId) ?? jobs[0];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">جستجوی عمیق</h1>
      {msg && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-zinc-300">
          {msg}
        </div>
      )}

      <Card title="جستجو">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-52">
            <label className="text-xs text-zinc-500 block mb-1">
              فقط عبارت جستجو را بنویسید (بدون پیشنهاد)
            </label>
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && start()}
              placeholder="مثلاً: pytorch"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 block mb-1">عمق خزش</label>
            <input
              type="number"
              min={0}
              max={10}
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              className="w-20 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-base"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 block mb-1">سقف صفحه</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={pageLimit}
              onChange={(e) => setPageLimit(Number(e.target.value))}
              className="w-28 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-base"
            />
          </div>
          <Btn variant="primary" onClick={start} disabled={busy || !term.trim()}>
            شروع جستجو
          </Btn>
        </div>
        <p className="text-xs text-zinc-500 mt-3 leading-relaxed">
          ترتیب: جستجو در پایگاه داده (پاسخ فوری) ← برتینا ← لینک‌های اولیه.
          هر نتیجه باز می‌شود و لینک‌های داخل آن تا رسیدن به عبارت دنبال می‌شوند.
          حین خزش، همهٔ صفحات دیده‌شده ایندکس و برچسب‌گذاری می‌شوند تا جستجوی بعدی فوری باشد.
          هرگز ادعا نمی‌شود سایتی عبارت را ندارد، فراتر از صفحات اسکن‌شده.
        </p>
      </Card>

      {active && (
        <Card
          title={`نتیجهٔ «${active.term}» — ${JOB_STATUS_FA[active.status] ?? active.status}`}
          action={
            <div className="flex gap-2">
              {active.status === "running" && (
                <Btn onClick={() => control(active.id, "pause")}>توقف موقت</Btn>
              )}
              {active.status === "paused" && (
                <Btn variant="success" onClick={() => control(active.id, "resume")}>
                  ادامه
                </Btn>
              )}
              {(active.status === "running" || active.status === "paused") && (
                <Btn variant="danger" onClick={() => control(active.id, "cancel")}>
                  لغو
                </Btn>
              )}
            </div>
          }
        >
          <div className="text-sm text-zinc-400 mb-3">
            صفحات اسکن‌شده: <span className="text-zinc-100 font-bold">{faNum(active.pagesScanned)}</span>
            {" / "}
            {faNum(active.pageLimit)}
            {active.message && (
              <span className="mr-3 text-zinc-500" dir="ltr">
                {active.message}
              </span>
            )}
          </div>
          {active.found.length > 0 ? (
            <div className="space-y-2">
              {active.found.map((f, i) => (
                <div key={i} className="bg-emerald-950/30 border border-emerald-900 rounded-xl p-3">
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline text-sm break-all"
                    dir="ltr"
                  >
                    {f.url}
                  </a>
                  {f.title && <div className="text-xs text-zinc-400 mt-1">{f.title}</div>}
                  <div className="text-xs text-zinc-500 mt-1 leading-relaxed">{f.snippet}</div>
                </div>
              ))}
            </div>
          ) : active.status === "done" ? (
            <Empty
              text={`«${active.term}» در ${faNum(active.pagesScanned)} صفحهٔ اسکن‌شده یافت نشد.`}
            />
          ) : (
            <Empty text="در حال خزش…" />
          )}
        </Card>
      )}

      <Card title="جستجوهای قبلی">
        {jobs.length === 0 ? (
          <Empty text="هنوز جستجویی انجام نشده است." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">عبارت</th>
                  <th className="text-right py-2 px-2">وضعیت</th>
                  <th className="text-right py-2 px-2">اسکن‌شده</th>
                  <th className="text-right py-2 px-2">یافته‌ها</th>
                  <th className="text-right py-2 px-2">زمان</th>
                  <th className="text-right py-2 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                    <td className="py-2 px-2 font-bold">{j.term}</td>
                    <td className="py-2 px-2 text-zinc-400">{JOB_STATUS_FA[j.status] ?? j.status}</td>
                    <td className="py-2 px-2 text-zinc-400">{faNum(j.pagesScanned)}</td>
                    <td className="py-2 px-2 text-zinc-400">{faNum(j.found.length)}</td>
                    <td className="py-2 px-2 text-zinc-500 text-xs">{faDate(j.createdAt)}</td>
                    <td className="py-2 px-2">
                      <div className="flex gap-1">
                        <Btn onClick={() => setActiveId(j.id)}>نمایش</Btn>
                        {j.status === "running" && (
                          <Btn onClick={() => control(j.id, "pause")}>توقف</Btn>
                        )}
                        {j.status === "paused" && (
                          <Btn variant="success" onClick={() => control(j.id, "resume")}>
                            ادامه
                          </Btn>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
