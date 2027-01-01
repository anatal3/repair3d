import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auditDraft } from "../core/audit";
import { buildDraft } from "../core/draft";
import { DEFAULT_P, FIT_P, type Fit, type Measures, type Params, type Settings, type SizeTable, sizeRow } from "../core/fields";
import { fa } from "../core/format";
import { LAYERS, type Layer, buildScene } from "../core/scene";
import { buildSteps } from "../core/steps";
import type { PatternDoc } from "../store/model";
import { Icon, type IconName } from "../ui/Icon";
import { Canvas, type CanvasApi } from "./Canvas";
import { ExportDialog } from "./ExportDialog";
import { AuditPanel, MeasurePanel, MuslinPanel, ParamPanel, PiecesPanel, SourcesPanel, StepsPanel } from "./Panels";

type Tab = "measure" | "param" | "steps" | "audit" | "pieces" | "sources" | "muslin";
const INPUT: { id: Tab; t: string }[] = [{ id: "measure", t: "اندازه" }, { id: "param", t: "آزادی و فرض" }];
const OUTPUT: { id: Tab; t: string }[] = [{ id: "steps", t: "مراحل" }, { id: "audit", t: "کنترل" }, { id: "pieces", t: "قطعه‌ها" }, { id: "sources", t: "منابع" }, { id: "muslin", t: "پروو" }];

function useMedia(q: string) {
  const [on, set] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => set(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [q]);
  return on;
}

