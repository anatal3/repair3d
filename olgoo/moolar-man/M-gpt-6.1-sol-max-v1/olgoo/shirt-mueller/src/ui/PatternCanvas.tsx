import { useEffect, useMemo, useRef, useState } from "react";
import { Hand, MousePointer2, Ruler, Plus, Minus, Maximize, Expand, RotateCcw, MoveUpRight, Grid2X2 } from "lucide-react";
import { type Scene, type Layer, STYLES, svgPath } from "../core/scene";
import { type P, type Box, pt, dist } from "../core/bezier";
import { fa } from "../core/fields";
import { STEPS } from "../core/steps";
interface Props { scene: Scene; visible: Set<string>; active: string | null; onSelect: (id: string) => void; layers: Set<Layer>; focusRequest: { id: string | null; nonce: number }; tutorial: boolean; step: number; onStep: (step: number) => void }
export default function PatternCanvas({ scene, visible, active, onSelect, layers, focusRequest, tutorial, step, onStep }: Props) {
  const horizontalRuler = useRef<HTMLDivElement>(null), verticalRuler = useRef<HTMLDivElement>(null);
  const [rulers, setRulers] = useState<{ x: { at: number; value: number; major: boolean }[]; y: { at: number; value: number; major: boolean }[] }>({ x: [], y: [] });
  const svg = useRef<SVGSVGElement>(null), drag = useRef<{ x: number; y: number; box: Box } | null>(null);
  const [view, setView] = useState<Box | null>(null), [tool, setTool] = useState<"select" | "pan" | "measure">("select"), [points, setPoints] = useState<P[]>([]), [grid, setGrid] = useState(true);
  const full = useMemo(() => ({ x0: scene.box.x0 - 7, y0: scene.box.y0 - 7, x1: scene.box.x1 + 7, y1: scene.box.y1 + 7 }), [scene.box]);
  const vb = view ?? full, vw = vb.x1 - vb.x0, vh = vb.y1 - vb.y0;
  useEffect(() => { if (!focusRequest.id) setView(null); else { const p = scene.placed.find(p => p.piece.id === focusRequest.id); if (p) setView({ x0: p.box.x0 - 6, y0: p.box.y0 - 6, x1: p.box.x1 + 6, y1: p.box.y1 + 6 }); } }, [focusRequest.nonce]); // deliberate request-only focus, dimensions remain stable while editing
  const zoom = (factor: number) => { const cx = (vb.x0 + vb.x1) / 2, cy = (vb.y0 + vb.y1) / 2, w = Math.max(15, Math.min(600, vw / factor)), h = w * vh / vw; setView({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 }); };
  const toPoint = (x: number, y: number): P => { const p = svg.current!.createSVGPoint(); p.x = x; p.y = y; const q = p.matrixTransform(svg.current!.getScreenCTM()!.inverse()); return pt(q.x, q.y); };
  useEffect(() => {
    const element = svg.current;
    const updateRulers = () => {
      const matrix = element?.getScreenCTM(), row = horizontalRuler.current?.getBoundingClientRect(), column = verticalRuler.current?.getBoundingClientRect();
      if (!matrix || !row || !column || Math.abs(matrix.a) < 1e-8 || Math.abs(matrix.d) < 1e-8) return;
      const makeTicks = (start: number, end: number, scale: number, offset: number, origin: number) => {
        const desired = 45 / Math.abs(scale), power = 10 ** Math.floor(Math.log10(desired));
        const major = [1, 2, 5, 10].map(n => n * power).sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
        const minor = major / 5, values: { at: number; value: number; major: boolean }[] = [];
        const first = Math.ceil(start / minor), last = Math.floor(end / minor);
        for (let i = first; i <= last && values.length < 500; i++) { const value = Math.abs(i * minor) < 1e-8 ? 0 : i * minor; values.push({ at: scale * value + offset - origin, value, major: Math.abs(value / major - Math.round(value / major)) < 1e-6 }); }
        return values;
      };
      setRulers({ x: makeTicks((row.left - matrix.e) / matrix.a, (row.right - matrix.e) / matrix.a, matrix.a, matrix.e, row.left), y: makeTicks((column.top - matrix.f) / matrix.d, (column.bottom - matrix.f) / matrix.d, matrix.d, matrix.f, column.top) });
    };
    updateRulers();
    const observer = new ResizeObserver(updateRulers); if (element) observer.observe(element);
    window.addEventListener("resize", updateRulers);
    return () => { observer.disconnect(); window.removeEventListener("resize", updateRulers); };
  }, [vb.x0, vb.y0, vw, vh]);
  const stepDef = STEPS[step];
  return <div className={`canvas-shell ${grid ? "canvas-grid" : ""} ${tutorial ? "with-tutorial" : ""}`}>
    <div ref={horizontalRuler} className="ruler-horizontal exact-ruler" aria-hidden="true">{rulers.x.map(tick => <span key={tick.value.toFixed(6)} data-value={tick.value} data-major={tick.major} className={tick.major ? "major-tick" : "minor-tick"} style={{ left: tick.at }}>{tick.major ? fa(tick.value, 2) : ""}</span>)}</div>
    <div ref={verticalRuler} className="ruler-vertical exact-ruler" aria-hidden="true">{rulers.y.map(tick => <span key={tick.value.toFixed(6)} data-value={tick.value} data-major={tick.major} className={tick.major ? "major-tick" : "minor-tick"} style={{ top: tick.at }}>{tick.major ? <em>{fa(tick.value, 2)}</em> : ""}</span>)}</div>
    <div className="canvas-tools">
      <button title="انتخاب قطعه" aria-label="انتخاب قطعه" className={tool === "select" ? "active" : ""} onClick={() => { setTool("select"); setPoints([]); }}><MousePointer2 size={17}/></button>
      <button title="جابجایی بوم" aria-label="جابجایی بوم" className={tool === "pan" ? "active" : ""} onClick={() => { setTool("pan"); setPoints([]); }}><Hand size={17}/></button>
      <button title="اندازه‌گیری؛ دو نقطه را انتخاب کنید" aria-label="خط‌کش دو نقطه‌ای" className={tool === "measure" ? "active" : ""} onClick={() => { setTool("measure"); setPoints([]); }}><Ruler size={17}/></button>
      <span className="tool-divider"/>
      <button title="شبکهٔ بوم" aria-label="نمایش شبکه" className={grid ? "" : "muted"} onClick={() => setGrid(!grid)}><Grid2X2 size={16}/></button>
    </div>
    <div className="canvas-indicator"><span className="tiny-cross"/>نمای دوبعدی<span className="indicator-separator"/>سانتی‌متر</div>
    {tool === "measure" && <div className="measure-hint">دو نقطه روی بوم انتخاب کنید{points.length === 2 ? ` · ${fa(dist(points[0], points[1]), 2)} سانتی‌متر` : ""}</div>}
    <svg ref={svg} data-testid="pattern-canvas" className={`pattern-svg tool-${tool}`} viewBox={`${vb.x0} ${vb.y0} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="الگوی دوبعدی پیراهن با قطعات قابل انتخاب" onDoubleClick={() => setView(null)} onPointerDown={e => { if (tool === "pan") { drag.current = { x: e.clientX, y: e.clientY, box: vb }; e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerMove={e => { if (drag.current && svg.current) { const a = toPoint(drag.current.x, drag.current.y), b = toPoint(e.clientX, e.clientY), dx = b.x - a.x, dy = b.y - a.y; const v = view ?? full; setView({ x0: v.x0 - dx, x1: v.x1 - dx, y0: v.y0 - dy, y1: v.y1 - dy }); drag.current.x = e.clientX; drag.current.y = e.clientY; } }} onPointerUp={() => { drag.current = null; }} onClick={e => { if (tool === "measure") { const p = toPoint(e.clientX, e.clientY); setPoints(old => old.length >= 2 ? [p] : [...old, p]); } }}>
      {scene.placed.filter(p => visible.has(p.piece.id)).map(placed => {
        const narrow = placed.box.x1 - placed.box.x0 < 8 && placed.box.y1 - placed.box.y0 > 12;
        const selected = active === placed.piece.id, dimmed = tutorial && stepDef.pieces.length > 0 && !stepDef.pieces.includes(placed.piece.id);
        return <g key={placed.piece.id} className={`pattern-piece ${selected ? "selected-piece" : ""}`} opacity={dimmed ? 0.2 : 1} onClick={e => { if (tool === "select") { e.stopPropagation(); onSelect(placed.piece.id); } }}>
          <title>{placed.piece.name} — {placed.piece.note}</title>
          {placed.items.filter(it => it.kind === "path" && it.layer === "net").map(it => it.kind === "path" && <path key={`fill-${it.id}`} d={svgPath(it.segs, true)} className="piece-fill" fill={selected ? "#fcf0e4" : "#fffffd"} fillOpacity={selected ? 0.95 : 0.75} stroke="none"/>)}
          {placed.items.filter(it => layers.has(it.layer)).map(it => {
            const st = STYLES[it.layer];
            if (it.kind === "path") return <path key={it.id} d={svgPath(it.segs, it.closed)} fill="none" stroke={selected && it.layer === "net" ? "#bf713c" : st.color} strokeWidth={it.layer === "net" ? selected ? 1.55 : 1.2 : it.layer === "notches" ? 1.25 : 0.75} strokeDasharray={st.dash ? it.layer === "guides" ? "4 3" : "3 2" : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>;
            const isName = it.id.endsWith("-name"), isCode = it.id.endsWith("-code");
            if (narrow && !isName) return null;
            const x = narrow ? (placed.box.x0 + placed.box.x1) / 2 : it.p.x, y = narrow ? (placed.box.y0 + placed.box.y1) / 2 : it.p.y;
            return <text key={it.id} x={x} y={y} transform={narrow ? `rotate(-90 ${x} ${y})` : undefined} textAnchor="middle" fill={isName ? "#2c4d4d" : "#83917d"} fontSize={narrow ? 1.8 : it.size * (isName ? 4 : isCode ? 3.4 : 2.6)} fontWeight={isName ? 600 : 400} direction="rtl" stroke={isName ? "#fffffc" : "none"} strokeWidth={isName ? 0.65 : 0} paintOrder="stroke" style={{ pointerEvents: "none" }}>{it.text}</text>;
          })}
        </g>;
      })}
      {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={0.7} fill="#cf7847"/>)}
      {points.length === 2 && <g><path d={`M${points[0].x} ${points[0].y}L${points[1].x} ${points[1].y}`} stroke="#cf7847" strokeWidth="0.5" strokeDasharray="1 1"/><text data-testid="measure-distance" data-distance={dist(points[0], points[1])} x={(points[0].x + points[1].x) / 2} y={(points[0].y + points[1].y) / 2 - 2} textAnchor="middle" fontSize="2.6" fill="#ad5d2c">{fa(dist(points[0], points[1]), 2)} cm</text></g>}
    </svg>
    <div className="canvas-zoom" dir="ltr"><button aria-label="کوچک‌نمایی" title="کوچک‌نمایی" onClick={() => zoom(0.8)}><Minus size={15}/></button><span>{fa(Math.round((full.x1 - full.x0) / vw * 100), 0)}٪</span><button aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی" onClick={() => zoom(1.25)}><Plus size={15}/></button><i/><button title="جا دادن همهٔ قطعات" aria-label="جا دادن همهٔ قطعات" onClick={() => setView(null)}><Maximize size={16}/></button></div>
    <button className="canvas-fit-note" onClick={() => setView(null)}><Expand size={13}/>برای دیدن جزئیات بزرگ‌نمایی کنید</button>
    {tutorial && <div className="tutorial-card"><div className="tutorial-step-count">گام {fa(step + 1, 0)} از {fa(STEPS.length, 0)}</div><h3>{stepDef.title}</h3><p>{stepDef.body}</p>{stepDef.formula && <code dir="ltr">{stepDef.formula}</code>}<div className="tutorial-nav"><button className="secondary-button" disabled={step === 0} onClick={() => onStep(step - 1)}>گام قبل</button><div className="step-dots">{STEPS.map((s, i) => <button key={s.id} title={s.title} className={i === step ? "active" : ""} onClick={() => onStep(i)} />)}</div><button className="primary-button small" disabled={step === STEPS.length - 1} onClick={() => onStep(step + 1)}>گام بعد <MoveUpRight size={14}/></button></div></div>}
  </div>;
}
