import json, numpy as np
try:
    import pymupdf as f
except Exception:
    import fitz as f
K = 72 / 25.4
info = json.load(open('out/raster.json'))
def runs(v, thr=128):
    d = np.where(v < thr)[0]
    if len(d) == 0: return []
    g = np.split(d, np.where(np.diff(d) > 1)[0] + 1)
    return [(int(x[0]), int(x[-1])) for x in g]
def clip_gray(page, x0, y0, x1, y1, dpi):
    s = dpi / 72
    pix = page.get_pixmap(matrix=f.Matrix(s, s), colorspace=f.csGRAY, alpha=False, clip=f.Rect(x0 * K, y0 * K, x1 * K, y1 * K))
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width), pix.x, pix.y
for name, (qx, qy) in [('out/a5.pdf', (24, 30)), ('out/a5_raw.pdf', (24, 30)), ('out/letter.pdf', ((215.9 - 210) / 2 + 15, 164)), ('out/a4.pdf', (15, 164))]:
    doc = f.open(name)
    sizes = sorted(set((round(p.rect.width / K, 3), round(p.rect.height / K, 3)) for p in doc))
    dpi = 1200; pxmm = dpi / 25.4
    a, ox, oy = clip_gray(doc[0], qx - 4, qy - 4, qx + 104, qy + 104, dpi)
    row = a[int(round((qy + 25) * pxmm)) - oy]; col = a[:, int(round((qx + 15) * pxmm)) - ox]
    rr = runs(row); cc = runs(col)
    w = ((rr[-1][0] + rr[-1][1]) / 2 - (rr[0][0] + rr[0][1]) / 2) / pxmm; hgt = ((cc[-1][0] + cc[-1][1]) / 2 - (cc[0][0] + cc[0][1]) / 2) / pxmm
    lw = (rr[0][1] - rr[0][0] + 1) / pxmm
    print(name, 'pages', len(doc), 'sizes(mm)', sizes, '| MuPDF raster square: width %.3f mm, height %.3f mm, line %.2f mm (1 px = %.3f mm)' % (w, hgt, lw, 1 / pxmm))
for name in [info['file'], info['raw']]:
    doc = f.open(name); page = doc[info['tilePage'] - 1]; dpi = 600; pxmm = dpi / 25.4; res = []
    for (x, y) in info['dots']:
        a, ox, oy = clip_gray(page, x - 1.5, y - 1.5, x + 1.5, y + 1.5, dpi)
        cy = int(round(y * pxmm)) - oy; cx = int(round(x * pxmm)) - ox
        yy, xx = np.ogrid[:a.shape[0], :a.shape[1]]; m = (yy - cy) ** 2 + (xx - cx) ** 2 <= (0.6 * pxmm) ** 2
        res.append(float((a[m] < 160).mean()))
    print(name, 'tile page', info['tilePage'], 'dots', len(res), 'filled fraction within r=0.6mm: min %.2f max %.2f' % (min(res), max(res)) if res else 'no dots')
