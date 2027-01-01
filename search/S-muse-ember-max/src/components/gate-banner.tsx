"use client";

import { useEffect, useState } from "react";
import { api } from "./ui";

interface Gate {
  detected: boolean;
  evidence: string;
  checkedAt: string;
  strict: boolean;
  blocked: boolean;
}

/**
 * Shutdown-only gate banner: if international connectivity is detected,
 * the app warns and (in strict mode) records nothing.
 */
export function GateBanner() {
  const [gate, setGate] = useState<Gate | null>(null);
  const [checking, setChecking] = useState(false);

  const load = async (refresh = false) => {
    setChecking(true);
    try {
      const g = await api(`/api/gate${refresh ? "?refresh=1" : ""}`);
      setGate(g);
    } catch {
      /* gate endpoint unreachable — keep last state */
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(() => load(), 60_000);
    return () => clearInterval(t);
  }, []);

  if (!gate) return null;

  if (!gate.detected) {
    return (
      <div className="flex items-center justify-between gap-3 bg-emerald-950/50 border border-emerald-900 rounded-xl px-4 py-2 text-sm">
        <span className="text-emerald-300">
          ✓ اتصال بین‌المللی شناسایی نشد — حالت قطعی فعال است. ثبت داده‌ها مجاز است.
        </span>
        <button
          onClick={() => load(true)}
          disabled={checking}
          className="text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-800 rounded-lg px-2 py-1 disabled:opacity-40"
        >
          بررسی دوباره
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 bg-red-950/60 border border-red-800 rounded-xl px-4 py-2 text-sm">
      <span className="text-red-300">
        ⚠ اتصال بین‌المللی شناسایی شد ({gate.evidence}).{" "}
        {gate.blocked
          ? "ثبت داده‌ها متوقف است — هیچ‌چیز ثبت نمی‌شود."
          : "قفل سخت‌گیرانه خاموش است؛ فقط هشدار داده می‌شود."}
      </span>
      <button
        onClick={() => load(true)}
        disabled={checking}
        className="text-xs text-red-300 hover:text-red-200 border border-red-700 rounded-lg px-2 py-1 disabled:opacity-40"
      >
        بررسی دوباره
      </button>
    </div>
  );
}
