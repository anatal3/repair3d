import * as THREE from 'three';

type G = CanvasRenderingContext2D;
const cache = new Map<string, THREE.CanvasTexture>();

function make(key: string, w: number, h: number, draw: (g: G) => void, data = false): THREE.CanvasTexture {
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  if (!data) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

/** eight pointed star of Persian tile work */
function star(g: G, x: number, y: number, r: number, fill: string, core?: string) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const k = i % 2 ? r * 0.7 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
  g.fill();
  if (core) {
    g.fillStyle = core;
    g.beginPath();
    g.arc(x, y, r * 0.34, 0, Math.PI * 2);
    g.fill();
  }
}

/** the curled drop (boteh) of Persian textiles */
function boteh(g: G, x: number, y: number, s: number, flip: number, line: string, fill: string) {
  g.save();
  g.translate(x, y);
  g.scale(flip * s, s);
  const path = (k: number) => {
    g.beginPath();
    g.moveTo(0, 20 * k);
    g.bezierCurveTo(-18 * k, 20 * k, -19 * k, -3 * k, -6 * k, -12 * k);
    g.bezierCurveTo(2 * k, -18 * k, 12 * k, -16 * k, 13 * k, -27 * k);
    g.bezierCurveTo(21 * k, -14 * k, 19 * k, -2 * k, 14 * k, 8 * k);
    g.bezierCurveTo(10 * k, 17 * k, 6 * k, 20 * k, 0, 20 * k);
  };
  path(1);
  g.lineWidth = 2.4;
  g.strokeStyle = line;
  g.stroke();
  path(0.62);
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

function weave(g: G, w: number, h: number) {
  for (let y = 0; y < h; y += 3) {
    g.fillStyle = y % 6 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)';
    g.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    g.fillStyle = 'rgba(0,0,0,0.05)';
    g.fillRect(x, 0, 1, h);
  }
}

/** repeating border of stars between gold threads, drawn across [y, y + h] */
function border(g: G, w: number, y: number, h: number, gold: string, dark: string) {
  g.fillStyle = dark;
  g.fillRect(0, y, w, h);
  g.fillStyle = gold;
  g.fillRect(0, y, w, h * 0.09);
  g.fillRect(0, y + h * 0.91, w, h * 0.09);
  g.fillRect(0, y + h * 0.16, w, h * 0.03);
  g.fillRect(0, y + h * 0.81, w, h * 0.03);
  const step = 64;
  for (let x = 0; x <= w; x += step) {
    star(g, x, y + h / 2, h * 0.25, gold, dark);
    g.fillStyle = gold;
    g.beginPath();
    g.moveTo(x + step / 2, y + h * 0.3);
    g.lineTo(x + step / 2 + h * 0.13, y + h / 2);
    g.lineTo(x + step / 2, y + h * 0.7);
    g.lineTo(x + step / 2 - h * 0.13, y + h / 2);
    g.fill();
  }
}

/** robe and cloak fabric: scattered boteh with a rich hem (bottom of the canvas = bottom of the garment) */
export function brocade(base: string, gold = '#d2a44e'): THREE.CanvasTexture {
  return make(`brocade:${base}:${gold}`, 512, 512, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    weave(g, 512, 512);
    const light = '#' + new THREE.Color(base).lerp(new THREE.Color('#f3dcae'), 0.3).getHexString();
    const shade = '#' + new THREE.Color(base).multiplyScalar(0.55).getHexString();
    // an ogee lattice with a boteh in every cell
    g.strokeStyle = shade;
    g.lineWidth = 5;
    for (let x = 0; x <= 512; x += 512 / 3)
      for (const s of [-1, 1]) {
        g.beginPath();
        for (let y = 0; y <= 420; y += 10) g.lineTo(x + s * Math.sin((y / 140) * Math.PI) * 74, y);
        g.stroke();
      }
    for (let row = 0; row < 3; row++)
      for (let col = 0; col <= 3; col++) {
        const x = col * (512 / 3) + (row % 2 ? 0 : 256 / 3), y = 74 + row * 140;
        g.globalAlpha = 0.6;
        boteh(g, x, y, 1.55, row % 2 ? -1 : 1, light, shade);
        g.globalAlpha = 0.4;
        star(g, x, y + 4, 9, gold);
        star(g, x + 256 / 3, y + 70, 7, gold);
      }
    g.globalAlpha = 1;
    border(g, 512, 420, 72, gold, '#3b1a17');
    g.fillStyle = gold;
    for (let x = 0; x < 512; x += 16) {
      g.beginPath();
      g.moveTo(x, 498);
      g.lineTo(x + 8, 510);
      g.lineTo(x + 16, 498);
      g.fill();
    }
  });
}