export function Studio({ doc, onUpdate, onBack }: { doc: PatternDoc; onUpdate: (id: string, patch: Partial<PatternDoc>) => void; onBack: () => void }) {
  const [m, setM] = useState<Measures>(doc.m);
  const [p, setP] = useState<Params>(doc.p);
  const [s, setS] = useState<Settings>(doc.s);
  const [muslin, setMuslin] = useState(doc.muslin);

  // ——— ذخیرهٔ خودکار ———
  const [saved, setSaved] = useState(true);
  const pending = useRef<Partial<PatternDoc> | null>(null);
  const first = useRef(true);
  const flush = useCallback(() => {
    if (!pending.current) return;
    onUpdate(doc.id, pending.current);
    pending.current = null;
    setSaved(true);
  }, [doc.id, onUpdate]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { m, p, s, muslin };
    setSaved(false);
    const t = setTimeout(() => flushRef.current(), 500);
    return () => clearTimeout(t);
  }, [m, p, s, muslin]);
  useEffect(() => {
    const f = () => flushRef.current();
    window.addEventListener("pagehide", f);
    return () => {
      window.removeEventListener("pagehide", f);
      f();
    };
  }, []);

  // ——— الگو ———
  const draft = useMemo(() => buildDraft(m, p, s), [m, p, s]);
  const scene = useMemo(() => buildScene(draft), [draft]);
  const audit = useMemo(() => auditDraft(draft, scene), [draft, scene]);
  const steps = useMemo(() => buildSteps(draft), [draft]);
  const order = useMemo(() => steps.map((x) => x.id), [steps]);
  const issues = audit.filter((r) => r.level === "bad" || r.level === "warn").length;

  // ——— نما ———
  const [focus, setFocus] = useState("all");
  const [layers, setLayers] = useState<Set<Layer>>(() => new Set<Layer>(LAYERS.map((l) => l.id)));
  const shownLayers = useMemo(() => {
    const n = new Set(layers);
    if (s.seam.on) n.add("seam");
    else n.delete("seam");
    return n;
  }, [layers, s.seam.on]);
  const [menu, setMenu] = useState(false);
  const [exporting, setExporting] = useState(false);
  const api = useRef<CanvasApi | null>(null);
  const wide = useMedia("(min-width: 1180px)");
  const [inTab, setInTab] = useState<Tab>("measure");
  const [outTab, setOutTab] = useState<Tab>("steps");
  const [tab, setTab] = useState<Tab>("measure");
  const show = (t: Tab) => {
    if (INPUT.some((x) => x.id === t)) setInTab(t);
    else setOutTab(t);
    setTab(t);
  };

  // ——— پخش مرحله‌به‌مرحله ———
  const [play, setPlay] = useState<{ index: number; playing: boolean } | null>(null);
  const goto = useCallback((index: number, playing: boolean) => {
    const st = steps[index];
    if (!st) return;
    setPlay({ index, playing });
    setFocus(st.sheet);
  }, [steps]);
  useEffect(() => {
    if (!play?.playing) return;
    const t = setTimeout(() => {
      if (play.index + 1 < steps.length) goto(play.index + 1, true);
      else setPlay({ index: play.index, playing: false });
    }, 3200);
    return () => clearTimeout(t);
  }, [play, steps.length, goto]);
  useEffect(() => {
    if (play && play.index >= steps.length) setPlay({ index: steps.length - 1, playing: false });
  }, [play, steps.length]);
  const leave = () => {
    setPlay(null);
    setFocus("all");
  };

  const onPreset = (table: SizeTable, size: number) => {
    setM(sizeRow(table, size).m);
    setS({ ...s, table, size });
  };
  const onFit = (fit: Fit) => {
    setS({ ...s, fit });
    setP({ ...p, ...FIT_P[fit] });
  };
  const onM = (next: Measures) => {
    setM(next);
    if (s.size !== null) setS({ ...s, size: null });
  };

  const panel = (t: Tab): ReactNode => {
    switch (t) {
      case "measure": return <MeasurePanel d={draft} m={m} s={s} onM={onM} onPreset={onPreset} onFit={onFit} />;
      case "param": return <ParamPanel p={p} s={s} onP={setP} onS={setS} onReset={() => setP({ ...DEFAULT_P, ...FIT_P[s.fit] })} />;
      case "steps": return <StepsPanel steps={steps} index={play?.index ?? null} onPick={(i) => goto(i, false)} />;
      case "audit": return <AuditPanel rows={audit} />;
      case "pieces": return <PiecesPanel d={draft} onFocus={(sh) => { setPlay(null); setFocus(sh); }} />;
      case "sources": return <SourcesPanel d={draft} />;
      case "muslin": return <MuslinPanel done={muslin} onChange={setMuslin} />;
    }
  };
  const tabs = (list: { id: Tab; t: string }[], cur: Tab) => (
    <div role="tablist" className="flex flex-1 overflow-x-auto">
      {list.map((x) => (
        <button
          key={x.id} type="button" role="tab" aria-selected={cur === x.id} onClick={() => show(x.id)}
          className="relative flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 px-1.5 text-[14px] whitespace-nowrap text-ink-2 transition-colors hover:text-ink aria-selected:font-bold aria-selected:text-ink aria-selected:after:absolute aria-selected:after:inset-x-2 aria-selected:after:bottom-0 aria-selected:after:h-[3px] aria-selected:after:bg-tape-2"
        >
          {x.t}
          {x.id === "audit" && issues > 0 && <span className="num flex size-5 shrink-0 items-center justify-center rounded-full bg-warn text-[12px] leading-none font-bold text-white">{fa(issues, 0)}</span>}
        </button>
      ))}
    </div>
  );
  const side = (list: { id: Tab; t: string }[], cur: Tab) => (
    <aside className="flex min-h-0 flex-col bg-paper">
      <div className="flex shrink-0 border-b border-rule">{tabs(list, cur)}</div>
      <div key={cur} role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">{panel(cur)}</div>
    </aside>
  );
  const tool = (icon: IconName, label: string, fn: () => void) => (
    <button type="button" className="icon-btn" onClick={fn} aria-label={label} title={label}><Icon name={icon} /></button>
  );
  const chips = [{ id: "all", name: "همه" }, ...scene.sheets.map((x) => ({ id: x.id, name: x.name }))];

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-1 border-b border-rule bg-paper px-2 py-1.5 sm:px-3">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="برگشت به الگوها" title="برگشت به الگوها"><Icon name="back" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] leading-7 font-bold">{doc.title}</h1>
          <p className="truncate text-[13px] leading-5 text-muted" aria-live="polite">پیراهن مردانه، روش مولر{doc.client ? `، ${doc.client}` : ""}، {saved ? "ذخیره شده" : "در حال ذخیره…"}</p>
        </div>
        <button type="button" className="btn btn-main" onClick={() => setExporting(true)}><Icon name="download" />خروجی</button>
      </header>

      <div className={`grid min-h-0 flex-1 ${wide ? "grid-cols-[340px_1fr_380px]" : "grid-rows-[minmax(0,11fr)_minmax(0,9fr)] md:grid-cols-[1fr_380px] md:grid-rows-1"}`}>
        {wide && side(INPUT, inTab)}
        <main className="flex min-h-0 min-w-0 flex-col border-rule bg-paper min-[1180px]:border-x">
          <div className="relative z-10 flex shrink-0 items-center gap-2 border-b border-rule px-2 py-1">
            <div role="group" aria-label="انتخاب برگه" className="scroll-thin flex flex-1 gap-1 overflow-x-auto">
              {chips.map((c) => (
                <button
                  key={c.id} type="button" aria-pressed={focus === c.id}
                  onClick={() => {
                    if (focus === c.id) api.current?.fit();
                    setPlay(null);
                    setFocus(c.id);
                  }}
                  className="flex min-h-10 shrink-0 items-center rounded-md px-2.5 text-[14px] font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-ink/7 aria-pressed:bg-ink aria-pressed:text-white"
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="relative">
              <button type="button" className="btn btn-quiet px-3" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="layers" /><span className="max-sm:sr-only">لایه‌ها</span></button>
              {menu && (
                <div className="rise absolute top-full left-0 mt-1 w-56 rounded-lg border border-rule bg-paper p-2 shadow-[0_8px_24px_rgb(23_32_46/0.16)]">
                  {LAYERS.map((l) => (
                    <label key={l.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-wash">
                      <input
                        type="checkbox" className="check" checked={shownLayers.has(l.id)}
                        onChange={(ev) => {
                          if (l.id === "seam") return setS({ ...s, seam: { ...s.seam, on: ev.target.checked } });
                          const n = new Set(layers);
                          if (ev.target.checked) n.add(l.id);
                          else n.delete(l.id);
                          setLayers(n);
                        }}
                      />
                      {l.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <Canvas scene={scene} layers={shownLayers} focus={focus} order={order} stepIndex={play ? play.index : null} api={api} />
            <div className="absolute bottom-3 left-3 flex flex-col overflow-hidden rounded-md bg-paper shadow-[0_0_0_1px_var(--color-rule)]">
              {tool("plus", "بزرگ‌تر", () => api.current?.zoom(1.35))}
              {tool("minus", "کوچک‌تر", () => api.current?.zoom(1 / 1.35))}
              {tool("fit", "جا دادن در صفحه", () => api.current?.fit())}
            </div>
            {play && steps[play.index] && (
              <div className="rise pointer-events-none absolute top-3 right-3 max-w-[min(420px,80%)] rounded-md bg-paper/95 p-3 text-[14px] leading-6 shadow-[0_0_0_1px_var(--color-rule)]">
                <b>{fa(play.index + 1, 0)}. {steps[play.index].title}</b>
                <p className="text-ink-2">{steps[play.index].lines[0]}</p>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1 border-t border-rule px-2 py-1">
            <button
              type="button" className="icon-btn bg-tape text-ink hover:bg-tape-2" aria-label={play?.playing ? "مکث" : "پخش مرحله‌به‌مرحله"}
              onClick={() => {
                if (!play) {
                  goto(0, true);
                  show("steps");
                } else setPlay({ ...play, playing: !play.playing });
              }}
            >
              <Icon name={play?.playing ? "pause" : "play"} className={play?.playing ? "" : "-scale-x-100"} />
            </button>
            {play ? (
              <>
                {tool("prev", "مرحلهٔ قبل", () => goto(Math.max(0, play.index - 1), false))}
                {tool("next", "مرحلهٔ بعد", () => goto(Math.min(steps.length - 1, play.index + 1), false))}
                <input type="range" dir="rtl" min={1} max={steps.length} value={play.index + 1} aria-label="مرحله" onChange={(ev) => goto(Number(ev.target.value) - 1, false)} className="h-11 min-w-0 flex-1 cursor-pointer accent-ink" />
                <span className="num hidden w-48 truncate px-1 text-[14px] sm:block"><b>{fa(play.index + 1, 0)}</b> از {fa(steps.length, 0)}، {steps[play.index]?.title}</span>
                {tool("x", "پایان پخش و نمایش کامل", leave)}
              </>
            ) : (
              <button type="button" className="min-h-11 flex-1 px-2 text-start text-[15px] text-ink-2 hover:text-ink" onClick={() => { goto(0, true); show("steps"); }}>
                آموزش کشیدن الگو در {fa(steps.length, 0)} مرحله
              </button>
            )}
          </div>
        </main>

        {wide ? side(OUTPUT, outTab) : (
          <aside className="flex min-h-0 flex-col border-rule bg-paper max-md:border-t-4 max-md:border-t-tape md:border-s">
            <div className="flex shrink-0 border-b border-rule">{tabs([...INPUT, ...OUTPUT], tab)}</div>
            <div key={tab} role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{panel(tab)}</div>
          </aside>
        )}
      </div>

      {exporting && <ExportDialog draft={draft} scene={scene} audit={audit} layers={shownLayers} title={doc.title} client={doc.client} onClose={() => setExporting(false)} />}
    </div>
  );
}
