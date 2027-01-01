"use client";

import { useEffect, useState } from "react";
import { api, Card, Btn } from "@/components/ui";

interface Settings {
  resolvers: string[];
  requestTimeoutMs: number;
  slowThresholdMs: number;
  recheckIntervalHours: number;
  crawlDepth: number;
  crawlPageLimit: number;
  crawlDelayMs: number;
  strictGate: boolean;
}

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [resolversText, setResolversText] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const data = await api("/api/settings");
    setS(data);
    setResolversText(data.resolvers.join("\n"));
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (patch: Partial<Settings>) => {
    try {
      const data = await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setS(data);
      setMsg("ذخیره شد.");
    } catch (e) {
      setMsg(`خطا: ${String(e)}`);
    }
  };

  if (!s) return <div className="text-zinc-500 text-sm">در حال بارگذاری…</div>;

  const num = (
    label: string,
    key: keyof Settings,
    hint: string,
  ) => (
    <div>
      <label className="text-xs text-zinc-500 block mb-1">{label}</label>
      <input
        type="number"
        value={s[key] as number}
        onChange={(e) => setS({ ...s, [key]: Number(e.target.value) })}
        className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
      />
      <div className="text-[11px] text-zinc-600 mt-1">{hint}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">تنظیمات</h1>
      {msg && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-zinc-300">
          {msg}
        </div>
      )}

      <Card title="DNS داخلی (صریح، در همهٔ ابزارها)">
        <textarea
          value={resolversText}
          onChange={(e) => setResolversText(e.target.value)}
          dir="ltr"
          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-left h-36"
        />
        <p className="text-xs text-zinc-500 mt-2 leading-relaxed">
          هر خط یک DNS داخلی. DNS خارجی (مثل 8.8.8.8 یا 1.1.1.1) هرگز استفاده نمی‌شود.
          پیش‌فرض: TIC، IPM، برتینا، رادار، بگزَر، شکن، مخابرات.
        </p>
        <div className="mt-3">
          <Btn
            variant="primary"
            onClick={() =>
              save({
                resolvers: resolversText
                  .split(/\r?\n/)
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          >
            ذخیرهٔ DNSها
          </Btn>
        </div>
      </Card>

      <Card title="بررسی و خزش">
        <div className="grid md:grid-cols-3 gap-4">
          {num("مهلت هر درخواست (میلی‌ثانیه)", "requestTimeoutMs", "مهلت طولانی = کمتر «مرده» اشتباه")}
          {num("آستانهٔ «کند» (میلی‌ثانیه)", "slowThresholdMs", "بیش از این = برچسب کند")}
          {num("فاصلهٔ بررسی مجدد (ساعت)", "recheckIntervalHours", "بررسی دوره‌ای دسترس‌ناپذیرها/ناشناخته‌ها")}
          {num("عمق پیش‌فرض خزش", "crawlDepth", "۰ تا ۱۰")}
          {num("سقف صفحهٔ پیش‌فرض", "crawlPageLimit", "۱ تا ۵۰۰۰")}
          {num("تأخیر بین درخواست‌ها (میلی‌ثانیه)", "crawlDelayMs", "رعایت نرخ محدود")}
        </div>
        <div className="mt-4">
          <Btn variant="primary" onClick={() => save(s)}>
            ذخیرهٔ همه
          </Btn>
        </div>
      </Card>

      <Card title="گیت قطعی (فقط دوران قطعی)">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={s.strictGate}
            onChange={(e) => save({ strictGate: e.target.checked })}
            className="mt-1"
          />
          <span className="text-sm text-zinc-300 leading-relaxed">
            <b>قفل سخت‌گیرانه:</b> اگر اتصال بین‌المللی شناسایی شد، هیچ داده‌ای ثبت نشود.
            <br />
            <span className="text-zinc-500 text-xs">
              خاموش‌کردن این گزینه قانون «فقط دوران قطعی» را نقض می‌کند و فقط برای تست در محیط
              دارای اینترنت است. هشدار در هر صورت نمایش داده می‌شود.
            </span>
          </span>
        </label>
      </Card>
    </div>
  );
}
