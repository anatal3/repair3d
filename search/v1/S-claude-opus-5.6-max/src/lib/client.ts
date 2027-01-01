"use client";

import { useCallback, useEffect, useState } from "react";

// ------------------------------------------------------------------ types
export type SiteStatus = "working" | "unknown" | "filtered" | "unreachable" | "unverified";
export type GateState = "international" | "shutdown" | "offline" | "checking";
export type Tag = { name: string; category: string };
export type Run = { t: string; hit?: boolean };

export type Page = {
  id: number;
  url: string;
  title: string;
  kind: "page" | "file";
  section: { title: string; url: string | null } | null;
  snippet: Run[];
  loadMs: number | null;
  fetchedAt: number;
  depth: number | null;
  parent: string | null;
  tags: Tag[];
};

export type Site = {
  id: number;
  host: string;
  url: string;
  title: string;
  descr: string;
  status: SiteStatus;
  engineStatus: SiteStatus;
  forced: boolean;
  slow: boolean;
  incomplete: boolean;
  reason: string;
  loadMs: number | null;
  checkedAt: number | null;
  nextCheck: number;
  source: string;
  foundOn: string | null;
  tags: Tag[];
};

export type SiteResult = Site & { pages: Page[]; morePages: number };

export type Job = {
  id: number;
  term: string;
  state: "running" | "paused" | "done" | "stopped" | "failed";
  note: string | null;
  alive: boolean;
  scanned: number;
  waiting: number;
  errors: number;
  robots: number;
  sitesHit: number;
  pagesHit: number;
  bertina: string | null;
  current: string;
  maxPages: number;
  maxDepth: number;
  stopAfter: number;
  updatedAt: number;
};

export type SearchResult = {
  term: string;
  scanned: { pages: number; sites: number };
  found: { sites: number; pages: number; files: number };
  hidden: number;
  scattered: boolean;
  results: SiteResult[];
  seenLinks: { url: string; anchor: string; parent: string }[];
  unverifiedSites: number;
  job: Job | null;
};

export type Status = {
  gate: {
    state: GateState;
    checked_at?: number | null;
    foreign_ok?: string[];
    foreign_tried?: string[];
    domestic_ok?: string[];
    domestic_tried?: string[];
  };
  counts: Record<SiteStatus, number>;
  sites: number;
  pages: number;
  links: number;
  phrases: number;
  checking: string[];
  autoVerify: boolean;
  job: Job | null;
  tools: { httpx: boolean; dnsx: boolean; katana: boolean; browser: boolean; browserProblem: string };
  resolvers: string[];
  refusedResolvers: string[];
  seedBuiltAt: number | null;
};

// ---------------------------------------------------------------- requests
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/engine${path}`, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
  } catch {
    throw new ApiFailure("رابط برنامه پاسخ نمی‌دهد؛ برنامه را دوباره اجرا کنید", "web-down");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiFailure(data.error ?? "خطای ناشناخته", data.code ?? "error");
  return data as T;
}

/** Reads a path and, if asked, keeps reading it every so many milliseconds. */
export function useEngine<T>(path: string | null, every = 0) {
  const [answer, setAnswer] = useState<{ path: string; data?: T; error?: ApiFailure }>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      try {
        const data = await api<T>(path);
        if (alive) setAnswer({ path, data });
      } catch (error) {
        if (alive) setAnswer((old) => ({ path, data: old?.path === path ? old.data : undefined, error: error as ApiFailure }));
      }
      if (alive && every) timer = setTimeout(read, document.hidden ? every * 5 : every);
    };
    void read();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [path, every, version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const current = answer?.path === path ? answer : undefined;
  return { data: current?.data, error: current?.error, refresh };
}

// -------------------------------------------------------------- formatting
const numbers = new Intl.NumberFormat("fa-IR");
export const fa = (value: number) => numbers.format(value);

export function seconds(ms: number | null): string {
  if (!ms) return "";
  const value = Math.max(0.1, ms / 1000);
  return `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)} ثانیه`;
}

export function ago(at: number | null): string {
  if (!at) return "";
  const past = Math.max(0, Date.now() / 1000 - at);
  if (past < 60) return "همین حالا";
  if (past < 3600) return `${fa(Math.floor(past / 60))} دقیقه پیش`;
  if (past < 86400) return `${fa(Math.floor(past / 3600))} ساعت پیش`;
  if (past < 86400 * 30) return `${fa(Math.floor(past / 86400))} روز پیش`;
  return moment(at);
}

export function moment(at: number): string {
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(at * 1000));
}

export const STATUS_FA: Record<SiteStatus, string> = {
  working: "باز می‌شود",
  unknown: "نامشخص",
  filtered: "فیلترشده",
  unreachable: "فعلاً پاسخ نداد",
  unverified: "بررسی‌نشده",
};

export const SOURCE_FA: Record<string, string> = {
  mirava: "میراوا",
  chabokan: "چابکان",
  "awesome-iran": "awesome-iran",
  radio9craft: "رادیو ناین‌کرفت",
  "iran-hosted-domains": "iran-hosted-domains",
  "iran-v2ray-rules": "Iran-v2ray-rules",
  user: "افزوده‌ی شما",
  directory: "صفحه‌ی فهرست",
  link: "پیوند در سایت‌ها",
};
