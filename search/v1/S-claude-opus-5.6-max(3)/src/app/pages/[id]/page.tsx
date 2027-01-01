import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedPageView } from "@/components/saved-page-view";

export const metadata: Metadata = { title: "متن ذخیره‌شده" };

export default async function SavedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <SavedPageView id={Number(id)} />;
}
