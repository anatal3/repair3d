import { useEffect, useState } from "react";
import type { Field, Evidence } from "../core/fields";
import { ORIGIN_LABEL } from "../core/fields";
const normalize = (s: string) =>
  s
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/[٫,،]/g, ".");
export default function NumberField({
  field,
  value,
  evidence,
  onChange,
  onEvidence,
}: {
  field: Field;
  value: number;
  evidence: Evidence;
  onChange: (v: number) => void;
  onEvidence: () => void;
}) {
  const [raw, setRaw] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused)
      setRaw(Number.isFinite(value) ? String(Number(value.toFixed(3))) : "");
  }, [value, focused]);
  const invalid =
    !Number.isFinite(value) || value < field.min || value > field.max;
  return (
    <div className={`number-field ${invalid ? "invalid" : ""}`}>
      <div className="field-heading">
        <label htmlFor={`field-${field.key}`} title={field.label}>
          {field.label}
        </label>
        <button
          onClick={onEvidence}
          className={`origin ${evidence.kind}`}
          title={evidence.note}
          aria-label={`منشأ ${field.label}: ${ORIGIN_LABEL[evidence.kind]}`}
        >
          {ORIGIN_LABEL[evidence.kind]}
        </button>
      </div>
      <div className="number-input-wrap">
        <span>{field.symbol}</span>
        <input
          id={`field-${field.key}`}
          aria-invalid={invalid}
          inputMode="decimal"
          dir="ltr"
          value={raw}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onChange={(e) => {
            const str = normalize(e.target.value);
            if (!/^-?\d*\.?\d*$/.test(str)) return;
            setRaw(str);
            onChange(str === "" || str === "-" ? NaN : Number(str));
          }}
        />
        <small>
          {field.key.endsWith("_angle")
            ? "درجه"
            : field.symbol.startsWith("r") ||
                ["armhole_shape", "neck_shape"].includes(field.key)
              ? "نسبت"
              : "cm"}
        </small>
      </div>
      {invalid && (
        <small className="field-error">
          بازه {field.min} تا {field.max}
        </small>
      )}
    </div>
  );
}
