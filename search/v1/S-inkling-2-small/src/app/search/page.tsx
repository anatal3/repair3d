import SearchClient from "./SearchClient";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><SearchIcon /> جستجوی عمیق اینترانت</h1>
        <p className="mt-1 text-[.8rem] text-[#a8a698]">فقط عبارت را می‌نویسید — نه پیشنهاد، نه «منظور شما…؟». اول نمایهٔ محلی پاسخ می‌دهد؛ بعد سایت‌ها را یکی‌یکی می‌خوانید تا عمق لازم.</p>
      </div>
      <SearchClient initialTerm={(q ?? "").slice(0, 200)} />
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="text-amber-400" aria-hidden>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
      <path d="m21 21-4.35-4.35" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
