"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { post, usePolled } from "@/lib/client";
import { NET } from "@/lib/format";
import type { EngineStatus, NetStateName } from "@/lib/types";
import { Button } from "./ui";

type Context = { status: EngineStatus | null; canWrite: boolean; active: boolean; refresh: () => Promise<void> };

const EngineContext = createContext<Context>({
  status: null,
  canWrite: false,
  active: false,
  refresh: async () => undefined,
});

export const useEngine = () => useContext(EngineContext);

const PAGES = [
  { href: "/", label: "جست‌وجو" },
  { href: "/sites", label: "سایت‌ها" },
  { href: "/sources", label: "منبع‌ها" },
  { href: "/report", label: "گزارش" },
  { href: "/settings", label: "تنظیمات" },
];

const DOT: Record<NetStateName, string> = {
  checking: "bg-soft pulse",
  international: "bg-bad",
  domestic: "bg-ok",
  offline: "bg-warn",
};

const PHASE: Record<string, string> = {
  starting: "موتور در حال روشن شدن است.",
  database: "پایگاه اولیه در حال آماده شدن است. این کار فقط بار اول انجام می‌شود.",
  dictionary: "واژه‌نامهٔ برچسب‌ها در حال بارگذاری است.",
};

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: status, error, refresh } = usePolled<EngineStatus>("/status", {}, 3000);
  const net = status?.net.state ?? "checking";
  const ready = status?.phase === "ready";
  const value: Context = {
    status,
    canWrite: ready && (net === "domestic" || net === "offline"),
    active: ready && net === "domestic",
    refresh,
  };

  return (
    <EngineContext.Provider value={value}>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
          <Link href="/" className="py-3 text-xl font-extrabold">
            روزنه
          </Link>
          <nav aria-label="بخش‌ها" className="order-last -mx-2 flex w-[calc(100%+1rem)] justify-between overflow-x-auto sm:order-none sm:mx-0 sm:w-auto">
            {PAGES.map((page) => {
              const here = pathname === page.href;
              return (
                <Link
                  key={page.href}
                  href={page.href}
                  aria-current={here ? "page" : undefined}
                  className={`whitespace-nowrap border-b-2 px-2 py-3 text-[0.95rem] sm:px-3 sm:text-base ${
                    here ? "border-lapis font-semibold text-ink" : "border-transparent text-soft hover:text-ink"
                  }`}
                >
                  {page.label}
                </Link>
              );
            })}
          </nav>
          <p className="ms-auto flex items-center gap-2 py-3 text-sm text-soft">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${error ? "bg-bad" : DOT[net]}`} />
            <span className="hidden md:inline">{error ? "موتور خاموش است" : NET[net]}</span>
            <span className="md:hidden">{error ? "موتور خاموش" : { checking: "تشخیص…", international: "بین‌الملل وصل", domestic: "قطعی", offline: "بی‌شبکه" }[net]}</span>
          </p>
        </div>
      </header>
      <StateBanner status={status} error={error?.message ?? ""} refresh={refresh} />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6">{children}</main>
    </EngineContext.Provider>
  );
}

function StateBanner({ status, error, refresh }: { status: EngineStatus | null; error: string; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  if (error) {
    return (
      <Banner tone="bad" title={error}>
        اگر چند ثانیه بعد هم این پیام را می‌بینید، فایل گزارش موتور را بررسی کنید.
      </Banner>
    );
  }
  if (!status) return null;
  if (status.phase !== "ready") return <Banner tone="calm" title={PHASE[status.phase]} />;

  const again = async () => {
    setBusy(true);
    await post("/net/check").catch(() => undefined);
    await refresh();
    setBusy(false);
  };
  const recheck = (
    <Button small onClick={again} disabled={busy}>
      {busy ? "در حال بررسی…" : "بررسی دوباره"}
    </Button>
  );

  if (status.net.state === "international") {
    return (
      <Banner tone="bad" title="اینترنت بین‌الملل وصل است و هیچ چیزی ثبت نمی‌شود." action={recheck}>
        این برنامه فقط برای زمان قطعی است. اکنون نه سایتی بررسی می‌شود، نه صفحه‌ای خوانده می‌شود و نه تغییری ذخیره
        می‌شود. پایگاه موجود را می‌توانید ببینید.
      </Banner>
    );
  }
  if (status.net.state === "offline") {
    return (
      <Banner tone="warn" title="شبکهٔ داخلی هم پاسخ نمی‌دهد." action={recheck}>
        اتصال مودم یا وای‌فای را بررسی کنید. تا برقراری شبکه، هیچ سایتی «پاسخ نمی‌دهد» علامت نمی‌خورد.
      </Banner>
    );
  }
  const missing = Object.entries(status.tools).filter(([, there]) => !there);
  if (missing.length) {
    return (
      <Banner tone="warn" title="بخشی از ابزارها نصب نیست.">
        بدون <span className="url">{missing.map(([name]) => name).join(", ")}</span> بررسی کامل ممکن نیست. نصب‌کنندهٔ
        آفلاین را دوباره اجرا کنید.
      </Banner>
    );
  }
  if (status.problem) return <Banner tone="warn" title={status.problem} />;
  return null;
}

function Banner({
  tone,
  title,
  children,
  action,
}: {
  tone: "bad" | "warn" | "calm";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const tones = { bad: "bg-bad-tint text-bad", warn: "bg-warn-tint text-warn", calm: "bg-lapis-tint text-lapis-deep" };
  return (
    <section role="status" className={tones[tone]}>
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1 basis-72">
          <p className="font-bold">{title}</p>
          {children ? <p className="max-w-[75ch] text-sm text-ink">{children}</p> : null}
        </div>
        {action}
      </div>
    </section>
  );
}
