// Optional, run BEFORE the shutdown: enrich data/dictionary/fa-enriched.txt from Hugging Face
// Persian NER / news datasets via the datasets-server rows API (no model, no runtime cost).
// Usage: HF_DATASETS="HooshvareLab/persian-ner-arman,masoudmarandi/persian-datasets" node scripts/enrich-dictionary.mjs
import fs from "node:fs";
const datasets = (process.env.HF_DATASETS ?? "PartAI/Persian-NER,persiannlp/parsinlu_entailment").split(",").map((s) => s.trim()).filter(Boolean);
const out = new Map();
const addEntity = (tokens, tags) => {
  let cur = [];
  const flush = () => { if (cur.length) { const t = cur.join(" "); if (t.length >= 3 && t.length <= 40) out.set(t, (out.get(t) ?? 0) + 1); } cur = []; };
  tokens.forEach((tok, i) => { const tag = String(tags[i] ?? "O"); if (tag === "O" || tag === "0") flush(); else { if (tag.startsWith("B")) flush(); cur.push(tok); } });
  flush();
};
for (const ds of datasets) {
  for (let offset = 0; offset < 20000; offset += 100) {
    const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(ds)}&config=default&split=train&offset=${offset}&length=100`;
    const res = await fetch(url).catch(() => null);
    if (!res || !res.ok) break;
    const j = await res.json();
    for (const r of j.rows ?? []) {
      const row = r.row ?? {};
      const tokens = row.tokens ?? row.words;
      const tags = row.ner_tags ?? row.tags ?? row.labels;
      if (Array.isArray(tokens) && Array.isArray(tags)) addEntity(tokens, tags);
    }
    if (!j.rows?.length) break;
  }
}
const lines = Array.from(out.entries()).filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 50000).map(([t]) => t);
fs.writeFileSync("data/dictionary/fa-enriched.txt", "# auto-generated from Hugging Face NER datasets (entities seen >= 3 times)\n" + lines.join("\n") + "\n");
console.log(`wrote ${lines.length} entries to data/dictionary/fa-enriched.txt`);
