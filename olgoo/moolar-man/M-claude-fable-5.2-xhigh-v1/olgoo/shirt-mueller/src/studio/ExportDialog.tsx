import { useMemo, useState } from "react";
import type { AuditRow } from "../core/audit";
import type { Draft } from "../core/draft";
import { fa, faDate } from "../core/format";
import type { Layer, Scene } from "../core/scene";
import { fileName, saveFile } from "../export/file";
import { CUSTOM_LIMIT, type Paper, makePdf, pageCount, planTiles, validSize } from "../export/pdf";
import { sceneToSvg } from "../export/svg";
import { Dialog } from "../ui/Dialog";
import { NumberField } from "../ui/NumberField";

interface Props {
  draft: Draft;
  scene: Scene;
  audit: AuditRow[];
  layers: Set<Layer>;
  title: string;
  client: string;
  onClose: () => void;
}

export function ExportDialog({ draft, scene, audit, layers, title, client, onClose }: Props) {
  const [kind, setKind] = useState<"A4" | "A3" | "custom">("A4");
  const [cw, setCw] = useState(914);
  const [ch, setCh] = useState(1200);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(scene.sheets.filter((s) => s.cut).map((s) => s.id)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // محافظ خروجی: با هر خطای هندسی، خروجی بسته می‌ماند (بدون راه دور زدن)
  const bad = audit.filter((r) => r.level === "bad");
  const warns = audit.filter((r) => r.level === "warn");
  const sheets = scene.sheets.filter((s) => picked.has(s.id)).map((s) => s.id);
  const customOk = validSize(cw, ch);
  const paper: Paper | null = kind === "custom" ? (customOk ? { w: cw, h: ch } : null) : kind;
  const pages = useMemo(() => (paper && sheets.length ? pageCount(planTiles(scene, sheets, layers, paper), paper) : 0), [scene, sheets.join(","), layers, kind, cw, ch, customOk]); // eslint-disable-line react-hooks/exhaustive-deps
  const blocked = bad.length > 0 || sheets.length === 0;

  const pdf = async () => {
    if (!paper) return;
    setBusy(true);
    setErr("");
    try {
      const bytes = await makePdf({ draft, scene, audit, title, client, date: faDate(Date.now()), paper, sheets, layers });
      saveFile(bytes as BlobPart, fileName(title, "pdf"), "application/pdf");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ساخت PDF انجام نشد.");
    }
    setBusy(false);
  };
  const svg = () => saveFile(sceneToSvg(scene, { layers, sheets, title }), fileName(title, "svg"), "image/svg+xml");

  return (
    <Dialog title="خروجی الگو" onClose={onClose} wide>
      {bad.length > 0 && (
        <div className="mb-4 rounded-md border border-bad bg-bad-bg p-3 text-[14px] leading-6">
          <b className="text-bad">محافظ خروجی: {fa(bad.length, 0)} کنترل هندسی خطا دارد. تا برطرف نشود خروجی بسته است.</b>
          <ul className="mt-1 list-disc ps-5">{bad.map((r) => <li key={r.id}>{r.label}: {r.value} (هدف {r.target})</li>)}</ul>
        </div>
      )}
      {bad.length === 0 && warns.length > 0 && (
        <p className="mb-4 rounded-md bg-warn-bg p-3 text-[14px] leading-6 text-warn">کنترل نهایی {fa(warns.length, 0)} هشدار دارد: {warns.map((r) => r.label).join("، ")}. پیش از چاپ زبانهٔ «کنترل» را ببین.</p>
      )}
      <h3 className="mb-1 font-bold">برگه‌ها</h3>
      <div className="grid grid-cols-2 gap-x-3">
        {scene.sheets.map((s) => (
          <label key={s.id} className="flex min-h-10 cursor-pointer items-center gap-2">
            <input
              type="checkbox" className="check" checked={picked.has(s.id)}
              onChange={(e) => {
                const n = new Set(picked);
                if (e.target.checked) n.add(s.id);
                else n.delete(s.id);
                setPicked(n);
              }}
            />
            <span>{s.name}{!s.cut && <span className="text-[13px] text-muted"> (آموزشی)</span>}</span>
          </label>
        ))}
      </div>
      <h3 className="mt-4 mb-1 font-bold">کاغذ PDF</h3>
      <div role="group" aria-label="اندازهٔ کاغذ" className="flex overflow-hidden rounded-md border border-field">
        {(["A4", "A3", "custom"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className="min-h-11 flex-1 font-medium text-ink-2 hover:bg-wash aria-pressed:bg-ink aria-pressed:text-white">
            {k === "custom" ? "دلخواه" : k}
          </button>
        ))}
      </div>
      {kind === "custom" && (
        <div className="mt-1">
          <NumberField label="عرض کاغذ (میلی‌متر)" hint="" min={CUSTOM_LIMIT.short} max={CUSTOM_LIMIT.max} value={cw} onChange={(v) => v !== null && setCw(v)} />
          <NumberField label="ارتفاع کاغذ (میلی‌متر)" hint="" min={CUSTOM_LIMIT.short} max={CUSTOM_LIMIT.max} value={ch} onChange={(v) => v !== null && setCh(v)} />
          {!customOk && <p className="text-[13px] text-bad">کاغذ باید دست‌کم به اندازهٔ A5 (۱۴۸ × ۲۱۰) و حداکثر {fa(CUSTOM_LIMIT.max, 0)} میلی‌متر باشد.</p>}
        </div>
      )}
      <p className="mt-3 text-[14px] leading-6 text-ink-2">
        {pages > 0 ? <>PDF کاشی‌شدهٔ ۱:۱ در <b className="num">{fa(pages, 0)}</b> برگ: ۴ برگ راهنما (خلاصه و مربع کالیبراسیون ۱۰۰ میلی‌متری، نقشهٔ چیدن، کنترل نهایی، فهرست برش) و بقیه کاشی الگو با ۱۵ میلی‌متر هم‌پوشانی و شناسنامهٔ هر برگ. برگ خالی چاپ نمی‌شود.</> : "برگه‌ای انتخاب نشده یا اندازهٔ کاغذ نامعتبر است."}
      </p>
      <p className="text-[13px] leading-6 text-muted">در پنجرهٔ چاپ «اندازهٔ واقعی / ۱۰۰٪» را انتخاب کن. لایه‌های روشنِ صفحه در خروجی می‌آیند{draft.S.seam.on ? "؛ جای دوخت روشن است." : "؛ این خروجی جای دوخت ندارد."}</p>
      {err && <p className="mt-2 text-bad">{err}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={busy || blocked || !paper} onClick={pdf}>{busy ? "در حال ساخت…" : "دریافت PDF"}</button>
        <button type="button" className="btn btn-line" disabled={blocked} onClick={svg}>دریافت SVG</button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>بستن</button>
      </div>
      <p className="mt-4 rounded-md bg-warn-bg p-3 text-[14px] leading-6 text-warn">پیش از برش پارچهٔ اصلی، نمونهٔ متقال بدوز و پروو کن.</p>
    </Dialog>
  );
}
