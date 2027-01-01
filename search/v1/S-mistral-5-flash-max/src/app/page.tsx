import { getDashboardData } from "@/lib/data";
import { JostarApp } from "@/components/jostar-app";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getDashboardData();
  return <JostarApp initialData={data} />;
}
