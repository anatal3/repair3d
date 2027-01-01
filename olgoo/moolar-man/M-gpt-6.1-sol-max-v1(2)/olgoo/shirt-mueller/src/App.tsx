import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpRight,
  ArchiveRestore,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleHelp,
  CloudCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  HardDrive,
  Layers2,
  LibraryBig,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Ruler,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  AlertTriangle,
} from "lucide-react";
import {
  defaultInputs,
  FIELDS,
  FIT_LABEL,
  SIZES,
  classify,
  evidenceFor,
  inputErrors,
  setFit,
  setValue,
  type Fit,
  type Inputs,
  type SizeTable,
} from "./core/fields";
import { buildDraft } from "./core/draft";
import { auditDraft, type AuditRow } from "./core/audit";
import { STEPS } from "./core/steps";
import {
  backupString,
  getStoredRaw,
  loadWorkspace,
  newProject,
  saveWorkspace,
  validateWorkspace,
  type Workspace,
} from "./store/storage";
import { downloadFile } from "./export/file";
import { FONT_DATA } from "./assets/font";
import { FONT_BOLD_DATA } from "./assets/font-bold";
import { Logo, ShirtSketch } from "./ui/Brand";
import Modal from "./ui/Modal";
import NumberField from "./ui/NumberField";
import PatternCanvas, { Thumb, type ViewMode } from "./ui/PatternCanvas";
import ExportDialog from "./ui/ExportDialog";
import { AuditPanel, GuidePanel, SourcesPanel } from "./ui/TechnicalPanels";
import "./styles.css";

type Dialog =
  "projects" | "guide" | "sources" | "audit" | "backup" | "export" | null;
