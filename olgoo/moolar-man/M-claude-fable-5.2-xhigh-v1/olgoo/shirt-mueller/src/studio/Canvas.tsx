import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Box } from "../core/bezier";
import { type Item, type Layer, type Scene, STROKE_MM, TEXT_MM, toD } from "../core/scene";

export interface CanvasApi {
  fit: () => void;
  zoom: (k: number) => void;
}
interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Props {
  scene: Scene;
  layers: Set<Layer>;
  /** شناسهٔ برگه یا «all» */
  focus: string;
  /** شناسهٔ مرحله‌ها به ترتیب؛ با stepIndex فقط تا همان مرحله رسم می‌شود */
  order: string[];
  stepIndex: number | null;
  api: MutableRefObject<CanvasApi | null>;
}

const PX: Record<string, number> = { main: 2, stitch: 1.2, cut: 2, guide: 0.8, fold: 1, pleat: 1.1, slit: 1.5, place: 1, cf: 1, grain: 1.2, notch: 1.5, block: 1.7 };

export function Canvas({ scene, layers, focus, order, stepIndex, api }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ x: 0, y: 0, w: 1000, h: 800 });
  const viewRef = useRef(view);
  viewRef.current = view;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(50, el.clientWidth), h: Math.max(50, el.clientHeight) }));
    ro.observe(el);
    setSize({ w: Math.max(50, el.clientWidth), h: Math.max(50, el.clientHeight) });
    return () => ro.disconnect();
  }, []);

  const box: Box = scene.boxes[focus === "all" ? "all" : `sheet:${focus}`] ?? scene.boxes.all;
  const fit = useCallback(() => {
    const pad = 18;
    const bw = box.x1 - box.x0 + 2 * pad;
    const bh = box.y1 - box.y0 + 2 * pad;
    const k = Math.max(bw / size.w, bh / size.h);
    const w = size.w * k;
    const h = size.h * k;
    setView({ x: (box.x0 + box.x1) / 2 - w / 2, y: (box.y0 + box.y1) / 2 - h / 2, w, h });
  }, [box.x0, box.x1, box.y0, box.y1, size.w, size.h]);
  useEffect(fit, [fit]);

  const zoomAt = useCallback((k: number, cx?: number, cy?: number) => {
    const v = viewRef.current;
    const px = cx ?? v.x + v.w / 2;
    const py = cy ?? v.y + v.h / 2;
    const w = Math.min(20000, Math.max(20, v.w / k));
    const kk = v.w / w;
    setView({ x: px - (px - v.x) / kk, y: py - (py - v.y) / kk, w, h: v.h / kk });
  }, []);
  api.current = { fit, zoom: (k) => zoomAt(k) };

  // ——— جابه‌جایی و زوم ———
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef(0);
  const toWorld = (cx: number, cy: number) => {
    const r = host.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: v.x + ((cx - r.left) / r.width) * v.w, y: v.y + ((cy - r.top) / r.height) * v.h };
  };
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = toWorld(e.clientX, e.clientY);
      zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  const shown = useMemo(() => {
    const idx = new Map(order.map((s, i) => [s, i]));
    return scene.items.filter((it) => {
      if (it.layer !== "outline" && !layers.has(it.layer)) return false;
      if (stepIndex === null) return true;
      const i = idx.get(it.step);
      return i !== undefined && i <= stepIndex;
    });
  }, [scene, layers, order, stepIndex]);
  const current = stepIndex === null ? null : order[stepIndex];

  const render = (it: Item, i: number) => {
    const hot = current !== null && it.step === current;
    if (it.t === "path") {
      const st = STROKE_MM[it.stroke];
      const px = PX[it.stroke] ?? 1;
      return (
        <path
          key={i} d={toD(it.segs)} stroke={it.color} strokeWidth={hot ? px * 1.5 : px} vectorEffect="non-scaling-stroke"
          strokeDasharray={st.dash ? st.dash.map((v) => v * 2.2).join(" ") : undefined} opacity={current !== null && !hot ? 0.45 : 1}
        />
      );
    }
    if (it.t === "dot") {
      return it.fill
        ? <circle key={i} cx={it.p.x} cy={it.p.y} r={it.r * 1.6} fill={it.color} stroke="none" />
        : <circle key={i} cx={it.p.x} cy={it.p.y} r={it.r} stroke={it.color} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />;
    }
    const fs = TEXT_MM[it.size] * (it.size === "s" ? 1.25 : 1);
    return (
      <text
        key={i} x={it.p.x} y={it.p.y} fontSize={fs} fill={it.color} stroke="none" direction="rtl"
        fontWeight={it.size === "xl" ? 700 : 500}
        textAnchor={it.align === "c" ? "middle" : it.align === "r" ? "start" : "end"}
        transform={it.rot ? `rotate(${it.rot} ${it.p.x} ${it.p.y})` : undefined}
      >
        {it.text}
      </text>
    );
  };

  return (
    <div
      ref={host} className="dots absolute inset-0 touch-none overflow-hidden select-none" style={{ cursor: "grab" }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.current.size === 2) {
          const [a, b] = [...ptrs.current.values()];
          pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
        }
      }}
      onPointerMove={(e) => {
        const prev = ptrs.current.get(e.pointerId);
        if (!prev) return;
        ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const v = viewRef.current;
        if (ptrs.current.size === 1) {
          const k = v.w / size.w;
          setView({ ...v, x: v.x - (e.clientX - prev.x) * k, y: v.y - (e.clientY - prev.y) * k });
        } else if (ptrs.current.size === 2) {
          const [a, b] = [...ptrs.current.values()];
          const dd = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch.current > 0 && dd > 0) {
            const p = toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
            zoomAt(dd / pinch.current, p.x, p.y);
          }
          pinch.current = dd;
        }
      }}
      onPointerUp={(e) => ptrs.current.delete(e.pointerId)}
      onPointerCancel={(e) => ptrs.current.delete(e.pointerId)}
      onDoubleClick={fit}
    >
      <svg
        width={size.w} height={size.h} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label="نقشهٔ الگوی پیراهن"
        fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ fontFamily: "Vazirmatn, Tahoma, sans-serif" }}
      >
        {shown.map(render)}
      </svg>
    </div>
  );
}
