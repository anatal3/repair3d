import type { Metadata } from "next";
import { SitesView } from "@/components/sites-view";

export const metadata: Metadata = { title: "سایت‌ها" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SitesPage({ searchParams }: Props) {
  const params = await searchParams;
  const read = (key: string) => {
    const value = params[key];
    return ((Array.isArray(value) ? value[0] : value) ?? "").slice(0, 200);
  };
  const props = { q: read("q"), status: read("status"), tag: read("tag"), page: Math.max(1, Number(read("page")) || 1) };
  return <SitesView key={JSON.stringify([props.q, props.tag])} {...props} />;
}
