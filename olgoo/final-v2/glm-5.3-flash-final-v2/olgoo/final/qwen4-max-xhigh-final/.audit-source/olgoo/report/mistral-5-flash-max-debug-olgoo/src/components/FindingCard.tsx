import type { Confidence, Finding, Severity } from "../report";
import { AlertIcon, ScissorsIcon, XIcon } from "./Icons";

const severityMeta: Record<
  Severity,
  { fa: string; en: string; chip: string; stripe: string; icon: "scissors" | "alert" | "x" }
> = {
  garment: {
    fa: "پارگی لباس",
    en: "ruins a garment",
    chip: "bg-red-50 text-red-800 ring-red-200",
    stripe: "bg-red-600",
    icon: "scissors",
  },
  misleading: {
    fa: "گمراه‌کننده",
    en: "misleading",
    chip: "bg-amber-50 text-amber-900 ring-amber-200",
    stripe: "bg-amber-500",
    icon: "alert",
  },
  cosmetic: {
    fa: "کوچک",
    en: "cosmetic",
    chip: "bg-sky-50 text-sky-900 ring-sky-200",
    stripe: "bg-sky-500",
    icon: "x",
  },
};

const confidenceMeta: Record<Confidence, { fa: string; className: string }> = {
  high: { fa: "اطمینان بالا", className: "bg-stone-100 text-stone-700 ring-stone-200" },
  medium: { fa: "اطمینان متوسط", className: "bg-stone-50 text-stone-500 ring-stone-200" },
};

function SeverityIcon({ kind, className }: { kind: "scissors" | "alert" | "x"; className: string }) {
  if (kind === "scissors") return <ScissorsIcon className={className} />;
  if (kind === "alert") return <AlertIcon className={className} />;
  return <XIcon className={className} />;
}

export function FindingCard({ finding, index }: { finding: Finding; index: number }) {
  const meta = severityMeta[finding.severity];
  const conf = confidenceMeta[finding.confidence];

  return (
    <article
      id={`finding-${finding.id}`}
      className="print-avoid-break relative scroll-mt-6 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-[0_1px_0_rgba(28,25,23,0.04)]"
    >
      <span className={`absolute inset-y-0 start-0 w-1.5 ${meta.stripe}`} aria-hidden="true" />

      <div className="p-5 sm:p-6">
        <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <span className="num mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-bold text-stone-50">
            {index + 1}
          </span>
          <h3 className="min-w-0 flex-1 text-[17px] font-extrabold leading-7 text-stone-900 sm:text-lg">
            {finding.title}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}
            >
              <SeverityIcon kind={meta.icon} className="h-3.5 w-3.5" />
              {meta.fa}
              <span className="font-normal opacity-70">({meta.en})</span>
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${conf.className}`}
            >
              {conf.fa}
            </span>
          </div>
        </header>

        <div className="mt-3 flex items-center gap-2">
          <span className="text-[11px] font-semibold text-stone-400">فایل و خط</span>
          <code
            dir="ltr"
            className="num truncate rounded-md border border-stone-200 bg-stone-50 px-2 py-1 font-mono text-[11px] text-stone-700"
          >
            {finding.file}
          </code>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg bg-stone-50/80 p-3.5 ring-1 ring-inset ring-stone-100">
            <dt className="text-[11px] font-bold tracking-wide text-stone-500">چطور بازتولید کنید</dt>
            <dd className="bidi-plain mt-1.5 text-[13.5px] leading-7 text-stone-800">{finding.repro}</dd>
          </div>
          <div className="rounded-lg bg-stone-50/80 p-3.5 ring-1 ring-inset ring-stone-100">
            <dt className="text-[11px] font-bold tracking-wide text-stone-500">شاهد اندازه‌گیری‌شده</dt>
            <dd className="bidi-plain mt-1.5 text-[13.5px] leading-7 text-stone-800">{finding.evidence}</dd>
          </div>
        </dl>

        <p className="bidi-plain mt-3 border-t border-dashed border-stone-200 pt-3 text-[12.5px] leading-6 text-stone-500">
          {finding.note}
        </p>
      </div>
    </article>
  );
}
