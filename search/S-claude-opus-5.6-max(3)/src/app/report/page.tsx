import type { Metadata } from "next";
import { ReportView } from "@/components/report-view";

export const metadata: Metadata = { title: "گزارش" };

export default function ReportPage() {
  return <ReportView />;
}
