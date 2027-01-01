import { BODY_FIELDS, type BodyKey, DEFAULT_SEAM, PARAMS, type PKey, SIZES, type ShirtInput, bodyFromTable, defaultInput } from "../core/fields";
import { uid } from "./storage";

export interface PatternDoc {
  id: string;
  title: string;
  client: string;
  note: string;
  inp: ShirtInput;
  muslin: Record<string, boolean>;
  createdAt: number;
  updatedAt: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const num = (v: unknown, min: number, max: number, def: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const str = (v: unknown, max: number, def = ""): string => (typeof v === "string" ? v.slice(0, max) : def);

/** هر دادهٔ خوانده‌شده (حافظه، فایل پشتیبان یا سرور) از این‌جا رد می‌شود تا الگو هیچ‌وقت با مقدار خراب ساخته نشود. */
export function normalizeInput(raw: unknown): ShirtInput {
  const r = obj(raw);
  const table = r.table === "A" ? "A" : "B";
  const size = (SIZES as readonly number[]).includes(r.size as number) ? (r.size as number) : 50;
  const fit = r.fit === "slim" || r.fit === "loose" ? r.fit : "regular";
  const base = defaultInput(table, size, fit);
  const tb = bodyFromTable(table, size);
  const rb = obj(r.body);
  const body = { ...tb };
  for (const f of BODY_FIELDS) {
    if (f.optional) (body as Record<string, number | null>)[f.key] = typeof rb[f.key] === "number" ? num(rb[f.key], f.min, f.max, f.min) : null;
    else (body as Record<string, number | null>)[f.key] = num(rb[f.key], f.min, f.max, tb[f.key as Exclude<BodyKey, "bwlM" | "sdM" | "bwM">]);
  }
  const over: Partial<Record<PKey, number>> = {};
  const ro = obj(r.over);
  for (const p of PARAMS) if (typeof ro[p.key] === "number" && Number.isFinite(ro[p.key])) over[p.key] = num(ro[p.key], p.min, p.max, 0);
  const rs = obj(r.seam);
  const edited = Array.isArray(r.edited) ? (r.edited.filter((k) => BODY_FIELDS.some((f) => f.key === k)) as BodyKey[]) : [];
  return {
    ...base, body, edited, over,
    conductor: r.conductor === true,
    placket: r.placket === "separate" ? "separate" : "folded",
    topstitched: r.topstitched === true,
    pleat: r.pleat !== false,
    darts: typeof r.darts === "boolean" ? r.darts : base.darts,
    pocket: r.pocket !== false,
    bwMode: r.bwMode === "smooth" ? "smooth" : "doc",
    seam: {
      on: rs.on === true,
      main: num(rs.main, 0, 3, DEFAULT_SEAM.main),
      curve: num(rs.curve, 0, 3, DEFAULT_SEAM.curve),
      hem: num(rs.hem, 0, 5, DEFAULT_SEAM.hem),
    },
  };
}

export function normalizeDoc(raw: unknown): PatternDoc {
  const r = obj(raw);
  const now = Date.now();
  return {
    id: str(r.id, 40) || uid(),
    title: str(r.title, 80) || "پیراهن بی‌نام",
    client: str(r.client, 80),
    note: str(r.note, 1000),
    inp: normalizeInput(r.inp),
    muslin: Object.fromEntries(Object.entries(obj(r.muslin)).filter(([, v]) => v === true).map(([k]) => [k.slice(0, 20), true])),
    createdAt: num(r.createdAt, 0, 1e14, now),
    updatedAt: num(r.updatedAt, 0, 1e14, now),
  };
}
