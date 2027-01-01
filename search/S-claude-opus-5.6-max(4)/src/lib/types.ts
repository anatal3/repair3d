export type SiteStatus = "unverified" | "working" | "unknown" | "unreachable" | "filtered";
export type NetStateName = "checking" | "international" | "domestic" | "offline";

export type Probe = {
  target: string;
  ip: string;
  place: string;
  ok: boolean;
  ms: number | null;
  note: string;
};

export type NetView = {
  state: NetStateName;
  checked_at: number;
  international: Probe[];
  domestic: Probe[];
  quorum: number;
};

export type SearchEvent = { at: number; text: string; url: string; kind: "info" | "ok" | "warn" | "hit" };

export type SearchStats = {
  pages: number;
  sites: number;
  found_pages: number;
  found_sites?: number;
  found_hosts: string[];
  deepest: number;
  robots: number;
  silent: number;
  bertina: string;
  bertina_found: number;
  seconds: number;
};

export type Limits = {
  max_depth: number;
  max_pages: number;
  max_pages_per_site: number;
  stop_after_sites: number;
};

export type SearchState = "running" | "paused" | "done" | "stopped";

export type LiveSearch = {
  id: number;
  term: string;
  state: SearchState;
  message: string;
  limits: Limits;
  stats: SearchStats;
  events: SearchEvent[];
  busy: string[];
};

export type LastSearch = Omit<LiveSearch, "term" | "events" | "busy"> & { updated_at: number };

export type EngineStatus = {
  version: string;
  phase: "starting" | "database" | "dictionary" | "ready";
  problem: string;
  net: NetView;
  counts: Record<SiteStatus, number>;
  pages: number;
  waiting_full: number;
  terms: number;
  activity: string;
  background: boolean;
  tools: { httpx: boolean; dnsx: boolean; katana: boolean; browser: boolean };
  browser_sandbox: boolean | null;
  resolvers: string[];
  refused_resolvers: string[];
  search: LiveSearch | null;
};

export type Site = {
  id: number;
  host: string;
  url: string;
  status: SiteStatus;
  slow: number;
  incomplete: number;
  manual: number;
  reason: string;
  load_ms: number | null;
  last_check: number | null;
  last_ok: number | null;
  next_check: number;
  stage: number;
  title: string;
  note: string;
  sources: string;
  pages?: number;
  tags: string[];
};

export type PageLink = { url: string; anchor: string; file: number };

export type PageResult = {
  id: number;
  url: string;
  title: string;
  depth: number;
  fetched_at: number;
  changed_at: number;
  site_id: number;
  host: string;
  status: SiteStatus;
  slow: number;
  incomplete: number;
  manual: number;
  reason: string;
  load_ms: number | null;
  last_check: number | null;
  level: number;
  snippet: { before: string; hit: string; after: string };
  links: PageLink[];
  tags: string[];
};

export type Unread = { url: string; site_id: number; host: string; status: SiteStatus; reason: string; tags: string[] };

export type ManualCheck = { running: boolean; step: string; result: string };

export type SearchAnswer = {
  term: string;
  tag: string;
  results: PageResult[];
  sites: Site[];
  candidates: Site[];
  unread: Unread[];
  scanned: number;
  scanned_sites: number;
  live: LiveSearch | null;
  last: LastSearch | null;
  manual: Record<string, ManualCheck>;
};

export type SitesAnswer = {
  total: number;
  page: number;
  size: number;
  rows: Site[];
  tags: { tag: string; n: number }[];
  manual: Record<string, ManualCheck>;
};

export type CheckRecord = {
  id: number;
  url: string;
  at: number;
  status: SiteStatus;
  slow: number;
  incomplete: number;
  reason: string;
  load_ms: number | null;
  method: string;
  detail: {
    dns?: Record<string, Record<string, string[]>>;
    tries?: { url: string; http: number; result: string; ms: number | null }[];
  };
};

export type SiteDetail = {
  site: Site;
  history: CheckRecord[];
  pages: { id: number; url: string; title: string; depth: number; words: number; fetched_at: number }[];
  manual: ManualCheck | null;
};

export type SavedPage = {
  id: number;
  url: string;
  title: string;
  text: string;
  words: number;
  fetched_at: number;
  changed_at: number;
  host: string;
  status: SiteStatus;
  links: PageLink[];
};

export type Override = {
  id: number;
  kind: "delete" | "wrong_tag" | "working";
  scope: "url" | "domain";
  target: string;
  tag: string;
  at: number;
};

export type SourcesAnswer = {
  rows: {
    id: number;
    url: string;
    kind: "site" | "directory";
    origin: string;
    added_at: number;
    last_run: number | null;
    result: string;
    found: number;
  }[];
  lists: { name: string; n: number; working: number }[];
};

export type Settings = Limits & {
  resolvers: string[];
  use_system_resolver: boolean;
  workers: number;
  per_host_rate: number;
  parallel_checks: number;
  fast_timeout: number;
  crawl_timeout: number;
  long_timeout: number;
  browser_timeout: number;
  slow_ms: number;
  background: boolean;
  respect_robots: boolean;
  use_browser: boolean;
  save_html: boolean;
  recheck_working_h: number;
  recheck_unknown_h: number;
};

export type SettingsAnswer = { settings: Settings; active_resolvers: string[]; refused_resolvers: string[] };

export type ConnectionsAnswer = {
  groups: { tool: string; purpose: string; zone: string; hosts: number; n: number; ok: number; last_at: number }[];
  recent: { tool: string; purpose: string; host: string; ip: string; zone: string; n: number; ok: number; last_at: number }[];
  net: NetView;
};
