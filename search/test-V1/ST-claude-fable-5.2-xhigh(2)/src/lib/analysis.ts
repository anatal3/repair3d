import { readFileSync } from "node:fs";
import { join } from "node:path";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { decisions, type Decision } from "@/db/schema";

const ROOT = join(process.cwd(), "analysis");

/** Only these files can be shown; the key comes from the URL, the path never does. */
export const DOCS = {
  report: { file: "REPORT.md", title: "گزارش تحلیل", dir: "rtl" },
  plan: { file: "ASSEMBLY_PLAN.md", title: "برنامهٔ سرهم‌کردن", dir: "ltr" },
  kit: { file: "testkit/README.md", title: "کیت آزمون مشترک", dir: "ltr" },
} as const;
export type DocName = keyof typeof DOCS;

export const TEST_IDS = ["T1", "T2", "T3", "T4a", "T4b", "T5a", "T5b", "T6a", "T6b", "T6c", "T7", "T8", "T9", "T10a", "T10b", "T10c", "T11"] as const;
export const COMPONENT_IDS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M"] as const;
export const COMPONENT_FA: Record<string, string> = {
  A: "راستی‌آزمایی", B: "فیلترینگ و قطعی", C: "خزندهٔ عمیق", D: "برتینا", E: "منابع و پایگاه اولیه", F: "برچسب و فارسی",
  G: "شِما و بازنویسی‌ها", H: "جستجو", I: "رابط", J: "بستهٔ آفلاین", K: "آپارات و بله", L: "ایمنی", M: "آزمون و کیفیت",
};

export interface RunSummary {
  ran: boolean;
  started?: boolean;
  verdicts?: Record<string, string>;
  pass?: number;
  time_to_first_result_s?: number | null;
  rss_mb?: number | null;
  dns_resolvers_used?: string[];
  google_cloudflare_cdn_names?: string[];
  foreign_dns_resolvers_queried?: string[];
  foreign_dns_provider_ip_contacted?: string[];
  foreign_anchor_ips_probed?: string[];
  bertina_http_requests_served?: number;
  notes?: Record<string, string>;
}
export interface Part {
  id: string;
  source_folder: string;
  paths: string[];
  component: string;
  score: number;
  dependencies: string[];
  extraction_difficulty: string;
  evidence_level: string;
  evidence: string;
}
export interface Components {
  components: Part[];
  scores: Record<string, Record<string, { score: number; evidence: string }>>;
  license_note?: string;
}

export function readDoc(name: DocName): string {
  try {
    return readFileSync(join(ROOT, DOCS[name].file), "utf-8");
  } catch {
    return "# File not found\n\nThe analysis file is missing from this deployment.";
  }
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(join(ROOT, file), "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function loadSummary(): Record<string, RunSummary> {
  return readJson<Record<string, RunSummary>>("testkit/results/SUMMARY.json", {});
}

export function loadComponents(): Components {
  return readJson<Components>("components.json", { components: [], scores: {} });
}

let ready: Promise<unknown> | null = null;
function ensureTable(): Promise<unknown> {
  ready ??= db.execute(sql`
    create table if not exists decisions (
      id serial primary key,
      topic text not null,
      decision text not null,
      note text not null default '',
      created_at timestamptz not null default now()
    )`);
  return ready;
}

export async function listDecisions(): Promise<Decision[]> {
  try {
    await ensureTable();
    return await db.select().from(decisions).orderBy(desc(decisions.id)).limit(50);
  } catch {
    ready = null;
    return [];
  }
}

export async function addDecision(topic: string, decision: string, note: string): Promise<Decision> {
  await ensureTable();
  const [row] = await db.insert(decisions).values({ topic, decision, note }).returning();
  return row;
}
