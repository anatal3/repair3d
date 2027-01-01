"""The upload dropped every *.gz dictionary. One shared stand-in (S-claude-opus-5.6-xhigh/offline_bundle/dictionary.tsv), in each project's own format."""
import gzip
src = [l.rstrip("\n").split("\t") for l in open("/tmp/work/run/O56X/offline_bundle/dictionary.tsv", encoding="utf8")]
src = [(p, t) for _, p, t in (r for r in src if len(r) == 3) if 1 < len(p) < 80]
def write(path, fmt):
    with gzip.open(path, "wt", encoding="utf8", compresslevel=1) as f:
        seen = set()
        for p, t in src:
            if p not in seen:
                seen.add(p); f.write(fmt(p, t) + "\n")
    print(path, len(seen))
R = "/tmp/work/run/"
write(R + "O56M1/engine/data/dictionary.tsv.gz", lambda p, t: f"{p}\t{t}\tword\t1.0")
write(R + "O56M3/engine/seed/dictionary.tsv.gz", lambda p, t: f"{p}\t{t}\tword\t1.0")
write(R + "O56M4/data/dictionary/terms.tsv.gz", lambda p, t: f"{p}\t60\t{'' if p == t else t}")
for k in ("F52H", "O56M2"):
    write(R + k + "/engine/seed/dictionary.tsv.gz", lambda p, t: f"{p}\tname\t0.8")
