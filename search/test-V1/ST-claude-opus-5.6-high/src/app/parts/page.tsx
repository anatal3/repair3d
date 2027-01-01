import { PartsList } from "@/components/parts-list";
import { readParts, readSummary } from "@/lib/analysis";

export const metadata = { title: "قطعه‌های قابل استفاده" };

export default function PartsPage() {
  return (
    <>
      <h1 className="text-3xl font-extrabold leading-snug">قطعه‌های قابل استفاده</h1>
      <PartsList parts={readParts()} components={readSummary().components} />
    </>
  );
}
