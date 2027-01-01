import type { Metadata } from "next";
import { NetworkView } from "@/components/network-view";

export const metadata: Metadata = { title: "اتصال‌ها" };

export default function NetworkPage() {
  return <NetworkView />;
}
