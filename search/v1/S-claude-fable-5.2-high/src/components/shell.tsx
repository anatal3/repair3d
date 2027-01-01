"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { GuardName, Overview } from "@/lib/types";
import { ago } from "@/lib/format";
import { Panes } from "./ui";

interface Shared {
  overview: Overview;
  /** Recording is not allowed right now: every button that writes is off. */
  locked: boolean;
  act: (url: string, method: string, body?: unknown) => Promise<Record<string, unknown> | null>;
  say: (text: string) => void;
}

const Context = createContext<Shared | null>(null);
export const useShared = () => useContext(Context)!;

const NAV = [
  ["/", "جستجو"],
  ["/sites", "سایت‌ها"],
  ["/network", "اتصال‌ها"],
  ["/settings", "تنظیمات"],
] as const;

const STATE: Record<GuardName, { label: string; lit: number; tone: string }> = {
  shutdown: { label: "قطعی تأیید شد، ثبت فعال است", lit: 4, tone: "bg-[#62d0cb]" },
  international: { label: "اینترنت بین‌الملل وصل است", lit: 4, tone: "bg-saffron" },
  offline: { label: "شبکه پاسخ نمی‌دهد", lit: 1, tone: "bg-[#f393a2]" },
  starting: { label: "در حال تشخیص وضعیت", lit: 2, tone: "bg-white/70" },
  "engine-off": { label: "موتور روشن نیست", lit: 0, tone: "bg-white" },
};

export function Shell({ initial, children }: { initial: Overview; children: ReactNode }) {
  const [overview, setOverview] = useState(initial);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const path = usePathname();

  useEffect(() => {
    const load = async () => {
      try {
        const reply = await fetch("/api/state", { cache: "no-store" });
        if (reply.ok) setOverview(await reply.json());
      } catch {
        // the server is restarting; the next round will tell
      }
    };
    const every = setInterval(load, 3000);
    return () => clearInterval(every);
  }, []);

  const say = useCallback((text: string) => {
    setNotice(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(""), 7000);
  }, []);

  const act = useCallback<Shared["act"]>(
    async (url, method, body) => {
      try {
        const reply = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
        const data = (await reply.json()) as Record<string, unknown>;
        if (reply.ok) return data;
        say(String(data.error ?? "انجام نشد."));
      } catch {
        say("برنامه پاسخ نداد. اگر تازه راه افتاده، چند ثانیه صبر کنید.");
      }
      return null;
    },
    [say],
  );

  const { guard } = overview;
  const state = STATE[guard.state];
  return (
    <Context value={{ overview, locked: guard.state !== "shutdown", act, say }}>
      <header className="bg-lapis-deep text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3">
          <Link href="/" className="font-display text-[2rem] leading-none">روزنه</Link>
          <nav className="order-last flex w-full gap-1 sm:order-none sm:w-auto" aria-label="بخش‌ها">
            {NAV.map(([href, label]) => {
              const here = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={here ? "page" : undefined}
                  className={`border-b-2 px-3 py-2 ${here ? "border-saffron" : "border-transparent text-white/80 hover:text-white"}`}>
                  {label}
                </Link>
              );
            })}
          </nav>
          <Link href="/network" className="ms-auto flex items-center gap-2.5 py-2 text-sm" aria-live="polite">
            <Panes lit={state.lit} tone={state.tone} />
            {state.label}
          </Link>
        </div>
      </header>
      <Banner overview={overview} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">{children}</main>
      <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center p-4">
        {notice && <p className="pointer-events-auto max-w-xl bg-ink px-5 py-3 text-paper">{notice}</p>}
      </div>
    </Context>
  );
}

function Banner({ overview: { guard } }: { overview: Overview }) {
  const reached = guard.anchors.filter((a) => a.ok).length;
  const text: Partial<Record<GuardName, [string, string]>> = {
    international: [
      "اینترنت بین‌الملل وصل است. روزنه فقط هنگام قطعی کار می‌کند و اکنون هیچ چیزی ثبت نمی‌کند.",
      `${reached.toLocaleString("fa-IR")} نشانی خارجی با گواهی معتبر پاسخ داد (${ago(guard.checkedAt)}). آنچه پیش‌تر نمایه شده همچنان قابل جستجوست.`,
    ],
    offline: [
      "هیچ DNS داخلی پاسخ نمی‌دهد. کابل، وای‌فای یا مودم را بررسی کنید.",
      "تا برگشتن شبکه هیچ سایتی «بی‌پاسخ» اعلام نمی‌شود.",
    ],
    "engine-off": [
      "موتور روزنه روشن نیست؛ فقط می‌توانید پایگاه موجود را ببینید.",
      "اگر برنامه تازه راه افتاده، کمی صبر کنید (در نسخهٔ منبع، بار اول تا چند دقیقه). در غیر این صورت install.sh را از بستهٔ آفلاین دوباره اجرا کنید.",
    ],
  };
  const lines = text[guard.state];
  if (!lines) return null;
  return (
    <div role="status" className="border-b border-line bg-saffron-soft text-saffron-ink">
      <div className="mx-auto max-w-6xl px-4 py-3" suppressHydrationWarning>
        <strong className="font-semibold">{lines[0]}</strong> {lines[1]}{" "}
        {guard.state !== "engine-off" && <Link href="/network" className="underline underline-offset-4">دیدن شواهد</Link>}
      </div>
    </div>
  );
}
