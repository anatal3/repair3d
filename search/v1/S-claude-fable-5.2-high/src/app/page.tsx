import type { Metadata } from "next";
import { SearchView } from "@/components/search-view";
import { search } from "@/lib/queries";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

const read = async (props: Props) => String((await props.searchParams).q ?? "").trim().slice(0, 200);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const term = await read(props);
  return term ? { title: term } : {};
}

export default async function SearchPage(props: Props) {
  const term = await read(props);
  return <SearchView key={term} term={term} initial={term ? await search(term) : null} />;
}
