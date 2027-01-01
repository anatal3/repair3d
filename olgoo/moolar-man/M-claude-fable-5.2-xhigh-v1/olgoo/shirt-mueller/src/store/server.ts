/**
 * پشتیبان اختیاری روی سرور. فقط وقتی برنامه از روی http(s) و کنار سرور خودش باز شده باشد فعال است؛
 * نسخهٔ تک‌فایل آفلاین (file://) هیچ درخواستی نمی‌فرستد و همه‌چیز در حافظهٔ مرورگر می‌ماند.
 */
export interface ServerBackup {
  id: number;
  label: string;
  count: number;
  createdAt: string;
}
const online = () => typeof window !== "undefined" && /^https?:$/.test(window.location.protocol);

export async function serverList(): Promise<ServerBackup[] | null> {
  if (!online()) return null;
  try {
    const r = await fetch("/api/backups", { cache: "no-store" });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
    const j = (await r.json()) as { backups?: ServerBackup[] };
    return Array.isArray(j.backups) ? j.backups : null;
  } catch {
    return null;
  }
}
export async function serverSave(label: string, docs: unknown[]): Promise<boolean> {
  try {
    const r = await fetch("/api/backups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ label, docs }) });
    return r.ok;
  } catch {
    return false;
  }
}
export async function serverLoad(id: number): Promise<unknown[] | null> {
  try {
    const r = await fetch(`/api/backups?id=${id}`, { cache: "no-store" });
    if (!r.ok) return null;
    const j = (await r.json()) as { docs?: unknown };
    return Array.isArray(j.docs) ? j.docs : null;
  } catch {
    return null;
  }
}