/** narrow woven strip for bands, brims and sashes (tiles along u) */
export function trimStrip(base: string, gold = '#d8ab52'): THREE.CanvasTexture {
  return make(`strip:${base}:${gold}`, 512, 64, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 64);
    weave(g, 512, 64);
    g.fillStyle = gold;
    g.fillRect(0, 5, 512, 4);
    g.fillRect(0, 55, 512, 4);
    for (let x = 16; x < 512; x += 32) {
      star(g, x, 32, 12, gold, base);
      g.fillStyle = gold;
      g.fillRect(x + 14, 30, 4, 4);
    }
  });
}

/** plain cloth with stripes, for shawls and turbans */
export function stripedCloth(base: string, line: string): THREE.CanvasTexture {
  return make(`stripes:${base}:${line}`, 256, 256, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    weave(g, 256, 256);
    g.fillStyle = line;
    for (const y of [22, 30, 118, 196, 204, 212]) g.fillRect(0, y, 256, y === 118 ? 9 : 3);
  });
}

/** chased metal: vine scrolls and rivets (used as colour and as relief) */
export function engraving(base: string, dark: string): THREE.CanvasTexture {
  return make(`engrave:${base}:${dark}`, 512, 256, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      g.fillRect((i * 197) % 512, (i * 89) % 256, 7, 1.5);
    }
    g.strokeStyle = dark;
    g.lineWidth = 3;
    for (let col = 0; col < 8; col++)
      for (let row = 0; row < 3; row++) {
        const x = col * 64 + (row % 2) * 32, y = 46 + row * 70, dir = (col + row) % 2 ? 1 : -1;
        g.beginPath();
        for (let t = 0; t < 1; t += 0.04) {
          const a = t * Math.PI * 3.4 * dir, r = 25 * (1 - t * 0.85);
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.stroke();
        star(g, x + 32, y, 7, dark);
      }
    g.fillStyle = dark;
    g.fillRect(0, 8, 512, 4);
    g.fillRect(0, 244, 512, 4);
  });
}

