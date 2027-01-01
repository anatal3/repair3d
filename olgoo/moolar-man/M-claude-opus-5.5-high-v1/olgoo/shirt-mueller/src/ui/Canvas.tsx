import { useEffect, useRef, useState } from "react";
import { type Layer, type Scene, STROKE_MM, colorOf, pieceMeta, toD } from "../core/scene";
import { STEP_IDS } from "../core/steps";

export function Canvas({ scene, layers, step, focus }: { scene: Scene; layers: Set<Layer>; step: string | null; focus: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const box = focus !== "all" && scene.boxes[focus] ? scene.boxes[focus] : scene.all;
  const pad = 4;
  const base = { x: box.x0 - pad, y: box.y0 - pad, w: box.x1 - box.x0 + 2 * pad, h: box.y1 - box.y0 + 2 * pad };
  const [view, setView] = useState(base);
  const key = `${focus}|${base.x.toFixed(1)}|${base.w.toFixed(1)}|${base.h.toFixed(1)}`;
  useEffect(() => setView(base), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useRef<{ x: number; y: number; v: typeof view } | null>(null);
  const stepIdx = step ? STEP_IDS.indexOf(step) : STEP_IDS.length;
  const visible = (s: string) => STEP_IDS.indexOf(s) <= stepIdx;

  const onWheel = (e: React.WheelEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const mx = view.x + ((e.clientX - r.left) / r.width) * view.w;
    const my = view.y + ((e.clientY - r.top) / r.height) * view.h;
    setView({ x: mx - (mx - view.x) * k, y: my - (my - view.y) * k, w: view.w * k, h: view.h * k });
  };
  return (
    <div className="canvas-wrap">
      <div className="canvas-tools">
        <button onClick={() => setView({ ...view, x: view.x + view.w * 0.1, y: view.y + view.h * 0.1, w: view.w * 0.8, h: view.h * 0.8 })}>+</button>
        <button onClick={() => setView({ ...view, x: view.x - view.w * 0.125, y: view.y - view.h * 0.125, w: view.w * 1.25, h: view.h * 1.25 })}>−</button>
        <button onClick={() => setView(base)}>کل</button>
      </div>
      <svg
        ref={ref}
        className="canvas"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={onWheel}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, v: view };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const el = ref.current;
          if (!d || !el) return;
          const r = el.getBoundingClientRect();
          const s = Math.max(d.v.w / r.width, d.v.h / r.height);
          setView({ ...d.v, x: d.v.x - (e.clientX - d.x) * s, y: d.v.y - (e.clientY - d.y) * s });
        }}
        onPointerUp={() => (drag.current = null)}
        role="img"
        aria-label="نقشهٔ الگوی پیراهن"
      >
        {scene.items.map((it, i) => {
          if (!layers.has(it.layer) || !visible(it.step)) return null;
          if (focus !== "all" && it.piece !== focus) return null;
          const faded = step && it.step !== step ? 0.35 : 1;
          if (it.t === "path") {
            const st = STROKE_MM[it.stroke];
            return (
              <path key={i} d={toD(it.segs)} fill="none" stroke={colorOf(it)} strokeWidth={Math.max(st.w / 10, view.w / 900)} strokeDasharray={st.dash ? `${st.dash[0] / 10} ${st.dash[1] / 10}` : undefined} opacity={faded} strokeLinecap="round" strokeLinejoin="round" />
            );
          }
          return (
            <text key={i} x={it.p.x} y={it.p.y} fontSize={it.size} textAnchor="middle" dominantBaseline="middle" fill={colorOf(it)} opacity={faded} transform={it.rot ? `rotate(${it.rot} ${it.p.x} ${it.p.y})` : undefined} style={{ direction: "rtl" }}>
              {it.text}
            </text>
          );
        })}
        {focus === "all" && scene.ids.map((id) => {
          const b = scene.boxes[id];
          return <text key={id} x={b.x0} y={b.y0 + 1} fontSize={0.9} fill={pieceMeta(id).color} textAnchor="start" opacity={0.9}>●</text>;
        })}
      </svg>
    </div>
  );
}
