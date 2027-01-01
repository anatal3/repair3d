import re, sys, zlib

data = open(sys.argv[1], "rb").read()
for m in re.finditer(rb"stream\r?\n", data):
    end = data.index(b"endstream", m.end())
    chunk = data[m.end():end]
    try:
        s = zlib.decompress(chunk).decode("latin1")
    except Exception:
        s = chunk.decode("latin1")
    for tok in ("Infinity", "NaN"):
        i = s.find(tok)
        if i >= 0:
            print(tok, "context:", repr(s[max(0, i - 160):i + 60]))
            break
