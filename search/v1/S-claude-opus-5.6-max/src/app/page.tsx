import type { Metadata } from "next";
import { SearchView } from "@/components/search-view";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

async function termOf(props: Props): Promise<string> {
  const { q } = await props.searchParams;
  return (Array.isArray(q) ? q[0] : (q ?? "")).trim().slice(0, 200);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const term = await termOf(props);
  return term ? { title: term } : {};
}

export default async function SearchPage(props: Props) {
  return <SearchView term={await termOf(props)} />;
}
