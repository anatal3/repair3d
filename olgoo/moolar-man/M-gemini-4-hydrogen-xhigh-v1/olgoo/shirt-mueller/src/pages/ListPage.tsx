import { useState } from "react";
import { COLLAR_SPECS } from "../core/fields";
import { fa, faDate, faRaw } from "../core/format";
import { useApp } from "../store/app";
import { Icon } from "../ui/Icon";
import { Thumb } from "../ui/Thumb";
import { TopBar } from "../ui/TopBar";

const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();

export function ListPage({ missing }: { missing?: boolean }) {
  const { docs, remove, duplicate } = useApp();
  const [q, setQ] = useState("");
  const list = [...docs]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((d) => norm(`${d.title} ${d.client} ${d.note}`).includes(norm(q.trim())));

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {missing && <p className="mb-6 rounded-md bg-warn-bg px-4 py-3 text-warn">این الگو پیدا نشد؛ شاید حذف شده باشد.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-extrabold">الگوهای پیراهن مردانه (روش مولر و زون)</h1>
            <p className="text-sm text-ink-2">الگوکشی ۱۲ قطعه روی خط خالص دوخت: پشت، یوک، جلو راست/چپ، سجاف، آستین، پلاکت برجی، مچ، پایه و برگردان یقه و جیب</p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            {docs.length > 1 && (
              <label className="relative flex-1 sm:w-64 sm:flex-none">
                <span className="sr-only">جست‌وجو</span>
                <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
                <input type="search" className="input pe-3 ps-10" placeholder="نام الگو یا مشتری" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
            )}
            <a href="#/new" className="btn btn-main"><Icon name="plus" />الگوی تازه</a>
          </div>
        </div>

        {docs.length === 0 ? (
          <div className="mt-8 rounded-lg bg-paper px-6 py-14 text-center">
            <p className="text-lg font-bold">هنوز الگویی نداری</p>
            <p className="mt-1 text-ink-2">سایز ۴۴ تا ۶۴ را انتخاب کن یا اندازه‌های بدن را بنویس تا تمام ۱۲ قطعه کشیده شوند.</p>
            <a href="#/new" className="btn btn-main mt-5"><Icon name="plus" />الگوی تازه</a>
          </div>
        ) : list.length === 0 ? (
          <p className="mt-10 text-center text-ink-2">الگویی با «{q}» پیدا نشد.</p>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((d) => (
              <li key={d.id} className="group flex flex-col overflow-hidden rounded-lg border border-rule bg-paper transition-colors hover:border-ink-2">
                <a href={`#/draft/${d.id}`} className="block flex-1 focus-visible:-outline-offset-2">
                  <div className="dots border-b border-rule p-4">
                    <Thumb m={d.m} e={d.e} s={d.s} className="h-40 w-full" />
                  </div>
                  <div className="px-4 pt-3">
                    <h2 className="truncate text-lg leading-8 font-bold">{d.title}</h2>
                    <p className="truncate text-ink-2">{d.client || "بدون نام مشتری"}</p>
                    <p className="num mt-1 text-sm text-muted">
                      سینه {faRaw(d.m.cg)}، کمر {faRaw(d.m.wg)}، گردن {faRaw(d.m.neck_girth)} · {COLLAR_SPECS[d.s.collarStyle].label}
                    </p>
                    <p className="num text-xs text-muted">
                      جدول {d.s.sizeChart}{d.s.tableSize ? ` (سایز ${fa(d.s.tableSize, 0)})` : ""} ·{" "}
                      {d.s.fit === "slim" ? "جذب" : d.s.fit === "loose" ? "آزاد" : "معمولی"}
                    </p>
                  </div>
                </a>
                <div className="flex items-center justify-between px-2 pt-1 pb-2">
                  <span className="px-2 text-sm text-muted">{faDate(d.updatedAt)}</span>
                  <span className="flex">
                    <a className="icon-btn" href={`#/edit/${d.id}`} aria-label={`ویرایش ${d.title}`} title="ویرایش"><Icon name="edit" /></a>
                    <button type="button" className="icon-btn" onClick={() => duplicate(d.id)} aria-label={`رونوشت از ${d.title}`} title="رونوشت"><Icon name="copy" /></button>
                    <button type="button" className="icon-btn hover:text-bad" onClick={() => remove(d.id)} aria-label={`حذف ${d.title}`} title="حذف"><Icon name="trash" /></button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
