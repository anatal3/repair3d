/** ذخیره‌سازی محلی و پشتیبان‌گیری (JSON) */
import { type Measures, type Settings, BASE_SETTINGS, measuresFor, settingsFor } from "../core/fields";
import { store, uid } from "./storage";

export interface ShirtDoc {
  id: string;
  name: string;
  m: Measures;
  s: Settings;
  updated: number;
}
const KEY = "shirt-mueller:v1:docs";
const CUR = "shirt-mueller:v1:current";

export function newDoc(name = "پیراهن تازه"): ShirtDoc {
  const s = settingsFor("B", 50, "regular");
  return { id: uid(), name, m: measuresFor("B", 50).m, s, updated: Date.now() };
}
function sane(d: ShirtDoc): ShirtDoc {
  return { ...d, s: { ...BASE_SETTINGS, ...d.s }, m: { ...measuresFor(d.s?.table ?? "B", d.s?.size ?? 50).m, ...d.m } };
}
export function loadDocs(): ShirtDoc[] {
  try {
    const raw = store.get(KEY);
    const list = raw ? (JSON.parse(raw) as ShirtDoc[]) : [];
    return Array.isArray(list) && list.length ? list.map(sane) : [newDoc()];
  } catch {
    return [newDoc()];
  }
}
export const saveDocs = (docs: ShirtDoc[]) => store.set(KEY, JSON.stringify(docs));
export const loadCurrent = () => store.get(CUR);
export const saveCurrent = (id: string) => store.set(CUR, id);

export function backupJson(docs: ShirtDoc[]): string {
  return JSON.stringify({ app: "shirt-mueller", version: 1, exported: new Date().toISOString(), docs }, null, 2);
}
export function parseBackup(text: string): ShirtDoc[] | null {
  try {
    const j = JSON.parse(text);
    if (j?.app !== "shirt-mueller" || !Array.isArray(j.docs)) return null;
    return (j.docs as ShirtDoc[]).filter((d) => d && d.id && d.m && d.s).map(sane);
  } catch {
    return null;
  }
}
