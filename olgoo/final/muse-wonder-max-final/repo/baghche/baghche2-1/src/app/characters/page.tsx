import type { Metadata } from "next";
import CharacterStudioLoader from "@/components/CharacterStudioLoader";
import { getDossier } from "@/lib/dossier-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "چهره‌های فیلم «باغچه‌ی اطفال» — منابع و بازسازی" };

export default async function CharactersPage() {
  const { entries, source } = await getDossier();
  return <CharacterStudioLoader entries={entries} source={source} />;
}
