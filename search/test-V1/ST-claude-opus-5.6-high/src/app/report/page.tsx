import { Document } from "@/components/document";
import { readText } from "@/lib/analysis";

export const metadata = { title: "گزارش کامل" };

export default function ReportPage() {
  return <Document text={readText("REPORT.md")} />;
}
