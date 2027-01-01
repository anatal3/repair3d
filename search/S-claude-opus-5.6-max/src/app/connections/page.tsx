import type { Metadata } from "next";
import { ConnectionsView } from "@/components/connections-view";

export const metadata: Metadata = { title: "اتصال‌ها" };

export default function ConnectionsPage() {
  return <ConnectionsView />;
}
