import { type PointerEvent as RPE, type RefObject, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Box } from "../core/bezier";
import { fa } from "../core/format";
import {
  type Item, type Layer, type PathItem, type Piece, type Scene, type Stroke, type TextItem, PIECE_FA, TEXT_MM, colorOf, grainHeads, toD,
} from "../core/scene";
import { textWidth } from "../export/outline";
import { textColor } from "../export/svg";

interface View {
  x: number;
  y: number;
  k: number; // px بر mm
}
export interface CanvasApi {
  zoom: (f: number) => void;
  fit: () => void;
}
export interface PlayState {
  index: number;
  playing: boolean;
  speed: number;
}
interface Props {
  scene: Scene;
  layers: Set<Layer>;
  focus: Piece | "all";
  /** ترتیب مرحله‌ها؛ برای پنهان کردن مرحله‌های نرسیده */
  order: string[];
  play: PlayState | null;
  onStepDone: () => void;
  onZoomed: (custom: boolean) => void;
  /** فضای خالی پایین نما برای دکمه‌های روی گوشی (px) */
  reserve: number;
  api: RefObject<CanvasApi | null>;
}

const PX: Record<Stroke, { w: number; dash?: [number, number] }> = {
  main: { w: 2.2 }, stitch: { w: 1.4, dash: [6, 4] }, dart: { w: 1.5 }, guide: { w: 1, dash: [4, 4] }, level: { w: 1.2, dash: [9, 4] },
  cut: { w: 2.2 }, grain: { w: 1.4 }, notch: { w: 2 },
};
const RULER = 26;
const FONT_PX = { xl: 19, m: 13, s: 12 } as const;
/** زیر این بزرگ‌نمایی (px/mm) برچسب ریز اصلاً نمایش داده نمی‌شود */
const MIN_K = { xl: 0, m: 0.32, s: 0.62 } as const;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clampK = (k: number) => Math.min(12, Math.max(0.12, k));

/** زیرنویس نام قطعه و «سمت پشت/جلو» در نمای دور از خود قطعه بیرون می‌زنند */
const minK = (it: TextItem) => (it.size === "m" && it.layer === "outline" ? (it.rot ? 0.45 : 0.62) : MIN_K[it.size]);
const fontPx = (t: TextItem, k: number) => (t.size === "xl" ? Math.min(44, Math.max(FONT_PX.xl, TEXT_MM.xl * k * 1.5)) : Math.max(FONT_PX[t.size], TEXT_MM[t.size] * k));

interface Label {
  it: TextItem;
  text: string;
  x: number;
  y: number;
  fs: number;
}

/** فاصلهٔ برچسب از نقطه‌اش به پیکسل؛ در زوم دور از حدی نزدیک‌تر نمی‌شود تا روی خط نیفتد */
function nudge(it: TextItem, k: number, fs: number): { x: number; y: number } {
  const ox = it.p.x - it.a.x;
  const oy = it.p.y - it.a.y;
  const x = ox === 0 ? 0 : Math.sign(ox) * Math.max(Math.abs(ox) * k, it.rot ? fs * 1.15 : 8);
  if (it.rot) return { x, y: oy * k };
  const m = Math.abs(oy);
  const min = m < 1.5 ? 0 : oy < 0 ? 6 : it.size !== "m" ? fs + 3 : m > 14 ? 43 : m > 10 ? fs + 5 : 24;
  return { x, y: m < 1.5 ? (m ? fs * 0.35 : 0) : Math.sign(oy) * Math.max(m * k, min) };
}

/** در نمای «همه» خط‌های تراز یک بار، کنار پشت، نام‌گذاری می‌شوند */
const repeated = (it: Item, focus: string) => focus === "all" && it.t === "text" && it.piece === "frontRight" && it.size === "m" && it.layer !== "outline";

/** کادر برچسب در پیکسل، نسبت به نقطهٔ خودش */
function labelBox(it: TextItem, text: string, fs: number) {
  const w = textWidth(text, fs) + 4;
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -w : -w / 2;
  return it.rot
    ? { x0: it.rot < 0 ? -fs : -fs * 0.35, x1: it.rot < 0 ? fs * 0.35 : fs, y0: -w / 2, y1: w / 2 }
    : { x0, x1: x0 + w, y0: -fs * 0.95, y1: fs * 0.4 };
}

