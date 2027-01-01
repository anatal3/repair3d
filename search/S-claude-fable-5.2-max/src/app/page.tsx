import { JostarApp } from "@/components/jostar-app";
import { defaultSettings, loadSettings, runEngine } from "@/lib/engine-adapter";
import type { Dashboard } from "@/lib/types";

export const dynamic = "force-dynamic";

const empty: Dashboard = {
  sites: [],
  total: 0,
  stats: { total: 0, working: 0, unknown: 0, unreachable: 0, filtered: 0, unverified: 0, pages: 0, links: 0, deleted: 0 },
  jobs: [],
  gate: null,
  snapshot: null,
  settings: defaultSettings,
};

export default async function HomePage() {
  const [output, settings] = await Promise.all([runEngine("dashboard", ["--limit=60"]), loadSettings()]);
  const initial: Dashboard = output.ok === false ? { ...empty, ok: false, error: output.error, settings } : { ...(output as unknown as Dashboard), settings };
  return <JostarApp initial={initial} />;
}
