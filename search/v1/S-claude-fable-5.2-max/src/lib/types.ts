export type SiteStatus = "working" | "unknown" | "unreachable" | "filtered" | "unverified";

export type Site = {
  id: number;
  url: string;
  domain: string;
  title: string | null;
  status: SiteStatus;
  reason: string | null;
  flags: string[];
  loadTime: number | null;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  source: string;
  manualWorking: boolean;
  checking: boolean;
  tags: string[];
};

export type GateProbe = { kind: string; target: string; ok: boolean; ambiguous?: boolean; detail: string; ms: number };
export type Gate = {
  state: "shutdown" | "international" | "inconclusive" | "unconfigured";
  canWrite: boolean;
  message: string;
  checkedAt: number;
  checkedAtIso: string;
  probes: GateProbe[];
};

export type Job = {
  id: number;
  query: string;
  status: string;
  depthLimit: number;
  pageLimit: number;
  pagesScanned: number;
  foundCount: number;
  message: string | null;
  complete: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Stats = {
  total: number;
  working: number;
  unknown: number;
  unreachable: number;
  filtered: number;
  unverified: number;
  pages: number;
  links: number;
  deleted: number;
};

export type Settings = { depth: number; pageLimit: number; rateLimit: number; timeout: number; retries: number; resultLimit: number };

export type Dashboard = {
  ok?: boolean;
  error?: string;
  sites: Site[];
  total: number;
  stats: Stats;
  jobs: Job[];
  gate: Gate | null;
  snapshot: { entries: number; error?: string } | null;
  settings: Settings;
};

export type SearchResult = {
  id: number;
  url: string;
  exactUrl: string;
  title: string;
  domain: string;
  section: string | null;
  snippet: string;
  matchIn: string;
  depth: number;
  status: SiteStatus;
  flags: string[];
  loadTime: number | null;
  crawledAt: string | null;
  siteId: number | null;
  tags: string[];
};

export type SearchAnswer = {
  ok?: boolean;
  error?: string;
  query: string;
  results: SearchResult[];
  hiddenUnavailable: number;
  indexedPages: number;
  message: string;
  lastJob: Job | null;
};

export type JobStatus = {
  ok?: boolean;
  error?: string;
  job: Job;
  results: SearchResult[];
  hiddenUnavailable: number;
  indexedPages: number;
  queue: Record<string, number>;
  skipped: Record<string, number>;
};

export type HistoryRow = {
  attempted_url: string;
  status: string;
  reason: string;
  http_status: number | null;
  load_time: number | null;
  resolver: string | null;
  transport: string | null;
  created_at: string;
};

export type Tally = { passed: number; total: number };
export type Acceptance = {
  ok: boolean;
  generatedAt: string;
  required: Tally;
  requiredFallback: Tally;
  additional: Tally;
  additionalFallback: Tally;
  tests: Array<{ name: string; mode: string; outcome: string; required: boolean }>;
  outgoing: { total: number; byKind: Record<string, number>; nonLoopbackTargets: string[]; httpTransports: string[] };
  realDatabase: { present: boolean; mockRows: number };
  notes: string[];
};

export type Report = {
  ok?: boolean;
  error?: string;
  outgoing: Array<{ id: number; kind: string; target: string; resolver: string | null; outcome: string; detail: string | null; created_at: string }>;
  outgoingTotal: number;
  tools: Record<string, boolean>;
  python: Record<string, boolean>;
  tagger: { mode: string; terms: number };
  fts: string;
  browser: { bundled: boolean; runnable: boolean; path?: string; missingLibraries?: string[]; detail?: string };
  resolvers: { use: string[]; skipped_foreign: string[]; sources: Record<string, string> };
  canaries: string[];
  domesticControls: string[];
  fingerprints: string[];
  overrides: Array<{ action: string; url: string | null; domain: string | null; tag: string | null; created_at: string }>;
  gate: Gate | null;
  userAgent: string;
  acceptance: Acceptance | null;
};
