import { ITERATIONS, hashPassword, newSalt } from "./hash";
import { type PatternDoc, normalizeDoc } from "./model";
import { store, uid } from "./storage";

export interface User {
  id: string;
  username: string;
  name: string;
  salt: string;
  hash: string;
  iter: number;
  createdAt: number;
}
const USERS = "olgoo:v1:users";
const SESSION = "olgoo:v1:session";
export const docsKey = (id: string) => `olgoo:v1:docs:${id}`;

const users = (): User[] => {
  const u = store.json<unknown>(USERS, []);
  return Array.isArray(u) ? (u as User[]).filter((x) => x && typeof x.id === "string" && typeof x.hash === "string") : [];
};
const saveUsers = (list: User[]) => store.set(USERS, JSON.stringify(list));
export const hasUsers = () => users().length > 0;

const cleanName = (s: string) => s.trim().normalize("NFC").toLowerCase();
const STORAGE_FULL = "حافظهٔ مرورگر پر یا بسته است و حساب ذخیره نشد.";

/** نشست: «وارد بمانم» در localStorage می‌ماند، وگرنه با بستن پنجره پاک می‌شود. */
function setSession(id: string, remember: boolean) {
  store.remove(SESSION);
  try {
    sessionStorage.removeItem(SESSION);
    if (!remember) {
      sessionStorage.setItem(SESSION, id);
      return;
    }
  } catch {
    /* sessionStorage بسته است؛ در حافظهٔ اصلی نگه می‌داریم */
  }
  store.set(SESSION, id);
}
export function currentUser(): User | null {
  let id = store.get(SESSION);
  try {
    id = sessionStorage.getItem(SESSION) ?? id;
  } catch {
    /* همان مقدار قبلی */
  }
  return users().find((u) => u.id === id) ?? null;
}
export function signOut() {
  store.remove(SESSION);
  try {
    sessionStorage.removeItem(SESSION);
  } catch {
    /* چیزی نیست */
  }
}

export type AuthError = { field: "name" | "username" | "password"; msg: string };
export type AuthResult = { user: User } | { error: AuthError };

export const checkPassword = (p: string): string | null => (p.length < 6 ? "رمز باید دست‌کم ۶ نویسه باشد." : null);

export async function signUp(name: string, username: string, password: string, remember: boolean): Promise<AuthResult> {
  const un = cleanName(username);
  if (!name.trim()) return { error: { field: "name", msg: "نامت را بنویس." } };
  if (un.length < 3) return { error: { field: "username", msg: "نام کاربری باید دست‌کم ۳ نویسه باشد." } };
  if (/\s/.test(un)) return { error: { field: "username", msg: "نام کاربری فاصله ندارد." } };
  const bad = checkPassword(password);
  if (bad) return { error: { field: "password", msg: bad } };
  if (users().some((u) => u.username === un)) return { error: { field: "username", msg: "این نام کاربری روی این دستگاه هست. وارد شو یا نام دیگری بردار." } };
  const salt = newSalt();
  const user: User = {
    id: uid(), username: un, name: name.trim().slice(0, 60), salt, iter: ITERATIONS, hash: await hashPassword(password, salt, ITERATIONS), createdAt: Date.now(),
  };
  if (!saveUsers([...users(), user])) return { error: { field: "username", msg: STORAGE_FULL } };
  saveDocs(user.id, [normalizeDoc({ title: "الگوی پایهٔ من", client: user.name })]);
  setSession(user.id, remember);
  return { user };
}

export async function signIn(username: string, password: string, remember: boolean): Promise<AuthResult> {
  const u = users().find((x) => x.username === cleanName(username));
  // هش در هر دو حالت حساب می‌شود تا زمان پاسخ، بودن یا نبودن نام را لو ندهد.
  const h = await hashPassword(password, u?.salt ?? "00", u?.iter ?? ITERATIONS);
  if (!u || h !== u.hash) return { error: { field: "password", msg: "نام کاربری یا رمز درست نیست." } };
  setSession(u.id, remember);
  return { user: u };
}

export async function changePassword(id: string, old: string, next: string): Promise<string | null> {
  const list = users();
  const u = list.find((x) => x.id === id);
  if (!u) return "این حساب پیدا نشد.";
  if ((await hashPassword(old, u.salt, u.iter)) !== u.hash) return "رمز فعلی درست نیست.";
  const bad = checkPassword(next);
  if (bad) return bad;
  const salt = newSalt();
  const upd: User = { ...u, salt, iter: ITERATIONS, hash: await hashPassword(next, salt, ITERATIONS) };
  return saveUsers(list.map((x) => (x.id === id ? upd : x))) ? null : STORAGE_FULL;
}
export function renameUser(id: string, name: string): User | null {
  const list = users().map((u) => (u.id === id ? { ...u, name: name.trim().slice(0, 60) } : u));
  return saveUsers(list) ? (list.find((u) => u.id === id) ?? null) : null;
}
export function deleteUser(id: string) {
  saveUsers(users().filter((u) => u.id !== id));
  store.remove(docsKey(id));
  signOut();
}

export function loadDocs(userId: string): PatternDoc[] {
  const raw = store.json<unknown>(docsKey(userId), []);
  return Array.isArray(raw) ? raw.map(normalizeDoc) : [];
}
export const saveDocs = (userId: string, docs: PatternDoc[]): boolean => store.set(docsKey(userId), JSON.stringify(docs));
