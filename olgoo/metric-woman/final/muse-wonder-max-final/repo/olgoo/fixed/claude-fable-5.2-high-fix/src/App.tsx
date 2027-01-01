import { Component, type ReactNode, useEffect, useState } from "react";
import PatternApp from "../repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/App";
import { ReportView } from "./ReportView";

type View = "report" | "app";

/** اگر برنامهٔ جاسازی‌شده خطا بدهد، گزارش از کار نمی‌افتد */
class Guard extends Component<{ children: ReactNode; onBack: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <p className="text-lg font-bold">برنامه در این مرورگر باز نشد.</p>
        <p className="mt-2 text-ink-2">فایل zip را از صفحهٔ گزارش بگیر و برنامه را جدا اجرا کن.</p>
        <button type="button" className="btn btn-main mt-5" onClick={this.props.onBack}>بازگشت به گزارش</button>
      </div>
    );
  }
}

export default function App() {
  const [view, setView] = useState<View>("report");

  useEffect(() => {
    if (view === "report") document.title = "گزارش نهایی بازبینی | الگوکش متریک";
    window.scrollTo(0, 0);
  }, [view]);

  if (view === "app") {
    return (
      <Guard onBack={() => setView("report")}>
        <PatternApp />
        <button
          type="button"
          onClick={() => setView("report")}
          className="fixed bottom-3 left-3 z-40 flex min-h-11 items-center gap-2 rounded-full border border-ink bg-tape px-4 text-[14px] font-bold text-ink shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span aria-hidden="true">→</span>
          بازگشت به گزارش
        </button>
      </Guard>
    );
  }
  return <ReportView onOpenApp={() => setView("app")} />;
}
