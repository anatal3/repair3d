import type { Metadata } from "next";
import { SitesView } from "@/components/sites-view";
import { listSites, listSources } from "@/lib/queries";

export const metadata: Metadata = { title: "سایت‌ها" };

type Props = { searchParams: Promise<{ status?: string; q?: string }> };

export default async function SitesPage({ searchParams }: Props) {
  const { status = "", q = "" } = await searchParams;
  const [list, sources] = await Promise.all([listSites(status, q, 0), listSources()]);
  return <SitesView key={`${status}|${q}`} status={status} query={q} initial={list} sources={sources} />;
}
