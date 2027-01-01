"use client";

import { useEffect, useState } from "react";
import {
  api,
  faNum,
  faDate,
  Card,
  Btn,
  StatusBadge,
  Empty,
  STATUS_FA,
} from "@/components/ui";

interface Site {
  id: number;
  url: string;
  domain: string;
  status: string;
  reason: string | null;
  lastCheckedAt: string | null;
  lastLoadMs: number | null;
  isSlow: boolean;
  isIncomplete: boolean;
  manualWorking: boolean;
  source: string;
}

export default function SitesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [listText, setListText] = useState("");
  const [dirUrl, setDirUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [siteTags, setSiteTags] = useState<Record<number, { keyword: string }[]>>({});

  const load = async () => {
    const params = new URLSearchParams({ limit: "200" });
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    const data = await api(`/api/sites?${params}`);
    setSites(data.sites);
  };

  useEffect(() => {
    load();
  }, [status]);

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    setBusy(true);
    setMsg("");
    try {
      await fn();
      setMsg(okMsg);
      await load();
    } catch (e) {
      setMsg(`خطا: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const addUrl = () =>
    run(async () => {
      await api("/api/sites", {
        method: "POST",
        body: JSON.stringify({ url: newUrl }),
      });
      setNewUrl("");
    }, "سایت اضافه شد (تأییدنشده).");

  const importList = () =>
    run(async () => {
      const r = await api("/api/import", {
        method: "POST",
        body: JSON.stringify({ type: "list", text: listText }),
      });
      setListText("");
      setMsg(`درون‌ریزی انجام شد: ${faNum(r.added)} اضافه، ${faNum(r.skipped)} تکراری.`);
    }, "");

  const importDir = () =>
    run(async () => {
      const r = await api("/api/import", {
        method: "POST",
        body: JSON.stringify({ type: "directory", url: dirUrl }),
      });
      setDirUrl("");
      setMsg(`از دایرکتوری ${faNum(r.total)} لینک استخراج شد: ${faNum(r.added)} اضافه.`);
    }, "");

  const act = (id: number, action: string, extra?: Record<string, unknown>) =>
    run(async () => {
      await api(`/api/sites/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, ...extra }),
      });
    }, "انجام شد.");

  const toggleTags = async (id: number) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (!siteTags[id]) {
      const data = await api(`/api/sites/${id}`);
      setSiteTags((s) => ({ ...s, [id]: data.tags }));
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">پایگاه داده سایت‌ها</h1>
      {msg && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-zinc-300">
          {msg}
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-3">
        <Card title="افزودن URL">
          <div className="flex gap-2">
            <input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="example.ir"
              dir="ltr"
              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-left"
            />
            <Btn variant="primary" onClick={addUrl} disabled={busy || !newUrl}>
              افزودن
            </Btn>
          </div>
          <p className="text-xs text-zinc-500 mt-2">همهٔ ورودی‌ها با وضعیت «تأییدنشده» شروع می‌شوند.</p>
        </Card>

        <Card title="درون‌ریزی فهرست (دامنه‌ها)">
          <textarea
            value={listText}
            onChange={(e) => setListText(e.target.value)}
            placeholder={"دامنه‌ها را خط‌به‌خط بچسبانید…\n# قالب فهرست‌های گیت‌هاب هم پشتیبانی می‌شود"}
            dir="ltr"
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-left h-24"
          />
          <div className="mt-2">
            <Btn onClick={importList} disabled={busy || !listText}>
              درون‌ریزی
            </Btn>
          </div>
        </Card>

        <Card title="صفحهٔ دایرکتوری">
          <div className="flex gap-2">
            <input
              value={dirUrl}
              onChange={(e) => setDirUrl(e.target.value)}
              placeholder="https://…"
              dir="ltr"
              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-left"
            />
            <Btn onClick={importDir} disabled={busy || !dirUrl}>
              استخراج لینک‌ها
            </Btn>
          </div>
          <p className="text-xs text-zinc-500 mt-2">
            لینک‌های صفحه به‌صورت خودکار استخراج و اضافه می‌شوند.
          </p>
        </Card>
      </div>

      <Card
        title={`سایت‌ها (${faNum(sites.length)})`}
        action={
          <div className="flex gap-2 items-center">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm"
            >
              <option value="">همهٔ وضعیت‌ها</option>
              {Object.entries(STATUS_FA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="جستجو در URL…"
              dir="ltr"
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm w-40 text-left"
            />
            <Btn onClick={load}>اعمال</Btn>
          </div>
        }
      >
        {sites.length === 0 ? (
          <Empty text="سایتی یافت نشد." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">URL</th>
                  <th className="text-right py-2 px-2">وضعیت</th>
                  <th className="text-right py-2 px-2">دلیل / زمان</th>
                  <th className="text-right py-2 px-2">منبع</th>
                  <th className="text-right py-2 px-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {sites.map((s) => (
                  <tr key={s.id} className="border-b border-zinc-900 hover:bg-zinc-900/50 align-top">
                    <td className="py-2 px-2" dir="ltr">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-400 hover:underline text-xs break-all"
                      >
                        {s.url}
                      </a>
                      <div className="text-[11px] text-zinc-600">{s.domain}</div>
                    </td>
                    <td className="py-2 px-2">
                      <StatusBadge
                        status={s.status}
                        slow={s.isSlow}
                        incomplete={s.isIncomplete}
                        manual={s.manualWorking}
                      />
                    </td>
                    <td className="py-2 px-2 text-xs text-zinc-400">
                      <div dir="ltr" className="text-left">{s.reason ?? "—"}</div>
                      <div className="text-zinc-600">
                        {s.lastLoadMs !== null ? `${faNum(s.lastLoadMs)} م‌ث · ` : ""}
                        {faDate(s.lastCheckedAt)}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-xs text-zinc-500" dir="ltr">
                      {s.source}
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap gap-1">
                        <Btn onClick={() => act(s.id, "check")} disabled={busy} title="بررسی اکنون">
                          بررسی اکنون
                        </Btn>
                        <Btn onClick={() => toggleTags(s.id)} disabled={busy}>
                          برچسب‌ها
                        </Btn>
                        {!s.manualWorking && (
                          <Btn
                            variant="success"
                            onClick={() => act(s.id, "mark-working")}
                            disabled={busy}
                            title="علامت‌گذاری دستی به‌عنوان فعال — بر موتور اولویت دارد"
                          >
                            فعال دستی
                          </Btn>
                        )}
                        <Btn
                          variant="danger"
                          onClick={() => act(s.id, "delete")}
                          disabled={busy}
                          title="حذف دائمی — هرگز برنمی‌گردد"
                        >
                          حذف
                        </Btn>
                      </div>
                      {expanded === s.id && (
                        <div className="mt-2 flex flex-wrap gap-1 max-w-md">
                          {(siteTags[s.id] ?? []).length === 0 ? (
                            <span className="text-xs text-zinc-500">برچسبی ندارد (هنوز خزش نشده)</span>
                          ) : (
                            (siteTags[s.id] ?? []).map((t) => (
                              <span
                                key={t.keyword}
                                className="inline-flex items-center gap-1 bg-teal-950/60 border border-teal-800 text-teal-300 rounded-full px-2 py-0.5 text-xs"
                              >
                                #{t.keyword}
                                <button
                                  onClick={() => act(s.id, "wrong-tag", { keyword: t.keyword })}
                                  className="text-red-400 hover:text-red-300"
                                  title="برچسب اشتباه — سرکوب دائمی"
                                >
                                  ✕
                                </button>
                              </span>
                            ))
                          )}
                        </div>
                      )}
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
