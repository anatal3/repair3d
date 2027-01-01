import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import "./bootstrap.css";

const Studio = lazy(() => import("./App"));

function offlineAddress() {
  const configured = (window as Window & { __OLGOO_OFFLINE_URL__?: string })
    .__OLGOO_OFFLINE_URL__;
  return configured ?? new URL("./offline.html", window.location.href).href;
}

function StartupView({ error }: { error?: Error }) {
  const [notice, setNotice] = useState("");
  const recover = () => {
    try {
      const raw = window.localStorage.getItem("olgoo:shirt-mueller:v1");
      if (!raw) {
        setNotice("داده ذخیره‌شده‌ای در این مرورگر پیدا نشد.");
        return;
      }
      const url = URL.createObjectURL(
        new Blob([raw], { type: "application/json;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "olgoo-recovery.json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setNotice("نسخه خام داده‌ها بدون تغییر دریافت شد.");
    } catch {
      setNotice(
        "این پیش‌نمایش دسترسی به حافظه مرورگر ندارد. نسخه مستقل را باز کنید.",
      );
    }
  };

  return (
    <main className="olgoo-bootstrap" dir="rtl" aria-busy={!error}>
      <div className="olgoo-bootstrap-content">
        <div className="olgoo-bootstrap-brand">
          الگو
          <span />
        </div>
        <p className="olgoo-bootstrap-eyebrow">استودیوی پیراهن مردانه</p>
        <h1>{error ? "برنامه بارگذاری نشد" : "در حال آماده‌سازی میز الگو"}</h1>
        <p>
          {error
            ? "بارگذاری برنامه متوقف شد. پروژه‌ها و اندازه‌های ذخیره‌شده شما حذف نشده‌اند."
            : "اندازه‌ها، ابزار ترسیم و قطعات پیراهن در حال بارگذاری هستند."}
        </p>
        {!error && (
          <div
            className="olgoo-bootstrap-progress"
            role="status"
            aria-label="در حال بارگذاری"
          >
            <span />
          </div>
        )}
        <div className="olgoo-bootstrap-actions">
          {error && (
            <button type="button" onClick={() => window.location.reload()}>
              تلاش دوباره
            </button>
          )}
          <a href={offlineAddress()}>باز کردن نسخه مستقل</a>
          {error && (
            <button
              className="olgoo-bootstrap-secondary"
              type="button"
              onClick={recover}
            >
              دریافت پشتیبان داده‌ها
            </button>
          )}
        </div>
        {error && (
          <details className="olgoo-bootstrap-details">
            <summary>جزئیات خطا</summary>
            <pre dir="ltr">{error.message}</pre>
          </details>
        )}
        {notice && (
          <p className="olgoo-bootstrap-notice" role="status">
            {notice}
          </p>
        )}
        <small>
          بدون نیاز به حساب کاربری؛ اطلاعات شما روی دستگاه خودتان می‌ماند.
        </small>
      </div>
    </main>
  );
}

class StartupBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  render() {
    return this.state.error ? (
      <StartupView error={this.state.error} />
    ) : (
      this.props.children
    );
  }
}

export default function Bootstrap() {
  return (
    <StartupBoundary>
      <Suspense fallback={<StartupView />}>
        <Studio />
      </Suspense>
    </StartupBoundary>
  );
}
