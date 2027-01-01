export type SiteStatus = "unverified" | "working" | "unknown" | "filtered" | "unreachable";
export type GuardState = "checking" | "shutdown" | "international" | "no_network";

export type Evidence = { name: string; host: string; ip: string; ok: boolean; error?: string; ms: number };

export type Job = {
  id: number;
  term: string;
  state: "queued" | "running" | "paused" | "done" | "stopped";
  phase: "" | "bertina" | "crawl";
  note: string;
  options: {
    max_depth: number;
    max_pages_per_search: number;
    max_pages_per_site: number;
    stop_after_hits: number;
  };
  counters: Partial<
    Record<
      | "pages" | "pages_before" | "hits" | "failed" | "robots" | "unreadable" | "too_deep" | "traps"
      | "site_limit" | "bertina" | "from_index" | "deepest" | "reused" | "checked",
      number
    >
  >;
  queue: number;
  sites: number;
  found: number;
  hosts_now: string[];
  stopping: string;
  created_at: number;
  updated_at: number;
};

export type EngineStatus = {
  guard: { state: GuardState; checked_at: number; evidence: Evidence[]; intercepted: boolean };
  recording: boolean;
  counts: Record<SiteStatus, number>;
  pages: number;
  waiting_long: number;
  tools: Record<"httpx" | "dnsx" | "katana" | "chromium", boolean>;
  browser_sandbox: boolean | null;
  browser_error: string;
  dictionary: { ready: boolean; size: number; load_ms: number; error: string };
  resolvers: { server: string; ok: number; fail: number; ms: number | null }[];
  system_dns: string[];
  refused_dns: string[];
  extra_dns: string[];
  job: Job | null;
  auto_verify: boolean;
  errors: { at: number; where: string; error: string }[];
  uptime_s: number;
};

export type Result = {
  kind: "page" | "site";
  page_id: number | null;
  site_id: number;
  host: string;
  url: string;
  anchor: string;
  title: string;
  section: string;
  snippet: string;
  status: SiteStatus;
  reason: string;
  flags: string[];
  load_ms: number | null;
  checked_at: number | null;
  depth: number;
  trail: { url: string; title: string }[];
  match: "exact" | "all" | "site";
  tags: string[];
};

export type SearchAnswer = {
  term: string;
  results: Result[];
  sites_found: number;
  coverage: { pages: number; sites: number };
  unverified_matches: number;
  took_ms: number;
  job: Job | null;
};

export type Site = {
  id: number;
  host: string;
  url: string;
  title: string;
  description: string;
  source: string;
  status: SiteStatus;
  reason: string;
  flags: string[];
  load_ms: number | null;
  http_status: number | null;
  last_check_at: number | null;
  next_check_at: number;
  fail_count: number;
  waiting_long: boolean;
  manual: boolean;
  checking: string;
  tags: string[];
};

export type SiteDetail = Site & {
  history: {
    checked_at: number;
    url: string;
    status: SiteStatus;
    reason: string;
    flags: string;
    stage: string;
    http_status: number | null;
    load_ms: number | null;
  }[];
  pages_total: number;
  pages: { id: number; url: string; title: string; depth: number; fetched_at: number }[];
};

export type Source = {
  url: string;
  kind: "site" | "directory";
  added_at: number;
  read_at: number | null;
  found: number;
  note: string;
};

export type SettingsAnswer = {
  values: Record<string, number | boolean>;
  defaults: Record<string, number | boolean>;
  ranges: Record<string, [number, number] | []>;
  extra_dns: string[];
};

export type OutgoingRow = {
  tool: string;
  host: string;
  ip: string;
  port: number;
  outcome: string;
  hits: number;
  bytes_in: number;
  bytes_out: number;
  last_at: number;
};

export type Report = {
  blocked_hosts: number;
  anchors: { name: string; host: string; ip: string }[];
  acceptance: {
    ran_at: number;
    seconds: number;
    passed: number;
    failed: number;
    isolated: boolean;
    system: string;
    tests: { group: string; title: string; expected: string; got: string; ok: boolean }[];
    outgoing: { tool: string; host: string; ip: string; port: number; outcome: string; hits: number }[];
  } | null;
};

export type SavedPage = {
  id: number;
  url: string;
  title: string;
  section: string;
  fetched_at: number;
  tags: string[];
  text: string;
  text_len: number;
  link_count: number;
  links: { url: string; anchor: string }[];
};
