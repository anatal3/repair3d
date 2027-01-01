import { useMemo, useState } from "react";
import {
  ArrowDownToLine,
  FileCode2,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Loader2,
  Layers2,
  Check,
} from "lucide-react";
import type { Draft } from "../core/types";
import { auditDraft, canExport } from "../core/audit";
import {
  defaultPrintOptions,
  planTiles,
  type PrintOptions,
} from "../export/tiles";
import { exportPdf } from "../export/pdf";
import { exportSvg } from "../export/svg";
import { downloadFile, filename } from "../export/file";
import { pathD } from "../core/scene";
const fa = (n: number) => n.toLocaleString("fa-IR");
export default function ExportDialog({
  draft,
  name,
  notify,
}: {
  draft: Draft;
  name: string;
  notify: (s: string) => void;
}) {
  const [options, setOptions] = useState<PrintOptions>(() =>
    defaultPrintOptions(draft),
  );
  const [busy, setBusy] = useState<"pdf" | "svg" | null>(null);
  const [error, setError] = useState("");
  const [showPieces, setShowPieces] = useState(false);
  const rows = useMemo(() => auditDraft(draft), [draft]);
  const blocked = !canExport(rows);
  const preview = useMemo(() => {
    try {
      return { plan: planTiles(draft, options), error: "" };
    } catch (e) {
      return { plan: null, error: String(e instanceof Error ? e.message : e) };
    }
  }, [draft, options]);
  const set = (patch: Partial<PrintOptions>) =>
    setOptions((o) => ({ ...o, ...patch }));
  const take = async (format: "pdf" | "svg") => {
    setError("");
    setBusy(format);
    await new Promise((r) => setTimeout(r, 40));
    try {
      if (format === "pdf") {
        const out = exportPdf(draft, name, options);
        downloadFile(
          out.bytes.buffer as ArrayBuffer,
          `${filename(name)}-${options.paper}-1to1.pdf`,
          "application/pdf",
        );
      } else
        downloadFile(
          exportSvg(draft, name, options.ids, options.acknowledged),
          `${filename(name)}-1to1.svg`,
          "image/svg+xml;charset=utf-8",
        );
      notify(
        format === "pdf"
          ? "PDF برداری در اندازه واقعی آماده شد. مربع کالیبراسیون را کنترل کنید."
          : "فایل SVG همراه با قلم و شناسنامه دریافت شد.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const first = draft.pieces.find((p) => options.ids.includes(p.id));
  return (
    <div className="export-layout">
      <div className="export-settings">
        <div className="section-label">
          <Printer size={16} />
          <h3>تنظیمات کاغذ</h3>
          <span>میلی‌متر</span>
        </div>
        <div className="paper-tabs">
          {(["A4", "A3", "custom"] as const).map((p) => (
            <button
              key={p}
              className={options.paper === p ? "selected" : ""}
              onClick={() => set({ paper: p })}
            >
              {p === "custom" ? "دلخواه" : p}
              <small>
                {p === "A4"
                  ? "۲۱۰ × ۲۹۷"
                  : p === "A3"
                    ? "۲۹۷ × ۴۲۰"
                    : "عرض × ارتفاع"}
              </small>
            </button>
          ))}
        </div>
        {options.paper === "custom" && (
          <div className="form-grid print-numbers">
            <label>
              عرض
              <input
                aria-label="عرض کاغذ"
                type="number"
                min="148"
                max="5000"
                value={options.width}
                onChange={(e) => set({ width: Number(e.target.value) })}
              />
            </label>
            <label>
              ارتفاع
              <input
                aria-label="ارتفاع کاغذ"
                type="number"
                min="148"
                max="5000"
                value={options.height}
                onChange={(e) => set({ height: Number(e.target.value) })}
              />
            </label>
          </div>
        )}
        <label className="check-row">
          <input
            type="checkbox"
            checked={options.landscape}
            onChange={(e) => set({ landscape: e.target.checked })}
          />
          <span>چرخش افقی کاغذ</span>
        </label>
        <div className="form-grid print-numbers">
          <label>
            هم‌پوشانی برگ‌ها
            <input
              aria-label="هم‌پوشانی برگ‌ها"
              type="number"
              min="5"
              max="25"
              value={options.overlap}
              onChange={(e) => set({ overlap: Number(e.target.value) })}
            />
          </label>
          <label>
            حاشیه امن
            <input
              aria-label="حاشیه امن"
              type="number"
              min="5"
              max="20"
              value={options.margin}
              onChange={(e) => set({ margin: Number(e.target.value) })}
            />
          </label>
        </div>
        <button
          className="export-piece-toggle"
          onClick={() => setShowPieces(!showPieces)}
        >
          <Layers2 size={16} />
          <span>قطعات خروجی</span>
          <b>
            {fa(options.ids.length)} از {fa(draft.pieces.length)}
          </b>
        </button>
        {showPieces && (
          <div className="print-piece-list">
            <label className="check-row">
              <input
                type="checkbox"
                checked={options.ids.length === draft.pieces.length}
                onChange={(e) =>
                  set({
                    ids: e.target.checked ? draft.pieces.map((p) => p.id) : [],
                  })
                }
              />
              انتخاب همه
            </label>
            {draft.pieces.map((p) => (
              <label key={p.id} className="check-row">
                <input
                  type="checkbox"
                  checked={options.ids.includes(p.id)}
                  onChange={(e) =>
                    set({
                      ids: e.target.checked
                        ? [...options.ids, p.id]
                        : options.ids.filter((id) => id !== p.id),
                    })
                  }
                />
                <span>{p.name}</span>
                <small>{fa(p.cut)} برش</small>
              </label>
            ))}
          </div>
        )}
        <p className="muted-note">
          قطعات پنهانِ میز کار هم به‌صورت پیش‌فرض در چاپ حضور دارند. هیچ برگ خالیِ
          میانی حذف نمی‌شود.
        </p>
        <label className="export-consent">
          <input
            type="checkbox"
            checked={options.acknowledged}
            onChange={(e) => set({ acknowledged: e.target.checked })}
          />
          <span>
            می‌دانم بخش‌هایی از الگو فرض مهندسی‌اند و پیش از برش پارچه اصلی باید
            نمونه متقال دوخته شود.
          </span>
        </label>
        {(error || preview.error || blocked || !options.ids.length) && (
          <div className="inline-error">
            <AlertTriangle size={16} />
            <span>
              {error ||
                preview.error ||
                (blocked
                  ? "ممیزی هندسی خطا دارد؛ ابتدا خطاها را برطرف کنید."
                  : "حداقل یک قطعه انتخاب کنید.")}
            </span>
          </div>
        )}
        <button
          className="button button-primary export-download"
          disabled={
            !options.acknowledged ||
            blocked ||
            !!preview.error ||
            !options.ids.length ||
            !!busy
          }
          onClick={() => take("pdf")}
        >
          {busy === "pdf" ? (
            <Loader2 size={18} className="spin" />
          ) : (
            <ArrowDownToLine size={18} />
          )}
          دریافت PDF با مقیاس ۱:۱
        </button>
        <button
          className="button button-outline export-download"
          disabled={
            !options.acknowledged || blocked || !options.ids.length || !!busy
          }
          onClick={() => take("svg")}
        >
          {busy === "svg" ? (
            <Loader2 size={18} className="spin" />
          ) : (
            <FileCode2 size={18} />
          )}
          دریافت فایل برداری SVG
        </button>
      </div>
      <div className="export-preview">
        <div
          className="preview-paper"
          style={{
            aspectRatio: preview.plan
              ? `${preview.plan.width}/${preview.plan.height}`
              : "210/297",
          }}
        >
          <div className="preview-paper-heading">
            <span>OLGOO</span>
            <small>SHIRT / {draft.input.size}</small>
          </div>
          {first && (
            <svg
              viewBox={`${first.box.x0 - 4} ${first.box.y0 - 5} ${first.box.x1 - first.box.x0 + 8} ${first.box.y1 - first.box.y0 + 10}`}
            >
              <path
                d={pathD(first.net, true)}
                fill="#f3f5ef"
                stroke="#5d7760"
                strokeWidth=".22"
              />
              {first.marks
                .filter((m) => ["guide", "grain"].includes(m.kind))
                .map((m) => (
                  <path
                    key={m.id}
                    d={pathD(m.segs)}
                    stroke="#9fae98"
                    strokeWidth=".12"
                    fill="none"
                    strokeDasharray=".5 .5"
                  />
                ))}
            </svg>
          )}
          <div className="preview-grid" />
          <div className="preview-stamp">
            1:1<small>ACTUAL SIZE</small>
          </div>
        </div>
        <div className="print-total">
          <FileText size={20} />
          <div>
            <strong>{preview.plan ? fa(preview.plan.pages) : "--"} برگ</strong>
            <span>با شناسنامه و برگ کالیبراسیون</span>
          </div>
        </div>
        <div className="print-checks">
          <span>
            <Check size={14} />
            PDF کاملاً برداری
          </span>
          <span>
            <Check size={14} />
            مربع کالیبراسیون ۱۰ × ۱۰
          </span>
          <span>
            <Check size={14} />
            شناسنامه و کد اتصال هر برگ
          </span>
          <span>
            <CheckCircle2 size={14} />
            بدون تغییر مقیاس خودکار
          </span>
        </div>
        <p>پیش‌نمایش، شماتیک است؛ فایل نهایی از هندسه واقعی تولید می‌شود.</p>
      </div>
    </div>
  );
}
