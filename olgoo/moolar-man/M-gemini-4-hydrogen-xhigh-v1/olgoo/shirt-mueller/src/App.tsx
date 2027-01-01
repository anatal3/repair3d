import { useEffect, useState } from "react";
import { AccountPage } from "./pages/AccountPage";
import { AuthPage } from "./pages/AuthPage";
import { FormPage } from "./pages/FormPage";
import { ListPage } from "./pages/ListPage";
import { AppProvider, useApp } from "./store/app";
import { StudioPage } from "./studio/StudioPage";

function useHash(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => {
      setParts(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return parts;
}

function Routes() {
  const { user, docs } = useApp();
  const [page, id] = useHash();
  const doc = docs.find((d) => d.id === id);

  useEffect(() => {
    const name = !user
      ? "ورود"
      : page === "draft" || page === "edit"
        ? doc?.title
        : page === "new"
          ? "الگوی تازه"
          : page === "account"
            ? "حساب و پشتیبان"
            : "الگوهای پیراهن مردانه";
    document.title = name ? `${name} | پیراهن مولر` : "الگوکش پیراهن مردانه مولر";
  }, [user, page, doc?.title]);

  if (!user || page === "auth") return <AuthPage />;
  if (page === "new") return <FormPage key="new" />;
  if (page === "account") return <AccountPage />;
  if (page === "edit" && doc) return <FormPage key={doc.id} doc={doc} />;
  if (page === "draft" && doc) return <StudioPage key={doc.id} doc={doc} />;
  return <ListPage missing={!!page} />;
}

export default function App() {
  return (
    <AppProvider>
      <Routes />
      <p className="print-note">برای چاپ یک‌به‌یک از دکمهٔ «خروجی» فایل PDF بگیر. چاپ مستقیم صفحه مقیاس درستی ندارد.</p>
    </AppProvider>
  );
}
