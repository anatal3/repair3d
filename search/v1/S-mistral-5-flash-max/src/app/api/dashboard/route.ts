import { getDashboardData } from "@/lib/data";
import { apiError } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getDashboardData());
  } catch (error) {
    return apiError(error);
  }
}
