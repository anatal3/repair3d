import { loadSettings, saveSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await loadSettings());
}

// Settings are not part of the recorded data, and the detector itself depends
// on them, so they stay editable while recording is locked.
export async function PUT(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return Response.json({ error: "این درخواست از سایت دیگری آمده است." }, { status: 403 });
  const error = await saveSettings((await request.json().catch(() => ({}))) ?? {});
  return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true });
}
