"use client";

import { useEffect, useState, type ButtonHTMLAttributes } from "react";
import type { Status } from "@/db/schema";
import { ago, clock, FLAG_LABEL, STATUS_LABEL } from "@/lib/format";

/** Four small panes of a lattice window; the lit ones carry the state. */
export function Panes({ lit, tone }: { lit: number; tone: string }) {
  return (
    <span aria-hidden className="grid size-5 grid-cols-2 gap-0.5">
      {[0, 1, 2, 3].map((i) => <span key={i} className={i < lit ? tone : "bg-white/20"} />)}
    </span>
  );
}

const TONE: Record<Status, string> = {
  working: "bg-glass-soft text-glass",
  unknown: "bg-saffron-soft text-saffron-ink",
  filtered: "bg-madder-soft text-madder",
  unreachable: "bg-line/60 text-ink",
  unverified: "border border-line text-soft",
};

export function StatusTag({ status, flags = [] }: { status: Status; flags?: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
      <span className={`px-2 font-semibold ${TONE[status]}`}>{STATUS_LABEL[status]}</span>
      {flags.map((f) => <span key={f} className="border border-line px-2 text-soft">{FLAG_LABEL[f] ?? f}</span>)}
    </span>
  );
}

type Look = "solid" | "line" | "quiet" | "danger";
const LOOK: Record<Look, string> = {
  solid: "bg-lapis text-white hover:bg-lapis-deep dark:hover:bg-[#3249ad]",
  line: "border border-soft/50 bg-pane hover:border-ink",
  quiet: "underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink",
  danger: "border border-madder text-madder hover:bg-madder-soft",
};

export function button(look: Look = "line"): string {
  const pad = look === "quiet" ? "px-1" : "px-4";
  return `inline-flex min-h-10 items-center justify-center gap-2 ${pad} text-[0.95rem] whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${LOOK[look]}`;
}

export function Button({ look = "line", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) {
  return <button type="button" {...rest} className={`${button(look)} ${className}`} />;
}

export function Ago({ at }: { at: number | null }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const every = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(every);
  }, []);
  return <time suppressHydrationWarning title={at ? clock(at) : undefined}>{ago(at)}</time>;
}

export const field = "min-h-11 w-full border border-soft/50 bg-pane px-3 text-ink placeholder:text-soft/80 [&[dir=auto]]:placeholder-shown:[direction:rtl]";

export const tagText = (tag: string) => `#${tag.replaceAll(" ", "_")}`;
