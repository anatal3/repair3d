import { readFileSync } from "node:fs";
import { join } from "node:path";

const folder = join(process.cwd(), "analysis");

export type Evidence = "VERIFIED" | "READ" | "CLAIMED";

export type Implementation = {
  id: string;
  folder: string;
  runs: string;
  scores: Record<string, number>;
  tests: Record<string, "pass" | "fail" | "partial" | "none">;
  ramMb: number | null;
  firstResultS: number | null;
};

export type Summary = {
  components: { key: string; title: string }[];
  tests: { key: string; title: string }[];
  base: string;
  implementations: Implementation[];
};

export type Part = {
  name: string;
  source: string;
  paths: string[];
  component: string;
  score: number;
  dependencies: string[];
  license: string;
  extraction: string;
  evidence: Evidence;
  note: string;
};

export const readText = (file: string) => readFileSync(join(folder, file), "utf8");
export const readSummary = () => JSON.parse(readText("summary.json")) as Summary;
export const readParts = () => (JSON.parse(readText("components.json")) as { parts: Part[] }).parts;
