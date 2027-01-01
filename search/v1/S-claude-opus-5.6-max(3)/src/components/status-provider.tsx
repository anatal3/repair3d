"use client";

import { createContext, useContext, type ReactNode } from "react";
import { type EngineError, useEngine } from "@/lib/client";
import type { EngineStatus } from "@/lib/types";

type StatusValue = {
  status: EngineStatus | null;
  error: EngineError | null;
  /** True only while the shutdown is confirmed and writes are allowed. */
  recording: boolean;
  refresh: () => Promise<void>;
};

const StatusContext = createContext<StatusValue>({
  status: null,
  error: null,
  recording: false,
  refresh: async () => {},
});

export function StatusProvider({ children }: { children: ReactNode }) {
  const { data, error, refresh } = useEngine<EngineStatus>("/status", 4000);
  return (
    <StatusContext.Provider value={{ status: data, error, recording: Boolean(data?.recording) && !error, refresh }}>
      {children}
    </StatusContext.Provider>
  );
}

export const useStatus = () => useContext(StatusContext);
