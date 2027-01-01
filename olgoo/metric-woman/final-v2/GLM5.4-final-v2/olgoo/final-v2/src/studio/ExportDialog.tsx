import { useMemo, useState } from "react";
import type { AuditRow } from "../core/audit";
import type { Draft } from "../core/draft";
import { exportGate, type BodyCheck } from "../core/gate";
import { fa, faDate, faRaw, parseNum } from "../core/format";
import { type Layer, type Piece, type Scene, PIECE_FA } from "../core/scene";
import { fileName, saveFile } from "../export/file";
import { CUSTOM_LIMIT, type Paper, makePdf, pageCount, planTiles, summaryPages, validSize } from "../export/pdf";
import { type TextMode, sceneToSvg } from "../export/svg";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";

const PIECES: Piece[] = ["back", "front", "sleeve"];
const radio = "flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-field px-3 py-1.5 text-center font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink";

export function ExportDialog({ draft, scene, audit, body, layers, title, client, onClose }: {
  draft: Draft; scene: Scene; audit: AuditRow[]; body: BodyCheck[]; layers: Set<Layer>; title: string; client: string; onClose: () => void;
}) {
  const [kind, setKind] = useState<"A4" | "A3" | "custom">("A4");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  // null یعنی اندازهٔ دلخواه هنوز کامل یا معتبر نیست؛ در این حالت PDF ساخته نمی‌شود
  const paper = useMemo<Paper | null>(() => {
    if (kind !== "custom") return kind;
    const w = parseNum(width);
    const h = parseNum(height);
    return w !== null && h !== null && validSize(w, h) ? { w, h } : null;
  }, [kind, width, height]);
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
  // نقشهٔ کاشی‌ها فقط وقتی حس می‌شود که هر قطعه چیزی برای چاپ داشته باشد؛ وگرنه کادر بی‌نهایت می‌شود
  const plans = useMemo(() => {
    if (!paper || pieces.some((p) => !scene.items.some((it) => it.piece === p && used.has(it.layer)))) return [];
    try {
      return planTiles(scene, pieces, used, paper);
    } catch {
      return [];
    }
  }, [scene, pieces, used, paper]);
  const summary = paper ? summaryPages(paper) : 0;
  const pages = paper && plans.length ? pageCount(plans, paper) : 0;
  const checks = body ?? [];
  // ردیف قرمزِ کنترل نهایی یا انتخابی که فایل سالم نمی‌دهد، هر دو خروجی را قفل می‌کند
  const gate = useMemo(() => exportGate({ audit, body: checks, pieces, layers: used, scene }), [audit, checks, pieces, used, scene]);

  const pdf = async () => {
    if (!paper || gate.blocked) return;
    setBusy(true);
    setErr(null);
    try {
      const bytes = await makePdf({ draft, scene, audit, title, client, date: faDate(Date.now()), paper, pieces, layers: used });
      saveFile(bytes as BlobPart, fileName(title, "pdf"), "application/pdf");
    } catch (e) {
      console.warn(e);
      setErr(e instanceof RangeError ? e.message : "فایل ساخته نشد. قطعه‌های کمتری انتخاب کن و دوباره امتحان کن.");
    }
    setBusy(false);
  };
  const svg = () => {
    if (gate.blocked) return;
    saveFile(sceneToSvg(scene, { layers: used, pieces, text, title }), fileName(title, "svg"), "image/svg+xml");
  };
  const locked = gate.blocked || !pieces.length;

  return (
    <Dialog title="خروجی" onClose={onClose} wide>
      {gate.bad.length > 0 && (
        <div role="alert" className="mb-5 rounded-md bg-bad-bg px-4 py-3 text-bad">
          <p className="font-semibold">این الگو خطا دارد و نباید بریده شود: {gate.bad.map((r) => r.label).join("، ")}.</p>
          <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[14px] leading-6">
            {gate.bad.map((r) => r.note && <li key={r.id}>{r.note}</li>)}
          </ul>
          <p className="mt-2 text-[14px] leading-6">تا این خطاها برطرف نشوند، PDF و SVG گرفته نمی‌شوند.</p>
        </div>
      )}
      {gate.problems.length > 0 && (
        <p role="alert" className="mb-5 rounded-md bg-warn-bg px-4 py-3 text-warn">
          {gate.problems.join(" ")} تا این مشکل برطرف نشود، PDF و SVG گرفته نمی‌شوند.
        </p>
      )}
      {gate.bad.length === 0 && gate.problems.length === 0 && gate.warn.length > 0 && (
        <p className="mb-5 rounded-md bg-warn-bg px-4 py-3 text-warn">کنترل نهایی {fa(gate.warn.length, 0)} هشدار دارد: {gate.warn.map((r) => r.label).join("، ")}.</p>
      )}
      {checks.length > 0 && (
        <div className="mb-5 rounded-md border border-rule px-4 py-3">
          <p className="font-semibold text-ink">هشدار اندازه‌ها ({fa(checks.length, 0)} مورد)</p>
          <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[14px] leading-6 text-ink-2">
            {checks.map((w) => <li key={w.msg}>{w.msg} اندازه را دوباره بگیر.</li>)}
          </ul>
        </div>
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
            {(["A4", "A3", "custom"] as const).map((p) => (
              <label key={p} className={radio}><input type="radio" name="paper" className="sr-only" checked={kind === p} onChange={() => setKind(p)} />{p === "custom" ? "دلخواه" : p}</label>
            ))}
          </div>
          {kind === "custom" && (
            <div className="mt-3">
              <div className="grid grid-cols-2 gap-2">
                {([[["عرض (میلی‌متر)"], width, setWidth], [["ارتفاع (میلی‌متر)"], height, setHeight]] as const).map(([label, value, set]) => (
                  <label key={label[0]} className="block text-[13px] font-medium">
                    {label}
                    <input type="text" inputMode="decimal" autoComplete="off" dir="ltr" className="input num mt-1 text-center font-semibold" value={value} aria-invalid={value !== "" && parseNum(value) === null} onChange={(e) => set(e.target.value)} />
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-line mt-2 w-full" onClick={() => { setWidth(height); setHeight(width); }}>جابه‌جایی عرض و ارتفاع</button>
              {typeof paper === "object" && paper ? (
                <p className="num mt-2 text-[13px] leading-6 text-ink-2">
                  هر برگ PDF دقیقاً {faRaw(paper.w)} عرض × {faRaw(paper.h)} ارتفاع میلی‌متر است. در تنظیمات چاپگر هم کاغذ سفارشی با همین اندازه تعریف کن.
                </p>
              ) : (
                <p role="status" className={`mt-2 text-[13px] leading-6 ${width && height ? "text-bad" : "text-muted"}`}>
                  ضلع کوتاه دست‌کم {fa(CUSTOM_LIMIT.short, 0)}، ضلع بلند دست‌کم {fa(CUSTOM_LIMIT.long, 0)} و حداکثر {fa(CUSTOM_LIMIT.max, 0)} میلی‌متر.
                </p>
              )}
            </div>
          )}
          {paper && plans.length > 0 && (
            <div className="mt-4">
              <div className="flex items-end gap-4" dir="rtl">
                {plans.map((p) => (
                  <div key={p.piece} className="text-center">
                    <div className="grid gap-px border border-ink-2 bg-field" dir="ltr" style={{ gridTemplateColumns: `repeat(${p.cols}, ${p.pw > p.ph ? 26 : 19}px)` }}>
                      {p.tiles.map((t) => (
                        <span key={`${t.row}-${t.col}`} className={`num flex items-center justify-center text-[11px] leading-none ${t.page ? "bg-paper" : "bg-table"}`} style={{ height: p.pw > p.ph ? 19 : 26 }}>{t.page ? fa(t.page, 0) : ""}</span>
                      ))}
                    </div>
                    <span className="mt-1 block text-[13px] text-muted">{PIECE_FA[p.piece]}</span>
                  </div>
                ))}
              </div>
              <p className="num mt-2 text-ink-2">{fa(pages, 0)} برگ: {fa(summary, 0)} برگ خلاصه و {fa(pages - summary, 0)} برگ الگو</p>
            </div>
          )}
          <button type="button" className="btn btn-main mt-4 w-full" disabled={busy || locked || !paper} onClick={pdf}>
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
          <button type="button" className="btn btn-line mt-4 w-full" disabled={locked} onClick={svg}><Icon name="download" />گرفتن SVG</button>
          <p className="mt-2 text-[13px] leading-6 text-muted">واحد فایل میلی‌متر است. اگر برنامه پرسید، ۹۶ DPI را انتخاب کن.</p>
        </section>
      </div>
    </Dialog>
  );
}
