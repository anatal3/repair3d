"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class EngineError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | undefined>;

export function engineUrl(path: string, query: Query = {}): string {
  const params = new URLSearchParams({ path });
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return `/api/engine?${params}`;
}

async function read<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new EngineError(data.error ?? "پاسخی از موتور نیامد", response.status);
  return data;
}

export async function get<T>(path: string, query: Query = {}): Promise<T> {
  return read<T>(await fetch(engineUrl(path, query), { cache: "no-store" }));
}

export async function post<T = { ok: true }>(path: string, body: unknown = {}): Promise<T> {
  return read<T>(
    await fetch(engineUrl(path), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

/** Polls the local engine. The previous answer stays on screen while a new one loads. */
export function usePolled<T>(path: string | null, query: Query, every: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<EngineError | null>(null);
  const key = path ? engineUrl(path, query) : "";
  const latest = useRef(key);

  const refresh = useCallback(async () => {
    if (!key) return;
    latest.current = key;
    try {
      const fresh = await read<T>(await fetch(key, { cache: "no-store" }));
      if (latest.current === key) {
        setData(fresh);
        setError(null);
      }
    } catch (problem) {
      if (latest.current === key) {
        setError(problem instanceof EngineError ? problem : new EngineError("برنامه در دسترس نیست", 0));
      }
    }
  }, [key]);

  useEffect(() => {
    if (!key) return;
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const loop = async () => {
      await refresh();
      if (alive) timer = setTimeout(loop, every);
    };
    void loop();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, every, refresh]);

  return { data, error, refresh };
}
