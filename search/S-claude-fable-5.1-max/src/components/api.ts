"use client";

export interface ApiError {
  status: number;
  message: string;
  locked?: boolean;
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err: ApiError = { status: res.status, message: String(data.message ?? data.error ?? res.statusText), locked: res.status === 423 };
    throw err;
  }
  return data as T;
}

export const STATUS_FA: Record<string, string> = {
  unverified: "بررسی‌نشده",
  working: "کار می‌کند",
  unknown: "نامشخص",
  unreachable: "در دسترس نیست",
  filtered: "فیلتر شده",
};

export const STATUS_CLASS: Record<string, string> = {
  unverified: "bg-slate-200 text-slate-700",
  working: "bg-emerald-100 text-emerald-800",
  unknown: "bg-amber-100 text-amber-800",
  unreachable: "bg-rose-100 text-rose-800",
  filtered: "bg-purple-100 text-purple-800",
};

export const FLAG_FA: Record<string, string> = { slow: "کند", incomplete: "ناقص", "insecure-tls": "گواهی نامعتبر", partial: "بخشی" };

export function fmtTime(s?: string | null) {
  if (!s) return "—";
  try {
    return new Date(s).toLocaleString("fa-IR");
  } catch {
    return s;
  }
}
