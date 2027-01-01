import { type ChangeEvent, type FormEvent, useState } from "react";
import { fa } from "../core/format";
import { saveFile } from "../export/file";
import { useApp } from "../store/app";
import { changePassword, deleteUser, renameUser } from "../store/auth";
import { normalizeDoc } from "../store/model";
import { Confirm } from "../ui/Dialog";
import { TopBar } from "../ui/TopBar";

export function AccountPage() {
  const { user, docs, setUser, importDocs, say, logout } = useApp();
  const [name, setName] = useState(user?.name ?? "");
  const [old, setOld] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  if (!user) return null;

  const rename = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const u = renameUser(user.id, name);
    if (u) setUser(u);
    say(u ? "نام ذخیره شد." : "نام ذخیره نشد؛ حافظهٔ مرورگر پر است.");
  };
  const pass = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await changePassword(user.id, old, next);
    setBusy(false);
    setErr(r);
    if (!r) {
      setOld("");
      setNext("");
      say("رمز عوض شد.");
    }
  };
  const backup = () =>
    saveFile(JSON.stringify({ app: "shirt-mueller", version: 2, patterns: docs }, null, 2), `shirt-mueller-${new Date().toISOString().slice(0, 10)}.json`, "application/json");
  const syncServer = async () => {
    setFileErr(null);
    try {
      const res = await fetch("/api/patterns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ patterns: docs }),
      });
      if (!res.ok) throw new Error("save");
      const got = await fetch("/api/patterns");
      const j = await got.json() as { patterns?: { payload?: unknown }[] };
      const list = (j.patterns ?? []).map((p) => p.payload).filter(Boolean);
      if (list.length) importDocs(list.map(normalizeDoc));
      say("روی سرور هم ذخیره شد.");
    } catch {
      setFileErr("ذخیرهٔ سرور در این حالت در دسترس نیست. فایل پشتیبان را بگیر.");
    }
  };
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFileErr(null);
    try {
      const j = JSON.parse(await f.text()) as { app?: string; patterns?: unknown };
      if ((j.app !== "shirt-mueller" && j.app !== "olgoo-kesh") || !Array.isArray(j.patterns)) throw new Error("format");
      importDocs(j.patterns.map(normalizeDoc));
      say(`${fa(j.patterns.length, 0)} الگو اضافه شد.`);
    } catch {
      setFileErr("این فایل پشتیبان الگوکش نیست یا خراب است. فایلی را انتخاب کن که از همین صفحه گرفته‌ای.");
    }
  };

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-[26px] font-extrabold">حساب</h1>
        <p className="mt-1 text-ink-2">نام کاربری: <bdi className="font-semibold text-ink">{user.username}</bdi></p>

        <div className="mt-6 space-y-5">
          <section className="rounded-lg bg-paper p-5">
            <h2 className="text-lg font-bold">پشتیبان الگوها</h2>
            <p className="mt-1 text-ink-2">الگوها در حافظهٔ همین مرورگر هستند. پاک کردن داده‌های مرورگر آن‌ها را هم پاک می‌کند. برای بردن به دستگاه دیگر یا نگه‌داری، فایل بگیر.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn btn-main" onClick={backup} disabled={!docs.length}>گرفتن فایل پشتیبان</button>
              <button type="button" className="btn btn-line" onClick={syncServer} disabled={!docs.length}>ذخیره در سرور</button>
              <label className="btn btn-line cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                باز کردن فایل پشتیبان
                <input type="file" accept=".json,application/json" className="sr-only" onChange={restore} />
              </label>
            </div>
            {fileErr && <p role="alert" className="mt-3 text-bad">{fileErr}</p>}
          </section>

          <form onSubmit={rename} className="rounded-lg bg-paper p-5">
            <h2 className="text-lg font-bold">نام</h2>
            <div className="mt-3 flex gap-2">
              <input className="input" aria-label="نام" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn btn-line" disabled={!name.trim() || name.trim() === user.name}>ذخیره</button>
            </div>
          </form>

          <form onSubmit={pass} className="rounded-lg bg-paper p-5">
            <h2 className="text-lg font-bold">رمز</h2>
            <input type="text" className="hidden" autoComplete="username" value={user.username} readOnly />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="mb-1 block font-medium">رمز فعلی</span>
                <input className="input" type="password" dir="ltr" autoComplete="current-password" value={old} onChange={(e) => setOld(e.target.value)} />
              </label>
              <label className="block"><span className="mb-1 block font-medium">رمز تازه</span>
                <input className="input" type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
              </label>
            </div>
            {err && <p role="alert" className="mt-2 text-bad">{err}</p>}
            <button className="btn btn-line mt-4" disabled={busy || !old || !next}>عوض کردن رمز</button>
          </form>

          <section className="rounded-lg bg-paper p-5">
            <h2 className="text-lg font-bold">حذف حساب</h2>
            <p className="mt-1 text-ink-2">حساب و همهٔ الگوهایش از این مرورگر پاک می‌شود.</p>
            <button type="button" className="btn btn-line mt-4 text-bad hover:border-bad" onClick={() => setAsk(true)}>حذف حساب</button>
          </section>
        </div>
      </main>
      {ask && (
        <Confirm
          title="حساب حذف شود؟"
          body={`${fa(docs.length, 0)} الگو برای همیشه پاک می‌شود و برگشتی ندارد. اگر لازمشان داری اول فایل پشتیبان بگیر.`}
          action="حذف حساب و الگوها"
          onClose={() => setAsk(false)}
          onConfirm={() => {
            deleteUser(user.id);
            logout();
          }}
        />
      )}
    </>
  );
}
