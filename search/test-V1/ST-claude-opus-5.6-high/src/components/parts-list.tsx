"use client";

import { useState } from "react";
import type { Part, Summary } from "@/lib/analysis";

const EVIDENCE = { VERIFIED: "اجرا شد", READ: "فقط کد خوانده شد", CLAIMED: "فقط ادعای سازنده" };

export function PartsList({ parts, components }: { parts: Part[]; components: Summary["components"] }) {
  const [chosen, setChosen] = useState("");
  const shown = chosen ? parts.filter((part) => part.component === chosen) : parts;
  const title = (key: string) => components.find((component) => component.key === key)?.title ?? key;
  return (
    <>
      <label className="mt-6 flex w-fit items-center gap-3 text-sm">
        بخش
        <select value={chosen} onChange={(event) => setChosen(event.target.value)} className="rounded-md border border-line bg-white px-3 py-2 focus-visible:outline-2 focus-visible:outline-accent">
          <option value="">همه‌ی بخش‌ها</option>
          {components.filter(({ key }) => parts.some((part) => part.component === key)).map(({ key, title: name }) => (
            <option key={key} value={key}>{name}</option>
          ))}
        </select>
      </label>
      <ul className="mt-6">
        {shown.map((part) => (
          <li key={part.name + part.source} className="grid gap-x-8 gap-y-2 border-t border-line py-5 md:grid-cols-[1fr_18rem]">
            <div>
              <h2 className="font-bold">{part.name}</h2>
              <p className="mt-1 leading-7 text-muted">{part.note}</p>
              <ul dir="ltr" className="mt-2 text-left font-mono text-xs leading-6">
                {part.paths.map((path) => <li key={path} className="break-all">{part.source}/{path}</li>)}
              </ul>
            </div>
            <dl className="grid h-fit grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">بخش</dt><dd>{title(part.component)}</dd>
              <dt className="text-muted">امتیاز</dt><dd>{part.score.toLocaleString("fa-IR")} از ۵</dd>
              <dt className="text-muted">جداسازی</dt><dd>{part.extraction}</dd>
              <dt className="text-muted">شاهد</dt><dd>{EVIDENCE[part.evidence]}</dd>
              <dt className="text-muted">وابستگی</dt><dd><bdi dir="ltr">{part.dependencies.join(", ") || "stdlib"}</bdi></dd>
              <dt className="text-muted">مجوز</dt><dd>{part.license}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
