import type { Metadata } from "next";
import { SourcesView } from "@/components/sources-view";

export const metadata: Metadata = { title: "منابع" };

export default function SourcesPage() {
  return <SourcesView />;
}
