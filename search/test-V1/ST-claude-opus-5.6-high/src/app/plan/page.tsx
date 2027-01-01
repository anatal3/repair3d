import { Document } from "@/components/document";
import { readText } from "@/lib/analysis";

export const metadata = { title: "برنامه‌ی مونتاژ" };

export default function PlanPage() {
  return <Document text={readText("ASSEMBLY_PLAN.md")} />;
}
