import json, numpy as np, pypdfium2 as pdfium
D = json.load(open('out/dots.json')); dpi = 600; px = dpi / 25.4
def runs(v, thr=128):
    d = np.where(v < thr)[0]
    if len(d) == 0: return []
    g = np.split(d, np.where(np.diff(d) > 1)[0] + 1); return [(int(x[0]), int(x[-1])) for x in g]
def gray(pdf, n):
    bm = pdf[n].render(scale=dpi / 72, grayscale=True); a = bm.to_numpy(); return a[:, :, 0] if a.ndim == 3 else a
print('pypdfium2', pdfium.PYPDFIUM_INFO, '| PDFium', pdfium.PDFIUM_INFO)
for name, (qx, qy) in [('out/a5.pdf', (24, 30)), ('out/a5_raw.pdf', (24, 30)), ('out/chrome_a5.pdf', (24, 30)), ('out/letter.pdf', ((215.9 - 210) / 2 + 15, 164)), ('out/a4.pdf', (15, 164))]:
    pdf = pdfium.PdfDocument(name); w, h = pdf[0].get_size(); a = gray(pdf, 0)
    row = a[int(round((qy + 25) * px))]; col = a[:, int(round((qx + 15) * px))]
    rr = [r for r in runs(row) if qx - 3 < r[0] / px < qx + 103]; cc = [r for r in runs(col) if qy - 3 < r[0] / px < qy + 103]
    W = ((rr[-1][0] + rr[-1][1]) / 2 - (rr[0][0] + rr[0][1]) / 2) / px; H = ((cc[-1][0] + cc[-1][1]) / 2 - (cc[0][0] + cc[0][1]) / 2) / px
    print(name, 'pages', len(pdf), 'page1 size mm %.3f x %.3f' % (w * 25.4 / 72, h * 25.4 / 72), '| PDFium raster square %.3f x %.3f mm (1 px = %.3f mm)' % (W, H, 1 / px))
pdf = pdfium.PdfDocument('out/a5.pdf'); dots = []; ctrl = []
def frac(a, x, y):
    cy = int(round(y * px)); cx = int(round(x * px)); R = int(np.ceil(0.6 * px)); sub = a[cy - R:cy + R + 1, cx - R:cx + R + 1]; yy, xx = np.ogrid[-R:R + 1, -R:R + 1]; m = yy ** 2 + xx ** 2 <= (0.6 * px) ** 2; return round(float((sub[m] < 160).mean()), 2)
for p in D:
    a = gray(pdf, p['page'] - 1)
    for (x, y) in p['dots']: dots.append(frac(a, x, y))
    for (x, y) in p['ctrl']: ctrl.append(frac(a, x, y))
print('PDFium dots:', dots); print('PDFium ctrl (plain 0.5mm line):', ctrl)
