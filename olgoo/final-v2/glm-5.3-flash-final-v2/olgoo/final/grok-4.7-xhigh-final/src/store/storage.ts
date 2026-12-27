/** localStorage با جایگزین حافظهٔ موقت؛ اگر مرورگر ذخیره را ببندد برنامه کار می‌کند ولی خبر می‌دهد. */
const memory = new Map<string, string>();

function probe(): boolean {
  try {
    const k = "olgoo:probe";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
export const persistent = probe();

export const store = {
  get(key: string): string | null {
    if (persistent) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        /* می‌رویم سراغ حافظهٔ موقت */
      }
    }
    return memory.get(key) ?? null;
  },
  /** false یعنی ذخیره نشد (مثلاً حافظهٔ مرورگر پر است) */
  set(key: string, value: string): boolean {
    if (!persistent) {
      memory.set(key, value);
      return true;
    }
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key: string) {
    memory.delete(key);
    if (persistent) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* چیزی برای پاک کردن نیست */
      }
    }
  },
  json<T>(key: string, fallback: T): T {
    const raw = store.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
};

export const uid = (): string => {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 14);
};
