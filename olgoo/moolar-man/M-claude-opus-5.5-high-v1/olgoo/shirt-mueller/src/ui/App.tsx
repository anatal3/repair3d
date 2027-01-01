import { useEffect, useMemo, useRef, useState } from "react";
import { type AuditRow, MUSLIN, auditDraft } from "../core/audit";
import { buildDraft } from "../core/draft";
import {
  type Fit, type Measures, type Prov, type Settings, type TableId, FIGURE_FA, FIT_DEFAULTS, FIT_FA, MEASURE_FIELDS, SETTING_FIELDS, TABLES, TAG_FA,
  classifyFigure, lengthFromBh, hipDepthFromBh, measuresFor, settingsFor,
} from "../core/fields";
import { fa } from "../core/format";
import { type Layer, LAYERS, PIECES, buildScene } from "../core/scene";
import { buildSteps } from "../core/steps";
import { type Paper, makePdf, pageCount, planTiles, validPaper } from "../export/pdf";
import { sceneToSvg } from "../export/svg";
import { Canvas } from "./Canvas";
import { persistent } from "./storage";
import { type ShirtDoc, backupJson, loadCurrent, loadDocs, newDoc, parseBackup, saveCurrent, saveDocs } from "./store";

type Tab = "measure" | "assume" | "steps" | "audit" | "rows" | "export" | "save";
const TABS: [Tab, string][] = [
  ["measure", "اندازه‌ها"], ["assume", "فرض‌ها"], ["steps", "آموزش"], ["audit", "ممیزی"], ["rows", "فرمول‌ها"], ["export", "خروجی"], ["save", "ذخیره"],
];

function Badge({ p }: { p: Prov }) {
  return (
    <span className={`tag tag-${p.tag}`} title={p.note}>
      {TAG_FA[p.tag]}
    </span>
  );
}
function Num({ label, value, onChange, min, max, step = 0.5, prov, nullable }: { label: string; value: number | null; onChange: (v: number | null) => void; min: number; max: number; step?: number; prov?: Prov; nullable?: boolean }) {
  const [raw, setRaw] = useState(value === null ? "" : String(value));
  useEffect(() => setRaw(value === null ? "" : String(value)), [value]);
  const bad = raw !== "" && (Number.isNaN(Number(raw)) || Number(raw) < min || Number(raw) > max);
  return (
    <label className="num-field">
      <span className="num-label">
        {label} {prov && <Badge p={prov} />}
      </span>
      <input
        inputMode="decimal"
        value={raw}
        className={bad ? "bad" : ""}
        placeholder={nullable ? "از فرمول" : ""}
        onChange={(e) => {
          const t = e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace("٫", ".");
          setRaw(t);
          if (t === "" && nullable) return onChange(null);
          const v = Number(t);
          if (!Number.isNaN(v) && v >= min && v <= max) onChange(v);
        }}
        step={step}
      />
      {prov && <small className="hint">{prov.note}{prov.url && <> — <a href={prov.url} target="_blank" rel="noreferrer">منبع</a></>}</small>}
    </label>
  );
}

