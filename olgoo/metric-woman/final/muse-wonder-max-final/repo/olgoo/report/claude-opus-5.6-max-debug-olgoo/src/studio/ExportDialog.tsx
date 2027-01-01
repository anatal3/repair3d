import { useMemo, useState } from "react";
import type { AuditRow } from "../core/audit";
import type { Draft } from "../core/draft";
import { fa, faDate, parseNum } from "../core/format";
import { type Layer, type Piece, type Scene, PIECE_FA } from "../core/scene";
import { fileName, saveFile } from "../export/file";
import { type Paper, type SheetSize, SUMMARY_PAGES, makePdf, pageCount, planTiles, resolvePaper, sheetError, summaryCounts } from "../export/pdf";
import { type TextMode, sceneToSvg } from "../export/svg";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";

const PIECES: Piece[] = ["back", "front", "sleeve"];
const radio = "flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-field px-3 py-1.5 text-center font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

export function ExportDialog({ draft, scene, audit, layers, title, client, onClose }: {
  draft: Draft; scene: Scene; audit: AuditRow[]; layers: Set<Layer>; title: string; client: string; onClose: () => void;
}) {
  const [paper, setPaper] = useState<Paper>("A4");
  const [cw, setCw] = useState("250");
  const [ch, setCh] = useState("350");
  const [pieces, setPieces] = useState<Piece[]>(PIECES);
  const [plain, setPlain] = useState(false);
  const [text, setText] = useState<TextMode>("outline");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const used = useMemo(() => {
    if (!plain) return layers;
    const s = new Set<Layer>(["outline", "darts", "grain", "waist"]);
    if (layers.has("seam")) s.add("seam");
    return s;
  }, [plain, layers]);
  const sheet: SheetSize = { w: parseNum(cw) ?? NaN, h: parseNum(ch) ?? NaN };
  const sizeErr = paper === "custom" ? sheetError(sheet.w, sheet.h) : null;
  const resolved = useMemo(() => {
    try {
      return resolvePaper(paper, sheet);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper, cw, ch]);
  const plans = useMemo(
    () => (resolved ? planTiles(scene, pieces, used, paper, sheet, summaryCounts(draft, audit, resolved[0])) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, pieces, used, paper, cw, ch, draft, audit],
  );
  const pages = pageCount(plans);
  const summary = plans[0]?.summary ?? SUMMARY_PAGES;
  const blockers = audit.filter((r) => r.level === "bad");
  const warns = audit.filter((r) => r.level === "warn");

  const pdf = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (!resolved) throw new Error("ابعاد برگه معتبر نیست.");
      const bytes = await makePdf({ draft, scene, audit, title, client, date: faDate(Date.now()), paper, sheet, pieces, layers: used });
      saveFile(bytes as BlobPart, fileName(title, "pdf"), "application/pdf");
    } catch (e) {
      console.warn(e);
      setErr("فایل ساخته نشد. قطعه‌های کمتری انتخاب کن و دوباره امتحان کن.");
    }
    setBusy(false);
  };
  const svg = () => saveFile(sceneToSvg(scene, { layers: used, pieces, text, title }), fileName(title, "svg"), "image/svg+xml");

  return (
    <Dialog title="خروجی" onClose={onClose} wide>
      {(blockers.length > 0 || warns.length > 0) && (
        <p className={`mb-5 rounded-md px-4 py-3 ${blockers.length ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn"}`}>
          {blockers.length ? `این الگو خطا دارد و نباید بریده شود: ${blockers.map((r) => r.label).join("، ")}.` : `کنترل نهایی ${fa(warns.length, 0)} هشدار دارد: ${warns.map((r) => r.label).join("، ")}.`}
        </p>
      )}
      <fieldset>
        <legend className="mb-1.5 font-medium">قطعه‌ها</legend>
        <div className="grid grid-cols-3 gap-2">
          {PIECES.map((p) => (
            <label key={p} className={radio}>
              <input type="checkbox" className="sr-only" checked={pieces.includes(p)} onChange={(e) => setPieces(PIECES.filter((q) => (q === p ? e.target.checked : pieces.includes(q))))} />
              {PIECE_FA[p]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5">
        <input type="checkbox" className="check" checked={plain} onChange={(e) => setPlain(e.target.checked)} />
        فقط خط‌های لازم برای برش، بدون فرمول و خط راهنما
      </label>

      <div className="mt-5 grid gap-5 border-t border-rule pt-5 sm:grid-cols-2">
        <section>
          <h3 className="text-lg font-bold">PDF یک‌به‌یک</h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {([["A4", "A4"], ["A3", "A3"], ["custom", "سفارشی"]] as [Paper, string][]).map(([v, t]) => (
              <label key={v} className={radio}><input type="radio" name="paper" className="sr-only" checked={paper === v} onChange={() => setPaper(v)} />{t}</label>
            ))}
          </div>
          {paper === "custom" && (
            <div className="mt-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[14px] font-medium">عرض (میلی‌متر)</span>
                  <input className="input num text-center font-semibold" type="text" inputMode="decimal" autoComplete="off" dir="ltr" value={cw} aria-invalid={!!sizeErr} onChange={(e) => setCw(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[14px] font-medium">ارتفاع (میلی‌متر)</span>
                  <input className="input num text-center font-semibold" type="text" inputMode="decimal" autoComplete="off" dir="ltr" value={ch} aria-invalid={!!sizeErr} onChange={(e) => setCh(e.target.value)} />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[["A5", 148, 210], ["A2", 420, 594], ["Letter", 216, 279], ["Legal", 216, 356], ["رول ۶۰۰", 600, 900]].map(([t, w, h]) => (
                  <button key={t as string} type="button" className="rounded-md border border-field px-2.5 py-1 text-[13px] font-semibold hover:border-ink" onClick={() => { setCw(String(w)); setCh(String(h)); }}>
                    {t as string} <span className="num font-normal text-muted">{fa(w as number, 0)}×{fa(h as number, 0)}</span>
                  </button>
                ))}
              </div>
              {sizeErr && <p role="alert" className="mt-2 text-[14px] text-bad">{sizeErr}</p>}
              {!sizeErr && resolved && <p className="num mt-2 text-[14px] text-ink-2">برگ {fa(resolved[0], 0)}×{fa(resolved[1], 0)} میلی‌متر؛ همهٔ برگ‌های الگو دقیقاً همین اندازه‌اند.</p>}
            </div>
          )}
          {pieces.length > 0 && (
            <div className="mt-4">
              <div className="flex items-end gap-4" dir="rtl">
                {plans.map((p) => (
                  <div key={p.piece} className="text-center">
                    <div className="grid gap-px border border-ink-2 bg-field" dir="ltr" style={{ gridTemplateColumns: `repeat(${p.cols}, ${Math.max(8, Math.min(26, 96 / p.cols))}px)` }}>
                      {p.tiles.map((t) => (
                        <span key={`${t.row}-${t.col}`} className={`num flex items-center justify-center text-[11px] leading-none ${t.page ? "bg-paper" : "bg-table"}`} style={{ height: Math.max(8, Math.min(26, 96 / p.rows)) }}>{t.page ? fa(t.page, 0) : ""}</span>
                      ))}
                    </div>
                    <span className="mt-1 block text-[13px] text-muted">{PIECE_FA[p.piece]}</span>
                  </div>
                ))}
              </div>
              <p className="num mt-2 text-ink-2">{fa(pages, 0)} برگ: {fa(summary, 0)} برگ خلاصه و {fa(pages - summary, 0)} برگ الگو</p>
            </div>
          )}
          <button type="button" className="btn btn-main mt-4 w-full" disabled={busy || !pieces.length || !!sizeErr} onClick={pdf}>
            <Icon name="download" />{busy ? "در حال ساختن…" : "گرفتن PDF"}
          </button>
          {err && <p role="alert" className="mt-2 text-bad">{err}</p>}
          <p className="mt-2 text-[13px] leading-6 text-muted">موقع چاپ مقیاس را ۱۰۰٪ بگذار و اول مربع ۱۰×۱۰ برگ یک را اندازه بگیر.</p>
        </section>
        <section className="border-t border-rule pt-5 sm:border-0 sm:pt-0">
          <h3 className="text-lg font-bold">SVG لایه‌بندی‌شده</h3>
          <fieldset className="mt-3">
            <legend className="sr-only">نوع متن</legend>
            <div className="grid grid-cols-3 gap-2">
              {([["outline", "منحنی"], ["live", "زنده"], ["none", "بی‌متن"]] as [TextMode, string][]).map(([v, t]) => (
                <label key={v} className={radio}><input type="radio" name="text" className="sr-only" checked={text === v} onChange={() => setText(v)} />{t}</label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-[14px] leading-6 text-ink-2">
            {text === "outline" ? "متن فارسی به مسیر تبدیل می‌شود و در ایلاستریتور و کورل به هم نمی‌ریزد." : text === "live" ? "متن قابل ویرایش می‌ماند. در ایلاستریتور موتور Middle Eastern را روشن کن." : "فقط خط‌ها؛ مناسب برش لیزری."}
          </p>
          <button type="button" className="btn btn-line mt-4 w-full" disabled={!pieces.length} onClick={svg}><Icon name="download" />گرفتن SVG</button>
          <p className="mt-2 text-[13px] leading-6 text-muted">واحد فایل میلی‌متر است. اگر برنامه پرسید، ۹۶ DPI را انتخاب کن.</p>
        </section>
      </div>
    </Dialog>
  );
}
