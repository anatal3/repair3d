"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class EngineError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly detail = "",
  ) {
    super(message);
  }
}

async function read<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new EngineError(body.message ?? "پاسخی از موتور نرسید.", body.error ?? "unknown", body.detail);
  }
  return body as T;
}

export async function getJson<T>(path: string): Promise<T> {
  return read<T>(await fetch(`/api/engine${path}`, { cache: "no-store" }));
}

export async function postJson<T = { ok: true }>(path: string, body: unknown = {}): Promise<T> {
  return read<T>(
    await fetch(`/api/engine${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

type Loaded<T> = { path: string; data: T | null; error: EngineError | null };

/** Loads a path and repeats every `interval` ms (0 = once). */
export function useEngine<T>(path: string | null, interval = 0) {
  const [loaded, setLoaded] = useState<Loaded<T>>({ path: "", data: null, error: null });
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!path) return;
    const ticket = ++latest.current;
    try {
      const data = await getJson<T>(path);
      if (ticket === latest.current) setLoaded({ path, data, error: null });
    } catch (cause) {
      const error = cause instanceof EngineError ? cause : new EngineError("ارتباط با برنامه قطع شد.", "offline");
      if (ticket === latest.current) {
        setLoaded((old) => ({ path, data: old.path === path ? old.data : null, error }));
      }
    }
  }, [path]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    if (!interval) return () => clearTimeout(first);
    const timer = setInterval(refresh, interval);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh, interval]);

  const current = loaded.path === path;
  return {
    data: current ? loaded.data : null,
    error: current ? loaded.error : null,
    loading: Boolean(path) && (!current || (!loaded.data && !loaded.error)),
    refresh,
  };
}
