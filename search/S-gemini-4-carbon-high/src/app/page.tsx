import { IntranetSearchApp } from "@/components/IntranetSearchApp";
import { invokePythonEngine } from "@/lib/engine-bridge";
import { EngineStatusResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialStatus =
    await invokePythonEngine<EngineStatusResponse>("status");

  return <IntranetSearchApp initialStatus={initialStatus} />;
}
