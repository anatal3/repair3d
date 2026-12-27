import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

function rosette(g: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number, a: string, b: string) {
  g.fillStyle = a;
  for (let i = 0; i < petals; i++) {
    const an = (i / petals) * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(an) * r * 0.55, y + Math.sin(an) * r * 0.55, r * 0.45, r * 0.2, an, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = b;
  g.beginPath();
  g.arc(x, y, r * 0.28, 0, Math.PI * 2);
  g.fill();
}

/** Woven wool: fine grain, a quiet motif, embroidery only along the hem (no side seam). */
export function clothTexture(base: string, gold: string): THREE.CanvasTexture {
  return canvasTex(`cloth2:${base}:${gold}`, 512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // two-tone weave, kept subtle so it reads as cloth rather than a print
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
      g.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 3) {
      g.fillStyle = 'rgba(0,0,0,0.035)';
      g.fillRect(x, 0, 1, h);
    }
    g.globalAlpha = 0.14;
    for (let x = 48; x < w; x += 86) for (let y = 70; y < h - 90; y += 96) rosette(g, x, y, 11, 8, gold, '#fff4d8');
    g.globalAlpha = 1;
    // hem band only — a side band becomes a vertical zipper once the cloth wraps
    g.fillStyle = gold;
    g.fillRect(0, h - 46, w, 5);
    g.fillRect(0, h - 14, w, 4);
    for (let x = 18; x < w; x += 52) rosette(g, x, h - 30, 12, 8, gold, '#6e241c');
  });
}

/** Hand-drawn style Persian carpet. */
export function carpetTexture(): THREE.CanvasTexture {
  return canvasTex('carpet', 768, 1024, (g, w, h) => {
    const frame = (i: number, col: string) => {
      g.fillStyle = col;
      g.fillRect(i, i, w - i * 2, h - i * 2);
    };
    frame(0, '#3a1611');
    frame(14, '#c9a35c');
    frame(24, '#1d2c4d');
    for (let x = 62; x < w - 40; x += 58) {
      rosette(g, x, 62, 22, 8, '#c9a35c', '#8f261c');
      rosette(g, x, h - 62, 22, 8, '#c9a35c', '#8f261c');
    }
    for (let y = 120; y < h - 90; y += 58) {
      rosette(g, 62, y, 22, 8, '#c9a35c', '#8f261c');
      rosette(g, w - 62, y, 22, 8, '#c9a35c', '#8f261c');
    }
    frame(100, '#c9a35c');
    frame(108, '#86231b');
    for (let x = 140; x < w - 120; x += 46) for (let y = 140; y < h - 120; y += 46) rosette(g, x, y, 10, 4, 'rgba(232,200,130,0.45)', '#1d2c4d');
    const cx = w / 2, cy = h / 2;
    for (const [r, col] of [[210, '#c9a35c'], [196, '#1d2c4d'], [140, '#e3cf9e'], [128, '#86231b']] as [number, string][]) {
      g.fillStyle = col;
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const rr = r * (1 + 0.09 * Math.cos(a * 16));
        g.lineTo(cx + Math.cos(a) * rr * 0.86, cy + Math.sin(a) * rr * 1.15);
      }
      g.fill();
    }
    rosette(g, cx, cy, 100, 12, '#e3cf9e', '#1d2c4d');
    rosette(g, cx, cy, 46, 8, '#c9a35c', '#86231b');
  });
}

