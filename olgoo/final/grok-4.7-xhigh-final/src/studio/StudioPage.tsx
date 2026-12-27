import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auditDraft, checkBody } from "../core/audit";
import { buildDraft } from "../core/draft";
import { DEFAULT_E, type Eases, type Measures, type Settings } from "../core/fields";
import { fa } from "../core/format";
import { LAYERS, type Layer, type Piece, buildScene } from "../core/scene";
import { buildSteps } from "../core/steps";
import { useApp } from "../store/app";
import type { PatternDoc } from "../store/model";
import { Icon, type IconName } from "../ui/Icon";
import { Canvas, type CanvasApi, type PlayState } from "./Canvas";
import { ExportDialog } from "./ExportDialog";
import { AuditPanel, CutPanel, EasePanel, MeasurePanel, MuslinPanel, StepsPanel } from "./Panels";

type Tab = "measure" | "ease" | "cut" | "steps" | "audit" | "muslin";
const INPUT: { id: Tab; t: string }[] = [{ id: "measure", t: "اندازه" }, { id: "ease", t: "آزادی" }, { id: "cut", t: "برش" }];
const OUTPUT: { id: Tab; t: string }[] = [{ id: "steps", t: "مراحل" }, { id: "audit", t: "کنترل" }, { id: "muslin", t: "پروو" }];
const PIECES: { id: Piece | "all"; t: string }[] = [{ id: "all", t: "همه" }, { id: "back", t: "پشت" }, { id: "front", t: "جلو" }, { id: "sleeve", t: "آستین" }];
const DOT: Record<string, string> = { back: "bg-back", front: "bg-front", sleeve: "bg-sleeve" };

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

