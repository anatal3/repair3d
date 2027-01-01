import type { FC } from "react";

const META: Record<string, { fa: string; cls: string }> = {
  working: { fa: "کار می‌کند", cls: "bg-st-working" },
  unknown: { fa: "نامشخص", cls: "bg-st-unknown" },
  unreachable: { fa: "نرسیدنی", cls: "bg-st-unreachable" },
  filtered: { fa: "فیلترشده", cls: "bg-st-filtered" },
  unverified: { fa: "بررسی‌نشده", cls: "bg-st-unverified" },
};

const DOTS: Record<string, string> = {
  working: "dot-working", unknown: "dot-unknown", unreachable: "dot-unreachable",
  filtered: "dot-filtered", unverified: "dot-unverified",
};

export const StatusBadge: FC<{ status: string; manual?: boolean; slow?: boolean }> = ({ status, manual, slow }) => {
  const m = META[status] ?? META.unverified;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[.72rem] font-semibold ${m.cls}`}>
      <span className={`status-dot ${DOTS[status] ?? "dot-unverified"}`} />
      <span className={status === "working" ? "st-working" : status === "unknown" ? "st-unknown" : status === "unreachable" ? "st-unreachable" : status === "filtered" ? "st-filtered" : "st-unverified"}>
        {m.fa}
      </span>
      {slow && <span className="text-[.65rem] opacity-80">· کند</span>}
      {manual && <span className="text-[.65rem] opacity-90" title="این وضعیت توسط شما ثبت شده است">· دستی</span>}
    </span>
  );
};
