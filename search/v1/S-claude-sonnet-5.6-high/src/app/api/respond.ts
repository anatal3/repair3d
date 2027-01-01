import { ConnectedError } from "@/engine/guard";

export async function handle(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn());
  } catch (e) {
    const connected = e instanceof ConnectedError;
    if (!connected) console.error(e);
    return Response.json({ error: (e as Error).message, connected }, { status: connected ? 423 : 400 });
  }
}

/** Mutations: JSON only, and never from another web site open in the same browser. */
export async function body(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.includes("application/json")) {
    throw new Error("درخواست نامعتبر");
  }
  return (await request.json()) as Record<string, unknown>;
}
