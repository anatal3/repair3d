import { promises as fs } from "node:fs";
import path from "node:path";

/** Everything the viewer shows lives in ./analysis (the deliverables folder). */
const ROOT = path.join(process.cwd(), "analysis");

export const RAW_FILES: Record<string, string> = {
  "REPORT.md": "REPORT.md",
  "ASSEMBLY_PLAN.md": "ASSEMBLY_PLAN.md",
  "components.json": "components.json",
  "scores.json": "scores.json",
  "PROGRESS.md": "PROGRESS.md",
  "SUMMARY.md": "testkit/results/SUMMARY.md",
  "summary.json": "testkit/results/summary.json",
  "static_scan.json": "testkit/results/static_scan.json",
  "kit.py": "testkit/kit.py",
  "mock_sites.py": "testkit/mock_sites.py",
  "fakenet.py": "testkit/fakenet.py",
  "run_one.sh": "testkit/run_one.sh",
  "README.md": "testkit/README.md",
};

export async function readText(rel: string): Promise<string | null> {
  try {
    return await fs.readFile(path.join(ROOT, rel), "utf8");
  } catch {
    return null;
  }
}

export async function readJson<T>(rel: string): Promise<T | null> {
  const text = await readText(rel);
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function listResults(): Promise<string[]> {
  try {
    const names = await fs.readdir(path.join(ROOT, "testkit", "results"));
    return names.filter((n) => n.endsWith(".json") || n.endsWith(".log") || n.endsWith(".md")).sort();
  } catch {
    return [];
  }
}

/** Raw result files are addressed by bare file name only (no path traversal). */
export async function readResult(name: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_.()\-]+$/.test(name) || name.includes("..")) return null;
  return readText(path.join("testkit", "results", name));
}

export type Verdict = "PASS" | "FAIL" | "PARTIAL" | "NOT_RUN" | "ERROR";

export type SummaryRow = {
  ran: boolean;
  starts?: boolean;
  start_error?: string | null;
  rss_mb?: number | string | null;
  first_result_s?: number | null;
  slow_tag?: boolean | null;
  incomplete_tag?: boolean | null;
  pass?: number;
  verdicts?: Record<string, Verdict>;
};

export type Scores = {
  components: Record<string, string>;
  evidence: Record<string, string>;
  implementations: {
    folder: string;
    short: string;
    stack: string;
    runs: string;
    kit: string;
    scores: Record<string, number | null>;
    note: string;
  }[];
};

export type ComponentEntry = {
  id: string;
  component: string;
  title: string;
  source_folder: string;
  paths: string[];
  score: number;
  dependencies: string[];
  license: string;
  extraction: string;
  evidence: string;
  role: string;
  notes: string;
};