export function StudioPage({ doc }: { doc: PatternDoc }) {
  const { update, say } = useApp();
  const [m, setM] = useState<Measures>(doc.m);
  const [e, setE] = useState<Eases>(doc.e);
  const [s, setS] = useState<Settings>(doc.s);
  const [muslin, setMuslin] = useState(doc.muslin);

  // ——— ذخیرهٔ خودکار ———
  const [saved, setSaved] = useState(true);
  const pending = useRef<Partial<PatternDoc> | null>(null);
  const first = useRef(true);
  const flush = useCallback(() => {
    if (!pending.current) return;
    update(doc.id, pending.current);
    pending.current = null;
    setSaved(true);
  }, [doc.id, update]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { m, e, s, muslin };
    setSaved(false);
    const t = setTimeout(() => flushRef.current(), 500);
    return () => clearTimeout(t);
  }, [m, e, s, muslin]);
  useEffect(() => {
    const f = () => flushRef.current();
    window.addEventListener("pagehide", f);
    return () => {
      window.removeEventListener("pagehide", f);
      f();
    };
  }, []);

  // ——— الگو ———
  const draft = useMemo(() => buildDraft(m, e, s), [m, e, s]);
  const scene = useMemo(() => buildScene(draft), [draft]);
  const audit = useMemo(() => auditDraft(draft, scene), [draft, scene]);
  const body = useMemo(() => checkBody(draft), [draft]);
  const steps = useMemo(() => buildSteps(draft), [draft]);
  const order = useMemo(() => steps.map((x) => x.id), [steps]);
  const issues = audit.filter((r) => r.level !== "ok").length + body.length;

  // ——— نما ———
  const [focus, setFocus] = useState<Piece | "all">("all");
  const [layers, setLayers] = useState<Set<Layer>>(() => new Set<Layer>(["outline", ...LAYERS.map((l) => l.id)]));
  const shownLayers = useMemo(() => {
    const n = new Set(layers);
    if (s.seam.on) n.add("seam");
    else n.delete("seam");
    return n;
  }, [layers, s.seam.on]);
  const [menu, setMenu] = useState(false);
  const [custom, setCustom] = useState(false);
  const [exporting, setExporting] = useState(false);
  const api = useRef<CanvasApi | null>(null);
  const wide = useMedia("(min-width: 1180px)");
  const beside = useMedia("(min-width: 768px)");
  const [inTab, setInTab] = useState<Tab>("measure");
  const [outTab, setOutTab] = useState<Tab>("steps");
  const [tab, setTab] = useState<Tab>("measure");
  const [panelOpen, setOpen] = useState(true);
  const open = panelOpen || beside; // بستن پنل فقط روی گوشی معنی دارد
  const show = (t: Tab) => {
    if (INPUT.some((x) => x.id === t)) setInTab(t);
    else setOutTab(t);
    setTab(t);
    setOpen(true);
  };

  // ——— پخش ———
  const [play, setPlay] = useState<PlayState | null>(null);
  const [speed, setSpeed] = useState(1);
  const goto = useCallback((index: number, playing: boolean) => {
    const st = steps[index];
    if (!st) return;
    setPlay({ index, playing, speed });
    setFocus(st.id === "x1" ? "all" : st.piece);
  }, [steps, speed]);
  useEffect(() => {
    // خاموش شدن جای دوخت آخرین مرحله را حذف می‌کند
    if (play && play.index >= steps.length) setPlay({ ...play, index: steps.length - 1, playing: false });
  }, [play, steps.length]);
  const next = () => {
    if (!play) return;
    if (play.index + 1 < steps.length) goto(play.index + 1, true);
    else {
      setPlay(null);
      setFocus("all");
    }
  };
  const toggle = () => {
    if (!play) {
      goto(0, true);
      show("steps");
    } else setPlay({ ...play, playing: !play.playing });
  };
  const leave = () => {
    setPlay(null);
    setFocus("all");
  };
  const cycle = () => {
    const v = speed === 1 ? 2 : speed === 2 ? 0.5 : 1;
    setSpeed(v);
    if (play) setPlay({ ...play, speed: v });
  };

  useEffect(() => {
    if (!menu) return;
    const close = (ev: Event) => {
      if (ev instanceof KeyboardEvent ? ev.key === "Escape" : !(ev.target as Element).closest("[data-menu]")) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  const panel = (t: Tab): ReactNode => {
    switch (t) {
      case "measure": return <MeasurePanel m={m} warns={body} onChange={setM} />;
      case "ease": return (
        <EasePanel
          d={draft} e={e} s={s} onEase={setE} onSettings={setS}
          onReset={() => {
            const old = { e, s };
            setE(DEFAULT_E);
            setS({ ...s, fitArm: false });
            say("آزادی‌ها به پیش‌فرض برگشت.", () => {
              setE(old.e);
              setS(old.s);
            });
          }}
        />
      );
      case "cut": return <CutPanel d={draft} s={s} onSettings={setS} />;
      case "steps": return <StepsPanel steps={steps} index={play?.index ?? null} onPick={(i) => goto(i, false)} />;
      case "audit": return <AuditPanel rows={audit} body={body} onAction={(a) => setS(a === "fitArm" ? { ...s, fitArm: true } : { ...s, cbSeam: true })} />;
      case "muslin": return <MuslinPanel done={muslin} onChange={setMuslin} />;
    }
  };
  const tabs = (list: { id: Tab; t: string }[], cur: Tab, pick: (t: Tab) => void) => (
    <div role="tablist" className="flex flex-1">
      {list.map((x) => (
        <button
          key={x.id} type="button" role="tab" aria-selected={cur === x.id} onClick={() => pick(x.id)}
          className="relative flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 px-0.5 text-[14px] text-ink-2 transition-colors sm:text-[15px] hover:text-ink focus-visible:-outline-offset-2 aria-selected:font-bold aria-selected:text-ink aria-selected:after:absolute aria-selected:after:inset-x-2 aria-selected:after:bottom-0 aria-selected:after:h-[3px] aria-selected:after:bg-tape-2"
        >
          {x.t}
          {x.id === "audit" && issues > 0 && (
            <span className="num flex size-5 shrink-0 items-center justify-center rounded-full bg-warn text-[12px] leading-none font-bold text-white">
              {fa(issues, 0)}<span className="sr-only"> مورد برای بررسی</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
  const side = (list: { id: Tab; t: string }[], cur: Tab) => (
    <aside className="flex min-h-0 flex-col bg-paper">
      <div className="flex shrink-0 border-b border-rule">{tabs(list, cur, show)}</div>
      <div data-scroll key={cur} role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4">{panel(cur)}</div>
    </aside>
  );
  const tool = (icon: IconName, label: string, fn: () => void, extra = "") => (
    <button type="button" className={`icon-btn rounded-none ${extra}`} onClick={fn} aria-label={label} title={label}><Icon name={icon} /></button>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-1 border-b border-rule bg-paper px-2 py-1.5 sm:px-3">
        <a href="#/" className="icon-btn" aria-label="برگشت به الگوها" title="برگشت به الگوها"><Icon name="back" /></a>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] leading-7 font-bold">{doc.title}</h1>
          <p className="truncate text-[13px] leading-5 text-muted" aria-live="polite">{doc.client ? `${doc.client}، ` : ""}{saved ? "ذخیره شده" : "در حال ذخیره…"}</p>
        </div>
        <a href={`#/edit/${doc.id}`} className="icon-btn" aria-label="ویرایش مشخصات" title="ویرایش مشخصات"><Icon name="edit" /></a>
        <button type="button" className="btn btn-main" onClick={() => setExporting(true)}><Icon name="download" />خروجی</button>
      </header>

      <div className={`grid min-h-0 flex-1 ${wide ? "grid-cols-[320px_1fr_360px]" : open ? "grid-rows-[minmax(0,11fr)_minmax(0,9fr)] md:grid-cols-[1fr_360px] md:grid-rows-1" : "grid-rows-[1fr_auto]"}`}>
        {wide && side(INPUT, inTab)}

        <main className="flex min-h-0 min-w-0 flex-col border-rule bg-paper min-[1180px]:border-x">
          <div className="relative z-10 flex shrink-0 items-center gap-2 border-b border-rule px-2 py-1">
            <div role="group" aria-label="انتخاب قطعه" className="flex flex-1 gap-1">
              {PIECES.map((p) => (
                <button
                  key={p.id} type="button" aria-pressed={focus === p.id}
                  onClick={() => {
                    if (focus === p.id) api.current?.fit();
                    setFocus(p.id);
                  }}
                  className="flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-[15px] font-medium text-ink-2 transition-colors hover:bg-ink/7 aria-pressed:bg-ink aria-pressed:text-white sm:px-3.5"
                >
                  {p.id !== "all" && <span className={`size-2 rounded-full ${DOT[p.id]} ${focus === p.id ? "ring-1 ring-white" : ""}`} />}
                  {p.t}
                </button>
              ))}
            </div>
            <div data-menu className="relative">
              <button type="button" className="btn btn-quiet px-3" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu(!menu)}><Icon name="layers" /><span className="max-sm:sr-only">لایه‌ها</span></button>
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
                      {l.label}{l.id === "dress" ? ` ${fa(m.dress, m.dress % 1 ? 1 : 0)}` : l.id === "shirt" ? ` ${fa(m.shirt, m.shirt % 1 ? 1 : 0)}` : ""}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="relative min-h-0 flex-1">
            <Canvas scene={scene} layers={shownLayers} focus={focus} order={order} play={play} onStepDone={next} onZoomed={setCustom} reserve={open ? 0 : 52} api={api} />
            <div className="absolute bottom-3 left-9 flex flex-row overflow-hidden rounded-md bg-paper md:flex-col shadow-[0_0_0_1px_var(--color-rule)] empty:hidden">
              {/* روی گوشی وقتی پنل باز است جا کم است و دو انگشتی زوم می‌شود */}
              {tool("plus", "بزرگ‌تر", () => api.current?.zoom(1.35), open ? "max-md:hidden" : "")}
              {tool("minus", "کوچک‌تر", () => api.current?.zoom(1 / 1.35), open ? "max-md:hidden" : "")}
              {custom && tool("fit", "جا دادن در صفحه", () => api.current?.fit())}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 border-t border-rule px-2 py-1">
            <button type="button" className="icon-btn bg-tape text-ink hover:bg-tape-2" onClick={toggle} aria-label={play?.playing ? "مکث" : "پخش مرحله‌به‌مرحله"} title={play?.playing ? "مکث" : "پخش مرحله‌به‌مرحله"}>
              <Icon name={play?.playing ? "pause" : "play"} className={play?.playing ? "" : "-scale-x-100"} />
            </button>
            {play ? (
              <>
                {tool("prev", "مرحلهٔ قبل", () => goto(Math.max(0, play.index - 1), false), "rounded-md")}
                {tool("next", "مرحلهٔ بعد", () => goto(Math.min(steps.length - 1, play.index + 1), false), "rounded-md")}
                <input
                  type="range" dir="rtl" min={1} max={steps.length} value={play.index + 1} aria-label="مرحله" aria-valuetext={`${steps[play.index]?.title}`}
                  onChange={(ev) => goto(Number(ev.target.value) - 1, false)} className="h-11 min-w-0 flex-1 cursor-pointer accent-ink"
                />
                <span className="num hidden w-44 truncate px-1 text-[14px] sm:block"><b>{fa(play.index + 1, 0)}</b> از {fa(steps.length, 0)}، {steps[play.index]?.title}</span>
                <button type="button" className="btn btn-quiet num px-2.5" onClick={cycle} aria-label={`سرعت ${speed}`} title="سرعت پخش">{speed === 0.5 ? "½×" : `${fa(speed, 0)}×`}</button>
                {tool("x", "پایان پخش و نمایش کامل", leave, "rounded-md")}
              </>
            ) : (
              <button type="button" className="min-h-11 flex-1 px-2 text-start text-[15px] text-ink-2 hover:text-ink" onClick={toggle}>پخش کشیدن الگو در {fa(steps.length, 0)} مرحله</button>
            )}
          </div>
        </main>

        {wide ? side(OUTPUT, outTab) : (
          <aside className="flex min-h-0 flex-col border-rule bg-paper max-md:border-t-4 max-md:border-t-tape md:border-s">
            <div className="flex shrink-0 border-b border-rule">
              {tabs([...INPUT, ...OUTPUT], open ? tab : ("" as Tab), show)}
              <button type="button" className="icon-btn my-0.5 md:hidden" onClick={() => setOpen(!open)} aria-label={open ? "بستن پنل" : "باز کردن پنل"} aria-expanded={open}><Icon name={open ? "down" : "up"} /></button>
            </div>
            {open && <div data-scroll key={tab} role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{panel(tab)}</div>}
          </aside>
        )}
      </div>

      {exporting && <ExportDialog draft={draft} scene={scene} audit={audit} body={body} layers={shownLayers} title={doc.title} client={doc.client} onClose={() => setExporting(false)} />}
    </div>
  );
}
