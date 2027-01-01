export type SiteStatus = "working" | "unknown" | "unreachable" | "filtered" | "unverified";

export type Site = {
  id: number;
  url: string;
  domain: string;
  title: string | null;
  status: SiteStatus;
  reason: string | null;
  loadTime: number | null;
  lastCheckedAt: string | null;
  source: string;
  tags: string[];
  manualWorking: boolean;
};

export type SearchResult = {
  id: number;
  url: string;
  exactUrl: string;
  title: string;
  domain: string;
  section: string | null;
  snippet: string;
  depth: number;
  status: SiteStatus;
  tags: string[];
  loadTime: number | null;
};

export type CrawlJob = {
  id: number;
  query: string;
  status: "queued" | "running" | "paused" | "done" | "blocked";
  depthLimit: number;
  pageLimit: number;
  pagesScanned: number;
  foundCount: number;
  createdAt: string;
};

export type ConnectivityState = {
  state: "unknown" | "shutdown" | "international" | "unconfigured";
  message: string;
  checkedAt: string | null;
  canWrite: boolean;
  probes: Array<{ target: string; outcome: string; resolver: string }>;
};

export type DashboardData = {
  sites: Site[];
  jobs: CrawlJob[];
  connectivity: ConnectivityState;
  stats: {
    total: number;
    working: number;
    unknown: number;
    unreachable: number;
    filtered: number;
    unverified: number;
    pages: number;
  };
  acceptance: { passed: number; total: number; reportPath: string };
};
