import {
  DEFAULT_M, DEFAULT_P, DEFAULT_S, FIT_P, M_FIELDS, P_FIELDS, SIZES, type Fit, type Measures, type Params, type Settings, type SizeTable,
} from "../core/fields";
import { store, uid } from "./storage";

export interface PatternDoc {
  id: string;
  title: string;
  client: string;
  note: string;
  m: Measures;
  p: Params;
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
  const rp = obj(r.p);
  const rs = obj(r.s);
  const seam = obj(rs.seam);
  const m = { ...DEFAULT_M } as Measures;
  for (const f of M_FIELDS) {
    if (f.key === "bwl" || f.key === "sd") m[f.key] = typeof rm[f.key] === "number" ? num(rm[f.key], f.min, f.max, f.min) : null;
    else m[f.key] = num(rm[f.key], f.min, f.max, DEFAULT_M[f.key]);
  }
  const fit: Fit = rs.fit === "slim" || rs.fit === "loose" ? rs.fit : "regular";
  const p = { ...DEFAULT_P, ...FIT_P[fit] } as Params;
  for (const f of P_FIELDS) p[f.key] = num(rp[f.key], f.min, f.max, p[f.key]);
  const table: SizeTable = rs.table === "B" ? "B" : "A";
  const now = Date.now();
  return {
    id: str(r.id, 40) || uid(),
    title: str(r.title, 80) || "پیراهن بی‌نام",
    client: str(r.client, 80),
    note: str(r.note, 1000),
    m, p,
    s: {
      table,
      size: typeof rs.size === "number" && (SIZES as readonly number[]).includes(rs.size) ? rs.size : null,
      fit,
      blend112: rs.blend112 === true,
      pocket: rs.pocket !== false,
      seam: {
        on: seam.on === true,
        main: num(seam.main, 0, 3, DEFAULT_S.seam.main),
        curve: num(seam.curve, 0, 3, DEFAULT_S.seam.curve),
        hem: num(seam.hem, 0, 6, DEFAULT_S.seam.hem),
      },
    },
    muslin: Object.fromEntries(Object.entries(obj(r.muslin)).filter(([, v]) => v === true).map(([k]) => [k.slice(0, 20), true])),
    createdAt: num(r.createdAt, 0, 1e14, now),
    updatedAt: num(r.updatedAt, 0, 1e14, now),
  };
}

const KEY = "olgoo-shirt-mueller:docs:v1";
export const loadDocs = (): PatternDoc[] => {
  const raw = store.json<unknown[]>(KEY, []);
  return Array.isArray(raw) ? raw.map(normalizeDoc) : [];
};
export const saveDocs = (docs: PatternDoc[]): boolean => store.set(KEY, JSON.stringify(docs));

export const backupJson = (docs: PatternDoc[]): string => JSON.stringify({ app: "olgoo-shirt-mueller", version: 1, exportedAt: new Date().toISOString(), docs }, null, 1);
export function parseBackup(text: string): PatternDoc[] {
  const j = JSON.parse(text) as unknown;
  const list = Array.isArray(j) ? j : (obj(j).docs as unknown);
  if (!Array.isArray(list)) throw new Error("فایل پشتیبان این برنامه نیست.");
  return list.map(normalizeDoc);
}
