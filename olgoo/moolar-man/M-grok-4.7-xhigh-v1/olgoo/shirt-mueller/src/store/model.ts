import {
  DEFAULT_E, DEFAULT_M, DEFAULT_S, E_FIELDS, M_FIELDS,
  type CutLen, type Eases, type FitId, type HemStyle, type Measures, type PlacketStyle, type Settings, type SizeChart,
} from "../core/fields";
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

export function normalizeDoc(raw: unknown): PatternDoc {
  const r = obj(raw);
  const rm = obj(r.m);
  const re = obj(r.e);
  const rs = obj(r.s);
  const seam = obj(rs.seam);
  const m = { ...DEFAULT_M };
  for (const f of M_FIELDS) {
    if (f.key === "sdMeasured") m.sdMeasured = typeof rm.sdMeasured === "number" ? num(rm.sdMeasured, f.min, f.max, 22) : null;
    else m[f.key] = num(rm[f.key], f.min, f.max, DEFAULT_M[f.key] as number);
  }
  const e = { ...DEFAULT_E };
  for (const f of E_FIELDS) e[f.key] = num(re[f.key], f.min, f.max, DEFAULT_E[f.key]);
  const cuts: CutLen[] = ["shirt", "hip", "waist"];
  const fits: FitId[] = ["slim", "regular", "loose", "custom"];
  const charts: SizeChart[] = ["A", "B"];
  const plackets: PlacketStyle[] = ["separate", "grown"];
  const hems: HemStyle[] = ["curved", "straight"];
  const now = Date.now();
  return {
    id: str(r.id, 40) || uid(),
    title: str(r.title, 80) || "پیراهن بی‌نام",
    client: str(r.client, 80),
    note: str(r.note, 1000),
    m,
    e,
    s: {
      ...DEFAULT_S,
      chart: charts.includes(rs.chart as SizeChart) ? (rs.chart as SizeChart) : DEFAULT_S.chart,
      size: num(rs.size, 0, 64, DEFAULT_S.size),
      fit: fits.includes(rs.fit as FitId) ? (rs.fit as FitId) : DEFAULT_S.fit,
      auxFromB: rs.auxFromB === true,
      placket: plackets.includes(rs.placket as PlacketStyle) ? (rs.placket as PlacketStyle) : DEFAULT_S.placket,
      hem: hems.includes(rs.hem as HemStyle) ? (rs.hem as HemStyle) : DEFAULT_S.hem,
      movement: rs.movement === true,
      cbHip: num(rs.cbHip, 0, 4, DEFAULT_S.cbHip),
      backNeck: num(rs.backNeck, 0.8, 4, DEFAULT_S.backNeck),
      frontNeckExtra: num(rs.frontNeckExtra, 0, 4, DEFAULT_S.frontNeckExtra),
      backDrop: num(rs.backDrop, 1, 4, DEFAULT_S.backDrop),
      frontDrop: num(rs.frontDrop, 2, 6, DEFAULT_S.frontDrop),
      standCb: num(rs.standCb, 2.2, 4.5, DEFAULT_S.standCb),
      standCf: num(rs.standCf, 1.8, 3.2, DEFAULT_S.standCf),
      cuffOverlap: num(rs.cuffOverlap, 1.5, 4, DEFAULT_S.cuffOverlap),
      slit: num(rs.slit, 8, 16, DEFAULT_S.slit),
      hemRaise: num(rs.hemRaise, 0, 8, DEFAULT_S.hemRaise),
      pocketW: num(rs.pocketW, 9, 16, DEFAULT_S.pocketW),
      pocketH: num(rs.pocketH, 10, 18, DEFAULT_S.pocketH),
      abdDeduct: num(rs.abdDeduct, 0.5, 1, DEFAULT_S.abdDeduct),
      buttonFirst: num(rs.buttonFirst, 4, 8, DEFAULT_S.buttonFirst),
      placketOverlap: num(rs.placketOverlap, 1, 2.2, DEFAULT_S.placketOverlap),
      cut: cuts.includes(rs.cut as CutLen) ? (rs.cut as CutLen) : DEFAULT_S.cut,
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
