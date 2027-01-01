import { getSettings, updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getSettings());
}

/**
 * Settings are local operator config — always writable, even when the gate
 * blocks site-data recording. This is the deliberate escape hatch for
 * environments that (unlike the real shutdown scenario) have internet;
 * the warning banner still shows.
 */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  await updateSettings(body);
  return Response.json(await getSettings());
}
