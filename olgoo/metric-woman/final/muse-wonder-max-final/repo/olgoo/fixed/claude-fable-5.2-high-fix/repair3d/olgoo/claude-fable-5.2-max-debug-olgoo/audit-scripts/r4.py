import json, numpy as np, pypdfium2 as pdfium
meta = json.load(open('out/pj_meta.json')); D = {p['page']: p['dots'] for p in json.load(open('out/dots.json'))}; dpi = 300; px = dpi / 25.4; pdf = pdfium.PdfDocument('out/a5.pdf')
def dil(m, r=2):
    out = np.zeros_like(m)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            s = np.zeros_like(m); ys = slice(max(dy, 0), m.shape[0] + min(dy, 0)); yd = slice(max(-dy, 0), m.shape[0] + min(-dy, 0)); xs = slice(max(dx, 0), m.shape[1] + min(dx, 0)); xd = slice(max(-dx, 0), m.shape[1] + min(-dx, 0)); s[yd, xd] = m[ys, xs]; out |= s
    return out
tot = {'ink_pdfium': 0, 'ink_pdfjs': 0, 'only_pdfium': 0, 'only_pdfjs': 0, 'only_pdfium_near_dot': 0, 'only_pdfium_elsewhere': 0}
for m in meta:
    a = pdf[m['page'] - 1].render(scale=dpi / 72, grayscale=True).to_numpy(); a = a[:, :, 0] if a.ndim == 3 else a
    b = np.fromfile('out/pj_%d.bin' % m['page'], dtype=np.uint8).reshape(m['h'], m['w']); h = min(a.shape[0], b.shape[0]); w = min(a.shape[1], b.shape[1]); a = a[:h, :w]; b = b[:h, :w]
    A = a < 215; B = b < 215; ua = A & ~dil(b < 245); ub = B & ~dil(a < 245)
    ys, xs = np.nonzero(ua); near = 0
    if len(ys) and m['page'] in D:
        d = np.array(D[m['page']]) * px; dist = np.min(np.hypot(xs[:, None] - d[None, :, 0], ys[:, None] - d[None, :, 1]), axis=1); near = int((dist <= 1.2 * px).sum())
    tot['ink_pdfium'] += int(A.sum()); tot['ink_pdfjs'] += int(B.sum()); tot['only_pdfium'] += int(ua.sum()); tot['only_pdfjs'] += int(ub.sum()); tot['only_pdfium_near_dot'] += near; tot['only_pdfium_elsewhere'] += int(ua.sum()) - near
    print('page %d: ink px PDFium %d / pdf.js %d | only in PDFium %d (near a dot: %d) | only in pdf.js %d' % (m['page'], A.sum(), B.sum(), ua.sum(), near, ub.sum()))
print('TOTAL', json.dumps(tot)); print('dot area expected per dot (px): %.0f' % (np.pi * (0.75 * px) ** 2))