export function mapTexture(): THREE.CanvasTexture {
  return canvasTex('map', 1024, 768, (g, w, h) => {
    const grad = g.createRadialGradient(512, 384, 80, 512, 384, 640);
    grad.addColorStop(0, '#ecd9ab');
    grad.addColorStop(1, '#9a7442');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = 'rgba(80,50,20,0.06)';
      g.fillRect((i * 389) % w, (i * 211) % h, 2 + (i % 5), 2);
    }
    g.strokeStyle = '#4e2f16';
    g.lineWidth = 7;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.lineWidth = 2;
    g.strokeRect(40, 40, w - 80, h - 80);
    const peak = (x: number, y: number, s: number) => {
      g.fillStyle = '#a9844f';
      g.beginPath();
      g.moveTo(x - s, y);
      g.lineTo(x, y - s * 1.15);
      g.lineTo(x + s, y);
      g.fill();
      g.stroke();
    };
    g.lineWidth = 3;
    for (let i = 0; i < 9; i++) peak(140 + i * 52, 300 + Math.sin(i * 2) * 20, 30);
    peak(345, 318, 66);
    g.strokeStyle = '#2c6377';
    g.lineWidth = 16;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(790, 60);
    g.bezierCurveTo(720, 250, 850, 450, 730, 710);
    g.stroke();
    g.setLineDash([22, 16]);
    g.strokeStyle = '#8b261d';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(345, 250);
    g.quadraticCurveTo(560, 120, 775, 340);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#35200d';
    g.textAlign = 'center';
    g.direction = 'rtl';
    g.font = 'bold 64px Vazirmatn, Tahoma, sans-serif';
    g.fillText('ایران', 270, 520);
    g.fillText('توران', 900, 250);
    g.font = 'bold 34px Vazirmatn, Tahoma, sans-serif';
    g.fillText('دماوند', 345, 370);
    g.fillStyle = '#174a5e';
    g.fillText('رود جیحون', 660, 600);
  });
}

export function bannerTexture(side: 'iran' | 'turan'): THREE.CanvasTexture {
  return canvasTex('banner:' + side, 256, 512, (g, w, h) => {
    g.fillStyle = side === 'iran' ? '#8f1d20' : '#23282e';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9ad52';
    g.lineWidth = 12;
    g.strokeRect(14, 14, w - 28, h - 28);
    if (side === 'iran') {
      rosette(g, w / 2, 190, 82, 16, '#efc663', '#1f3f66');
      for (let y = 330; y < 470; y += 56) for (let x = 56; x < w; x += 72) rosette(g, x, y, 24, 6, '#efc663', '#2d6a58');
    } else {
      g.fillStyle = '#c89348';
      g.beginPath();
      g.arc(w / 2, 190, 70, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#23282e';
      g.beginPath();
      g.arc(w / 2 + 28, 170, 60, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#c89348';
      g.beginPath();
      for (let x = 30; x <= w - 30; x += 28) g.lineTo(x, x % 56 === 30 ? 330 : 390);
      g.stroke();
    }
  });
}

export function shieldTexture(side: 'iran' | 'turan'): THREE.CanvasTexture {
  return canvasTex('shield:' + side, 512, 512, (g, w) => {
    const c = w / 2;
    const disc = (r: number, col: string) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.fill();
    };
    disc(256, '#8a6a34');
    disc(236, side === 'iran' ? '#7e241c' : '#2e3236');
    disc(150, '#b18a45');
    disc(138, side === 'iran' ? '#21395c' : '#4a3a28');
    rosette(g, c, c, 120, 12, '#d9b46a', '#8a6a34');
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      g.fillStyle = '#e0c080';
      g.beginPath();
      g.arc(c + Math.cos(a) * 192, c + Math.sin(a) * 192, 12, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(30,20,10,0.45)';
    g.lineWidth = 3;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.moveTo((i * 131) % w, (i * 71) % w);
      g.lineTo(((i * 131) % w) + 40, ((i * 71) % w) + 12);
      g.stroke();
    }
  });
}

export function featherTexture(tint: string): THREE.CanvasTexture {
  return canvasTex('feather:' + tint, 256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = tint;
    g.beginPath();
    g.moveTo(4, h);
    g.lineTo(w * 0.42, 14);
    g.lineTo(w - 22, 4);
    g.lineTo(w - 2, h);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(70,45,25,0.55)';
    for (let x = 0; x < w; x += 7) {
      g.lineWidth = x % 42 < 14 ? 4 : 1;
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 30, 0);
      g.globalCompositeOperation = 'source-atop';
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  });
}

export function puffTexture(): THREE.CanvasTexture {
  return canvasTex('puff', 128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
}
