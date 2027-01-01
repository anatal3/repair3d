import { useMemo } from "react";
import { buildDraft } from "../core/draft";
import type { Eases, Measures, Settings } from "../core/fields";
import { PIECE_COLOR, buildScene, toD } from "../core/scene";

export function Thumb({ m, e, s, className, draw }: { m: Measures; e: Eases; s: Settings; className?: string; draw?: boolean }) {
  const { paths, box } = useMemo(() => {
    const scene = buildScene(buildDraft(m, e, { ...s, seam: { ...s.seam, on: false } }));
    const list = scene.items.flatMap((it) =>
      it.t === "path" && (it.stroke === "main" || it.stroke === "dart")
        ? [{ id: it.id, d: toD(it.segs), piece: it.piece, main: it.stroke === "main" }]
        : [],
    );
    return { paths: list, box: scene.boxes.all };
  }, [m, e, s]);
  const p = 35;
  return (
    <svg
      className={`${className ?? ""} ${draw ? "draw" : ""}`}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
      viewBox={`${box.x0 - p} ${box.y0 - p} ${box.x1 - box.x0 + p * 2} ${box.y1 - box.y0 + p * 2}`}
    >
      {paths.map((q, i) => (
        <path
          key={q.id}
          d={q.d}
          fill="none"
          stroke={PIECE_COLOR[q.piece]}
          strokeWidth={q.main ? 7 : 3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={draw ? 1 : undefined}
          style={draw ? { animationDelay: `${Math.min(i, 18) * 0.06}s` } : undefined}
        />
      ))}
    </svg>
  );
}
