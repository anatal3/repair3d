"use client";

import { useEffect, useState } from "react";
import { api, faNum, faDate, Card, Btn, Empty } from "@/components/ui";

interface TagStat {
  keyword: string;
  sites: number;
  totalHits: number;
}

interface WrongTag {
  id: number;
  keyword: string | null;
  domain: string | null;
  siteId: number | null;
  createdAt: string;
}

interface DictWord {
  id: number;
  word: string;
  normalized: string;
  category: string;
}

export default function TagsPage() {
  const [tagStats, setTagStats] = useState<TagStat[]>([]);
  const [wrongTags, setWrongTags] = useState<WrongTag[]>([]);
  const [dictTotal, setDictTotal] = useState(0);
  const [dictWords, setDictWords] = useState<DictWord[]>([]);
  const [newWord, setNewWord] = useState("");
  const [newCat, setNewCat] = useState("general");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const [t, d] = await Promise.all([api("/api/tags"), api("/api/dictionary?limit=100")]);
    setTagStats(t.tagStats);
    setWrongTags(t.wrongTags);
    setDictTotal(d.total);
    setDictWords(d.words);
  };

  useEffect(() => {
    load();
  }, []);

  const addWord = async () => {
    if (!newWord.trim()) return;
    try {
      await api("/api/dictionary", {
        method: "POST",
        body: JSON.stringify({ word: newWord.trim(), category: newCat }),
      });
      setNewWord("");
      setMsg("واژه به واژه‌نامه اضافه شد.");
      await load();
    } catch (e) {
      setMsg(`خطا: ${String(e)}`);
    }
  };

  const removeWord = async (id: number) => {
    await api("/api/dictionary", { method: "DELETE", body: JSON.stringify({ id }) });
    await load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">برچسب‌ها و واژه‌نامه</h1>
      {msg && (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-zinc-300">
          {msg}
        </div>
      )}

      <Card title={`واژه‌نامهٔ Aho-Corasick (${faNum(dictTotal)} واژهٔ فعال)`}>
        <p className="text-xs text-zinc-500 mb-3 leading-relaxed">
          خودکار (automaton) روی واژه‌نامهٔ ذخیره‌شده در پایگاه داده ساخته می‌شود و برای بارگذاری
          فوری در حافظه نگه داشته می‌شود. نرمال‌سازی فارسی: ي→ی، ك→ک، نیم‌فاصله. بدون مدل هوش
          مصنوعی محلی.
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          <input
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addWord()}
            placeholder="واژهٔ جدید (فارسی یا انگلیسی)"
            className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm flex-1 min-w-52"
          />
          <input
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="دسته"
            className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm w-32"
          />
          <Btn variant="primary" onClick={addWord}>
            افزودن
          </Btn>
        </div>
        <div className="flex flex-wrap gap-1 max-h-48 overflow-y-auto">
          {dictWords.map((w) => (
            <span
              key={w.id}
              className="inline-flex items-center gap-1 bg-zinc-800 border border-zinc-700 rounded-full px-2 py-0.5 text-xs"
            >
              {w.word}
              <span className="text-zinc-500">{w.category}</span>
              <button
                onClick={() => removeWord(w.id)}
                className="text-red-400 hover:text-red-300"
                title="غیرفعال‌سازی"
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card title="پرکاربردترین برچسب‌ها">
          {tagStats.length === 0 ? (
            <Empty text="هنوز برچسبی ثبت نشده است. خزش انجام دهید تا سایت‌ها برچسب بخورند." />
          ) : (
            <div className="flex flex-wrap gap-2">
              {tagStats.map((t) => (
                <span
                  key={t.keyword}
                  className="bg-teal-950/60 border border-teal-800 text-teal-300 rounded-full px-3 py-1 text-sm"
                >
                  #{t.keyword}
                  <span className="text-teal-500 text-xs mr-1">{faNum(t.sites)} سایت</span>
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card title="برچسب‌های اشتباه (سرکوب دائمی)">
          {wrongTags.length === 0 ? (
            <Empty text="موردی ثبت نشده است." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                    <th className="text-right py-2 px-2">برچسب</th>
                    <th className="text-right py-2 px-2">دامنه</th>
                    <th className="text-right py-2 px-2">زمان</th>
                  </tr>
                </thead>
                <tbody>
                  {wrongTags.map((w) => (
                    <tr key={w.id} className="border-b border-zinc-900">
                      <td className="py-2 px-2 text-red-300">#{w.keyword}</td>
                      <td className="py-2 px-2 text-zinc-400" dir="ltr">
                        {w.domain ?? "—"}
                      </td>
                      <td className="py-2 px-2 text-zinc-500 text-xs">{faDate(w.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-zinc-500 mt-3">
            «برچسب اشتباه» آن برچسب را برای آن URL یا دامنه برای همیشه سرکوب می‌کند.
            «حذف» هم برای همیشه می‌ماند و سایت حذف‌شده هرگز برنمی‌گردد.
          </p>
        </Card>
      </div>
    </div>
  );
}
