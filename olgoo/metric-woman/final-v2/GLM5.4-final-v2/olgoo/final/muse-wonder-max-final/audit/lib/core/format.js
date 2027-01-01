// src/core/format.ts
var FA = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
var LRM = "\u200E";
var faDigits = (s) => String(s).replace(/[0-9]/g, (d) => FA[+d]);
function fa(n, digits = 1) {
  if (!Number.isFinite(n)) return "\u2014";
  const r = Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n;
  const s = faDigits(Math.abs(r).toFixed(digits)).replace(".", "\u066B");
  return r < 0 ? `${LRM}\u2212${s}` : s;
}
function faRaw(n) {
  const s = faDigits(String(Math.abs(n))).replace(".", "\u066B");
  return n < 0 ? `${LRM}\u2212${s}` : s;
}
var faSigned = (n, digits = 1) => {
  const s = fa(n, digits);
  return n > 0 && !/^[۰٫]+$/.test(s) ? `${LRM}+${s}` : s;
};
function parseNum(raw) {
  const s = raw.replace(/[\u200E\u200F\s]/g, "").replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[−–]/g, "-").replace(/[,٫،/]/g, ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
var dateFmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });
var faDate = (ts) => {
  try {
    return dateFmt.format(ts).replace(/[\u200E\u200F]/g, "");
  } catch {
    return "";
  }
};
export {
  fa,
  faDate,
  faDigits,
  faRaw,
  faSigned,
  parseNum
};
