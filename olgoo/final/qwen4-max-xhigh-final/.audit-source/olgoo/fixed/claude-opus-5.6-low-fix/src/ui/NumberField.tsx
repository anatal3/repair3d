import { type KeyboardEvent, useEffect, useId, useState } from "react";
import { faRaw, parseNum } from "../core/format";

interface Props {
  label: string;
  hint?: string;
  value: number | null;
  min: number;
  max: number;
  optional?: boolean;
  disabled?: boolean;
  warn?: string;
  /** عدد معتبر جدید؛ null فقط برای فیلد اختیاری */
  onChange: (v: number | null) => void;
  onValidity?: (ok: boolean) => void;
}

export function NumberField({ label, hint, value, min, max, optional, disabled, warn, onChange, onValidity }: Props) {
  const id = useId();
  const show = (v: number | null) => (v === null ? "" : faRaw(v).replace(/\u200E/g, ""));
  const [raw, setRaw] = useState(show(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // مقدار از بیرون عوض شده (پیش‌تنظیم، بازنشانی): متن را همگام کن، ولی وسط تایپ «۴۱٫» را دست نزن
    if (parseNum(raw) !== value) {
      setRaw(show(value));
      setError(null);
      onValidity?.(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const apply = (text: string) => {
    setRaw(text);
    if (optional && text.trim() === "") {
      setError(null);
      onValidity?.(true);
      onChange(null);
      return;
    }
    const n = parseNum(text);
    const bad = n === null ? "فقط عدد بنویس." : n < min || n > max ? `بین ${show(min)} و ${show(max)} بنویس.` : null;
    setError(bad);
    onValidity?.(!bad);
    if (!bad && n !== null && n !== value) onChange(n);
  };

  const nudge = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const cur = parseNum(raw) ?? value ?? min;
    const next = Math.round((cur + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 0.1 : 0.5)) * 100) / 100;
    apply(show(Math.min(max, Math.max(min, next))));
  };

  return (
    <div className="py-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0 flex-1">
          <span className={`block leading-6 font-medium ${disabled ? "text-muted" : ""}`}>{label}</span>
          {hint && <span className="block text-[13px] leading-5 text-muted">{hint}</span>}
        </label>
        <input
          id={id}
          className="input num w-22 shrink-0 text-center font-semibold placeholder:text-[13px] placeholder:font-normal placeholder:text-muted disabled:border-rule disabled:bg-wash disabled:text-muted"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          dir={raw ? "ltr" : "rtl"}
          placeholder={optional ? "اختیاری" : undefined}
          value={raw}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={error || warn ? `${id}-e` : undefined}
          onChange={(e) => apply(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => !error && setRaw(show(value))}
          onKeyDown={nudge}
        />
      </div>
      {(error || warn) && (
        <p id={`${id}-e`} className={`mt-1 text-[13px] leading-5 ${error ? "text-bad" : "text-warn"}`}>
          {error ? `${error}${value !== null ? ` الگو فعلاً با ${show(value)} کشیده شده است.` : ""}` : warn}
        </p>
      )}
    </div>
  );
}