const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
export default function App() {
  const [initial] = useState(loadWorkspace);
  const [workspace, setWorkspace] = useState(initial.workspace);
  const active =
    workspace.projects.find((p) => p.id === workspace.activeId) ??
    workspace.projects[0];
  const input = active.input;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [fieldFocus, setFieldFocus] = useState<string | null>(null);
  const [paramTab, setParamTab] = useState<"body" | "ease" | "detail">("body");
  const [advanced, setAdvanced] = useState(false);
  const [selected, setSelected] = useState<string | null>("front_left");
  const [view, setView] = useState<ViewMode>("main");
  const [hidden, setHidden] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [step, setStep] = useState(0);
  const [toast, setToast] = useState(initial.error ?? "");
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "error" | "blocked"
  >("saved");
  const [protectStorage, setProtectStorage] = useState(!!initial.error);
  const [renaming, setRenaming] = useState(false);
  const [pendingImport, setPendingImport] = useState<Workspace | null>(null);
  const [importError, setImportError] = useState("");
  const [past, setPast] = useState<Inputs[]>([]),
    [future, setFuture] = useState<Inputs[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [initialDraft] = useState(() => buildDraft(defaultInputs()));
  const lastDraft = useRef(initialDraft);
  const nameInput = useRef<HTMLInputElement>(null);
  const notify = useCallback((message: string) => setToast(message), []);
  const close = useCallback(() => setDialog(null), []);
  const result = useMemo(() => {
    try {
      const errors = inputErrors(input);
      if (errors.length) throw new Error(errors.slice(0, 3).join("؛ "));
      const draft = buildDraft(input),
        rows = auditDraft(draft);
      return { draft, rows, error: "" };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return {
        draft: null,
        rows: [
          {
            id: "invalid-input",
            label: "ورودی یا هندسه نامعتبر",
            status: "fail",
            detail: error,
          },
        ] as AuditRow[],
        error,
      };
    }
  }, [input]);
  if (result.draft) lastDraft.current = result.draft;
  const draft = result.draft ?? lastDraft.current;
  const rows = result.rows,
    failures = rows.filter((r) => r.status === "fail");
  const figure = classify(input.values.chest, input.values.waist);
  useEffect(() => {
    document.documentElement.lang = "fa";
    document.documentElement.dir = "rtl";
    document.title = "الگو | استودیوی پیراهن مولر";
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5200);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (protectStorage) {
      setSaveStatus("blocked");
      return;
    }
    try {
      validateWorkspace(workspace);
    } catch {
      setSaveStatus("blocked");
      return;
    }
    setSaveStatus("saving");
    const timer = setTimeout(() => {
      try {
        saveWorkspace(workspace);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [workspace, protectStorage]);
  useEffect(() => {
    if (renaming) nameInput.current?.select();
  }, [renaming]);
  function updateInput(next: Inputs, history = true) {
    if (history) {
      setPast((p) => [...p.slice(-49), input]);
      setFuture([]);
    }
    setWorkspace((w) => ({
      ...w,
      projects: w.projects.map((p) =>
        p.id === w.activeId
          ? { ...p, input: next, updated: new Date().toISOString() }
          : p,
      ),
    }));
  }
  const manualSave = () => {
    if (inputErrors(input).length) {
      notify("ابتدا ورودی‌های نامعتبر را اصلاح کنید. ذخیره جدید انجام نشد.");
      return;
    }
    if (
      protectStorage &&
      !window.confirm("حافظه قبلی خوانده نشده است. داده جاری جایگزین آن شود؟")
    )
      return;
    try {
      saveWorkspace(workspace);
      setProtectStorage(false);
      setSaveStatus("saved");
      notify("پروژه روی همین دستگاه ذخیره شد.");
    } catch {
      setSaveStatus("error");
      notify(
        "پروژه ذخیره نشد. نام، اندازه‌ها و فضای ذخیره دستگاه را بررسی کنید.",
      );
    }
  };
  const undo = () => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture([input, ...future]);
    updateInput(previous, false);
  };
  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setPast([...past, input]);
    setFuture(future.slice(1));
    updateInput(next, false);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        manualSave();
      }
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.isContentEditable
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  const changeActive = (id: string) => {
    setWorkspace((w) => ({ ...w, activeId: id }));
    setPast([]);
    setFuture([]);
    setHidden([]);
    setView("main");
    setSelected("front_left");
    close();
  };
  const create = () => {
    if (workspace.projects.length >= 100) {
      notify("حداکثر ۱۰۰ پروژه قابل نگهداری است. ابتدا پشتیبان بگیرید.");
      return;
    }
    const p = newProject(`پیراهن مردانه ${fa(workspace.projects.length + 1)}`);
    setWorkspace((w) => ({
      ...w,
      activeId: p.id,
      projects: [p, ...w.projects],
    }));
    setPast([]);
    setFuture([]);
    setHidden([]);
    setView("main");
    setSelected("front_left");
    close();
    notify("پروژه تازه با اندازه‌های مرجع ساخته شد.");
  };
  const duplicate = () => {
    if (workspace.projects.length >= 100) {
      notify("حداکثر تعداد پروژه ۱۰۰ است.");
      return;
    }
    const p = newProject(
      `${active.name.slice(0, 112)} (کپی)`,
      structuredClone(input),
    );
    setWorkspace((w) => ({
      ...w,
      activeId: p.id,
      projects: [p, ...w.projects],
    }));
    setPast([]);
    setFuture([]);
    close();
    notify("یک نسخه مستقل از پروژه ساخته شد.");
  };
  const openExport = () => {
    if (result.error) {
      notify("ورودی‌ها را اصلاح کنید؛ خروجی از هندسه قبلی مجاز نیست.");
      return;
    }
    setDialog("export");
  };
  const chooseTable = (table: SizeTable, size = input.size) => {
    if (
      input.edited.length &&
      !window.confirm(
        "با تغییر جدول یا سایز، اندازه‌های شخصی با مقادیر مرجع جایگزین می‌شوند. ادامه می‌دهید؟",
      )
    )
      return;
    updateInput(defaultInputs(table, size, input.fit));
    setHidden([]);
    notify(
      `جدول ${table}، سایز ${fa(size)} بارگذاری شد. هیچ ستونی از جدول دیگر وارد نشده است.`,
    );
  };
  const showEvidence = (key: string) => {
    setFieldFocus(key);
    setDialog("sources");
  };
  const renderFields = (keys: string[]) =>
    FIELDS.filter((f) => keys.includes(f.key)).map((f) => (
      <NumberField
        key={f.key}
        field={f}
        value={input.values[f.key]}
        evidence={evidenceFor(input, f.key)}
        onEvidence={() => showEvidence(f.key)}
        onChange={(n) => updateInput(setValue(input, f.key, n))}
      />
    ));
  const filtered = draft.pieces.filter(
    (p) =>
      (category === "all" || p.category === category) &&
      p.name.includes(query.trim()),
  );
  const titles: Record<Exclude<Dialog, null>, [string, string]> = {
    projects: [
      "پروژه‌های من",
      "الگوهای شما فقط روی همین دستگاه نگهداری می‌شوند.",
    ],
    guide: ["از اندازه تا الگو", "راهنمای مرحله‌به‌مرحله پیراهن مردانه"],
    sources: [
      "دفتر فنی و منابع",
      "سند، منبع و فرض مهندسی؛ با دامنه اعتبار مشخص",
    ],
    audit: [
      "ممیزی هندسی الگو",
      "اندازه‌گیری مسیرهای واقعی؛ همه طول‌ها بر حسب سانتی‌متر",
    ],
    backup: [
      "ذخیره و پشتیبان‌گیری",
      "یک نسخه مستقل از اندازه‌ها و پروژه‌ها نگه دارید.",
    ],
    export: [
      "خروجی و چاپ الگو",
      "PDF کاشی‌شده و SVG برداری، در مقیاس واقعی ۱:۱",
    ],
  };
  return (
    <>
      <style>{`@font-face{font-family:Vazirmatn;src:url(data:font/ttf;base64,${FONT_DATA}) format('truetype');font-weight:100 550;font-display:swap}@font-face{font-family:Vazirmatn;src:url(data:font/ttf;base64,${FONT_BOLD_DATA}) format('truetype');font-weight:551 900;font-display:swap}`}</style>
      <div className="olgoo-app" dir="rtl">
        <aside className="global-nav">
          <button
            className="brand-mark"
            title="میز کار الگو"
            aria-label="میز کار الگو"
            onClick={() => {
              setView("main");
              close();
            }}
          >
            <Logo />
          </button>
          <div className="nav-caption">استودیو</div>
          <nav className="global-menu">
            <button
              className={!dialog ? "active" : ""}
              onClick={() => {
                close();
                setView("main");
              }}
            >
              <Monitor size={21} />
              <span>میز کار</span>
            </button>
            <button
              className={dialog === "projects" ? "active" : ""}
              onClick={() => setDialog("projects")}
            >
              <FolderOpen size={21} />
              <span>پروژه‌ها</span>
            </button>
            <button
              className={dialog === "guide" ? "active" : ""}
              onClick={() => setDialog("guide")}
            >
              <BookOpen size={21} />
              <span>آموزش</span>
            </button>
            <button
              className={dialog === "sources" ? "active" : ""}
              onClick={() => {
                setFieldFocus(null);
                setDialog("sources");
              }}
            >
              <LibraryBig size={21} />
              <span>منابع</span>
            </button>
          </nav>
          <div className="nav-bottom">
            <button
              title="پشتیبان‌گیری"
              aria-label="پشتیبان‌گیری"
              onClick={() => setDialog("backup")}
            >
              <ArchiveRestore size={21} />
              <span>پشتیبان</span>
            </button>
            <span
              className="offline-indicator"
              title="بدون سرور و بدون نیاز به اینترنت"
            >
              <span />
              آفلاین
            </span>
            <div className="local-avatar" title="فضای شخصی روی همین دستگاه">
              ش
            </div>
          </div>
        </aside>
        <main className="app-main">
          <header className="top-header">
            <div className="wordmark">
              الگو
              <span className="wordmark-dot" />
            </div>
            <span className="header-divider" />
            <p className="studio-label">استودیوی الگوکشی</p>
            <nav className="top-nav">
              <button
                className="active"
                onClick={() => {
                  setView("main");
                  setParamTab("body");
                }}
              >
                طراحی الگو
              </button>
              <button onClick={() => setDialog("projects")}>
                پروژه‌های من
              </button>
              <button
                onClick={() => {
                  setFieldFocus(null);
                  setDialog("sources");
                }}
              >
                دفتر فنی
              </button>
            </nav>
            <div className="header-left">
              <span className={`save-state ${saveStatus}`}>
                {saveStatus === "saving" ? (
                  <Loader2 size={15} className="spin" />
                ) : saveStatus === "error" || saveStatus === "blocked" ? (
                  <AlertTriangle size={15} />
                ) : (
                  <CloudCheck size={17} />
                )}
                <span>
                  {protectStorage
                    ? "ذخیره خودکار متوقف"
                    : saveStatus === "blocked"
                      ? "داده نامعتبر؛ ذخیره نشد"
                      : saveStatus === "saving"
                        ? "در حال ذخیره"
                        : saveStatus === "error"
                          ? "نیاز به پشتیبان"
                          : "ذخیره روی دستگاه"}
                </span>
              </span>
              <span className="header-divider" />
              <button
                className="icon-button help-button"
                aria-label="راهنمای برنامه"
                onClick={() => setDialog("guide")}
              >
                <CircleHelp size={19} />
              </button>
              <button className="new-project-button" onClick={create}>
                <Plus size={17} />
                <span>پروژه جدید</span>
              </button>
            </div>
          </header>
          <section className="project-heading">
            <div className="project-title-block">
              <div className="breadcrumb">
                <button onClick={() => setDialog("projects")}>
                  پروژه‌های من
                </button>
                <ChevronLeft size={12} />
                <span>پیراهن مردانه</span>
              </div>
              <div className="title-row">
                {renaming ? (
                  <input
                    ref={nameInput}
                    className="project-name-input"
                    aria-label="نام پروژه"
                    value={active.name}
                    maxLength={120}
                    onChange={(e) =>
                      setWorkspace((w) => ({
                        ...w,
                        projects: w.projects.map((p) =>
                          p.id === active.id
                            ? { ...p, name: e.target.value }
                            : p,
                        ),
                      }))
                    }
                    onBlur={() => {
                      if (!active.name.trim())
                        setWorkspace((w) => ({
                          ...w,
                          projects: w.projects.map((p) =>
                            p.id === active.id
                              ? { ...p, name: "پیراهن مردانه" }
                              : p,
                          ),
                        }));
                      setRenaming(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                ) : (
                  <h1>{active.name}</h1>
                )}
                <button
                  className="icon-button rename-button"
                  aria-label="ویرایش نام پروژه"
                  onClick={() => setRenaming(true)}
                >
                  <Pencil size={14} />
                </button>
                <span className="project-type">M. Müller & Sohn</span>
              </div>
              <p>
                طراحی دقیق، از اندازه‌های شما <span>·</span> بلوک پایه پیراهن
                مردانه
              </p>
            </div>
            <div className="project-actions">
              <button
                className="button button-outline save-project"
                onClick={manualSave}
              >
                <Save size={17} />
                ذخیره پروژه
              </button>
              <button className="button button-primary" onClick={openExport}>
                <ArrowDownToLine size={18} />
                خروجی و چاپ
                <ChevronLeft size={15} />
              </button>
            </div>
          </section>
          <div className="studio-workspace">
            <aside className="parameters-panel">
              <div className="parameter-tabs">
                {(
                  [
                    { id: "body", label: "اندازه‌ها" },
                    { id: "ease", label: "فرم و آزادی" },
                    { id: "detail", label: "جزئیات" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setParamTab(t.id)}
                    className={paramTab === t.id ? "active" : ""}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="parameters-scroll" key={paramTab}>
                {paramTab === "body" ? (
                  <>
                    <div className="measurement-intro">
                      <div>
                        <span className="eyebrow">اندازه، نقطه شروع شماست</span>
                        <h2>اندازه‌های بدن</h2>
                        <p>بدون آزادی و جای دوخت وارد کنید.</p>
                      </div>
                      <ShirtSketch />
                    </div>
                    <div className="size-selector">
                      <label>
                        جدول مرجع
                        <select
                          aria-label="جدول سایزبندی"
                          value={input.table}
                          onChange={(e) =>
                            chooseTable(e.target.value as SizeTable)
                          }
                        >
                          <option value="A">A · Fundamentals</option>
                          <option value="B">B · تکمیلی مردانه</option>
                        </select>
                      </label>
                      <label className="size-select">
                        سایز
                        <select
                          aria-label="سایز مرجع"
                          value={input.size}
                          onChange={(e) =>
                            chooseTable(input.table, Number(e.target.value))
                          }
                        >
                          {SIZES.map((s) => (
                            <option key={s} value={s}>
                              {fa(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="fit-section">
                      <div className="subsection-heading">
                        <h3>فرم پیراهن</h3>
                        <span>
                          {input.fit === "regular"
                            ? "Regular Fit"
                            : input.fit === "slim"
                              ? "Slim Fit"
                              : "Loose Fit"}
                        </span>
                      </div>
                      <div className="fit-segment">
                        {(["slim", "regular", "loose"] as Fit[]).map((f) => (
                          <button
                            key={f}
                            className={input.fit === f ? "active" : ""}
                            onClick={() => updateInput(setFit(input, f))}
                          >
                            {input.fit === f && <Check size={12} />}{" "}
                            {FIT_LABEL[f]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-grid body-fields">
                      {renderFields(
                        FIELDS.filter((f) => f.group === "body").map(
                          (f) => f.key,
                        ),
                      )}
                    </div>
                    <button
                      className={`accordion-heading ${advanced ? "open" : ""}`}
                      onClick={() => setAdvanced(!advanced)}
                    >
                      <SlidersHorizontal size={15} />
                      <span>تعادل، سرشانه و اندازه‌های تکمیلی</span>
                      <Plus size={14} />
                    </button>
                    {advanced && (
                      <div className="form-grid advanced-fields">
                        {renderFields(
                          FIELDS.filter((f) => f.group === "balance").map(
                            (f) => f.key,
                          ),
                        )}
                      </div>
                    )}
                    <div className="figure-note">
                      <span className="figure-dot" />
                      <span>
                        تیپ اندازه‌ها: <b>{figure.label}</b>
                      </span>
                      <button onClick={() => showEvidence("front_waist")}>
                        <CircleHelp size={13} />
                      </button>
                    </div>
                    {input.table === "A" && (
                      <p className="measurement-notice">
                        گردن، مچ و بازو در جدول A موجود نیستند؛ مقادیر آغازینِ
                        «فرض» را با اندازه واقعی جایگزین کنید.
                      </p>
                    )}
                  </>
                ) : paramTab === "ease" ? (
                  <>
                    <div className="panel-section-heading">
                      <SlidersHorizontal size={19} />
                      <div>
                        <h2>فرم و آزادی پوشیدن</h2>
                        <p>آزادی بدن، مستقل از جای دوخت</p>
                      </div>
                    </div>
                    <div className="fit-segment ease-fit">
                      {(["slim", "regular", "loose"] as Fit[]).map((f) => (
                        <button
                          key={f}
                          className={input.fit === f ? "active" : ""}
                          onClick={() => updateInput(setFit(input, f))}
                        >
                          {FIT_LABEL[f]}
                        </button>
                      ))}
                    </div>
                    <div className="form-grid">
                      {renderFields(
                        FIELDS.filter((f) => f.group === "ease").map(
                          (f) => f.key,
                        ),
                      )}
                    </div>
                    <div className="computed-note">
                      <h4>اندازه‌های خالص تمام‌شده</h4>
                      <div>
                        <span>دور سینه</span>
                        <b>{fa(draft.targets.chest)} cm</b>
                      </div>
                      <div>
                        <span>دور کمر</span>
                        <b>{fa(draft.targets.waist)} cm</b>
                      </div>
                      <div>
                        <span>دور باسن</span>
                        <b>{fa(draft.targets.hip)} cm</b>
                      </div>
                    </div>
                    <p className="measurement-notice">
                      فرمول Ac/3 − 6 فقط برای تاج تخت جذب مستند است. کسر ارتفاع
                      فرم معمولی و آزاد، فرض قابل ویرایش است.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="panel-section-heading">
                      <Settings2 size={19} />
                      <div>
                        <h2>اجزا و جای دوخت</h2>
                        <p>تنظیم قطعات مستقل پیراهن</p>
                      </div>
                    </div>
                    <label className="toggle-row">
                      <span>
                        <b>جای دوخت مستقل</b>
                        <small>روی خط خالص اثر نمی‌گذارد</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={input.seamOn}
                        onChange={(e) =>
                          updateInput({ ...input, seamOn: e.target.checked })
                        }
                      />
                      <i />
                    </label>
                    <div className="form-grid">
                      {renderFields(
                        FIELDS.filter((f) => f.group === "seam").map(
                          (f) => f.key,
                        ),
                      )}
                    </div>
                    <label className="toggle-row pocket-toggle">
                      <span>
                        <b>جیب سینه</b>
                        <small>روی جلوی چپ پوشنده</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={input.pocketOn}
                        onChange={(e) => {
                          updateInput({ ...input, pocketOn: e.target.checked });
                          if (!e.target.checked && selected === "pocket")
                            setSelected("front_left");
                        }}
                      />
                      <i />
                    </label>
                    <h3 className="details-heading">سجاف، آستین و یقه</h3>
                    <div className="form-grid">
                      {renderFields(
                        FIELDS.filter((f) => f.group === "detail").map(
                          (f) => f.key,
                        ),
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="parameter-footer">
                <button onClick={() => setDialog("guide")}>
                  <Ruler size={15} />
                  راهنمای اندازه‌گیری
                  <ArrowUpRight size={13} />
                </button>
                <button
                  className="icon-button"
                  aria-label="بازنشانی به سایز مرجع"
                  title="بازنشانی به سایز مرجع"
                  onClick={() => {
                    if (
                      window.confirm(
                        "همه اندازه‌ها و تنظیمات به سایز مرجع برگردند؟",
                      )
                    )
                      updateInput(
                        defaultInputs(input.table, input.size, input.fit),
                      );
                  }}
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </aside>
            <PatternCanvas
              draft={draft}
              selected={selected}
              onSelect={setSelected}
              view={view}
              setView={setView}
              stepIds={STEPS[step].pieces}
              hidden={hidden}
              onUndo={undo}
              onRedo={redo}
              canUndo={past.length > 0}
              canRedo={future.length > 0}
              error={result.error}
            />
            <aside className="pieces-panel">
              <div className="pieces-heading">
                <Layers2 size={17} />
                <h2>قطعات الگو</h2>
                <span>{fa(draft.pieces.length)}</span>
              </div>
              <div className="piece-search">
                <Search size={14} />
                <input
                  aria-label="جستجوی قطعات"
                  placeholder="جستجوی قطعه..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="piece-filter">
                <select
                  aria-label="گروه قطعات"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="all">همه قطعات</option>
                  <option value="body">بدنه پیراهن</option>
                  <option value="sleeve">آستین و مچ</option>
                  <option value="collar">یقه</option>
                  <option value="detail">جزئیات</option>
                </select>
                <button
                  className="icon-button"
                  aria-label="نمایش همه قطعات"
                  title="نمایش همه قطعات"
                  onClick={() => {
                    setHidden([]);
                    setView("all");
                  }}
                >
                  <Eye size={14} />
                </button>
              </div>
              <div className="piece-list">
                {filtered.map((p) => (
                  <div
                    key={p.id}
                    className={`piece-row ${selected === p.id ? "selected" : ""} ${hidden.includes(p.id) ? "piece-hidden" : ""}`}
                  >
                    <button
                      className="piece-select"
                      aria-pressed={selected === p.id}
                      onClick={() => {
                        setSelected(p.id);
                        setView("piece");
                        setHidden((h) => h.filter((id) => id !== p.id));
                      }}
                    >
                      <span className="piece-thumbnail">
                        <Thumb piece={p} />
                      </span>
                      <span className="piece-text">
                        <strong>{p.name}</strong>
                        <small>
                          {fa(p.cut)} برش
                          {p.onFold
                            ? " · دولای بسته"
                            : p.mirrored
                              ? " · قرینه"
                              : ""}
                        </small>
                      </span>
                    </button>
                    <button
                      className="piece-eye"
                      aria-label={`${hidden.includes(p.id) ? "نمایش" : "پنهان کردن"} ${p.name}`}
                      title={
                        hidden.includes(p.id)
                          ? "نمایش روی میز"
                          : "پنهان از میز؛ نه از چاپ"
                      }
                      onClick={() =>
                        setHidden((h) =>
                          h.includes(p.id)
                            ? h.filter((id) => id !== p.id)
                            : [...h, p.id],
                        )
                      }
                    >
                      {hidden.includes(p.id) ? (
                        <EyeOff size={13} />
                      ) : (
                        <Eye size={13} />
                      )}
                    </button>
                  </div>
                ))}
                {!filtered.length && (
                  <div className="no-pieces">
                    قطعه‌ای پیدا نشد.
                    <button
                      onClick={() => {
                        setQuery("");
                        setCategory("all");
                      }}
                    >
                      پاک کردن جستجو
                    </button>
                  </div>
                )}
              </div>
              <div className="pieces-footer">
                <span className="piece-status-dot" />
                <span>چاپ، مستقل از نمایش قطعات است.</span>
              </div>
            </aside>
          </div>
          <section className="learning-strip">
            <button
              className="learning-label"
              onClick={() => setDialog("guide")}
            >
              <span className="learning-icon">
                <BookOpen size={20} />
              </span>
              <span>
                <b>قدم‌به‌قدم، تا الگو</b>
                <small>همراه شما در هر مرحله</small>
              </span>
            </button>
            <div className="step-track">
              {STEPS.map((s, i) => (
                <button
                  key={s.id}
                  className={step === i ? "active" : ""}
                  onClick={() => {
                    setStep(i);
                    setDialog("guide");
                  }}
                >
                  <span className="step-number">{fa(i + 1)}</span>
                  <span>{s.title}</span>
                </button>
              ))}
            </div>
            <button
              className="learning-next"
              aria-label="شروع آموزش"
              onClick={() => setDialog("guide")}
            >
              <ArrowLeft size={18} />
            </button>
          </section>
          <footer className="app-status">
            <button
              className={failures.length ? "status-failed" : "status-success"}
              onClick={() => setDialog("audit")}
            >
              {failures.length ? (
                <AlertTriangle size={14} />
              ) : (
                <ShieldCheck size={14} />
              )}
              <span>
                {failures.length
                  ? `${fa(failures.length)} کنترل نیاز به اصلاح`
                  : `ممیزی هندسی: ${fa(rows.filter((r) => r.status === "pass").length)} کنترل موفق`}
              </span>
              <ChevronLeft size={12} />
            </button>
            <button
              className="assumption-status"
              onClick={() => {
                setFieldFocus(null);
                setDialog("sources");
              }}
            >
              <span />
              تن‌خور نیازمند آزمون متقال است
            </button>
            <span className="status-version">
              <HardDrive size={12} />
              محلی و خصوصی<span>نسخه ۱.۰</span>
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          <span>{toast}</span>
          <button onClick={() => setToast("")} aria-label="بستن اعلان">
            <X size={15} />
          </button>
        </div>
      )}
      {dialog && (
        <Modal
          title={titles[dialog][0]}
          subtitle={titles[dialog][1]}
          onClose={close}
          wide={["audit", "sources", "guide", "export"].includes(dialog)}
        >
          {dialog === "export" && (
            <ExportDialog draft={draft} name={active.name} notify={notify} />
          )}
          {dialog === "audit" && (
            <AuditPanel rows={rows} draft={draft} name={active.name} />
          )}
          {dialog === "sources" && (
            <SourcesPanel input={input} focusField={fieldFocus} />
          )}
          {dialog === "guide" && (
            <GuidePanel
              step={step}
              setStep={setStep}
              onShow={() => {
                setView("step");
                setHidden([]);
                close();
              }}
            />
          )}
          {dialog === "projects" && (
            <>
              <div className="project-library-actions">
                <span>
                  {fa(workspace.projects.length)} پروژه روی این دستگاه
                </span>
                <button className="button button-primary" onClick={create}>
                  <Plus size={16} />
                  پروژه تازه
                </button>
              </div>
              <div className="project-library">
                {workspace.projects.map((p) => (
                  <div
                    className={`library-project ${p.id === active.id ? "current" : ""}`}
                    key={p.id}
                  >
                    <button
                      className="library-project-open"
                      onClick={() => changeActive(p.id)}
                    >
                      <span className="library-shirt">
                        <ShirtSketch />
                      </span>
                      <span>
                        <strong>{p.name}</strong>
                        <small>
                          جدول {p.input.table} · سایز {fa(p.input.size)} ·{" "}
                          {FIT_LABEL[p.input.fit]}
                        </small>
                        <small>
                          {new Date(p.updated).toLocaleDateString("fa-IR")}
                        </small>
                      </span>
                      {p.id === active.id && (
                        <span className="current-project">پروژه جاری</span>
                      )}
                    </button>
                    <button
                      className="icon-button delete-project"
                      disabled={workspace.projects.length === 1}
                      title="حذف پروژه"
                      aria-label={`حذف ${p.name}`}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `پروژه «${p.name}» حذف شود؟ این کار قابل بازگشت نیست.`,
                          )
                        )
                          return;
                        setWorkspace((w) => {
                          const projects = w.projects.filter(
                            (item) => item.id !== p.id,
                          );
                          return {
                            ...w,
                            projects,
                            activeId:
                              w.activeId === p.id ? projects[0].id : w.activeId,
                          };
                        });
                        notify("پروژه حذف شد.");
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="library-bottom">
                <button className="button button-outline" onClick={duplicate}>
                  <Copy size={16} />
                  ساخت کپی از پروژه جاری
                </button>
                <button
                  className="text-button"
                  onClick={() => setDialog("backup")}
                >
                  <ArchiveRestore size={16} />
                  پشتیبان و بازیابی
                </button>
              </div>
            </>
          )}
          {dialog === "backup" && (
            <div className="backup-panel">
              {protectStorage && (
                <div className="raw-recovery">
                  <AlertTriangle size={20} />
                  <p>
                    داده قبلی قابل خواندن نبود. پیش از جایگزینی حافظه، نسخه خام
                    آن را نگه دارید.
                  </p>
                  <button
                    className="button button-outline"
                    onClick={() => {
                      try {
                        const raw = getStoredRaw();
                        if (!raw) throw new Error();
                        downloadFile(
                          raw,
                          "olgoo-raw-recovery.txt",
                          "text/plain;charset=utf-8",
                        );
                        notify("داده خام قبلی بدون تغییر دریافت شد.");
                      } catch {
                        notify("خواندن داده خام از حافظه دستگاه ممکن نیست.");
                      }
                    }}
                  >
                    دریافت داده خام قبلی
                    <Download size={15} />
                  </button>
                </div>
              )}
              <div className="backup-illustration">
                <ArchiveRestore size={40} />
              </div>
              <h3>یک نسخه، برای خیال آسوده</h3>
              <p>
                پشتیبان شامل نام پروژه‌ها، همه اندازه‌ها، جدول مرجع و تنظیمات
                برش است. هیچ داده‌ای به سرور ارسال نمی‌شود.
              </p>
              <button
                className="button button-primary"
                onClick={() => {
                  try {
                    downloadFile(
                      backupString(workspace),
                      `olgoo-shirts-${new Date().toISOString().slice(0, 10)}.json`,
                      "application/json",
                    );
                    notify("پشتیبان همه پروژه‌ها دریافت شد.");
                  } catch {
                    notify(
                      "پشتیبان ساخته نشد؛ نام و اندازه‌های نامعتبر پروژه‌ها را اصلاح کنید.",
                    );
                  }
                }}
              >
                <Download size={18} />
                دریافت پشتیبان همه پروژه‌ها
              </button>
              <div className="backup-divider">
                <span>بازیابی یک پشتیبان</span>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={async (e) => {
                  setImportError("");
                  setPendingImport(null);
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (file.size > 5_000_000)
                      throw new Error("حداکثر حجم پشتیبان ۵ مگابایت است.");
                    setPendingImport(
                      validateWorkspace(JSON.parse(await file.text())),
                    );
                  } catch (err) {
                    setImportError(
                      err instanceof Error
                        ? err.message
                        : "فایل پشتیبان معتبر نیست.",
                    );
                  } finally {
                    e.target.value = "";
                  }
                }}
              />
              <button
                className="button button-outline"
                onClick={() => fileInput.current?.click()}
              >
                <Upload size={17} />
                انتخاب فایل JSON
              </button>
              {importError && (
                <div className="inline-error">
                  <AlertTriangle size={16} />
                  {importError}
                </div>
              )}
              {pendingImport && (
                <div className="import-confirm">
                  <CheckCircle2 size={20} />
                  <p>
                    {fa(pendingImport.projects.length)} پروژه معتبر خوانده شد.
                    پروژه‌های فعلی حذف یا بازنویسی نمی‌شوند.
                  </p>
                  <button
                    className="button button-primary"
                    onClick={() => {
                      if (
                        workspace.projects.length +
                          pendingImport.projects.length >
                        100
                      ) {
                        setImportError("مجموع پروژه‌ها بیشتر از حد ۱۰۰ است.");
                        return;
                      }
                      const projects = pendingImport.projects.map((p) => ({
                        ...p,
                        id: newProject().id,
                      }));
                      setWorkspace((w) => ({
                        ...w,
                        projects: [...projects, ...w.projects],
                        activeId: projects[0].id,
                      }));
                      setPendingImport(null);
                      setProtectStorage(false);
                      setPast([]);
                      setFuture([]);
                      close();
                      notify(
                        "پروژه‌های پشتیبان بدون بازنویسی پروژه‌های قبلی افزوده شدند.",
                      );
                    }}
                  >
                    افزودن به پروژه‌های من
                    <ArrowLeft size={16} />
                  </button>
                </div>
              )}
              <small>
                خروجی ساخت برنامه یک HTML مستقل و آفلاین است؛ پشتیبان JSON فقط
                داده‌های شما را نگه می‌دارد.
              </small>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
