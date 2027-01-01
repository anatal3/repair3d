import { flagLabel, statusLabel } from "@/lib/format";
import type { SiteStatus } from "@/lib/types";

const tone: Record<SiteStatus, string> = {
  working: "bg-ok-soft text-ok",
  unknown: "bg-warn-soft text-warn",
  filtered: "bg-bad-soft text-bad",
  unreachable: "bg-mute-soft text-muted",
  unverified: "bg-mute-soft text-muted",
};

export function StatusBadge({ status, manual = false }: { status: SiteStatus; manual?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${tone[status]}`}>
      {statusLabel[status]}
      {manual && " (به نظر شما)"}
    </span>
  );
}

export function Flags({ flags }: { flags: string[] }) {
  return flags
    .filter((flag) => flagLabel[flag])
    .map((flag) => (
      <span key={flag} className="rounded-md border border-line px-2 py-0.5 text-xs text-muted">
        {flagLabel[flag]}
      </span>
    ));
}

/** Addresses read left to right even inside Persian text. */
export function Address({ url, className = "" }: { url: string; className?: string }) {
  let shown = url;
  try {
    shown = decodeURI(url);
  } catch {
    // Keep the raw address when it holds a broken escape sequence.
  }
  return (
    <bdi dir="ltr" className={`font-mono text-[0.8125rem] break-all ${className}`}>
      {shown.replace(/^https?:\/\//, "")}
    </bdi>
  );
}
