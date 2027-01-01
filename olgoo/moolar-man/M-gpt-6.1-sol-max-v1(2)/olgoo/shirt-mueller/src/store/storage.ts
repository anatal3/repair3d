import {
  defaultInputs,
  FIELDS,
  inputErrors,
  type Inputs,
  SIZES,
} from "../core/fields";
export interface Project {
  id: string;
  name: string;
  created: string;
  updated: string;
  input: Inputs;
}
export interface Workspace {
  version: 1;
  activeId: string;
  projects: Project[];
}
const KEY = "olgoo:shirt-mueller:v1";
export function newProject(
  name = "پیراهن مردانه کلاسیک",
  input = defaultInputs(),
): Project {
  return {
    id:
      globalThis.crypto?.randomUUID?.() ??
      `shirt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    input,
  };
}
export function validateInput(data: unknown): Inputs {
  if (!data || typeof data !== "object")
    throw new Error("ساختار اندازه‌ها نامعتبر است.");
  const o = data as Inputs;
  if (
    o.version !== 1 ||
    !["A", "B"].includes(o.table) ||
    !SIZES.includes(o.size) ||
    !["slim", "regular", "loose"].includes(o.fit) ||
    !o.values ||
    typeof o.values !== "object" ||
    Array.isArray(o.values) ||
    !Array.isArray(o.edited) ||
    typeof o.seamOn !== "boolean" ||
    typeof o.pocketOn !== "boolean"
  )
    throw new Error("نسخه یا ساختار پروژه پشتیبانی نمی‌شود.");
  const values: Record<string, number> = {};
  FIELDS.forEach((f) => {
    const n = o.values[f.key];
    if (typeof n !== "number" || !Number.isFinite(n) || n < f.min || n > f.max)
      throw new Error(`مقدار نامعتبر: ${f.label}`);
    values[f.key] = n;
  });
  const safe: Inputs = {
    version: 1,
    table: o.table,
    size: o.size,
    fit: o.fit,
    seamOn: o.seamOn,
    pocketOn: o.pocketOn,
    values,
    edited: o.edited.filter((k) => FIELDS.some((f) => f.key === k)),
  };
  const errors = inputErrors(safe);
  if (errors.length) throw new Error(errors.join("؛ "));
  return safe;
}
export function validateWorkspace(data: unknown): Workspace {
  const o = data as Workspace;
  if (
    !o ||
    o.version !== 1 ||
    !Array.isArray(o.projects) ||
    !o.projects.length ||
    o.projects.length > 100
  )
    throw new Error("پشتیبان باید ۱ تا ۱۰۰ پروژه داشته باشد.");
  const projects = o.projects.map((p) => {
    if (
      typeof p.id !== "string" ||
      !p.id.trim() ||
      p.id.length > 100 ||
      typeof p.name !== "string" ||
      !p.name.trim() ||
      p.name.length > 120 ||
      /[\x00-\x1f\x7f]/.test(p.name) ||
      !Number.isFinite(Date.parse(p.created)) ||
      !Number.isFinite(Date.parse(p.updated))
    )
      throw new Error("شناسنامه پروژه نامعتبر است.");
    return {
      id: p.id,
      name: p.name,
      created: String(p.created).slice(0, 40),
      updated: String(p.updated).slice(0, 40),
      input: validateInput(p.input),
    };
  });
  if (new Set(projects.map((p) => p.id)).size !== projects.length)
    throw new Error("شناسه پروژه تکراری است.");
  return {
    version: 1,
    activeId: projects.some((p) => p.id === o.activeId)
      ? o.activeId
      : projects[0].id,
    projects,
  };
}
export function loadWorkspace(): { workspace: Workspace; error?: string } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { workspace: validateWorkspace(JSON.parse(raw)) };
  } catch (error) {
    const p = newProject();
    const blocked = error instanceof Error && error.name === "SecurityError";
    return {
      workspace: { version: 1, activeId: p.id, projects: [p] },
      error: blocked
        ? "این پیش‌نمایش دسترسی به حافظه مرورگر ندارد. می‌توانید ادامه دهید و پشتیبان JSON بگیرید؛ ذخیره خودکار در این قاب غیرفعال است."
        : "ذخیره قبلی خوانده نشد و بازنویسی نشده است. از بخش پشتیبان، داده خام قبلی را دریافت کنید.",
    };
  }
  const p = newProject();
  return { workspace: { version: 1, activeId: p.id, projects: [p] } };
}
export function saveWorkspace(workspace: Workspace): void {
  const safe = validateWorkspace(workspace);
  localStorage.setItem(KEY, JSON.stringify(safe));
}
export const getStoredRaw = () => localStorage.getItem(KEY);
export const backupString = (workspace: Workspace) => {
  const safe = validateWorkspace(workspace);
  return JSON.stringify(
    {
      app: "Olgoo Shirt Mueller",
      exported: new Date().toISOString(),
      ...safe,
    },
    null,
    2,
  );
};
