"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiFailure, api, fa, useEngine, type GateState, type Status } from "@/lib/client";

type Notice = { id: number; text: string; bad: boolean };
type ShellState = {
  status: Status | undefined;
  /** True only while a shutdown is confirmed: the one state in which anything may be recorded. */
  canRecord: boolean;
  /** Sends a change, reports failure in one place, and returns the answer or null. */
  send: <T>(path: string, body: unknown, done?: string) => Promise<T | null>;
};

const Context = createContext<ShellState>({ status: undefined, canRecord: false, send: async () => null });
export const useShell = () => useContext(Context);

const NAV = [
  ["/", "جست‌وجو"],
  ["/sites", "سایت‌ها"],
  ["/sources", "منابع"],
  ["/connections", "اتصال‌ها"],
  ["/settings", "تنظیمات"],
] as const;

const GATE: Record<GateState, { label: string; dot: string }> = {
  shutdown: { label: "قطعی تأیید شد", dot: "bg-firuze" },
  international: { label: "اینترنت وصل است", dot: "bg-saffron" },
  offline: { label: "شبکه پاسخ نمی‌دهد", dot: "bg-anar" },
  checking: { label: "در حال سنجش شبکه", dot: "bg-slate" },
};

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data: status, error, refresh } = useEngine<Status>("/status", 3000);
  const [notice, setNotice] = useState<Notice>();
  const down = error?.code === "engine-down" || error?.code === "web-down";
  const gate = down ? undefined : status?.gate.state;

  const send = useCallback(
    async <T,>(target: string, body: unknown, done?: string): Promise<T | null> => {
      try {
        const answer = await api<T>(target, body);
        if (done) setNotice({ id: Date.now(), text: done, bad: false });
        refresh();
        return answer;
      } catch (failure) {
        setNotice({ id: Date.now(), text: (failure as ApiFailure).message, bad: true });
        return null;
      }
    },
    [refresh],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), notice.bad ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const shared = useMemo(() => ({ status, canRecord: gate === "shutdown", send }), [status, gate, send]);

  return (
    <Context.Provider value={shared}>
      <a href="#content" className="btn btn-main absolute start-4 top-2 z-20 -translate-y-20 focus:translate-y-0">
        رفتن به محتوا
      </a>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-2 sm:px-6">
          <Link href="/" className="font-display text-4xl leading-[1.5] text-firuze-deep">
            پیدا
          </Link>
          <nav aria-label="بخش‌ها" className="order-last -mx-2 flex w-full overflow-x-auto sm:order-none sm:mx-0 sm:w-auto">
            {NAV.map(([href, label]) => {
              const here = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={here ? "page" : undefined}
                  className={`flex min-h-11 items-center whitespace-nowrap border-b-[3px] px-3 text-[0.95rem] ${
                    here ? "border-firuze font-bold" : "border-transparent text-ink-2 hover:text-ink"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          <Link href="/connections" className="ms-auto flex min-h-11 items-center gap-2 text-sm font-medium">
            <span aria-hidden className={`size-2.5 ${gate ? GATE[gate].dot : "bg-anar"}`} />
            {down ? "موتور خاموش است" : gate ? GATE[gate].label : "در حال اتصال به موتور"}
          </Link>
        </div>
      </header>

      {down && (
        <Band tone="bad" title="موتور جست‌وجو روشن نیست">
          رابط برنامه باز است ولی بخش اصلی کار نمی‌کند. برنامه را با دستور <code className="ltr">peyda</code> دوباره اجرا کنید؛
          اگر درست نشد، پرونده‌ی <code className="ltr">~/.local/share/peyda/engine.log</code> دلیلش را نوشته است.
        </Band>
      )}
      {gate === "international" && (
        <Band tone="warn" title="اینترنت بین‌الملل وصل است؛ چیزی ثبت نمی‌شود">
          این برنامه فقط هنگام قطعی کار می‌کند. {foreignSentence(status)} تا وقتی این وضع عوض نشود، بررسی، کاوش و هر تغییری
          خاموش است و فقط می‌توانید چیزهایی را ببینید که قبلاً ذخیره شده‌اند.
        </Band>
      )}
      {gate === "offline" && (
        <Band tone="bad" title="شبکه‌ی داخلی هم پاسخ نمی‌دهد">
          اگر الان سایت‌ها را بسنجیم، همه‌شان بی‌پاسخ به نظر می‌رسند. برای همین تا وصل‌شدن دوباره‌ی شبکه چیزی ثبت نمی‌شود. کابل، وای‌فای یا
          مودم را بررسی کنید.
        </Band>
      )}

      <main id="content" className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
        {children}
      </main>

      <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-10 flex justify-center">
        {notice && (
          <p
            key={notice.id}
            className={`max-w-xl rounded-md px-4 py-2.5 text-sm font-medium text-white ${notice.bad ? "bg-anar" : "bg-ink"}`}
          >
            {notice.text}
          </p>
        )}
      </div>
    </Context.Provider>
  );
}

function foreignSentence(status: Status | undefined): string {
  const ok = status?.gate.foreign_ok?.length ?? 0;
  const tried = status?.gate.foreign_tried?.length ?? 0;
  return ok ? `همین الان ${fa(ok)} میزبان از ${fa(tried)} میزبان خارجی پاسخ دادند.` : "";
}

function Band({ tone, title, children }: { tone: "warn" | "bad"; title: string; children: ReactNode }) {
  return (
    <section role="status" className={tone === "warn" ? "bg-saffron" : "bg-anar text-white"}>
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="max-w-[75ch] text-[0.95rem] leading-7">{children}</p>
      </div>
    </section>
  );
}

export function PageTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-4xl leading-[1.5]">{children}</h1>
      {note && <p className="max-w-[70ch] text-ink-2">{note}</p>}
    </div>
  );
}

export function Failure({ error }: { error: ApiFailure }) {
  return <p className="border-y border-line py-6 text-anar">{error.message}</p>;
}