/** مخفی‌سازی هوشمند: مهم‌ترها اول جا می‌گیرند؛ اگر متن کامل جا نشد شکل کوتاه، و اگر آن هم نشد هیچ. */
function placeLabels(items: TextItem[], v: View): Label[] {
  const used: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const out: Label[] = [];
  for (const it of [...items].sort((a, b) => a.prio - b.prio)) {
    if (v.k < minK(it)) continue;
    const fs = fontPx(it, v.k);
    const o = nudge(it, v.k, fs);
    const x = (it.a.x - v.x) * v.k + o.x;
    const y = (it.a.y - v.y) * v.k + o.y;
    for (const text of it.short && v.k < 0.95 ? [it.short] : it.short ? [it.text, it.short] : [it.text]) {
      const b = labelBox(it, text, fs);
      const r = { x0: x + b.x0, x1: x + b.x1, y0: y + b.y0, y1: y + b.y1 };
      if (used.some((u) => u.x0 < r.x1 && u.x1 > r.x0 && u.y0 < r.y1 && u.y1 > r.y0)) continue;
      used.push(r);
      out.push({ it, text, x, y, fs });
      break;
    }
  }
  return out;
}

export function Canvas({ scene, layers, focus, order, play, onStepDone, onZoomed, reserve, api }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 0.5 });
  const viewRef = useRef(view);
  const auto = useRef(true);
  const anim = useRef(0);
  const put = useCallback((v: View) => {
    viewRef.current = v;
    setView(v);
  }, []);

  const visible = useMemo(() => scene.items.filter((it) => layers.has(it.layer)), [scene, layers]);

  // ——— کادر نما: لبه‌های واقعی منحنی + پهنای واقعی برچسب‌ها ———
  const fitView = useCallback((): View | null => {
    if (!size.w || !size.h) return null;
    const list = focus === "all" ? visible : visible.filter((it) => it.piece === focus);
    const b: Box = scene.boxes[focus];
    const pad = Math.min(28, size.w * 0.04);
    let l = 0;
    let r = 0;
    let t = 0;
    let bt = 0;
    let v: View = { x: b.x0, y: b.y0, k: 0.5 };
    const top = RULER;
    for (let i = 0; i < 4; i++) {
      const W = size.w - RULER - pad * 2 - l - r;
      const H = size.h - top - pad * 2 - reserve - t - bt;
      const k = clampK(Math.min(Math.max(60, W) / (b.x1 - b.x0), Math.max(60, H) / (b.y1 - b.y0)));
      const cx = (b.x0 + b.x1) / 2;
      const cy = (b.y0 + b.y1) / 2;
      const sx = RULER + pad + l + Math.max(60, W) / 2;
      const sy = top + pad + t + Math.max(60, H) / 2;
      v = { k, x: cx - sx / k, y: cy - sy / k };
      l = r = t = bt = 0;
      for (const it of list) {
        if (it.t !== "text" || k < minK(it) || repeated(it, focus)) continue;
        const fs = fontPx(it, k);
        const q = labelBox(it, it.short && k < 0.95 ? it.short : it.text, fs);
        const o = nudge(it, k, fs);
        l = Math.max(l, (b.x0 - it.a.x) * k - o.x - q.x0);
        r = Math.max(r, (it.a.x - b.x1) * k + o.x + q.x1);
        t = Math.max(t, (b.y0 - it.a.y) * k - o.y - q.y0);
        bt = Math.max(bt, (it.a.y - b.y1) * k + o.y + q.y1);
      }
      // روی صفحهٔ باریک برچسب‌ها نباید جای خود الگو را بگیرند
      l = Math.min(l, size.w * 0.24);
      r = Math.min(r, size.w * 0.24);
    }
    return v;
  }, [size, focus, scene, visible, reserve]);

  const glide = useCallback((to: View) => {
    cancelAnimationFrame(anim.current);
    if (reduced()) return put(to);
    const from = viewRef.current;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 280);
      const e = 1 - (1 - p) ** 3;
      const k = from.k * (to.k / from.k) ** e;
      // مرکز صفحه نرم جابه‌جا می‌شود
      const cx = size.w / 2;
      const cy = size.h / 2;
      const mx = (from.x + cx / from.k) * (1 - e) + (to.x + cx / to.k) * e;
      const my = (from.y + cy / from.k) * (1 - e) + (to.y + cy / to.k) * e;
      put(p === 1 ? to : { k, x: mx - cx / k, y: my - cy / k });
      if (p < 1) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, [put, size]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lastFocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    const changed = lastFocus.current !== focus;
    if (!changed && !auto.current) return;
    const v = fitView();
    if (!v) return;
    const first = lastFocus.current === null;
    lastFocus.current = focus;
    auto.current = true;
    onZoomed(false);
    if (changed && !first) glide(v);
    else {
      cancelAnimationFrame(anim.current);
      put(v);
    }
  }, [fitView, focus, glide, put, onZoomed]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const zoomAt = useCallback((f: number, px: number, py: number) => {
    cancelAnimationFrame(anim.current);
    const v = viewRef.current;
    const k = clampK(v.k * f);
    auto.current = false;
    onZoomed(true);
    put({ k, x: v.x + px / v.k - px / k, y: v.y + py / v.k - py / k });
  }, [put, onZoomed]);

  useImperativeHandle(api, () => ({
    zoom: (f) => zoomAt(f, size.w / 2, size.h / 2),
    fit: () => {
      const v = fitView();
      auto.current = true;
      onZoomed(false);
      if (v) glide(v);
    },
  }), [zoomAt, size, fitView, glide, onZoomed]);

  // ——— ماوس و لمس ———
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const pos = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: RPE) => {
    if (e.button !== 0) return;
    cancelAnimationFrame(anim.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, pos(e));
  };
  const move = (e: RPE) => {
    const prev = ptrs.current.get(e.pointerId);
    if (!prev) return;
    const now = pos(e);
    const others = [...ptrs.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const v = viewRef.current;
    if (others.length) {
      const o = others[0];
      const d0 = Math.hypot(prev.x - o.x, prev.y - o.y);
      const d1 = Math.hypot(now.x - o.x, now.y - o.y);
      const c0 = { x: (prev.x + o.x) / 2, y: (prev.y + o.y) / 2 };
      const c1 = { x: (now.x + o.x) / 2, y: (now.y + o.y) / 2 };
      const k = clampK(v.k * (d0 > 8 ? d1 / d0 : 1));
      put({ k, x: v.x + c0.x / v.k - c1.x / k, y: v.y + c0.y / v.k - c1.y / k });
    } else put({ ...v, x: v.x - (now.x - prev.x) / v.k, y: v.y - (now.y - prev.y) / v.k });
    ptrs.current.set(e.pointerId, now);
    auto.current = false;
    onZoomed(true);
  };
  const up = (e: RPE) => void ptrs.current.delete(e.pointerId);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = pos(e);
      if (e.shiftKey) {
        const v = viewRef.current;
        auto.current = false;
        put({ ...v, x: v.x + (e.deltaY || e.deltaX) / v.k });
      } else zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * (e.ctrlKey ? 0.012 : 0.0035)), p.x, p.y);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt, put]);

  const keys = (e: React.KeyboardEvent) => {
    const v = viewRef.current;
    const step = 60 / v.k;
    const go: Record<string, () => void> = {
      "+": () => zoomAt(1.25, size.w / 2, size.h / 2), "=": () => zoomAt(1.25, size.w / 2, size.h / 2), "-": () => zoomAt(0.8, size.w / 2, size.h / 2),
      "0": () => api.current?.fit(),
      ArrowLeft: () => put({ ...v, x: v.x - step }), ArrowRight: () => put({ ...v, x: v.x + step }),
      ArrowUp: () => put({ ...v, y: v.y - step }), ArrowDown: () => put({ ...v, y: v.y + step }),
    };
    if (!go[e.key]) return;
    e.preventDefault();
    if (e.key.startsWith("Arrow")) {
      auto.current = false;
      onZoomed(true);
    }
    go[e.key]();
  };

  // ——— قلم متحرک ———
  const els = useRef(new Map<string, SVGPathElement>());
  const pen = useRef<SVGGElement>(null);
  const tip = useRef({ x: 0, y: 0 });
  const placePen = () => {
    const v = viewRef.current;
    pen.current?.setAttribute("transform", `translate(${(tip.current.x - v.x) * v.k} ${(tip.current.y - v.y) * v.k})`);
  };
  useLayoutEffect(placePen, [view]); // در حالت مکث هم قلم با نما جابه‌جا می‌شود
  const [drawnStep, setDrawnStep] = useState<string | null>(null);
  const run = useRef({ key: "", elapsed: 0 });
  const doneCb = useRef(onStepDone);
  doneCb.current = onStepDone;
  const stepId = play ? order[play.index] : null;
  const active = useMemo(
    () => (stepId ? visible.filter((it): it is PathItem => it.t === "path" && it.step === stepId) : []),
    [visible, stepId],
  );

  useLayoutEffect(() => {
    if (!play || !stepId) {
      run.current = { key: "", elapsed: 0 };
      setDrawnStep(null);
      if (pen.current) pen.current.style.display = "none";
      return;
    }
    const fresh = run.current.key !== stepId;
    if (fresh) {
      run.current = { key: stepId, elapsed: 0 };
      setDrawnStep(null);
    }
    const parts = active.flatMap((it) => {
      const el = els.current.get(it.id);
      return el ? [{ el, len: el.getTotalLength() }] : [];
    });
    const want = parts.map((p) => Math.min(1300, Math.max(260, 220 + p.len * 2.2)));
    const squeeze = Math.min(1, 4200 / Math.max(1, want.reduce((a, b) => a + b, 0))) / play.speed; // هیچ مرحله‌ای بیش از ۴ ثانیه کشیده نمی‌شود
    const ms = want.map((v) => v * squeeze);
    const total = ms.reduce((a, b) => a + b, 0);
    const clear = () => parts.forEach(({ el }) => {
      el.style.strokeDasharray = "";
      el.style.visibility = "";
    });
    let timer = 0;
    const finish = () => {
      clear();
      run.current.elapsed = total;
      if (pen.current) pen.current.style.display = "none";
      setDrawnStep(stepId);
      if (play.playing) timer = window.setTimeout(() => doneCb.current(), 1500 / play.speed);
    };
    if (reduced()) run.current.elapsed = total;
    const paint = (t: number) => {
      let acc = 0;
      parts.forEach((p, i) => {
        const q = Math.min(1, Math.max(0, (t - acc) / ms[i]));
        const e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
        if (q <= 0) p.el.style.visibility = "hidden";
        else {
          p.el.style.visibility = "";
          p.el.style.strokeDasharray = q >= 1 ? "" : `${p.len * e} ${p.len * 2}`;
          if (q < 1 && pen.current) {
            tip.current = p.el.getPointAtLength(p.len * e);
            pen.current.style.display = "";
            placePen();
          }
        }
        acc += ms[i];
      });
    };
    let raf = 0;
    if (run.current.elapsed >= total) finish();
    else {
      paint(run.current.elapsed);
      if (play.playing || fresh) {
        let last = performance.now() + (fresh ? 200 : 0); // کمی صبر تا دوربین برسد
        const tick = (now: number) => {
          run.current.elapsed += Math.min(64, Math.max(0, now - last));
          last = Math.max(last, now);
          if (run.current.elapsed >= total) return finish();
          paint(run.current.elapsed);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
    }
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId, play?.playing, play?.speed, active]);

  // ——— رسم ———
  const rank = useMemo(() => new Map(order.map((s, i) => [s, i])), [order]);
  const shown = useMemo(() => {
    if (!play) return visible;
    return visible.filter((it) => {
      const r = rank.get(it.step) ?? 0;
      return r < play.index || (r === play.index && (it.t === "path" || drawnStep === stepId));
    });
  }, [visible, play, rank, drawnStep, stepId]);

  const { k } = view;
  const X = (x: number) => (x - view.x) * k;
  const Y = (y: number) => (y - view.y) * k;
  const labels = useMemo(() => placeLabels(shown.filter((it): it is TextItem => it.t === "text" && (focus === "all" || it.piece === focus) && !repeated(it, focus)), view), [shown, view, focus]);
  const dim = (it: Item) => (focus !== "all" && it.piece !== focus ? 0.22 : 1);

  const grid = k * 10 >= 7 ? 10 : 50;
  const zero = focus === "all" ? 0 : scene.origin[focus];

  return (
    <div
      ref={wrap} dir="ltr" tabIndex={0} role="application"
      aria-label={`نقشهٔ الگو، ${focus === "all" ? "همهٔ قطعه‌ها" : PIECE_FA[focus]}. با کلیدهای جهت جابه‌جا و با + و − بزرگ و کوچک کن.`}
      className="absolute inset-0 cursor-grab touch-none overflow-hidden bg-paper select-none focus-visible:-outline-offset-2 active:cursor-grabbing"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}
    >
      <svg width={size.w} height={size.h} className="block" aria-hidden="true">
        <defs>
          <pattern id="grid" width={grid * k} height={grid * k} patternUnits="userSpaceOnUse" patternTransform={`translate(${X(zero)} ${Y(0)})`}>
            <circle cx={0.9} cy={0.9} r={0.9} fill="#bcc6ce" />
          </pattern>
        </defs>
        <rect width={size.w} height={size.h} fill="url(#grid)" />
        <g transform={`scale(${k}) translate(${-view.x} ${-view.y})`}>
          {shown.map((it) => {
            if (it.t === "text") return null;
            if (it.t === "dot") return <circle key={it.id} cx={it.p.x} cy={it.p.y} r={2.6 / k} fill={colorOf(it)} opacity={dim(it)} />;
            const st = PX[it.stroke];
            const now = it.step === stepId;
            return (
              <g key={it.id} opacity={dim(it)}>
                <path
                  ref={(el) => {
                    if (el) els.current.set(it.id, el);
                    else els.current.delete(it.id);
                  }}
                  d={toD(it.segs)} fill="none" stroke={colorOf(it)} strokeWidth={(st.w * (now && it.stroke !== "guide" ? 1.4 : 1)) / k}
                  strokeDasharray={st.dash?.map((v) => v / k).join(" ")} strokeLinecap="round" strokeLinejoin="round"
                />
                {it.stroke === "grain" && (!now || drawnStep === stepId) &&
                  grainHeads(it, 9 / k).map((h, i) => (
                    <polyline key={i} points={h.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={colorOf(it)} strokeWidth={st.w / k} strokeLinecap="round" />
                  ))}
              </g>
            );
          })}
        </g>
        <g direction="rtl" fontFamily="var(--font-sans)" paintOrder="stroke" stroke="#fff" strokeWidth={3.5} strokeLinejoin="round">
          {labels.map(({ it, text, x, y, fs }) => (
            <text
              key={it.id} transform={`translate(${x} ${y})${it.rot ? ` rotate(${it.rot})` : ""}`} fontSize={fs} fill={textColor(it)}
              fontWeight={it.size === "xl" ? 800 : it.size === "m" ? 600 : 500}
              textAnchor={it.align === "l" ? "end" : it.align === "r" ? "start" : "middle"}
            >
              {text}
            </text>
          ))}
        </g>
        <g ref={pen} style={{ display: "none" }}>
          <path d="M0 0l4-11 21-21 7 7-21 21z" fill="#FFCB2E" stroke="#17202E" strokeWidth={1.4} strokeLinejoin="round" />
          <path d="M0 0l4-11 7 7z" fill="#17202E" />
        </g>
        <Ruler view={view} size={size} zero={zero} />
      </svg>
    </div>
  );
}

/** متر خیاطی: صفر افقی روی خط وسط قطعه و صفر عمودی روی خط بالای الگو */
function Ruler({ view, size, zero }: { view: View; size: { w: number; h: number }; zero: number }) {
  const cm = view.k * 10;
  const label = cm >= 26 ? 1 : cm >= 6 ? 5 : cm >= 3 ? 10 : 20;
  const minor = cm >= 5 ? 1 : 5;
  const run = (from: number, len: number, z: number) => {
    const a = Math.ceil((from - z) / 10 / minor) * minor;
    const b = Math.floor((from + len / view.k - z) / 10);
    const out: { c: number; at: number }[] = [];
    for (let c = a; c <= b; c += minor) out.push({ c, at: (c * 10 + z - from) * view.k });
    return out;
  };
  const tick = (c: number) => (c % 10 === 0 ? 11 : c % 5 === 0 ? 8 : 5);
  return (
    <g fontFamily="var(--font-sans)" fontSize={11} fontWeight={700} fill="#17202E" textAnchor="middle">
      <rect width={RULER} height={size.h} fill="#FFCB2E" />
      <rect width={size.w} height={RULER} fill="#FFCB2E" />
      <g stroke="#17202E" strokeWidth={1}>
        {run(view.x, size.w, zero).map(({ c, at }) => at > RULER && <line key={`x${c}`} x1={at} x2={at} y1={RULER} y2={RULER - tick(c)} />)}
        {run(view.y, size.h, 0).map(({ c, at }) => at > RULER && <line key={`y${c}`} y1={at} y2={at} x1={RULER} x2={RULER - tick(c)} />)}
      </g>
      {run(view.x, size.w, zero).map(({ c, at }) => c % label === 0 && at > RULER + 10 && <text key={c} x={at} y={12}>{fa(Math.abs(c), 0)}</text>)}
      {run(view.y, size.h, 0).map(({ c, at }) => c % label === 0 && at > RULER + 10 && <text key={c} transform={`translate(12 ${at}) rotate(-90)`}>{fa(Math.abs(c), 0)}</text>)}
      <rect width={RULER} height={RULER} fill="#17202E" />
      <text x={RULER / 2} y={17} fill="#FFCB2E" fontSize={10}>cm</text>
    </g>
  );
}