/** twelve-petaled Persepolis rosette / lotus blossom (گل دوازده‌پر تخت‌جمشید) */
function rosette(g: G, x: number, y: number, r: number, petal: string, core: string, ring?: string) {
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate((i / 12) * Math.PI * 2);
    g.fillStyle = petal;
    g.beginPath();
    g.ellipse(0, -r * 0.62, r * 0.22, r * 0.38, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  if (ring) {
    g.strokeStyle = ring;
    g.lineWidth = Math.max(1.2, r * 0.08);
    g.beginPath();
    g.arc(0, 0, r * 1.16, 0, Math.PI * 2);
    g.stroke();
    // Sasanian pearl roundel beads around the rosette
    g.fillStyle = ring;
    const beads = 18;
    for (let i = 0; i < beads; i++) {
      const a = (i / beads) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32, Math.max(1.6, r * 0.095), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Achaemenid stepped-merlon & lotus border (حاشیه کنگره‌ای و نیلوفر هخامنشی) */
function achaemenidBorder(g: G, w: number, y: number, h: number, gold: string, dark: string, accent: string) {
  g.fillStyle = dark;
  g.fillRect(0, y, w, h);
  g.fillStyle = gold;
  g.fillRect(0, y, w, h * 0.08);
  g.fillRect(0, y + h * 0.92, w, h * 0.08);
  g.fillStyle = accent;
  g.fillRect(0, y + h * 0.14, w, h * 0.045);
  g.fillRect(0, y + h * 0.815, w, h * 0.045);
  const step = 64;
  for (let x = 0; x < w; x += step) {
    rosette(g, x + step * 0.25, y + h * 0.5, h * 0.23, gold, accent);
    // stylized lotus bud between rosettes
    const lx = x + step * 0.75;
    g.fillStyle = gold;
    g.beginPath();
    g.moveTo(lx, y + h * 0.24);
    g.quadraticCurveTo(lx + h * 0.16, y + h * 0.48, lx, y + h * 0.76);
    g.quadraticCurveTo(lx - h * 0.16, y + h * 0.48, lx, y + h * 0.24);
    g.fill();
    g.fillStyle = accent;
    g.beginPath();
    g.arc(lx, y + h * 0.5, h * 0.07, 0, Math.PI * 2);
    g.fill();
  }
}

/** Ancient Iranian (Achaemenid / Sasanian) royal silk brocade for women's gowns */
export function persianSilk(base: string, gold = '#e0b762'): THREE.CanvasTexture {
  return make(`persianSilk:${base}:${gold}`, 512, 512, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    // fine vertical pleated silk shimmer
    for (let x = 0; x < 512; x += 4) {
      const k = Math.sin((x / 512) * Math.PI * 32) * 0.5 + 0.5;
      g.fillStyle = `rgba(255,245,220,${(0.02 + k * 0.045).toFixed(3)})`;
      g.fillRect(x, 0, 2, 512);
    }
    weave(g, 512, 512);
    const light = '#' + new THREE.Color(base).lerp(new THREE.Color('#f6e2b3'), 0.34).getHexString();
    const dark = '#' + new THREE.Color(base).multiplyScalar(0.45).getHexString();
    const accent = '#207a7a'; // Persian turquoise inlay
    // Sasanian pearl-roundel lattice with Persepolis 12-petaled rosettes
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col <= 3; col++) {
        const x = col * (512 / 3) + (row % 2 ? 0 : 256 / 3);
        const y = 70 + row * 132;
        g.globalAlpha = 0.52;
        rosette(g, x, y, 27, light, gold, gold);
        // tiny golden star diamonds at intersections
        g.globalAlpha = 0.38;
        star(g, x + 256 / 3, y + 66, 8, gold, dark);
      }
    }
    g.globalAlpha = 1;
    // rich Achaemenid golden lotus & pearl border at the hem
    achaemenidBorder(g, 512, 412, 82, gold, dark, accent);
    // delicate gold fringe teeth at bottom edge
    g.fillStyle = gold;
    for (let x = 0; x < 512; x += 12) {
      g.beginPath();
      g.moveTo(x, 496);
      g.lineTo(x + 6, 510);
      g.lineTo(x + 12, 496);
      g.fill();
    }
  });
}

/** Soft Ancient Iranian silk shawl/veil texture with delicate golden lotus border along the edges & hem */
export function persianVeilSilk(base: string, gold = '#e5be6b'): THREE.CanvasTexture {
  return make(`persianVeil:${base}:${gold}`, 512, 512, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    // luminous gossamer silk cross-weave
    for (let y = 0; y < 512; y += 2) {
      g.fillStyle = y % 4 === 0 ? 'rgba(255,250,238,0.06)' : 'rgba(40,20,10,0.03)';
      g.fillRect(0, y, 512, 1);
    }
    for (let x = 0; x < 512; x += 3) {
      g.fillStyle = 'rgba(255,245,220,0.04)';
      g.fillRect(x, 0, 1, 512);
    }
    const softGold = '#' + new THREE.Color(base).lerp(new THREE.Color(gold), 0.55).getHexString();
    const dark = '#' + new THREE.Color(base).multiplyScalar(0.55).getHexString();
    // subtle scattered tiny Persepolis stars across the silk field
    g.globalAlpha = 0.34;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const x = (col + (row % 2 ? 0.5 : 0)) * 102 + 24;
        const y = row * 82 + 44;
        rosette(g, x, y, 11, softGold, gold);
      }
    }
    g.globalAlpha = 1;
    // fine golden embroidered side borders (left & right edges of the shawl)
    g.fillStyle = dark;
    g.fillRect(0, 0, 18, 512);
    g.fillRect(494, 0, 18, 512);
    g.fillStyle = gold;
    g.fillRect(4, 0, 3, 512);
    g.fillRect(14, 0, 2, 512);
    g.fillRect(496, 0, 2, 512);
    g.fillRect(505, 0, 3, 512);
    for (let y = 16; y < 440; y += 28) {
      star(g, 9, y, 4.2, gold);
      star(g, 502, y, 4.2, gold);
    }
    // ornate gold & turquoise lotus hem at the bottom of the veil
    achaemenidBorder(g, 512, 434, 62, gold, dark, '#218380');
    g.fillStyle = gold;
    for (let x = 0; x < 512; x += 10) {
      g.fillRect(x + 3, 498, 3, 14);
    }
  });
}

/** interlinked rings; alpha cuts the holes */
export function chainmail(): THREE.CanvasTexture {
  return make('chainmail', 256, 256, (g) => {
    g.lineWidth = 4.2;
    for (let row = 0; row <= 25; row++)
      for (let col = 0; col <= 16; col++) {
        const x = col * 16 + (row % 2) * 8, y = row * 10.24;
        g.strokeStyle = '#5c6066';
        g.beginPath();
        g.ellipse(x, y, 8.4, 7.4, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = '#c4c8ce';
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(x, y, 7.4, 0.3, 2.4);
        g.stroke();
        g.lineWidth = 4.2;
      }
  });
}
