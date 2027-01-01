import { SearchView } from "@/components/search-view";

type Props = { searchParams: Promise<{ q?: string | string[]; tag?: string | string[] }> };

const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 200);
  const tag = first(params.tag).slice(0, 80);
  return <SearchView key={`${q}|${tag}`} q={q} tag={tag} />;
}
