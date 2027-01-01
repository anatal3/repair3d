const BOUNDS: Record<string, [number, number]> = { max_depth: [1, 40], max_pages: [10, 200_000], stop_after_hits: [1, 1000] };

/** Per-search limits sent by the UI, clamped. Unknown keys are ignored. */
export function readLimits(input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, [min, max]] of Object.entries(BOUNDS)) {
    const value = Number((input as Record<string, unknown> | null)?.[key]);
    if (Number.isFinite(value)) out[key] = Math.min(max, Math.max(min, Math.round(value)));
  }
  return out;
}
