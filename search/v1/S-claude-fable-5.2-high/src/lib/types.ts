import type { Status } from "@/db/schema";

export type GuardName = "shutdown" | "international" | "offline" | "starting" | "engine-off";

export interface Guard {
  state: GuardName;
  confirmedAt: number;
  checkedAt: number;
  anchors: { host: string; ip: string; ok: boolean; note: string; ms: number }[];
  anchorsNeeded: number;
  resolvers: { server: string; origin: string; alive: boolean }[];
  rejected: { server: string; origin: string }[];
  intercepted: boolean | null;
  background: string;
  browser: boolean;
  sandbox: boolean | null;
  dictionary: number;
  egress: Record<string, number>;
}

export interface Overview {
  guard: Guard;
  counts: Record<Status, number>;
  pages: number;
}

export interface PageHit {
  id: number;
  url: string;
  open: string;
  title: string;
  snippet: string;
  kind: string;
  depth: number;
  fetchedAt: number;
  tags: string[];
  trail: string[];
}

export interface SiteGroup {
  id: number;
  host: string;
  title: string;
  url: string;
  status: Status;
  reason: string;
  flags: string[];
  loadMs: number | null;
  checkedAt: number | null;
  tags: string[];
  pages: PageHit[];
  total: number;
}

export interface Rung {
  depth: number;
  opened: number;
  waiting: number;
  failed: number;
  hits: number;
}

export interface JobView {
  id: number;
  term: string;
  state: "queued" | "running" | "paused" | "done" | "stopped" | "failed";
  want: "run" | "pause" | "stop";
  phase: string;
  pages: number;
  hits: number;
  maxDepth: number;
  message: string;
  createdAt: number;
  finishedAt: number | null;
  limits: { max_depth: number; max_pages: number; stop_after_hits: number };
  live: { queue: number; sites: number; open: string[]; waiting: number; skipped: Record<string, number> } | null;
  /** Links seen but left unopened because of the depth limit. */
  below: number;
  ladder: Rung[];
}

export interface SearchResult {
  term: string;
  scanned: number;
  scannedSites: number;
  truncated: number;
  /** Pages that carry the term themselves. */
  total: number;
  /** Pages where only the name of a link does. */
  named: number;
  hidden: number;
  groups: SiteGroup[];
  pending: { url: string; anchor: string; from: string }[];
  unverified: number;
  job: JobView | null;
}

export interface SiteRow {
  id: number;
  host: string;
  title: string;
  url: string;
  source: string;
  status: Status;
  reason: string;
  flags: string[];
  loadMs: number | null;
  checkedAt: number | null;
  nextCheckAt: number | null;
  tags: string[];
}

export interface SiteList {
  rows: SiteRow[];
  total: number;
  page: number;
  size: number;
  checking: number[];
}

export interface Check {
  id: number;
  checkedAt: number;
  status: Status;
  reason: string;
  flags: string[];
  loadMs: number | null;
  httpStatus: number | null;
  finalUrl: string;
  via: string;
  attempts: { url: string; via: string; result: string; ms: number }[];
}

export interface SourceRow {
  id: number;
  url: string;
  kind: string;
  title: string;
  lastRunAt: number | null;
  lastResult: string;
  linksFound: number;
}

export interface EgressRow {
  t: number;
  tool: string;
  host: string;
  port: number;
  ip: string;
  result: string;
  ms: number;
  note: string;
}

export interface OverrideRow {
  id: number;
  kind: "delete" | "wrong_tag" | "working";
  scope: "url" | "domain";
  target: string;
  tag: string;
  createdAt: number;
}
