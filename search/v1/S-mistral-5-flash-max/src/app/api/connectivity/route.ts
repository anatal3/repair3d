import { currentConnectivity, probeConnectivity } from "@/lib/connectivity";
import { apiError } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(currentConnectivity());
}

export async function POST() {
  try {
    return Response.json(await probeConnectivity(true));
  } catch (error) {
    return apiError(error);
  }
}
