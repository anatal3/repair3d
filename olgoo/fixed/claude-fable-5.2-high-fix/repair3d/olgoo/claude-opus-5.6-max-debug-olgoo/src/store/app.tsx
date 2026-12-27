import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { type User, currentUser, docsKey, loadDocs, saveDocs, signOut } from "./auth";
import { type PatternDoc, normalizeDoc } from "./model";
import { uid } from "./storage";

interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}
interface Ctx {
  user: User | null;
  docs: PatternDoc[];
  setUser: (u: User | null) => void;
  logout: () => void;
  create: (d: Partial<PatternDoc>) => PatternDoc;
  update: (id: string, patch: Partial<PatternDoc>) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  importDocs: (list: PatternDoc[]) => void;
  say: (text: string, undo?: () => void) => void;
}
const C = createContext<Ctx | null>(null);
export const useApp = (): Ctx => {
  const c = useContext(C);
  if (!c) throw new Error("useApp بیرون از AppProvider صدا زده شد");
  return c;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(currentUser);
  const [docs, setDocs] = useState<PatternDoc[]>(() => (user ? loadDocs(user.id) : []));
  const [toast, setToast] = useState<Toast | null>(null);
  const live = useRef(docs);
  live.current = docs;
  const userRef = useRef(user);
  userRef.current = user;

  const say = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const commit = useCallback((next: PatternDoc[]) => {
    live.current = next;
    setDocs(next);
    const u = userRef.current;
    if (u && !saveDocs(u.id, next)) say("ذخیره نشد؛ حافظهٔ مرورگر پر است. از صفحهٔ حساب فایل پشتیبان بگیر.");
  }, [say]);

  // همگام ماندن دو زبانهٔ باز
  useEffect(() => {
    const on = (e: StorageEvent) => {
      const u = userRef.current;
      if (u && e.key === docsKey(u.id)) setDocs(loadDocs(u.id));
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const value = useMemo<Ctx>(() => ({
    user,
    docs,
    say,
    setUser: (u) => {
      setUserState(u);
      userRef.current = u;
      setDocs(u ? loadDocs(u.id) : []);
    },
    logout: () => {
      signOut();
      setUserState(null);
      setDocs([]);
      window.location.hash = "#/";
    },
    create: (d) => {
      const now = Date.now();
      const doc = normalizeDoc({ ...d, id: uid(), createdAt: now, updatedAt: now });
      commit([doc, ...live.current]);
      return doc;
    },
    update: (id, patch) => commit(live.current.map((x) => (x.id === id ? { ...x, ...patch, id, updatedAt: Date.now() } : x))),
    remove: (id) => {
      const gone = live.current.find((x) => x.id === id);
      if (!gone) return;
      commit(live.current.filter((x) => x.id !== id));
      say(`«${gone.title}» حذف شد.`, () => commit([gone, ...live.current]));
    },
    duplicate: (id) => {
      const src = live.current.find((x) => x.id === id);
      if (!src) return;
      const now = Date.now();
      commit([{ ...src, id: uid(), title: `${src.title} (رونوشت)`.slice(0, 80), muslin: {}, createdAt: now, updatedAt: now }, ...live.current]);
      say("رونوشت ساخته شد.");
    },
    importDocs: (list) => {
      const ids = new Set(live.current.map((x) => x.id));
      commit([...list.map((d) => (ids.has(d.id) ? { ...d, id: uid() } : d)), ...live.current]);
    },
  }), [user, docs, say, commit]);

  return (
    <C.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {toast && (
          <div key={toast.id} className="rise pointer-events-auto flex max-w-md items-center gap-3 rounded-md bg-ink ps-4 pe-2 text-white">
            <span className="py-3">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                className="min-h-11 rounded-md px-3 font-semibold text-tape hover:bg-white/10 focus-visible:outline-tape"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
              >
                برگردان
              </button>
            )}
          </div>
        )}
      </div>
    </C.Provider>
  );
}
