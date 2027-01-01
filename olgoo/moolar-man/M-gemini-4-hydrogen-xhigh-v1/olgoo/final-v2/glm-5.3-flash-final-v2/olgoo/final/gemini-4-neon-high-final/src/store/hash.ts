/** PBKDF2-SHA256. اگر crypto.subtle در دسترس نباشد (http ساده) همان الگوریتم با جاوااسکریپت اجرا می‌شود. */
const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
{
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let q = 2; q * q <= p; q++) if (p % q === 0) prime = false;
    if (!prime) continue;
    if (n < 8) H0[n] = (Math.sqrt(p) % 1) * 4294967296;
    K[n++] = (Math.cbrt(p) % 1) * 4294967296;
  }
}
const W = new Uint32Array(64);
function compress(h: Uint32Array, b: Uint8Array, off: number) {
  for (let i = 0; i < 16; i++) W[i] = (b[off + i * 4] << 24) | (b[off + i * 4 + 1] << 16) | (b[off + i * 4 + 2] << 8) | b[off + i * 4 + 3];
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15];
    const y = W[i - 2];
    W[i] = W[i - 16] + W[i - 7] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10));
  }
  let [a, c, d, e, f, g, j, k] = h;
  for (let i = 0; i < 64; i++) {
    const t1 = (k + (((f >>> 6) | (f << 26)) ^ ((f >>> 11) | (f << 21)) ^ ((f >>> 25) | (f << 7))) + ((f & g) ^ (~f & j)) + K[i] + W[i]) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
    k = j;
    j = g;
    g = f;
    f = (e + t1) | 0;
    e = d;
    d = c;
    c = a;
    a = (t1 + t2) | 0;
  }
  h[0] += a; h[1] += c; h[2] += d; h[3] += e; h[4] += f; h[5] += g; h[6] += j; h[7] += k;
}
function sha256(msg: Uint8Array): Uint8Array {
  const len = ((msg.length + 72) >> 6) << 6;
  const b = new Uint8Array(len);
  b.set(msg);
  b[msg.length] = 0x80;
  new DataView(b.buffer).setUint32(len - 4, msg.length * 8);
  const h = H0.slice();
  for (let i = 0; i < len; i += 64) compress(h, b, i);
  const out = new Uint8Array(32);
  const v = new DataView(out.buffer);
  h.forEach((x, i) => v.setUint32(i * 4, x));
  return out;
}
function pbkdf2Js(pw: Uint8Array, salt: Uint8Array, iter: number): Uint8Array {
  const key = new Uint8Array(64);
  key.set(pw.length > 64 ? sha256(pw) : pw);
  const pad = (v: number) => {
    const h = H0.slice();
    compress(h, key.map((x) => x ^ v), 0);
    return h;
  };
  const inner = pad(0x36);
  const outer = pad(0x5c);
  const first = new Uint8Array(64 + salt.length + 4);
  first.set(key.map((x) => x ^ 0x36));
  first.set(salt, 64);
  first[first.length - 1] = 1;
  const block = new Uint8Array(64);
  const view = new DataView(block.buffer);
  const finish = (h: Uint32Array) => {
    // یک بلوک ۳۲ بایتی پس از ۶۴ بایت پد
    block.fill(0);
    h.forEach((x, i) => view.setUint32(i * 4, x));
    block[32] = 0x80;
    view.setUint32(60, 96 * 8);
  };
  const d0 = sha256(first);
  let u = new Uint32Array(8);
  const dv = new DataView(d0.buffer);
  for (let i = 0; i < 8; i++) u[i] = dv.getUint32(i * 4);
  const t = new Uint32Array(8);
  for (let n = 0; n < iter; n++) {
    if (n > 0) {
      const h = inner.slice();
      finish(u);
      compress(h, block, 0);
      u = h;
    }
    const h = outer.slice();
    finish(u);
    compress(h, block, 0);
    u = h;
    for (let i = 0; i < 8; i++) t[i] ^= u[i];
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  t.forEach((x, i) => ov.setUint32(i * 4, x));
  return out;
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

export const ITERATIONS = 120000;
export const newSalt = (): string => hex(crypto.getRandomValues(new Uint8Array(16)));

export async function hashPassword(password: string, salt: string, iter: number, forceJs = false): Promise<string> {
  const pw = new TextEncoder().encode(password.normalize("NFC"));
  const st = unhex(salt);
  if (!forceJs && globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey("raw", pw as BufferSource, "PBKDF2", false, ["deriveBits"]);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: st as BufferSource, iterations: iter }, key, 256)));
  }
  return hex(pbkdf2Js(pw, st, iter));
}
