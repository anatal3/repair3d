import {
  type CollarStyle,
  DEFAULT_E,
  DEFAULT_M,
  DEFAULT_S,
  E_FIELDS,
  type FigureMode,
  type FitProfile,
  M_FIELDS,
  type Measures,
  type PlacketType,
  type Settings,
  type TableVersion,
  type Eases,
  measuresFromTable,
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

  const m: Measures = { ...DEFAULT_M };
  const mMut = m as Record<string, number | null>;
  for (const f of M_FIELDS) {
    if (f.optional) {
      mMut[f.key] = typeof rm[f.key] === "number" && Number.isFinite(rm[f.key] as number)
        ? Math.min(f.max, Math.max(f.min, rm[f.key] as number))
        : null;
    } else {
      mMut[f.key] = num(rm[f.key], f.min, f.max, DEFAULT_M[f.key] as number);
    }
  }
  const e: Eases = { ...DEFAULT_E };
  for (const f of E_FIELDS) e[f.key] = num(re[f.key], f.min, f.max, DEFAULT_E[f.key]);

  const sizeCharts: TableVersion[] = ["A", "B"];
  const fits: FitProfile[] = ["slim", "normal", "loose"];
  const figs: FigureMode[] = ["auto", "normal", "stocky", "belly"];
  const collars: CollarStyle[] = ["classic", "london", "kent", "spread"];
  const plackets: PlacketType[] = ["standard", "topstitched", "concealed"];
  const now = Date.now();

  return {
    id: str(r.id, 40) || uid(),
    title: str(r.title, 80) || "پیراهن مردانه مولر",
    client: str(r.client, 80),
    note: str(r.note, 1000),
    m,
    e,
    s: {
      sizeChart: sizeCharts.includes(rs.sizeChart as TableVersion) ? (rs.sizeChart as TableVersion) : DEFAULT_S.sizeChart,
      tableSize: typeof rs.tableSize === "number" && rs.tableSize >= 44 && rs.tableSize <= 64 ? rs.tableSize : null,
      fit: fits.includes(rs.fit as FitProfile) ? (rs.fit as FitProfile) : DEFAULT_S.fit,
      figureMode: figs.includes(rs.figureMode as FigureMode) ? (rs.figureMode as FigureMode) : DEFAULT_S.figureMode,
      collarStyle: collars.includes(rs.collarStyle as CollarStyle) ? (rs.collarStyle as CollarStyle) : DEFAULT_S.collarStyle,
      placketType: plackets.includes(rs.placketType as PlacketType) ? (rs.placketType as PlacketType) : DEFAULT_S.placketType,
      hasPocket: rs.hasPocket !== false,
      hasBackYoke: rs.hasBackYoke !== false,
      cbSeam: rs.cbSeam === true,
      conductorMode: rs.conductorMode === true,
      enforceStrictSpecHipEase: rs.enforceStrictSpecHipEase === true,
      seam: {
        on: seam.on === true,
        main: num(seam.main, 0, 3, DEFAULT_S.seam.main),
        curve: num(seam.curve, 0, 3, DEFAULT_S.seam.curve),
        hem: num(seam.hem, 0, 5, DEFAULT_S.seam.hem),
      },
    },
    muslin: Object.fromEntries(Object.entries(obj(r.muslin)).filter(([, v]) => v === true).map(([k]) => [k.slice(0, 24), true])),
    createdAt: num(r.createdAt, 0, 1e14, now),
    updatedAt: num(r.updatedAt, 0, 1e14, now),
  };
}

export function seedDefaultPatterns(): PatternDoc[] {
  const m50 = measuresFromTable("A", 50);
  const m58Belly = { ...measuresFromTable("B", 58), wg: 122, hg: 124 };
  return [
    normalizeDoc({
      title: "پیراهن کلاسیک سایز ۵۰ (یقه کلاسیک)",
      client: "جدول نسخهٔ A — استاندارد مولر",
      note: "بلوک پایه پیراهن مردانه مولر با آزادی معمولی (۷٫۵ نصف)، یوک پشت، مچ یک‌دکمه‌ای و سجاف استاندارد.",
      m: m50,
      e: DEFAULT_E,
      s: DEFAULT_S,
    }),
    normalizeDoc({
      title: "پیراهن جذب تاج تخت سایز ۵۰ (یقه کنت)",
      client: "جدول نسخهٔ B",
      note: "برش Slim Fit با آزادی نصف ۵٫۵ سانت و فرمول تاج تخت جذب Ac/3 − 6.0 cm و ساسون کمر پشت.",
      m: measuresFromTable("B", 50),
      e: {
        ...DEFAULT_E,
        halfChestEase: 5.5,
        eBw: 1.25,
        eSw: 3.5,
        eCw: 0.75,
        eSd: 2.0,
        waistEase: 10.0,
        backDartMax: 2.5,
        hipEaseHalf: 5.5,
        sleeveCapDeduct: 6.0,
        sleeveCapEase: 0.8,
        backPleat: 0,
      },
      s: { ...DEFAULT_S, sizeChart: "B", tableSize: 50, fit: "slim", collarStyle: "kent" },
    }),
    normalizeDoc({
      title: "پیراهن اندام شکم‌دار سایز ۵۸ (یقه باز)",
      client: "مدل شکم‌دار (Wg > Cg)",
      note: "اصلاح بلوک شکم‌دار مولر (Rundschau 1/2.2018): ¼ اختلاف کمر/سینه به CF، ⅛ به پهلو و افت جلوی پایین.",
      m: m58Belly,
      e: { ...DEFAULT_E, adDeduct: 0, backDartMax: 0, backPleat: 3.0 },
      s: { ...DEFAULT_S, sizeChart: "B", tableSize: 58, figureMode: "belly", collarStyle: "spread", hasPocket: true },
    }),
  ];
}
