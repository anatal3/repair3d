import { type FormEvent, useId, useState } from "react";
import { DEFAULT_E, DEFAULT_M, DEFAULT_S } from "../core/fields";
import { useApp } from "../store/app";
import { type AuthError, ensureDefaultUser, hasUsers, signIn, signUp } from "../store/auth";
import { Thumb } from "../ui/Thumb";
import { Logo } from "../ui/TopBar";

export function AuthPage() {
  const { setUser } = useApp();
  const [mode, setMode] = useState<"in" | "up">(() => (hasUsers() ? "in" : "up"));
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = mode === "up" ? await signUp(name, username, password, remember) : await signIn(username, password, remember);
    setBusy(false);
    if ("error" in r) {
      setError(r.error);
      document.getElementById(`${id}-${r.error.field}`)?.focus();
    } else {
      setUser(r.user);
      window.location.hash = "#/";
    }
  };
  const guestEnter = () => {
    const u = ensureDefaultUser();
    setUser(u);
    window.location.hash = "#/";
  };
  const err = (f: AuthError["field"]) =>
    error?.field === f ? <p id={`${id}-${f}-e`} role="alert" className="mt-1.5 text-sm text-bad">{error.msg}</p> : null;
  const aria = (f: AuthError["field"]) => ({ id: `${id}-${f}`, "aria-invalid": error?.field === f, "aria-describedby": error?.field === f ? `${id}-${f}-e` : undefined });

  return (
    <main className="flex min-h-dvh flex-col bg-paper lg:grid lg:grid-cols-[minmax(380px,460px)_1fr]">
      <section className="flex flex-col px-5 py-6 sm:px-10 lg:py-10">
        <Logo />
        <div className="my-auto w-full max-w-sm py-8 lg:py-12">
          <h1 className="text-[28px] leading-[1.5] font-extrabold sm:text-[32px]">الگوکشی پیراهن مردانه مولر و زون</h1>
          <p className="mt-2 text-ink-2">تمام ۱۲ قطعهٔ پیراهن با فرمول‌های رسمی M. Müller &amp; Sohn، چاپ ۱:۱ روی A4، A3 یا دلخواه، کاملاً آفلاین.</p>

          <button type="button" className="btn btn-main mt-6 w-full" onClick={guestEnter}>
            ورود سریع به کارگاه مولر (سایز ۵۰ آماده)
          </button>

          <form onSubmit={submit} className="mt-6 space-y-4 border-t border-rule pt-5" noValidate>
            {mode === "up" && (
              <div>
                <label htmlFor={`${id}-name`} className="mb-1 block font-medium">نام</label>
                <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} {...aria("name")} />
                {err("name")}
              </div>
            )}
            <div>
              <label htmlFor={`${id}-username`} className="mb-1 block font-medium">نام کاربری</label>
              <input className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="auto" value={username} onChange={(e) => setUsername(e.target.value)} {...aria("username")} />
              {err("username")}
            </div>
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <label htmlFor={`${id}-password`} className="font-medium">رمز</label>
                <button type="button" className="-my-2 px-1 py-2 text-sm text-ink-2 underline underline-offset-4 hover:text-ink" onClick={() => setShow(!show)}>
                  {show ? "پنهان کن" : "نشان بده"}
                </button>
              </div>
              <input className="input" type={show ? "text" : "password"} dir="ltr" autoComplete={mode === "up" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} {...aria("password")} />
              {err("password")}
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input type="checkbox" className="check" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              روی این دستگاه وارد بمانم
            </label>
            <button type="submit" className="btn btn-line w-full" disabled={busy}>
              {busy ? "کمی صبر کن…" : mode === "up" ? "ساختن حساب جداگانه" : "ورود با حساب"}
            </button>
          </form>
          <p className="mt-4">
            {mode === "up" ? "حساب داری؟" : "حساب نداری؟"}{" "}
            <button type="button" className="px-1 py-2 font-semibold underline underline-offset-4" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); }}>
              {mode === "up" ? "وارد شو" : "بساز"}
            </button>
          </p>
        </div>
      </section>

      <section className="dots relative hidden flex-col overflow-hidden border-s border-rule lg:flex" aria-hidden="true">
        <div className="tape h-7 shrink-0" />
        <div className="flex flex-1 items-center justify-center p-10 xl:p-16">
          <Thumb m={DEFAULT_M} e={DEFAULT_E} s={DEFAULT_S} className="max-h-[78vh] w-full" draw />
        </div>
      </section>
    </main>
  );
}
