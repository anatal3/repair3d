import { SearchView } from "@/components/search-view";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const term = (Array.isArray(q) ? q[0] : q)?.trim().replace(/\s+/g, " ").slice(0, 300) ?? "";
  return <SearchView key={term} term={term} />;
}
