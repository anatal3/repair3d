import type { Metadata } from "next";
import { SitesView } from "@/components/sites-view";
import type { SiteStatus } from "@/lib/types";

export const metadata: Metadata = { title: "سایت‌ها" };

const known: SiteStatus[] = ["working", "unknown", "filtered", "unreachable", "unverified"];

export default async function SitesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { q = "", status = "" } = await searchParams;
  return <SitesView initialQuery={String(q)} initialStatus={known.find((s) => s === status) ?? ""} />;
}
