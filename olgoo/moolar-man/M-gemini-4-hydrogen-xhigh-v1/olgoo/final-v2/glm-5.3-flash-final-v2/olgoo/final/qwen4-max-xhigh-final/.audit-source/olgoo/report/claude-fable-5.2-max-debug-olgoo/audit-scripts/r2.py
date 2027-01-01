import json, numpy as np
try:
    import pymupdf as f
except Exception:
    import fitz as f
K = 72 / 25.4; D = json.load(open('out/dots.json')); doc = f.open('out/a5.pdf'); dpi = 600; px = dpi / 25.4; res = {'dots': [], 'ctrl': []}
def frac(page, x, y):
    s = dpi / 72; pix = page.get_pixmap(matrix=f.Matrix(s, s), colorspace=f.csGRAY, alpha=False, clip=f.Rect((x - 1.5) * K, (y - 1.5) * K, (x + 1.5) * K, (y + 1.5) * K)); a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
    cy = int(round(y * px)) - pix.y; cx = int(round(x * px)) - pix.x; yy, xx = np.ogrid[:a.shape[0], :a.shape[1]]; m = (yy - cy) ** 2 + (xx - cx) ** 2 <= (0.6 * px) ** 2; return float((a[m] < 160).mean())
for p in D:
    for (x, y) in p['dots']: res['dots'].append(round(frac(doc[p['page'] - 1], x, y), 2))
    for (x, y) in p['ctrl']: res['ctrl'].append(round(frac(doc[p['page'] - 1], x, y), 2))
print('MuPDF  dots:', res['dots']); print('MuPDF  ctrl (plain 0.5mm line):', res['ctrl'])
