import { getParts } from "@/lib/store";

export const dynamic = "force-dynamic";

function evBadge(ev: string): string {
  if (ev === "VERIFIED") return "bg-emerald-600 text-white";
  if (ev === "READ") return "bg-sky-600 text-white";
  return "bg-stone-400 text-white";
}

export default async function ComponentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const fComp = q.comp ?? "";
  const fExt = q.ext ?? "";
  const all = await getParts();
  const rows = all.filter(
    (p) => (!fComp || p.component === fComp) && (!fExt || p.extraction === fExt),
  );
  const comps = [...new Set(all.map((p) => p.component))].sort();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-extrabold">components.json — قطعات قابل‌استفاده مجدد ({rows.length})</h1>
        <p className="mt-2 text-sm leading-7 text-stone-600">
          هر سطر: پوشه مبدأ، مسیرها، مؤلفه، نمره، وابستگی، لایسنس، دشواری استخراج، سطح شواهد.
          لایسنس‌ها «نامشخص» ثبت شده‌اند چون هیچ پیاده‌سازی فایل LICENSE ندارد — قبل از مونتاژ باید تعیین تکلیف شود.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <a href="/components" className={`rounded-lg px-3 py-1.5 font-bold ${!fComp && !fExt ? "bg-stone-950 text-amber-400" : "bg-stone-100"}`}>همه</a>
          {comps.map((c) => (
            <a key={c} href={`/components?comp=${c}`} className={`rounded-lg px-3 py-1.5 font-bold ${fComp === c ? "bg-stone-950 text-amber-400" : "bg-stone-100"}`}>مؤلفه {c}</a>
          ))}
          <span className="mx-1 text-stone-300">|</span>
          {(["standalone", "adapter", "coupled"] as const).map((e) => (
            <a key={e} href={`/components?ext=${e}${fComp ? `&comp=${fComp}` : ""}`} className={`mono rounded-lg px-3 py-1.5 text-xs ${fExt === e ? "bg-stone-950 text-amber-400" : "bg-stone-100"}`}>{e}</a>
          ))}
          <a href="/api/docs/components" className="mr-auto rounded-lg bg-stone-950 px-3 py-1.5 font-bold text-amber-400">دانلود JSON خام</a>
        </div>
      </section>
      <section className="space-y-3">
        {rows.map((p) => (
          <div key={p.id} className="rounded-2xl bg-white p-5 text-sm leading-7 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <a href={`/impl/${p.implSlug}`} className="mono text-xs font-bold text-amber-700 underline">{p.implSlug}</a>
              <b>مؤلفه {p.component}</b>
              <span className="rounded-full bg-stone-950 px-2 py-0.5 text-xs font-bold text-amber-400">نمره {p.score}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${evBadge(p.evidence)}`}>{p.evidence}</span>
              <span className="mono rounded-full bg-stone-100 px-2 py-0.5 text-xs">{p.extraction}</span>
            </div>
            <p className="mono mt-2 text-xs">{p.paths}</p>
            <p className="mt-1"><b>وابستگی:</b> {p.deps || "—"} | <b>لایسنس:</b> {p.license}</p>
            <p className="mt-1 text-stone-600">{p.reason}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
