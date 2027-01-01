import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SavedView } from "@/components/saved-view";

export const metadata: Metadata = { title: "متن ذخیره‌شده" };

export default async function SavedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return <SavedView id={Number(id)} />;
}
