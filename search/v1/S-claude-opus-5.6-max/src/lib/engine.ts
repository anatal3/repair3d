import "server-only";

export const ENGINE_PORT = Number(process.env.PEYDA_PORT ?? 7717);
export const ENGINE_URL = process.env.PEYDA_ENGINE_URL ?? `http://127.0.0.1:${ENGINE_PORT}`;

/** Calls the local engine. The header proves the request did not come from a web page. */
export function callEngine(path: string, init: RequestInit = {}, timeoutMs = 60_000): Promise<Response> {
  return fetch(`${ENGINE_URL}${path}`, {
    ...init,
    headers: { "X-Peyda": "1", ...(init.body ? { "Content-Type": "application/json" } : {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function engineIsUp(): Promise<boolean> {
  try {
    return (await callEngine("/status", {}, 4000)).ok;
  } catch {
    return false;
  }
}
