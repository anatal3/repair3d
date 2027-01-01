"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { postJson } from "@/lib/client";
import { ago, num } from "@/lib/format";
import type { GuardState } from "@/lib/types";
import { useStatus } from "./status-provider";

const pages = [
  { href: "/", label: "جست‌وجو" },
  { href: "/sites", label: "سایت‌ها" },
  { href: "/report", label: "گزارش" },
  { href: "/settings", label: "تنظیمات" },
];

const lines: Record<GuardState | "down", { inner: boolean; outer: boolean; text: string }> = {
  shutdown: { inner: true, outer: false, text: "بین‌الملل قطع است؛ روزنه کار می‌کند" },
  international: { inner: true, outer: true, text: "بین‌الملل وصل است؛ ثبت بسته است" },
  no_network: { inner: false, outer: false, text: "لپ‌تاپ به شبکه وصل نیست" },
  checking: { inner: false, outer: false, text: "در حال بررسی اتصال" },
  down: { inner: false, outer: false, text: "موتور روشن نیست" },
};

function Wire({ joined }: { joined: boolean }) {
  return joined ? (
    <span className="h-0.5 w-10 bg-wall-ink" />
  ) : (
    <span className="flex w-10 items-center justify-between">
      <span className="h-0.5 w-3 bg-wall-muted" />
      <span className="h-3 w-0.5 -rotate-12 bg-wall-muted" />
      <span className="h-0.5 w-3 bg-wall-muted" />
    </span>
  );
}

function Node({ lit, label }: { lit: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full border-2 border-wall-ink ${lit ? "bg-wall-ink" : "bg-transparent"}`} />
      <span className="text-xs text-wall-muted">{label}</span>
    </span>
  );
}

/** Draws what the guard measured: this laptop, the domestic network, abroad. */
function ConnectionLine() {
  const { status, error } = useStatus();
  const state = lines[error ? "down" : (status?.guard.state ?? "checking")];
  return (
    <div className="flex items-center gap-2" role="img" aria-label={state.text} title={state.text}>
      <Node lit label="لپ‌تاپ" />
      <Wire joined={state.inner} />
      <Node lit={state.inner} label="داخلی" />
      <Wire joined={state.outer} />
      <Node lit={state.outer} label="خارج" />
    </div>
  );
}

function Notice() {
  const { status, error, refresh } = useStatus();
  const [busy, setBusy] = useState(false);
  if (error) {
    return (
      <div className="bg-bad-soft text-bad" role="alert">
        <div className="mx-auto max-w-6xl px-5 py-3 text-sm">
          <strong className="font-bold">{error.message}</strong>{" "}
          <span>معمولاً چند ثانیه بعد از روشن شدن برنامه درست می‌شود.</span>
          {error.detail && (
            <span className="mt-1 block font-mono text-xs" dir="ltr">
              {error.detail}
            </span>
          )}
        </div>
      </div>
    );
  }
  const guard = status?.guard;
  if (!guard || guard.state === "shutdown" || guard.state === "checking") return null;
  const answered = guard.evidence.filter((e) => e.ok);
  const recheck = async () => {
    setBusy(true);
    await postJson("/guard/check").catch(() => {});
    await refresh();
    setBusy(false);
  };
  return (
    <div className="bg-warn-soft text-ink" role="alert">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
        <p className="min-w-0 flex-1 basis-96 text-sm">
          {guard.state === "international" ? (
            <>
              <strong className="font-bold">اینترنت بین‌الملل وصل است.</strong> روزنه فقط هنگام قطع بین‌الملل کار
              می‌کند. تا آن وقت به هیچ سایتی وصل نمی‌شود و چیزی ثبت نمی‌کند.{" "}
              <span className="text-muted">
                {num(answered.length)} سرور خارجی از {num(guard.evidence.length)} تا پاسخ دادند، از جمله{" "}
                {answered[0]?.name}. آخرین بررسی {ago(guard.checked_at)}.
              </span>
            </>
          ) : (
            <>
              <strong className="font-bold">لپ‌تاپ به شبکه‌ی داخلی هم وصل نیست.</strong> کابل یا وای‌فای را بررسی کنید.
              تا وصل نشود هیچ سایتی «بی‌پاسخ» ثبت نمی‌شود.
            </>
          )}
        </p>
        <button className="btn" onClick={recheck} disabled={busy}>
          {busy ? "در حال بررسی…" : "دوباره بررسی کن"}
        </button>
      </div>
    </div>
  );
}

export function Header() {
  const pathname = usePathname();
  return (
    <>
      <header className="on-wall bg-wall text-wall-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3">
          <Link href="/" className="text-2xl font-black">
            روزنه
          </Link>
          <nav aria-label="بخش‌ها" className="flex gap-1">
            {pages.map(({ href, label }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-2 text-sm font-medium ${
                    active ? "bg-white/15 text-wall-ink" : "text-wall-muted hover:text-wall-ink"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="ms-auto">
            <ConnectionLine />
          </div>
        </div>
      </header>
      <Notice />
    </>
  );
}
