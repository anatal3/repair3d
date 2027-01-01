import { type Project, validateProject } from "../core/fields";
const KEY = "olgoo-shirt-mueller:projects:v1", CURRENT = "olgoo-shirt-mueller:current:v1";
export function readProjects(): Project[] {
  try { const raw = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(raw) ? raw.map(p => { try { return validateProject(p); } catch { return null; } }).filter((p): p is Project => !!p) : []; } catch { return []; }
}
export function readCurrent(): Project | null { try { const raw = localStorage.getItem(CURRENT); return raw ? validateProject(JSON.parse(raw)) : null; } catch { return null; } }
export function writeCurrent(project: Project): void { localStorage.setItem(CURRENT, JSON.stringify(project)); }
export function saveLocal(project: Project): Project {
  const saved = { ...project, id: project.id === "new-local-project" ? crypto.randomUUID() : project.id, updatedAt: new Date().toISOString() };
  const list = [saved, ...readProjects().filter(p => p.id !== saved.id)].slice(0, 100);
  localStorage.setItem(KEY, JSON.stringify(list)); writeCurrent(saved); return saved;
}
export function deleteLocal(id: string) { localStorage.setItem(KEY, JSON.stringify(readProjects().filter(p => p.id !== id))); }
export function backupJson(projects: Project[]): string { return JSON.stringify({ format: "olgoo-shirt-mueller", version: 1, exportedAt: new Date().toISOString(), projects }, null, 2); }
export async function importBackup(file: File): Promise<Project[]> {
  if (file.size > 2_000_000) throw new Error("حجم پشتیبان نباید بیشتر از ۲ مگابایت باشد");
  const data = JSON.parse(await file.text());
  if (data.format !== "olgoo-shirt-mueller" || data.version !== 1 || !Array.isArray(data.projects) || !data.projects.length || data.projects.length > 100) throw new Error("ساختار پشتیبان معتبر نیست");
  const projects = data.projects.map(validateProject);
  for (const project of projects) saveLocal(project);
  return projects;
}
export async function listServer(): Promise<Project[]> {
  const r = await fetch("/api/projects", { cache: "no-store" }); if (!r.ok) throw new Error("دریافت پروژه‌های سرور ناموفق بود");
  const data = await r.json(); return (data.projects as { payload: unknown }[]).map(p => validateProject(p.payload));
}
export async function saveServer(project: Project): Promise<Project> {
  const r = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project) });
  const data = await r.json(); if (!r.ok) throw new Error(data.error || "ذخیرهٔ سرور ناموفق بود"); return validateProject(data.project.payload);
}
export async function deleteServer(id: string): Promise<void> {
  const r = await fetch(`/api/projects?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!r.ok) throw new Error("حذف از سرور ناموفق بود");
}
