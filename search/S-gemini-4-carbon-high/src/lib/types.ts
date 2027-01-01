export interface ProbeLog {
  id?: number;
  timestamp: string;
  tool: string;
  destination: string;
  resolved_ip: string;
  resolver_used: string;
  purpose: string;
  status: string;
  latency_ms: number;
  notes: string;
}

export interface NetworkGuardState {
  international_connected: boolean;
  shutdown_confirmed: boolean;
  recording_allowed: boolean;
  reachable_sentinels: string[];
  warning_fa: string;
  probes: ProbeLog[];
}

export interface ResolverState {
  resolvers: string[];
  system_accepted: string[];
  system_rejected_foreign: string[];
}

export interface DashboardStats {
  initialized: boolean;
  sites_by_status: Record<string, number>;
  total_sites: number;
  total_pages: number;
  total_links: number;
  total_tags: number;
  total_overrides: number;
  top_tags: Array<{ tag: string; count: number }>;
  recent_checks?: Array<{
    id: number;
    url: string;
    status: string;
    reason: string;
    http_status: number;
    load_time_ms: number;
    resolved_ip: string;
    resolver_used: string;
    tool_used: string;
    checked_at: string;
  }>;
}

export interface ToolsStatus {
  sqlite_fts5: string;
  pyahocorasick: string;
  trafilatura: string;
  httpx_binary: boolean;
  dnsx_binary: boolean;
  katana_binary: boolean;
  headless_chromium: boolean;
  automaton_patterns: number;
  automaton_tags: number;
}

export interface OverrideRecord {
  id: number;
  scope_type: "url" | "domain";
  scope_value: string;
  override_type: "delete" | "wrong_tag" | "mark_working";
  tag_value: string;
  note: string;
  created_at: string;
}

export interface EngineStatusResponse {
  ok: boolean;
  network: NetworkGuardState;
  resolvers: ResolverState;
  stats: DashboardStats;
  tools: ToolsStatus;
  overrides: OverrideRecord[];
  connections: ProbeLog[];
  honest_limitations_fa: string[];
}

export interface PageSearchResult {
  page_id: number;
  url: string;
  exact_url: string;
  domain: string;
  title: string;
  matched_section: string;
  snippet: string;
  word_count: number;
  load_time_ms: number;
  has_broken_assets: boolean;
  is_slow: boolean;
  crawled_at: string;
  site_status: "working" | "unknown";
  site_reason: string;
  tags: string[];
}

export interface SiteMatchResult {
  site_id: number;
  url: string;
  domain: string;
  title: string;
  description: string;
  status: string;
  status_reason: string;
  load_time_ms: number;
  checked_at: string;
  tags: string[];
}

export interface SearchPayload {
  query: string;
  normalized_query: string;
  total_pages_scanned: number;
  total_sites: number;
  results: PageSearchResult[];
  site_matches: SiteMatchResult[];
  honest_coverage_fa: string;
}

export interface CrawlJobState {
  id: string;
  query: string;
  normalized_query: string;
  status: "running" | "paused" | "completed" | "stopped";
  max_depth: number;
  max_pages: number;
  pages_scanned: number;
  matches_found: number;
  stop_on_first_exact: number;
  bertina_checked: number;
  warnings: string[];
  pending_queue: number;
  recent_visited: Array<{
    url: string;
    depth: number;
    matched: number;
    visited_at: string;
  }>;
  search_snapshot: SearchPayload;
}

export interface SiteRecord {
  id: number;
  url: string;
  canonical_domain: string;
  title: string;
  description: string;
  source_origin: string;
  is_directory: number;
  status: "unverified" | "working" | "unknown" | "unreachable" | "filtered" | "deleted";
  status_reason: string;
  last_http_status: number;
  last_load_time_ms: number;
  last_resolved_ip: string;
  last_resolver_used: string;
  last_checked_at: string;
  next_check_at: string;
  check_count: number;
  discovered_from: string;
  tags: string[];
}

export interface AcceptanceAssertion {
  id: string;
  title_fa: string;
  passed: boolean;
  actual: string;
  expected: string;
  details: string;
}

export interface AcceptanceSuiteReport {
  all_passed: boolean;
  passed_count: number;
  total_count: number;
  duration_ms: number;
  real_db_sha256_before: string;
  real_db_sha256_after: string;
  assertions: AcceptanceAssertion[];
  outgoing_connections: ProbeLog[];
  honest_limitations_fa: string[];
}

const EN_TO_FA_DIGITS: Record<string, string> = {
  "0": "۰",
  "1": "۱",
  "2": "۲",
  "3": "۳",
  "4": "۴",
  "5": "۵",
  "6": "۶",
  "7": "۷",
  "8": "۸",
  "9": "۹",
};

export function toFaNum(val: number | string | undefined | null): string {
  if (val === undefined || val === null) return "۰";
  const formatted =
    typeof val === "number" ? val.toLocaleString("en-US") : String(val);
  return formatted.replace(/[0-9]/g, (d) => EN_TO_FA_DIGITS[d] || d);
}

export function getStatusMeta(status: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "working":
      return {
        label: "فعال (Working)",
        badgeClass:
          "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35",
      };
    case "unknown":
      return {
        label: "نامشخص / نیازمند بررسی انسانی (Unknown)",
        badgeClass:
          "bg-amber-500/15 text-amber-300 border border-amber-500/35",
      };
    case "unreachable":
      return {
        label: "غیرقابل‌دسترس (Unreachable)",
        badgeClass:
          "bg-slate-600/25 text-slate-300 border border-slate-500/40",
      };
    case "filtered":
      return {
        label: "فیلترشده (Filtered — حذف از نتایج)",
        badgeClass: "bg-rose-500/15 text-rose-300 border border-rose-500/35",
      };
    case "unverified":
    default:
      return {
        label: "بررسی‌نشده (Unverified)",
        badgeClass: "bg-sky-500/15 text-sky-300 border border-sky-500/30",
      };
  }
}
