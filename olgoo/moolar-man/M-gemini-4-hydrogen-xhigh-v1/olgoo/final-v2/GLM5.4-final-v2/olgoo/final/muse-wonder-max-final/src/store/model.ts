import { DEFAULT_E, DEFAULT_M, DEFAULT_S, E_FIELDS, M_FIELDS, type CutLen, type Eases, type Measures, type Settings } from "../core/fields";
import { uid } from "./storage";

export interface PatternDoc {
  id: string;
  title: string;
  client: string;
  note: string;
  m: Measures;
  e: Eases;
  s: Settings;
  muslin: Record<string, boolean>;
  createdAt: number;
  updatedAt: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const num = (v: unknown, min: number, max: number, def: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const str = (v: unknown, max: number, def = ""): string => (typeof v === "string" ? v.slice(0, max) : def);

/** هر دادهٔ خوانده‌شده (حافظه یا فایل پشتیبان) از این‌جا رد می‌شود تا الگو هیچ‌وقت با مقدار خراب ساخته نشود. */
export function normalizeDoc(raw: unknown): PatternDoc {
  const r = obj(raw);
  const rm = obj(r.m);
  const re = obj(r.e);
  const rs = obj(r.s);
  const seam = obj(rs.seam);
  const m = { ...DEFAULT_M };
  for (const f of M_FIELDS) {
    if (f.key === "hb") m.hb = typeof rm.hb === "number" ? num(rm.hb, f.min, f.max, 95) : null;
    else m[f.key] = num(rm[f.key], f.min, f.max, DEFAULT_M[f.key]);
  }
  const e = { ...DEFAULT_E };
  for (const f of E_FIELDS) e[f.key] = num(re[f.key], f.min, f.max, DEFAULT_E[f.key]);
  const cuts: CutLen[] = ["shirt", "dress", "hip", "waist"];
  const now = Date.now();
  return {
    id: str(r.id, 40) || uid(),
    title: str(r.title, 80) || "الگوی بی‌نام",
    client: str(r.client, 80),
    note: str(r.note, 1000),
    m,
    e,
    s: {
      fitArm: rs.fitArm === true,
      cbSeam: rs.cbSeam === true,
      cbMax: num(rs.cbMax, 0, 4, DEFAULT_S.cbMax),
      cut: cuts.includes(rs.cut as CutLen) ? (rs.cut as CutLen) : DEFAULT_S.cut,
      seam: {
        on: seam.on === true,
        main: num(seam.main, 0, 3, DEFAULT_S.seam.main),
        curve: num(seam.curve, 0, 3, DEFAULT_S.seam.curve),
        hem: num(seam.hem, 0, 10, DEFAULT_S.seam.hem),
      },
    },
    muslin: Object.fromEntries(Object.entries(obj(r.muslin)).filter(([, v]) => v === true).map(([k]) => [k.slice(0, 20), true])),
    createdAt: num(r.createdAt, 0, 1e14, now),
    updatedAt: num(r.updatedAt, 0, 1e14, now),
  };
}