const download = (name: string, data: BlobPart, type: string) => {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

export default function App() {
  const [docs, setDocs] = useState<ShirtDoc[]>(() => loadDocs());
  const [cur, setCur] = useState<string>(() => loadCurrent() ?? "");
  const doc = docs.find((d) => d.id === cur) ?? docs[0];
  const [tab, setTab] = useState<Tab>("measure");
  const [step, setStep] = useState<number>(-1);
  const [focus, setFocus] = useState<string>("all");
  const [layers, setLayers] = useState<Set<Layer>>(new Set(["outline", "cut", "marks", "guide", "label"]));
  const [paper, setPaper] = useState<"A4" | "A3" | "custom">("A4");
  const [custom, setCustom] = useState({ w: 600, h: 900 });
  const [sel, setSel] = useState<string[]>(PIECES.map((p) => p.id));
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveDocs(docs);
  }, [docs]);
  useEffect(() => {
    saveCurrent(doc.id);
  }, [doc.id]);

  const update = (patch: Partial<ShirtDoc>) => setDocs((all) => all.map((d) => (d.id === doc.id ? { ...d, ...patch, updated: Date.now() } : d)));
  const setM = (p: Partial<Measures>) => update({ m: { ...doc.m, ...p } });
  const setS = (p: Partial<Settings>) => update({ s: { ...doc.s, ...p } });
  const chooseSize = (table: TableId, size: number, fit: Fit) => {
    const s = settingsFor(table, size, fit, doc.s);
    update({ s, m: { ...measuresFor(table, size).m, BwlMeasured: doc.m.BwlMeasured, SdMeasured: doc.m.SdMeasured, BwMeasured: doc.m.BwMeasured } });
  };

  const draft = useMemo(() => buildDraft(doc.m, doc.s), [doc.m, doc.s]);
  const scene = useMemo(() => buildScene(draft), [draft]);
  const audit = useMemo(() => auditDraft(draft, undefined), [draft]);
  const steps = useMemo(() => buildSteps(draft), [draft]);
  const bad = audit.filter((r) => r.level === "bad");
  const filled = measuresFor(doc.s.table, doc.s.size).filled;
  const figure = classifyFigure(doc.m.Cg, doc.m.Wg);
  const avail = sel.filter((id) => scene.boxes[id]);
  const paperV: Paper = paper === "custom" ? custom : paper;
  const paperOk = paper !== "custom" || validPaper(custom.w, custom.h);
  const plans = useMemo(() => (paperOk ? planTiles(scene, avail, paperV) : []), [scene, avail.join(), paper, custom.w, custom.h, paperOk]); // eslint-disable-line react-hooks/exhaustive-deps
  const canExport = (bad.length === 0 || force) && avail.length > 0 && paperOk;
  const title = `${doc.name} — سایز ${doc.s.size}`;

  const exportPdf = async () => {
    setBusy(true);
    try {
      const bytes = await makePdf({ draft, scene, pieces: avail, layers, paper: paperV, title });
      download(`shirt-${doc.s.size}-${doc.s.fit}.pdf`, bytes as BlobPart, "application/pdf");
      setMsg(`PDF با ${fa(pageCount(plans), 0)} برگ ساخته شد.`);
    } finally {
      setBusy(false);
    }
  };

  const stepId = step >= 0 ? steps[step]?.id ?? null : null;

  return (
    <div className="app">
      <header className="top">
        <h1>الگوی پیراهن مردانه <small>روش مولر و زون</small></h1>
        <input className="doc-name" value={doc.name} onChange={(e) => update({ name: e.target.value })} aria-label="نام الگو" />
        <span className={bad.length ? "pill bad" : "pill ok"}>{bad.length ? `${fa(bad.length, 0)} خطای ممیزی` : "ممیزی سالم"}</span>
        {!persistent && <span className="pill warn">ذخیرهٔ مرورگر بسته است</span>}
      </header>
      <div className="main">
        <aside className="side">
          <nav className="tabs">
            {TABS.map(([id, t]) => (
              <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{t}</button>
            ))}
          </nav>
          <div className="panel">
            {tab === "measure" && (
              <>
                <div className="row3">
                  <label>جدول سایز
                    <select value={doc.s.table} onChange={(e) => chooseSize(e.target.value as TableId, doc.s.size, doc.s.fit)}>
                      <option value="A">نسخهٔ A</option>
                      <option value="B">نسخهٔ B</option>
                    </select>
                  </label>
                  <label>سایز
                    <select value={doc.s.size} onChange={(e) => chooseSize(doc.s.table, Number(e.target.value), doc.s.fit)}>
                      {TABLES[doc.s.table].rows.map((r) => <option key={r.size} value={r.size}>{fa(r.size, 0)}</option>)}
                    </select>
                  </label>
                  <label>فرم
                    <select value={doc.s.fit} onChange={(e) => { const fit = e.target.value as Fit; setS({ fit, ...FIT_DEFAULTS[fit] }); }}>
                      {(Object.keys(FIT_FA) as Fit[]).map((f) => <option key={f} value={f}>{FIT_FA[f]}</option>)}
                    </select>
                  </label>
                </div>
                <p className="note">{TABLES[doc.s.table].title}. دو جدول با هم ترکیب نمی‌شوند؛ منبع در خروجی ثبت می‌شود.</p>
                {filled.length > 0 && <p className="note warn">جدول A ستون {filled.map((k) => ({ neck: "دور گردن", Wrg: "دور مچ", Bg: "دور بازو" } as Record<string, string>)[k]).join("، ")} ندارد؛ مقدار فرضی گذاشته شد — اندازهٔ واقعی را وارد کنید.</p>}
                <label className="check"><input type="checkbox" checked={doc.s.conductor} onChange={(e) => setS({ conductor: e.target.checked })} /> پیراهن پرتحرک / رهبر ارکستر</label>
                <p className="note">تیپ اندام: <b>{FIGURE_FA[figure]}</b></p>
                <div className="grid2">
                  {MEASURE_FIELDS.map((f) => (
                    <Num key={f.key} label={f.label} value={doc.m[f.key]} min={f.min} max={f.max} prov={filled.includes(f.key as never) ? { tag: "assume", note: "جدول A این ستون را ندارد" } : f.prov}
                      onChange={(v) => {
                        if (v === null) return;
                        const p: Partial<Measures> = { [f.key]: v };
                        setM(p);
                        if (f.key === "Bh") setS({ length: lengthFromBh(v), hipDepth: hipDepthFromBh(v) });
                      }} />
                  ))}
                </div>
                <h3>اندازه‌های روی بدن (مقایسه با فرمول)</h3>
                <div className="grid2">
                  <Num label="قد کمر پشت Bwl" nullable value={doc.m.BwlMeasured} min={35} max={60} onChange={(v) => setM({ BwlMeasured: v })} prov={{ tag: "doc", note: `فرمول ¼Bh = ${fa(doc.m.Bh / 4, 2)}` }} />
                  <Num label="عمق حلقه Sd" nullable value={doc.m.SdMeasured} min={15} max={35} onChange={(v) => setM({ SdMeasured: v })} prov={{ tag: "doc", note: `فرمول ⅒Cg + 12 = ${fa(doc.m.Cg / 10 + 12, 2)}` }} />
                  <Num label="عرض پشت Bw" nullable value={doc.m.BwMeasured} min={12} max={35} onChange={(v) => setM({ BwMeasured: v })} prov={{ tag: "doc", note: "فقط برای مقایسه ثبت می‌شود" }} />
                </div>
              </>
            )}
            {tab === "assume" && (
              <>
                <div className="row3">
                  <label>پشت
                    <select value={doc.s.backStyle} onChange={(e) => setS({ backStyle: e.target.value as Settings["backStyle"] })}>
                      <option value="plain">ساده</option><option value="darts">پنس کمر</option><option value="pleat">پیلی زیر یوک</option>
                    </select>
                  </label>
                  <label>یقه
                    <select value={doc.s.collarStyle} onChange={(e) => setS({ collarStyle: e.target.value as Settings["collarStyle"] })}>
                      <option value="business">تجاری</option><option value="spread">باز (Spread)</option>
                    </select>
                  </label>
                  <label>سجاف جادکمه
                    <select value={doc.s.placketStyle} onChange={(e) => setS({ placketStyle: e.target.value as Settings["placketStyle"] })}>
                      <option value="cuton">یکسره (سه‌تا)</option><option value="topstitched">رودوز ۱٫۲</option><option value="separate">جدا</option>
                    </select>
                  </label>
                </div>
                <label className="check"><input type="checkbox" checked={doc.s.pocket} onChange={(e) => setS({ pocket: e.target.checked })} /> جیب سینه</label>
                <label className="check"><input type="checkbox" checked={doc.s.seamOn} onChange={(e) => setS({ seamOn: e.target.checked })} /> لایهٔ جای دوخت</label>
                {SETTING_FIELDS.map((g) => (
                  <section key={g.title}>
                    <h3>{g.title}</h3>
                    <div className="grid2">
                      {g.fields.map((f) => (
                        <Num key={f.key} label={f.label} value={doc.s[f.key]} min={f.min} max={f.max} step={f.step} prov={f.prov} onChange={(v) => v !== null && setS({ [f.key]: v } as Partial<Settings>)} />
                      ))}
                    </div>
                  </section>
                ))}
              </>
            )}
            {tab === "steps" && (
              <>
                <div className="row3">
                  <button onClick={() => setStep(Math.max(-1, step - 1))}>قبلی</button>
                  <span className="note">{step < 0 ? "همهٔ مراحل" : `مرحلهٔ ${fa(step + 1, 0)} از ${fa(steps.length, 0)}`}</span>
                  <button onClick={() => setStep(Math.min(steps.length - 1, step + 1))}>بعدی</button>
                </div>
                {steps.map((s, i) => (
                  <div key={s.id} className={`step ${i === step ? "on" : ""}`} onClick={() => setStep(i)}>
                    <h4>{fa(i + 1, 0)}. {s.title}</h4>
                    {i === step && (
                      <>
                        <p>{s.text}</p>
                        <table className="rows"><tbody>
                          {s.rows.map((r) => <tr key={r.key}><td>{r.label}</td><td className="ltr">{r.formula}</td><td className="num">{fa(r.value, 2)}</td><td><Badge p={r.prov} /></td></tr>)}
                        </tbody></table>
                      </>
                    )}
                  </div>
                ))}
              </>
            )}
            {tab === "audit" && (
              <>
                <p className="note">همهٔ اندازه‌ها از خودِ هندسهٔ رسم‌شده گرفته می‌شوند.</p>
                <table className="rows"><tbody>
                  {audit.map((r: AuditRow, i) => (
                    <tr key={i} className={r.level}>
                      <td>{r.level === "ok" ? "✔" : r.level === "warn" ? "⚠" : "✖"}</td>
                      <td>{r.title}{r.note && <small className="hint">{r.note}</small>}</td>
                      <td className="num">{r.measured === null ? "" : fa(r.measured, 2)}</td>
                      <td className="num">{r.target === null ? "" : fa(r.target, 2)}{r.tol ? ` ±${fa(r.tol, 2)}` : ""}</td>
                    </tr>
                  ))}
                </tbody></table>
                <h3>پیش از برش پارچه</h3>
                <ul>{MUSLIN.map((m) => <li key={m}>{m}</li>)}</ul>
              </>
            )}
            {tab === "rows" && (
              <table className="rows"><thead><tr><th>مقدار</th><th>فرمول</th><th>عدد</th><th>برچسب</th></tr></thead><tbody>
                {draft.rows.map((r) => (
                  <tr key={r.key}><td>{r.label}<small className="hint">{r.prov.note}{r.prov.url && <> — <a href={r.prov.url} target="_blank" rel="noreferrer">منبع</a></>}</small></td><td className="ltr">{r.formula}</td><td className="num">{fa(r.value, 2)}</td><td><Badge p={r.prov} /></td></tr>
                ))}
              </tbody></table>
            )}
            {tab === "export" && (
              <>
                <h3>قطعه‌ها</h3>
                <div className="chips">
                  {PIECES.filter((p) => scene.boxes[p.id]).map((p) => (
                    <label key={p.id} className="chip" style={{ borderColor: p.color }}>
                      <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((q) => q !== p.id))} /> {p.name}
                    </label>
                  ))}
                </div>
                <h3>کاغذ</h3>
                <div className="row3">
                  {(["A4", "A3", "custom"] as const).map((p) => <label key={p} className="check"><input type="radio" checked={paper === p} onChange={() => setPaper(p)} /> {p === "custom" ? "دلخواه" : p}</label>)}
                </div>
                {paper === "custom" && (
                  <div className="grid2">
                    <Num label="پهنا (mm)" value={custom.w} min={100} max={2000} onChange={(v) => v && setCustom({ ...custom, w: v })} />
                    <Num label="بلندی (mm)" value={custom.h} min={120} max={5000} onChange={(v) => v && setCustom({ ...custom, h: v })} />
                  </div>
                )}
                <p className="note">{paperOk ? `${fa(pageCount(plans), 0)} برگ (۱ برگ راهنما + کاشی‌ها)، هم‌پوشانی ۱٫۵ سانت، مربع کالیبراسیون روی هر برگ.` : "اندازهٔ کاغذ نامعتبر است (حداقل ۱۰۰×۱۲۰ mm)."}</p>
                {bad.length > 0 && (
                  <div className="guard">
                    <b>محافظ خروجی:</b> {fa(bad.length, 0)} کنترل ممیزی رد شده است: {bad.map((b) => b.title).join("، ")}
                    <label className="check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> با آگاهی از خطا خروجی بگیر</label>
                  </div>
                )}
                <div className="row3">
                  <button className="primary" disabled={!canExport || busy} onClick={exportPdf}>PDF کاشی‌شدهٔ ۱:۱</button>
                  <button className="primary" disabled={!canExport} onClick={() => download(`shirt-${doc.s.size}.svg`, sceneToSvg(scene, { layers, pieces: avail, title }), "image/svg+xml")}>SVG ۱:۱</button>
                </div>
                {msg && <p className="note">{msg}</p>}
              </>
            )}
            {tab === "save" && (
              <>
                <div className="row3">
                  <button onClick={() => { const d = newDoc(); setDocs([...docs, d]); setCur(d.id); }}>الگوی تازه</button>
                  <button onClick={() => { const d = { ...doc, id: Math.random().toString(36).slice(2), name: doc.name + " (کپی)" }; setDocs([...docs, d]); setCur(d.id); }}>کپی</button>
                  <button disabled={docs.length < 2} onClick={() => { const rest = docs.filter((d) => d.id !== doc.id); setDocs(rest); setCur(rest[0].id); }}>حذف</button>
                </div>
                <ul className="docs">
                  {docs.map((d) => <li key={d.id} className={d.id === doc.id ? "on" : ""} onClick={() => setCur(d.id)}>{d.name} — سایز {fa(d.s.size, 0)} · {FIT_FA[d.s.fit]}</li>)}
                </ul>
                <div className="row3">
                  <button onClick={() => download("shirt-mueller-backup.json", backupJson(docs), "application/json")}>پشتیبان (JSON)</button>
                  <button onClick={() => fileRef.current?.click()}>بازگردانی</button>
                  <input ref={fileRef} type="file" accept="application/json" hidden onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const list = parseBackup(await f.text());
                    if (!list?.length) return setMsg("فایل پشتیبان معتبر نیست.");
                    const ids = new Set(docs.map((d) => d.id));
                    setDocs([...docs, ...list.filter((d) => !ids.has(d.id))]);
                    setMsg(`${fa(list.length, 0)} الگو بازگردانی شد.`);
                  }} />
                </div>
                {msg && <p className="note">{msg}</p>}
              </>
            )}
          </div>
        </aside>
        <section className="stage">
          <div className="stage-bar">
            <select value={focus} onChange={(e) => setFocus(e.target.value)} aria-label="قطعه">
              <option value="all">همهٔ قطعه‌ها</option>
              {PIECES.filter((p) => scene.boxes[p.id]).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {LAYERS.map((l) => (
              <label key={l.id} className="check small"><input type="checkbox" checked={layers.has(l.id)} onChange={(e) => { const n = new Set(layers); if (e.target.checked) n.add(l.id); else n.delete(l.id); setLayers(n); }} /> {l.label}</label>
            ))}
          </div>
          <Canvas scene={scene} layers={layers} step={stepId} focus={focus} />
          <p className="foot">واحد: سانتی‌متر · خط رنگی = خط دوخت خالص · خط سیاه بیرونی = خط برش · پیش از برش پارچه نمونهٔ متقال بدوزید.</p>
        </section>
      </div>
    </div>
  );
}
