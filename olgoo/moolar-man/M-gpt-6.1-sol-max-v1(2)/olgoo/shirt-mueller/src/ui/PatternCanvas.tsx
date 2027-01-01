import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  MousePointer2,
  Hand,
  Ruler,
  Undo2,
  Redo2,
  Layers2,
  Maximize2,
  Minus,
  Plus,
  Scan,
  ChevronDown,
  Focus,
  X,
} from "lucide-react";
import type { Draft, PatternPiece } from "../core/types";
import { buildScene, pathD } from "../core/scene";
import type { P } from "../core/bezier";
import { dist } from "../core/bezier";
export type ViewMode = "main" | "all" | "piece" | "step";
export interface CanvasProps {
  draft: Draft;
  selected: string | null;
  onSelect: (id: string) => void;
  view: ViewMode;
  setView: (v: ViewMode) => void;
  stepIds: string[];
  hidden: string[];
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  error?: string;
}
const MAIN = [
  "back",
  "front_left",
  "sleeve",
  "yoke",
  "collar_stand",
  "collar",
  "cuff",
  "pocket",
  "sleeve_placket",
  "sleeve_underlap",
];
const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
export function Thumb({ piece }: { piece: PatternPiece }) {
  const b = piece.box,
    w = b.x1 - b.x0,
    h = b.y1 - b.y0;
  return (
    <svg
      viewBox={`${b.x0 - 1} ${b.y0 - 1} ${w + 2} ${h + 2}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d={pathD(piece.net, true)}
        stroke="currentColor"
        strokeWidth={Math.max(w, h) / 45}
        fill="currentColor"
        fillOpacity=".055"
      />
    </svg>
  );
}
export default function PatternCanvas({
  draft,
  selected,
  onSelect,
  view,
  setView,
  stepIds,
  hidden,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  error,
}: CanvasProps) {
  const [tool, setTool] = useState<"select" | "pan" | "measure">("select");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [layersOpen, setLayersOpen] = useState(false);
  const [layers, setLayers] = useState({
    guides: true,
    seam: true,
    grain: true,
    labels: true,
    points: false,
  });
  const [measure, setMeasure] = useState<P[]>([]);
  const [dragging, setDragging] = useState(false);
  const [viewport, setViewport] = useState({ width: 700, height: 450 });
  const root = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; pan: P } | null>(null);
  const ids = draft.pieces
    .filter(
      (p) =>
        !hidden.includes(p.id) &&
        (view === "all" ||
          (view === "main" && MAIN.includes(p.id)) ||
          (view === "piece" && p.id === selected) ||
          (view === "step" && (!stepIds.length || stepIds.includes(p.id)))),
    )
    .map((p) => p.id);
  const idKey = ids.join(",");
  const scene = useMemo(() => buildScene(draft, ids), [draft, idKey]);
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setMeasure([]);
  }, [view, selected, idKey]);
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const resize = () => {
      const r = node.getBoundingClientRect();
      setViewport({ width: r.width, height: r.height });
    };
    if (typeof ResizeObserver === "undefined") {
      resize();
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const reset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setMeasure([]);
  };
  const z = (value: number) => setZoom(Math.max(0.45, Math.min(4, value)));
  const world = (e: PointerEvent<SVGSVGElement>) => {
    const p = svg.current!.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const mapped = p.matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: mapped.x, y: mapped.y };
  };
  const selectedPiece = draft.pieces.find((p) => p.id === selected);
  const drawWidth = scene.width + 16,
    drawHeight = scene.height + 13;
  const viewX = -8 + pan.x + (drawWidth - drawWidth / zoom) / 2,
    viewY = -7 + pan.y + (drawHeight - drawHeight / zoom) / 2;
  const viewW = drawWidth / zoom,
    viewH = drawHeight / zoom;
  const viewBox = `${viewX} ${viewY} ${viewW} ${viewH}`;
  const pixelScale = Math.min(viewport.width / viewW, viewport.height / viewH);
  const interval =
    [1, 2, 5, 10, 20, 50, 100].find((n) => n * pixelScale >= 42) ?? 100;
  const ticks = (start: number, extent: number, pad: number) =>
    Array.from({ length: Math.ceil(extent / interval) + 2 }, (_, i) => {
      const value = Math.floor(start / interval) * interval + i * interval;
      return { value, position: pad + (value - start) * pixelScale };
    });
  const xTicks = ticks(
    viewX,
    viewW,
    10 + (viewport.width - viewW * pixelScale) / 2,
  );
  const yTicks = ticks(
    viewY,
    viewH,
    14 + (viewport.height - viewH * pixelScale) / 2,
  );
  const name =
    view === "piece"
      ? selectedPiece?.name
      : view === "all"
        ? "همه قطعات"
        : view === "step"
          ? "نمای آموزشی"
          : "نمای اصلی";
  return (
    <section className="canvas-shell" ref={root} aria-label="میز الگوی زنده">
      <div className="canvas-heading">
        <div className="canvas-title">
          <span className="live-dot" />
          <h2>میز الگو</h2>
          <span className="tiny-divider" />
          <button
            className="text-button view-button"
            onClick={() => setView(view === "all" ? "main" : "all")}
          >
            {name}
            <ChevronDown size={13} />
          </button>
        </div>
        <div className="canvas-top-actions">
          <div className="layer-menu-wrap">
            <button
              className={`icon-button ${layersOpen ? "active" : ""}`}
              title="لایه‌های نمایش"
              aria-label="لایه‌های نمایش"
              onClick={() => setLayersOpen(!layersOpen)}
            >
              <Layers2 size={17} />
            </button>
            {layersOpen && (
              <div className="layer-menu">
                <h4>لایه‌های نمایش</h4>
                {(Object.keys(layers) as (keyof typeof layers)[]).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={layers[k]}
                      onChange={() => setLayers({ ...layers, [k]: !layers[k] })}
                    />
                    <span>
                      {
                        {
                          guides: "خطوط راهنما",
                          seam: "جای دوخت",
                          grain: "راه‌پارچه",
                          labels: "نام قطعات",
                          points: "نقاط ترسیم",
                        }[k]
                      }
                    </span>
                  </label>
                ))}
                <small>لایه‌های چاپ مستقل و کامل‌اند.</small>
              </div>
            )}
          </div>
          <button
            className="icon-button"
            title="تمام‌صفحه"
            aria-label="تمام‌صفحه"
            onClick={() => {
              if (document.fullscreenElement) document.exitFullscreen();
              else root.current?.requestFullscreen().catch(() => {});
            }}
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
      <div className="canvas-tools">
        <div className="tool-group">
          {(
            [
              { id: "select", icon: MousePointer2, label: "انتخاب قطعه" },
              { id: "pan", icon: Hand, label: "جابه‌جایی میز" },
              { id: "measure", icon: Ruler, label: "اندازه‌گیری دو نقطه" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              className={`tool ${tool === t.id ? "selected" : ""}`}
              aria-label={t.label}
              title={t.label}
              onClick={() => {
                setTool(t.id);
                setMeasure([]);
              }}
            >
              <t.icon size={17} />
            </button>
          ))}
          <span className="tiny-divider" />
          <button
            className="tool"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="واگرد"
            title="واگرد"
          >
            <Undo2 size={17} />
          </button>
          <button
            className="tool"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="بازانجام"
            title="بازانجام"
          >
            <Redo2 size={17} />
          </button>
        </div>
        <div className="canvas-tool-meta">
          <span>سانتی‌متر</span>
          <span className="separator-dot" />
          <span>{fa(ids.length)} قطعه در نما</span>
          {view === "piece" && (
            <button
              className="icon-button"
              aria-label="بازگشت به نمای اصلی"
              onClick={() => setView("main")}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>
      <div
        className={`draft-surface tool-${tool} ${dragging ? "is-dragging" : ""}`}
      >
        <div className="ruler-horizontal" aria-hidden="true">
          {xTicks.map((t) => (
            <span
              className="ruler-tick"
              key={t.value}
              style={{ left: t.position }}
            >
              {t.value}
              <i />
            </span>
          ))}
        </div>
        <div className="ruler-vertical" aria-hidden="true">
          {yTicks.map((t) => (
            <span
              className="ruler-tick"
              key={t.value}
              style={{ top: t.position }}
            >
              {t.value}
              <i />
            </span>
          ))}
        </div>
        <div className="canvas-sheet-mark">
          M. MÜLLER & SOHN<span>SHIRT DRAFT / {draft.input.size}</span>
        </div>
        <svg
          ref={svg}
          className="draft-svg"
          viewBox={viewBox}
          role="img"
          aria-label={`الگوی ${name}، ${ids.length} قطعه`}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) e.preventDefault();
            z(zoom * (e.deltaY > 0 ? 0.94 : 1.06));
          }}
          onPointerDown={(e) => {
            if (tool === "measure") {
              const p = world(e);
              setMeasure((m) => (m.length >= 2 ? [p] : [...m, p]));
              return;
            }
            if (tool === "pan" || e.target === e.currentTarget) {
              drag.current = { x: e.clientX, y: e.clientY, pan };
              setDragging(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }}
          onPointerMove={(e) => {
            if (!drag.current || !svg.current) return;
            const rect = svg.current.getBoundingClientRect();
            const factor =
              Math.max(drawWidth / rect.width, drawHeight / rect.height) / zoom;
            setPan({
              x: drag.current.pan.x - (e.clientX - drag.current.x) * factor,
              y: drag.current.pan.y - (e.clientY - drag.current.y) * factor,
            });
          }}
          onPointerUp={() => {
            drag.current = null;
            setDragging(false);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
          }}
        >
          {scene.placements.map(({ piece: p, x, y }, i) => {
            const chosen = p.id === selected;
            const b = p.box;
            const large = b.y1 - b.y0 > 35;
            return (
              <g
                key={p.id}
                transform={`translate(${x} ${y})`}
                className={`pattern-piece ${chosen ? "chosen" : ""}`}
                style={
                  {
                    "--piece-delay": `${Math.min(i, 5) * 55}ms`,
                  } as React.CSSProperties
                }
                onClick={(e) => {
                  if (tool === "select") {
                    e.stopPropagation();
                    onSelect(p.id);
                  }
                }}
                onDoubleClick={() => {
                  setView("piece");
                  onSelect(p.id);
                }}
              >
                <title>
                  {p.name}، {p.cut} برش{p.onFold ? " روی دولای بسته" : ""}.{" "}
                  {p.note}
                </title>
                {layers.seam && draft.input.seamOn && (
                  <path className="cut-path" d={pathD(p.cutPath, true)} />
                )}
                <path
                  className="net-path"
                  d={pathD(p.net, true)}
                  fill={chosen ? "#e5eee5" : "#fcfcf7"}
                  stroke={chosen ? "#3f765c" : "#638b75"}
                />
                {p.marks
                  .filter((m) =>
                    m.kind === "grain"
                      ? layers.grain
                      : ["guide", "pocket"].includes(m.kind)
                        ? layers.guides
                        : true,
                  )
                  .map((m) => (
                    <g key={m.id} className={`mark mark-${m.kind}`}>
                      <path d={pathD(m.segs)} />
                    </g>
                  ))}
                {layers.points &&
                  p.edges.map((e) => (
                    <circle
                      key={e.id}
                      className="construction-point"
                      cx={e.segs[0].a.x}
                      cy={e.segs[0].a.y}
                      r=".35"
                    />
                  ))}
                {layers.labels &&
                  (large ? (
                    <g
                      className="piece-label"
                      transform={`translate(${p.label.x} ${p.label.y})`}
                    >
                      <text className="piece-number" y="-4.3">
                        {p.code}
                      </text>
                      <text className="piece-name" y="0">
                        {p.name}
                      </text>
                      <text className="piece-cut" y="3">
                        {fa(p.cut)} برش{" "}
                        {p.onFold
                          ? "روی دولای بسته"
                          : p.mirrored
                            ? "قرینه"
                            : ""}
                      </text>
                      <text className="piece-en" y="5.6">
                        {p.english.toUpperCase().split(" / ")[0]}
                      </text>
                    </g>
                  ) : (
                    <g
                      className="small-piece-label"
                      transform={`translate(${(b.x0 + b.x1) / 2} ${b.y1 + 3.3})`}
                    >
                      <text>
                        {p.name.split(" ")[0]}
                        <tspan x="0" dy="2.3">
                          {p.name.split(" ").slice(1).join(" ")}
                        </tspan>
                      </text>
                      <text className="small-code" y="-5.3">
                        {p.code}
                      </text>
                    </g>
                  ))}
                {chosen && (
                  <g className="selected-points">
                    {p.edges
                      .filter((e) =>
                        ["side", "shoulder", "armhole"].includes(e.kind),
                      )
                      .map((e) => (
                        <circle
                          key={e.id}
                          cx={e.segs[0].a.x}
                          cy={e.segs[0].a.y}
                          r=".38"
                        />
                      ))}
                  </g>
                )}
              </g>
            );
          })}
          {measure.length > 0 && (
            <g className="measurement-overlay">
              <circle cx={measure[0].x} cy={measure[0].y} r=".7" />
              {measure.length === 2 && (
                <>
                  <circle cx={measure[1].x} cy={measure[1].y} r=".7" />
                  <path
                    d={`M${measure[0].x},${measure[0].y} L${measure[1].x},${measure[1].y}`}
                  />
                  <text
                    x={(measure[0].x + measure[1].x) / 2}
                    y={(measure[0].y + measure[1].y) / 2 - 1.8}
                  >
                    {fa(dist(measure[0], measure[1]))} cm
                  </text>
                </>
              )}
            </g>
          )}
        </svg>
        {!ids.length && (
          <div className="canvas-empty">
            <Layers2 size={30} />
            <h3>قطعه‌ای در این نما نیست</h3>
            <p>از فهرست قطعات، نمایش یک قطعه را روشن کنید.</p>
          </div>
        )}
        {tool === "measure" && (
          <div className="canvas-hint">
            <Ruler size={14} />
            {measure.length === 2
              ? `فاصله مستقیم: ${fa(dist(measure[0], measure[1]))} سانتی‌متر`
              : "دو نقطه روی میز انتخاب کنید"}
          </div>
        )}
        {error && (
          <div className="canvas-error">
            <h3>اندازه‌ها نیاز به بازبینی دارند</h3>
            <p>{error}</p>
            <span>
              آخرین هندسه قابل رسم نمایش داده می‌شود؛ خروجی مسدود است.
            </span>
          </div>
        )}
      </div>
      <div className="canvas-bottom">
        <div className="zoom-control">
          <button aria-label="کوچک‌نمایی" onClick={() => z(zoom - 0.15)}>
            <Minus size={14} />
          </button>
          <span>{fa(zoom * 100)}٪</span>
          <button aria-label="بزرگ‌نمایی" onClick={() => z(zoom + 0.15)}>
            <Plus size={14} />
          </button>
          <span className="tiny-divider" />
          <button onClick={reset} aria-label="برازش نما" title="برازش نما">
            <Scan size={16} />
          </button>
        </div>
        <div className="canvas-legend">
          <span>
            <i className="legend-net" />
            خط دوخت
          </span>
          <span>
            <i className="legend-cut" />
            خط برش
          </span>
          <span>
            <i className="legend-guide" />
            راهنما
          </span>
        </div>
        <button
          className="canvas-fit"
          title="نمایش همه قطعات"
          onClick={() => {
            setView("all");
            reset();
          }}
        >
          <Focus size={15} />
          <span>نمای کلی</span>
        </button>
      </div>
    </section>
  );
}
