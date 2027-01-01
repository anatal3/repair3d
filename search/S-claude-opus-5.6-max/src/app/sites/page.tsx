import type { Metadata } from "next";
import { SitesView } from "@/components/sites-view";

export const metadata: Metadata = { title: "سایت‌ها" };

type Props = { searchParams: Promise<{ q?: string; tag?: string }> };

export default async function SitesPage({ searchParams }: Props) {
  const { q = "", tag = "" } = await searchParams;
  return <SitesView key={`${q}|${tag}`} initial={{ q: String(q), tag: String(tag) }} />;
}
