import { useMemo, useState } from "react";
import { type AuditRow, checkBody } from "../core/audit";
import { type Draft, PIECE_DEFS } from "../core/draft";
import { fa, faDate, faRaw, parseNum } from "../core/format";
import { exportGates } from "../core/gate";
import { type Layer, PIECE_FA, type Piece, type Scene } from "../core/scene";
import { fileName, saveFile } from "../export/file";
import { CUSTOM_LIMIT, type Paper, makePdf, pageCount, planTiles, summaryPages, validSize } from "../export/pdf";
import { type TextMode, sceneToSvg } from "../export/svg";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";

const radio = "flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-field px-2.5 py-1 text-center text-[13px] font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white";

export function ExportDialog({ draft, scene, audit, body, layers, title, client, onClose }: {
  draft: Draft;
  scene: Scene;
  audit: AuditRow[];
  body?: { key: string; msg: string }[];
  layers: Set<Layer>;
  title: string;
  client: string;
  onClose: () => void;
}) {
  const availablePieces = useMemo(
    () => PIECE_DEFS.filter((def) => def.enabled(draft)).map((def) => def.id),
    [draft],
  );
  const [kind, setKind] = useState<"A4" | "A3" | "custom">("A4");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const paper = useMemo<Paper | null>(() => {
    if (kind !== "custom") return kind;
    const w = parseNum(width);
    const h = parseNum(height);
    return w !== null && h !== null && validSize(w, h) ? { w, h } : null;
  }, [kind, width, height]);

  const [pieces, setPieces] = useState<Piece[]>(availablePieces);
  const [plain, setPlain] = useState(false);
  const [text, setText] = useState<TextMode>("outline");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const selectedPieces = useMemo(
    () => availablePieces.filter((p) => pieces.includes(p)),
    [availablePieces, pieces],
  );

  const used = useMemo(() => {
    if (!plain) return layers;
    const s = new Set<Layer>(["outline", "darts", "grain", "buttons"]);
    if (layers.has("seam")) s.add("seam");
    return s;
  }, [plain, layers]);

  const plans = useMemo(
    () => (paper ? planTiles(scene, selectedPieces, used, paper) : []),
    [scene, selectedPieces, used, paper],
  );
  const summary = paper ? summaryPages(paper) : 0;
  const pages = paper ? pageCount(plans, paper) : 0;

  const bodyWarns = useMemo(() => body ?? checkBody(draft), [body, draft]);
  const gate = useMemo(() => exportGates(audit, bodyWarns), [audit, bodyWarns]);
  const blockers = audit.filter((r) => r.level === "bad");

  const hasPrintablePdf = plans.some((p) => p.tiles.some((t) => t.page > 0));
  const hasPrintableSvg = useMemo(
    () => scene.items.some((it) => used.has(it.layer) && selectedPieces.includes(it.piece) && (it.t !== "text" || text !== "none")),
    [scene, used, selectedPieces, text],
  );

  const pdf = async () => {
    if (!paper || gate.blocked || !hasPrintablePdf) return;
    setBusy(true);
    setErr(null);
    try {
      const bytes = await makePdf({
        draft,
        scene,
        audit,
        title,
        client,
        date: faDate(Date.now()),
        paper,
        pieces: selectedPieces,
        layers: used,
      });
      saveFile(bytes as BlobPart, fileName(title, "pdf"), "application/pdf");
    } catch (e) {
      console.warn(e);
      setErr("فایل ساخته نشد. قطعه‌های کمتری انتخاب کن و دوباره امتحان کن.");
    }
    setBusy(false);
  };

  const svg = () => {
    if (gate.blocked || !hasPrintableSvg) return;
    saveFile(
      sceneToSvg(scene, { layers: used, pieces: selectedPieces, text, title, audit }),
      fileName(title, "svg"),
      "image/svg+xml",
    );
  };

  return (
    <Dialog title="خروجی یک‌به‌یک (PDF و SVG)" onClose={onClose} wide>
      {gate.blocked && (
        <div role="alert" className="mb-4 rounded-md bg-bad-bg px-4 py-3 text-bad">
          <p className="font-semibold">
            این الگو خطا دارد و خروجی PDF و SVG بسته است: {gate.blockers.join("، ")}.
          </p>
          {blockers.some((r) => r.note) && (
            <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[14px]">
              {blockers.filter((r) => r.note).map((r) => <li key={r.id}>{r.note}</li>)}
            </ul>
          )}
        </div>
      )}
      {gate.warns.length > 0 && (
        <p className="mb-4 rounded-md bg-warn-bg px-4 py-3 text-warn">
          کنترل نهایی {fa(gate.warns.length, 0)} هشدار دارد: {gate.warns.join("، ")}.
        </p>
      )}
      {bodyWarns.length > 0 && (
        <div className="mb-4 rounded-md bg-warn-bg px-4 py-3 text-warn">
          <p className="font-semibold">هشدارهای اندازه‌گیری:</p>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-[14px]">
            {bodyWarns.map((w, idx) => <li key={`${w.key}-${idx}`}>{w.msg}</li>)}
          </ul>
        </div>
      )}

      <fieldset>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="font-medium">قطعه‌ها ({fa(selectedPieces.length, 0)} از {fa(availablePieces.length, 0)})</legend>
          <div className="flex gap-1.5 text-xs">
            <button type="button" className="rounded border border-field px-2 py-1 hover:border-ink" onClick={() => setPieces(availablePieces)}>همه</button>
            <button
              type="button"
              className="rounded border border-field px-2 py-1 hover:border-ink"
              onClick={() => setPieces(PIECE_DEFS.filter((d) => d.enabled(draft) && d.group === "تنه و آستین").map((d) => d.id))}
            >
              تنه و آستین
            </button>
            <button
              type="button"
              className="rounded border border-field px-2 py-1 hover:border-ink"
              onClick={() => setPieces(PIECE_DEFS.filter((d) => d.enabled(draft) && d.group === "یقه، مچ و سجاف").map((d) => d.id))}
            >
              یقه، مچ و سجاف
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {availablePieces.map((p) => (
            <label key={p} className={radio}>
              <input
                type="checkbox"
                className="sr-only"
                checked={selectedPieces.includes(p)}
                onChange={(e) => setPieces(availablePieces.filter((q) => (q === p ? e.target.checked : selectedPieces.includes(q))))}
              />
              {PIECE_FA[p]}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5">
        <input type="checkbox" className="check" checked={plain} onChange={(e) => setPlain(e.target.checked)} />
        فقط خط‌های لازم برای برش، دکمه‌ها و راه‌پارچه (بدون فرمول و خط راهنما)
      </label>

      <div className="mt-5 grid gap-5 border-t border-rule pt-5 sm:grid-cols-2">
        <section>
          <h3 className="text-lg font-bold">PDF یک‌به‌یک</h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(["A4", "A3", "custom"] as const).map((p) => (
              <label key={p} className={radio}>
                <input type="radio" name="paper" className="sr-only" checked={kind === p} onChange={() => setKind(p)} />
                {p === "custom" ? "دلخواه" : p}
              </label>
            ))}
          </div>
          {kind === "custom" && (
            <div className="mt-3">
              <div className="grid grid-cols-2 gap-2">
                {([["عرض (میلی‌متر)", width, setWidth], ["ارتفاع (میلی‌متر)", height, setHeight]] as const).map(([label, value, set]) => (
                  <label key={label} className="block text-[13px] font-medium">
                    {label}
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      dir="ltr"
                      className="input num mt-1 text-center font-semibold"
                      value={value}
                      aria-invalid={value !== "" && parseNum(value) === null}
                      onChange={(e) => set(e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-line mt-2 w-full" onClick={() => { setWidth(height); setHeight(width); }}>جابه‌جایی عرض و ارتفاع</button>
              {typeof paper === "object" && paper ? (
                <p className="num mt-2 text-[13px] leading-6 text-ink-2">
                  هر برگ دقیقاً {faRaw(paper.w)} × {faRaw(paper.h)} میلی‌متر است.
                </p>
              ) : (
                <p role="status" className={`mt-2 text-[13px] leading-6 ${width && height ? "text-bad" : "text-muted"}`}>
                  ضلع کوتاه دست‌کم {fa(CUSTOM_LIMIT.short, 0)}، ضلع بلند دست‌کم {fa(CUSTOM_LIMIT.long, 0)} و حداکثر {fa(CUSTOM_LIMIT.max, 0)} میلی‌متر.
                </p>
              )}
            </div>
          )}
          {paper && selectedPieces.length > 0 && hasPrintablePdf && (
            <div className="mt-4">
              <div className="flex flex-wrap items-end gap-3" dir="rtl">
                {plans.filter((p) => p.cols > 0 && p.rows > 0).map((p) => (
                  <div key={p.piece} className="text-center">
                    <div className="grid gap-px border border-ink-2 bg-field" dir="ltr" style={{ gridTemplateColumns: `repeat(${p.cols}, ${p.pw > p.ph ? 22 : 16}px)` }}>
                      {p.tiles.map((t) => (
                        <span
                          key={`${t.row}-${t.col}`}
                          className={`num flex items-center justify-center text-[10px] leading-none ${t.page ? "bg-paper" : "bg-table"}`}
                          style={{ height: p.pw > p.ph ? 16 : 22 }}
                        >
                          {t.page ? fa(t.page, 0) : ""}
                        </span>
                      ))}
                    </div>
                    <span className="mt-1 block text-[11px] text-muted">{PIECE_FA[p.piece]}</span>
                  </div>
                ))}
              </div>
              <p className="num mt-2 text-ink-2">{fa(pages, 0)} برگ: {fa(summary, 0)} برگ خلاصه و {fa(pages - summary, 0)} برگ الگو</p>
            </div>
          )}
          <button
            type="button"
            className="btn btn-main mt-4 w-full"
            disabled={busy || !selectedPieces.length || !paper || gate.blocked || !hasPrintablePdf}
            onClick={pdf}
          >
            <Icon name="download" />{busy ? "در حال ساختن…" : "گرفتن PDF"}
          </button>
          {err && <p role="alert" className="mt-2 text-bad">{err}</p>}
        </section>

        <section className="border-t border-rule pt-5 sm:border-0 sm:pt-0">
          <h3 className="text-lg font-bold">SVG لایه‌بندی‌شده</h3>
          <fieldset className="mt-3">
            <legend className="sr-only">نوع متن</legend>
            <div className="grid grid-cols-3 gap-2">
              {([["outline", "منحنی"], ["live", "زنده"], ["none", "بی‌متن"]] as [TextMode, string][]).map(([v, t]) => (
                <label key={v} className={radio}>
                  <input type="radio" name="text" className="sr-only" checked={text === v} onChange={() => setText(v)} />
                  {t}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-[14px] leading-6 text-ink-2">
            {text === "outline"
              ? "متن فارسی به مسیر تبدیل می‌شود و در ایلاستریتور و کورل به هم نمی‌ریزد."
              : text === "live"
                ? "متن قابل ویرایش می‌ماند."
                : "فقط خط‌های برش و دوخت؛ مناسب برش لیزری."}
          </p>
          <button
            type="button"
            className="btn btn-line mt-4 w-full"
            disabled={!selectedPieces.length || gate.blocked || !hasPrintableSvg}
            onClick={svg}
          >
            <Icon name="download" />گرفتن SVG
          </button>
        </section>
      </div>
    </Dialog>
  );
}
