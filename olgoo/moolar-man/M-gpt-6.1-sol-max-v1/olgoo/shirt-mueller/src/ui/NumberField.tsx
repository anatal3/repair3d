import { useEffect, useId, useState } from "react";
import { type Field, type Provenance, EVIDENCE_LABEL, fa } from "../core/fields";
export function SourceBadge({ source }: { source: Provenance }) {
  return <span className={`source-badge source-${source.kind}`} title={`${EVIDENCE_LABEL[source.kind]}: ${source.reason}${source.url ? `\n${source.url}` : ""}`}>{EVIDENCE_LABEL[source.kind]}</span>;
}
const normalize = (s: string) => s.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[٫،]/g, ".").replace(/٬/g, "");
export default function NumberField({ field, value, source, onChange, detailed = false }: { field: Field; value: number; source: Provenance; onChange: (value: number) => void; detailed?: boolean }) {
  const id = useId(), [focused, setFocused] = useState(false), [text, setText] = useState(fa(value, 3)), [error, setError] = useState(false);
  useEffect(() => { if (!focused) setText(fa(value, 3)); }, [value, focused]);
  const commit = (raw: string) => {
    setText(raw); const clean = normalize(raw), n = Number(clean);
    const valid = clean.trim() !== "" && Number.isFinite(n) && n >= field.min && n <= field.max && (field.step !== 1 || Number.isInteger(n));
    setError(!valid); if (valid && n !== value) onChange(n);
  };
  return <div className={`number-field ${detailed ? "detailed-number" : ""} ${error ? "field-error" : ""}`}>
    <label htmlFor={id}><span>{field.label}</span><SourceBadge source={source}/></label>
    <div className="number-input-wrap"><input id={id} aria-label={field.label} aria-invalid={error} aria-describedby={detailed ? `${id}-hint` : undefined} inputMode="decimal" type="text" autoComplete="off" dir="ltr" value={focused ? text : fa(value, 3)} onFocus={() => { setFocused(true); }} onChange={e => commit(e.target.value)} onBlur={() => { setFocused(false); setError(false); setText(fa(value, 3)); }} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const next = Math.min(field.max, Math.max(field.min, value + (e.key === "ArrowUp" ? 1 : -1) * (field.step ?? 0.5))); onChange(Number(next.toFixed(5))); setText(String(Number(next.toFixed(5)))); } }}/><span className="input-unit">{field.unit === "نسبت" ? "نسبت" : field.unit === "عدد" ? "عدد" : "cm"}</span></div>
    {error && <span className="field-error-text">بازهٔ {fa(field.min)} تا {fa(field.max)}؛ این تغییر ذخیره نشده است.</span>}
    {detailed && <div id={`${id}-hint`} className="field-description">{source.reason}{source.url && <a href={source.url} target="_blank" rel="noreferrer">مشاهدهٔ منبع ↗</a>}</div>}
  </div>;
}
