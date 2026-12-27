// src/core/bezier.ts
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
var lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
function at(s, t) {
  if (s.k === "L") return lerp(s.a, s.b, t);
  const m = 1 - t;
  const b0 = m * m * m;
  const b1 = 3 * m * m * t;
  const b2 = 3 * m * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * s.a.x + b1 * s.c1.x + b2 * s.c2.x + b3 * s.b.x,
    y: b0 * s.a.y + b1 * s.c1.y + b2 * s.c2.y + b3 * s.b.y
  };
}
function d1(s, t) {
  if (s.k === "L") return sub(s.b, s.a);
  const m = 1 - t;
  const p = 3 * m * m;
  const q = 6 * m * t;
  const r = 3 * t * t;
  return {
    x: p * (s.c1.x - s.a.x) + q * (s.c2.x - s.c1.x) + r * (s.b.x - s.c2.x),
    y: p * (s.c1.y - s.a.y) + q * (s.c2.y - s.c1.y) + r * (s.b.y - s.c2.y)
  };
}
function d2(s, t) {
  if (s.k === "L") return { x: 0, y: 0 };
  const m = 1 - t;
  return {
    x: 6 * m * (s.c2.x - 2 * s.c1.x + s.a.x) + 6 * t * (s.b.x - 2 * s.c2.x + s.c1.x),
    y: 6 * m * (s.c2.y - 2 * s.c1.y + s.a.y) + 6 * t * (s.b.y - 2 * s.c2.y + s.c1.y)
  };
}
function curvature(s, t) {
  if (s.k === "L") return 0;
  const a = d1(s, t);
  const b = d2(s, t);
  const v = Math.hypot(a.x, a.y);
  return v > 1e-9 ? (a.x * b.y - a.y * b.x) / (v * v * v) : 0;
}
function tAtY(s, y) {
  const up = s.b.y >= s.a.y;
  const lo0 = Math.min(s.a.y, s.b.y);
  const hi0 = Math.max(s.a.y, s.b.y);
  if (y < lo0 - 1e-9 || y > hi0 + 1e-9) return null;
  if (s.k === "L") return hi0 === lo0 ? 0 : (y - s.a.y) / (s.b.y - s.a.y);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (at(s, m).y < y === up) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
function xAtY(segs, y) {
  for (const s of segs) {
    const t = tAtY(s, y);
    if (t !== null) return at(s, t).x;
  }
  return null;
}

// src/core/draft.ts
var SIDE_K1 = 0.2;
var SIDE_K2 = 0.36;
var SIDE_C = (() => {
  let c = 0;
  for (let i = 1; i < 4e3; i++) {
    const t = i / 4e3;
    const m = 1 - t;
    const dy = 3 * m * m * SIDE_K1 + 6 * m * t * (1 - SIDE_K2 - SIDE_K1) + 3 * t * t * SIDE_K2;
    c = Math.max(c, 6 * t * m / dy);
  }
  return c;
})();
var cbGap = (b, y) => xAtY(b.cbSegs, y) ?? 0;
function xOnLeg(top, apex, y) {
  if (y >= apex.y) return apex.x;
  return apex.x + (top.x - apex.x) * (apex.y - y) / (apex.y - top.y);
}
function waistGap(d, y, bl) {
  if (y <= d.top || y >= d.bot) return 0;
  return y <= bl ? d.w * (y - d.top) / (bl - d.top) : d.w * (d.bot - y) / (d.bot - bl);
}
function sewnWidth(d, piece, y, withBustDart = false) {
  const { b } = d;
  const edge = xAtY(d.sideFull, y) ?? b.Qb;
  const wDart = piece === "back" ? b.back.dart : b.front.dart;
  const bust = withBustDart && piece === "front" ? xOnLeg(b.front.K2, b.front.BP, y) - xOnLeg(b.front.K, b.front.BP, y) : 0;
  return edge - (piece === "back" ? cbGap(b, y) : 0) - waistGap(wDart, y, b.bl) - bust;
}
function minRadius(segs) {
  let k = 0;
  for (const s of segs) for (let i = 0; i <= 60; i++) k = Math.max(k, Math.abs(curvature(s, i / 60)));
  return k > 0 ? 1 / k : Infinity;
}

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
var dateFmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });

// src/core/seam.ts
var seamActive = (s) => s.on && (s.main > 0 || s.curve > 0 || s.hem > 0);

// src/core/audit.ts
var TOL = 0.05;
var near = (a, b) => Math.abs(a - b) <= TOL;
function auditDraft(d, scene) {
  const { M, E, b, s, fit } = d;
  const rows = [];
  const push = (r) => rows.push(r);
  const girth = (y) => 2 * sewnWidth(d, "back", y) + 2 * sewnWidth(d, "front", y);
  const gB = girth(b.D);
  push({ id: "gB", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0631\u0648\u06CC \u062E\u0637 \u062D\u0644\u0642\u0647", value: fa(gB, 2), target: fa(M.bust + E.eb, 2), level: near(gB, M.bust + E.eb) ? "ok" : "bad" });
  const gBP = girth(b.front.BP.y);
  const real = gBP - M.bust;
  push({
    id: "gBP",
    group: "\u062F\u0648\u0631\u0647\u0627",
    label: "\u062F\u0648\u0631 \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u062A\u0631\u0627\u0632 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647",
    value: fa(gBP, 2),
    target: `\u0628\u06CC\u0634 \u0627\u0632 ${fa(M.bust + 3, 1)}`,
    level: real >= 3 ? "ok" : real >= 0 ? "warn" : "bad",
    note: real >= 3 ? void 0 : `\u0622\u0632\u0627\u062F\u06CC \u0648\u0627\u0642\u0639\u06CC \u0631\u0648\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0641\u0642\u0637 ${fa(real)} \u0633\u0627\u0646\u062A \u0627\u0633\u062A. \u0622\u0632\u0627\u062F\u06CC \u0633\u06CC\u0646\u0647 \u06CC\u0627 \u0622\u0632\u0627\u062F\u06CC \u06A9\u0645\u0631 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646.`
  });
  const gW = 2 * (b.Wp.x - b.cb - b.wdB) + 2 * (b.Wp.x - b.wdF);
  const gWm = girth(b.bl);
  push({ id: "gW", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u06A9\u0645\u0631 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: fa(gWm, 2), target: fa(M.waist + E.ew, 2), level: near(gW, gWm) && near(gWm, M.waist + E.ew) ? "ok" : "bad" });
  const gH = girth(b.hipY);
  push({ id: "gH", group: "\u062F\u0648\u0631\u0647\u0627", label: "\u062F\u0648\u0631 \u0628\u0627\u0633\u0646", value: fa(gH, 2), target: fa(M.hip + E.eh, 2), level: near(gH, M.hip + E.eh) ? "ok" : "bad" });
  const neck = 2 * (b.back.neckLen + b.front.neckLen);
  push({
    id: "neck",
    group: "\u062F\u0648\u0631\u0647\u0627",
    label: "\u062F\u0648\u0631 \u06CC\u0642\u0647",
    value: fa(neck, 2),
    target: `\u0627\u0632 ${fa(M.neck, 1)} \u062A\u0627 ${fa(M.neck + 2, 1)}`,
    level: neck >= M.neck - 0.5 && neck <= M.neck + 2 ? "ok" : "warn",
    note: neck < M.neck - 0.5 ? "\u06CC\u0642\u0647 \u0627\u0632 \u062F\u0648\u0631 \u06AF\u0631\u062F\u0646 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A\u061B \u06AF\u0648\u062F\u06CC \u06CC\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." : neck > M.neck + 2 ? "\u06CC\u0642\u0647 \u0627\u0632 \u06AF\u0631\u062F\u0646 \u0628\u0627\u0632\u062A\u0631 \u0627\u0633\u062A. \u0627\u06AF\u0631 \u06CC\u0642\u0647\u0654 \u0628\u0627\u0632 \u0646\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u06CC\u060C \u06AF\u0648\u062F\u06CC \u0631\u0627 \u06A9\u0645 \u06A9\u0646." : void 0
  });
  if (fit.status === "ok") {
    const odd = fit.ed < 0 || fit.ed > 7;
    push({
      id: "fit",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0628\u0627 \u0628\u062F\u0646",
      value: `\u06AF\u0648\u062F\u06CC ${fa(fit.ed, 2)}`,
      target: `\u062D\u0644\u0642\u0647 ${fa(fit.target, 1)}`,
      level: odd ? "warn" : "ok",
      note: odd ? "\u0628\u0631\u0627\u06CC \u0631\u0633\u06CC\u062F\u0646 \u0628\u0647 \u0627\u06CC\u0646 \u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u060C \u06AF\u0648\u062F\u06CC \u063A\u06CC\u0631\u0639\u0627\u062F\u06CC \u0634\u062F. \u062F\u0648\u0631 \u062D\u0644\u0642\u0647 \u0631\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631." : void 0
    });
  } else if (fit.status !== "off") {
    push({
      id: "fit",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0628\u0627 \u0628\u062F\u0646",
      value: "\u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F",
      target: `\u062D\u0644\u0642\u0647 ${fa(fit.target, 1)}`,
      level: "bad",
      note: fit.status === "invalid" ? "\u062C\u0633\u062A\u200C\u0648\u062C\u0648 \u0647\u0645\u06AF\u0631\u0627 \u0646\u0634\u062F. \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u0648 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646. \u0627\u0644\u06AF\u0648 \u0628\u0627 \u06AF\u0648\u062F\u06CC \u062F\u0633\u062A\u06CC \u062E\u0648\u062F\u062A \u06A9\u0634\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A." : `${fit.status === "low" ? "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646" : "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646"} \u062D\u0644\u0642\u0647\u0654 \u0645\u0645\u06A9\u0646 \u0628\u0627 \u0627\u06CC\u0646 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 ${fa(fit.got)} \u0633\u0627\u0646\u062A \u0627\u0633\u062A \u0648 \u0628\u0647 ${fa(fit.target)} \u0646\u0645\u06CC\u200C\u0631\u0633\u062F. \u0627\u0644\u06AF\u0648 \u0628\u0627 \u06AF\u0648\u062F\u06CC \u062F\u0633\u062A\u06CC \u062E\u0648\u062F\u062A (${fa(fit.ed)}) \u06A9\u0634\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.`
    });
  }
  const gap = b.AH - M.ah;
  push({
    id: "ah",
    group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
    label: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u0654 \u0627\u0644\u06AF\u0648",
    value: fa(b.AH, 2),
    target: `\u0628\u062F\u0646 ${fa(M.ah, 1)}`,
    level: Math.abs(gap) <= 1 ? "ok" : "warn",
    note: Math.abs(gap) <= 1 ? void 0 : `\u062D\u0644\u0642\u0647\u0654 \u0627\u0644\u06AF\u0648 ${fa(Math.abs(gap))} \u0633\u0627\u0646\u062A ${gap < 0 ? "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631" : "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631"} \u0627\u0632 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u0627\u0633\u062A.`,
    action: Math.abs(gap) > 1 && fit.status === "off" ? "fitArm" : void 0
  });
  if (!s.ok) {
    push({
      id: "cap",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646",
      value: "\u062C\u0648\u0631 \u0646\u0634\u062F",
      target: fa(E.cap, 1),
      level: "bad",
      note: `\u067E\u0647\u0646\u0627\u06CC \u0622\u0633\u062A\u06CC\u0646 (${fa(s.W)}) \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647\u0654 ${fa(b.AH)} \u0632\u06CC\u0627\u062F \u0627\u0633\u062A. \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646 \u06CC\u0627 \u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646. \u0627\u06CC\u0646 \u0622\u0633\u062A\u06CC\u0646 \u0631\u0627 \u0646\u0628\u064F\u0631.`
    });
  } else {
    const ease = s.capLenB + s.capLenF - b.AH;
    push({ id: "cap", group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646", label: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646", value: fa(ease, 2), target: fa(E.cap, 2), level: near(ease, E.cap) ? "ok" : "bad" });
    const r = s.h / b.AH;
    push({
      id: "ratio",
      group: "\u062D\u0644\u0642\u0647 \u0648 \u0622\u0633\u062A\u06CC\u0646",
      label: "\u0627\u0631\u062A\u0641\u0627\u0639 \u06A9\u0627\u067E \u0628\u0647 \u062D\u0644\u0642\u0647",
      value: `${fa(s.h, 1)} (${fa(r * 100, 0)}\u066A)`,
      target: "\u06F2\u06F2\u066A \u062A\u0627 \u06F3\u06F4\u066A",
      level: r >= 0.22 && r <= 0.34 ? "ok" : "warn",
      note: r < 0.22 ? `\u06A9\u0627\u067E \u06A9\u0648\u062A\u0627\u0647 \u0627\u0633\u062A \u0648 \u0632\u06CC\u0631 \u0628\u063A\u0644 \u0686\u06CC\u0646 \u0645\u06CC\u200C\u0627\u0641\u062A\u062F. ${fit.status === "off" && M.ah > b.AH ? "\u062A\u0637\u0628\u06CC\u0642 \u062D\u0644\u0642\u0647 \u0631\u0627 \u0631\u0648\u0634\u0646 \u06A9\u0646 \u06CC\u0627 \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646." : "\u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u06A9\u0645 \u06A9\u0646 \u06CC\u0627 \u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646."}` : r > 0.34 ? "\u06A9\u0627\u067E \u0628\u0644\u0646\u062F \u0627\u0633\u062A \u0648 \u062D\u0631\u06A9\u062A \u062F\u0633\u062A \u0631\u0627 \u0645\u062D\u062F\u0648\u062F \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0622\u0632\u0627\u062F\u06CC \u0628\u0627\u0632\u0648 \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." : void 0,
      action: r < 0.22 && fit.status === "off" && M.ah > b.AH ? "fitArm" : void 0
    });
  }
  const shB = Math.hypot(b.back.k1.x - b.back.N.x, b.back.k1.y - b.back.N.y) + Math.hypot(b.back.Sb.x - b.back.k2.x, b.back.Sb.y - b.back.k2.y);
  const shF = Math.hypot(b.front.K.x - b.front.H.x, b.front.K.y - b.front.H.y) + Math.hypot(b.front.S.x - b.front.K2.x, b.front.S.y - b.front.K2.y);
  push({ id: "sh", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u0633\u0631\u0634\u0627\u0646\u0647: \u067E\u0634\u062A \u0648 \u062C\u0644\u0648 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: `${fa(shB, 2)} \u0648 ${fa(shF, 2)}`, target: fa(M.sh, 2), level: near(shB, shF) ? "ok" : "bad" });
  const chest = 2 * (b.front.C.x - b.chestGap);
  push({ id: "chest", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u0627 \u067E\u0646\u0633 \u0628\u0633\u062A\u0647", value: fa(chest, 2), target: fa(M.chest, 2), level: near(chest, M.chest) ? "ok" : "bad" });
  const ang = (ax, ay, bx, by) => Math.acos((ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) * 180 / Math.PI;
  const tb = d1(b.back.arm[0], 0);
  const tf = d1(b.front.arm[0], 0);
  const true180 = ang(tb.x, tb.y, b.back.N.x - b.back.Sb.x, b.back.N.y - b.back.Sb.y) + ang(tf.x, tf.y, b.front.K2.x - b.front.S.x, b.front.K2.y - b.front.S.y);
  push({ id: "true", group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627", label: "\u0635\u0627\u0641\u06CC \u062D\u0644\u0642\u0647 \u0631\u0648\u06CC \u062F\u0631\u0632 \u0633\u0631\u0634\u0627\u0646\u0647", value: `${fa(true180, 1)}\xB0`, target: "\u06F1\u06F8\u06F0\xB0", level: Math.abs(true180 - 180) < 2 ? "ok" : "warn" });
  const steep = d.maxSlope > 18;
  const cbOn = b.cb > 0.01;
  const left = b.princessNeeded > 0.01;
  const hasFlare = b.flare > 0;
  let slopeNote;
  if (b.flare < 0) {
    slopeNote = `\u0628\u0627\u0633\u0646 (${fa(M.hip + E.eh)}) \u0627\u0632 \u06A9\u0645\u0631 \u0627\u0644\u06AF\u0648 \u0628\u0627\u0631\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A \u0648 \u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u0628\u0647 \u062F\u0627\u062E\u0644 \u0645\u06CC\u200C\u0631\u0648\u062F. \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u0627\u0633\u0646 \u0648 \u06A9\u0645\u0631 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646.`;
  } else if (d.S.cbSeam && left) {
    slopeNote = `\u062D\u062A\u06CC \u0628\u0627 ${cbOn ? `${fa(b.cb)} \u0633\u0627\u0646\u062A \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0648 ` : ""}\u067E\u0646\u0633\u200C\u0647\u0627\u06CC \u067E\u0631\u0634\u062F\u0647\u060C ${fa(b.princessNeeded)} \u0633\u0627\u0646\u062A \u06AF\u06CC\u0631 \u06A9\u0645\u0631 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0647\u061B \u0627\u0632 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u06CC\u0627 \u062F\u0648 \u067E\u0646\u0633 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646.`;
  } else if (steep) {
    slopeNote = `\u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646 ${fa(b.flare)} \u0633\u0627\u0646\u062A \u0628\u06CC\u0631\u0648\u0646 \u0645\u06CC\u200C\u0631\u0648\u062F. ${d.S.cbSeam ? "" : "\u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0627 \u0631\u0648\u0634\u0646 \u06A9\u0646 \u062A\u0627 \u0628\u062E\u0634\u06CC \u0627\u0632 \u0622\u0646 \u0628\u0647 \u0648\u0633\u0637 \u067E\u0634\u062A \u0628\u0631\u0648\u062F\u060C \u06CC\u0627 \u0627\u0632 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646. "}\u062F\u0631 \u067E\u0627\u0631\u0686\u0647\u0654 \u062E\u0634\u06A9 \u06CC\u06A9 \u062F\u0631\u0632 \u067E\u0647\u0644\u0648 \u0627\u06CC\u0646\u200C\u0642\u062F\u0631 \u06AF\u0634\u0627\u062F\u06CC \u0631\u0627 \u0646\u0645\u06CC\u200C\u06A9\u0634\u062F.`;
  } else if (cbOn) {
    slopeNote = `${fa(b.cb)} \u0633\u0627\u0646\u062A \u0627\u0632 \u06AF\u0634\u0627\u062F\u06CC \u067E\u0647\u0644\u0648 \u0628\u0647 \u062F\u0631\u0632 \u0648\u0633\u0637 \u067E\u0634\u062A \u0631\u0641\u062A${b.dartExtra > 0.01 ? ` \u0648 ${fa(b.dartExtra)} \u0633\u0627\u0646\u062A \u0647\u0645 \u0628\u0647 \u067E\u0646\u0633\u200C\u0647\u0627\u06CC \u06A9\u0645\u0631` : ""}. \u067E\u0634\u062A \u0631\u0627 \u062F\u0648 \u062A\u06A9\u0647 \u0628\u0628\u0631.`;
  }
  push({
    id: "slope",
    group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627",
    label: "\u062A\u0646\u062F\u062A\u0631\u06CC\u0646 \u0634\u06CC\u0628 \u067E\u0647\u0644\u0648",
    value: `${fa(d.maxSlope, 1)}\xB0`,
    target: "\u062A\u0627 \u06F1\u06F8\xB0",
    level: steep ? "warn" : "ok",
    note: slopeNote,
    action: steep && !cbOn && !d.S.cbSeam && hasFlare ? "enableCb" : void 0
  });
  if (seamActive(d.S.seam)) {
    const r = Math.min(minRadius([b.back.neck]), minRadius([b.front.neck]), minRadius(b.back.arm), minRadius(b.front.arm));
    push({
      id: "sa",
      group: "\u062A\u0639\u0627\u062F\u0644 \u062F\u0631\u0632\u0647\u0627",
      label: "\u062A\u0646\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0645\u0646\u062D\u0646\u06CC \u0648 \u062C\u0627\u06CC \u062F\u0648\u062E\u062A",
      value: `\u0634\u0639\u0627\u0639 ${fa(r)}`,
      target: `\u0628\u06CC\u0634 \u0627\u0632 ${fa(d.S.seam.curve)}`,
      level: scene.seamTight || r <= d.S.seam.curve ? "bad" : "ok",
      note: scene.seamTight || r <= d.S.seam.curve ? "\u062C\u0627\u06CC \u062F\u0648\u062E\u062A \u06CC\u0642\u0647 \u0648 \u062D\u0644\u0642\u0647 \u0627\u0632 \u0634\u0639\u0627\u0639 \u0645\u0646\u062D\u0646\u06CC \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A \u0648 \u0644\u0628\u0647\u0654 \u0628\u0631\u0634 \u0645\u06CC\u200C\u0634\u06A9\u0646\u062F. \u0622\u0646 \u0631\u0627 \u06F1 \u0633\u0627\u0646\u062A \u06CC\u0627 \u06A9\u0645\u062A\u0631 \u06A9\u0646." : void 0
    });
  }
  return rows;
}
function checkBody(d) {
  const { M, E, b } = d;
  const out = [];
  const add2 = (c, key, msg) => c && out.push({ key, msg });
  add2(M.back > M.bust / 2, "back", "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u0627\u0632 \u0646\u0635\u0641 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.chest > M.bust / 2, "chest", "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0627\u0632 \u0646\u0635\u0641 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.bps > M.chest, "bps", "\u0641\u0627\u0635\u0644\u0647\u0654 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.sbp < M.bl * 0.5, "sbp", "\u0633\u0631\u0634\u0627\u0646\u0647 \u062A\u0627 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u0646\u0635\u0641 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u06A9\u0645\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.sbp + 5.5 > M.bl, "sbp", "\u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u06A9\u0645\u0631 \u0627\u0633\u062A\u061B \u067E\u0646\u0633 \u06A9\u0645\u0631 \u062C\u0644\u0648 \u06A9\u0648\u062A\u0627\u0647 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(M.wrist + E.ec > M.arm + E.ea, "wrist", "\u0645\u0686 \u0622\u0633\u062A\u06CC\u0646 \u0627\u0632 \u0628\u0627\u0632\u0648 \u067E\u0647\u0646\u200C\u062A\u0631 \u0627\u0633\u062A.");
  add2(M.waist > M.hip + 10, "waist", "\u062F\u0648\u0631 \u06A9\u0645\u0631 \u062E\u06CC\u0644\u06CC \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u0628\u0627\u0633\u0646 \u0627\u0633\u062A.");
  add2(M.hb !== null && M.hb > M.bust, "hb", "\u062F\u0648\u0631 \u0628\u0627\u0644\u0627\u0633\u06CC\u0646\u0647 \u0627\u0632 \u062F\u0648\u0631 \u0633\u06CC\u0646\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A.");
  add2(b.back.C.x >= b.Qb - 2, "back", "\u067E\u0647\u0646\u0627\u06CC \u067E\u0634\u062A \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0647 \u067E\u0647\u0644\u0648 \u0645\u06CC\u200C\u0631\u0633\u062F \u0648 \u062C\u0627\u06CC\u06CC \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647 \u0646\u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(b.front.C.x >= b.Qb - 2, "chest", "\u06A9\u0627\u0631\u0648\u0631 \u062C\u0644\u0648 \u0628\u0627 \u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0647 \u067E\u0647\u0644\u0648 \u0645\u06CC\u200C\u0631\u0633\u062F \u0648 \u062C\u0627\u06CC\u06CC \u0628\u0631\u0627\u06CC \u062D\u0644\u0642\u0647 \u0646\u0645\u06CC\u200C\u0645\u0627\u0646\u062F.");
  add2(b.D > b.bl - 4, "bl", "\u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647 \u0628\u0647 \u062E\u0637 \u06A9\u0645\u0631 \u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u0627\u0633\u062A \u0648 \u067E\u0646\u0633 \u06A9\u0645\u0631 \u062C\u0627 \u0646\u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F.");
  add2(M.dress < M.bl || M.shirt < M.bl, "dress", "\u06CC\u06A9\u06CC \u0627\u0632 \u0642\u062F\u0647\u0627 \u0627\u0632 \u0642\u062F \u0628\u0627\u0644\u0627\u062A\u0646\u0647 \u06A9\u0648\u062A\u0627\u0647\u200C\u062A\u0631 \u0627\u0633\u062A.");
  return out;
}
var MUSLIN = [
  { id: "square", title: "\u0645\u0642\u06CC\u0627\u0633 \u0686\u0627\u067E", how: "\u0647\u0631 \u062F\u0648 \u0636\u0644\u0639 \u0645\u0631\u0628\u0639 \u06F1\u06F0\xD7\u06F1\u06F0 \u0631\u0627 \u0627\u0646\u062F\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631. \u0627\u062E\u062A\u0644\u0627\u0641 \u0628\u06CC\u0634 \u0627\u0632 \u06F1 \u0645\u06CC\u0644\u06CC\u200C\u0645\u062A\u0631 \u06CC\u0639\u0646\u06CC \u0686\u0627\u067E \u0631\u0648\u06CC \u06F1\u06F0\u06F0\u066A \u0646\u0628\u0648\u062F\u0647 \u0627\u0633\u062A." },
  { id: "depth", title: "\u06AF\u0648\u062F\u06CC \u062D\u0644\u0642\u0647: \u0633\u06CC\u0646\u0647 \xF7 \u06F5 + \u0622\u0632\u0627\u062F\u06CC", how: "\u062F\u0648\u0631 \u062D\u0644\u0642\u0647\u0654 \u062F\u0648\u062E\u062A\u0647 \u0631\u0627 \u0628\u0627 \u0627\u0646\u062F\u0627\u0632\u0647\u0654 \u0628\u062F\u0646 \u0628\u0633\u0646\u062C. \u0628\u0627\u0644\u0627 \u0622\u0648\u0631\u062F\u0646 \u062F\u0633\u062A \u062A\u0627 \u06F9\u06F0 \u062F\u0631\u062C\u0647 \u0646\u0628\u0627\u06CC\u062F \u062A\u0646\u0647 \u0631\u0627 \u0628\u0627\u0644\u0627 \u0628\u06A9\u0634\u062F." },
  { id: "dart", title: "\u062F\u0647\u0627\u0646\u0647\u0654 \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647 \u0627\u0632 \u062C\u062F\u0648\u0644", how: "\u062C\u062F\u0648\u0644 \u0628\u0631\u0627\u06CC \u06A9\u0627\u067E B \u0627\u0633\u062A. \u0627\u06AF\u0631 \u0628\u0627\u0644\u0627\u06CC \u0633\u06CC\u0646\u0647 \u06CC\u0627 \u062C\u0644\u0648\u06CC \u062D\u0644\u0642\u0647 \u06A9\u06CC\u0633\u0647 \u0627\u0641\u062A\u0627\u062F\u060C \xAB\u0627\u0635\u0644\u0627\u062D \u067E\u0646\u0633 \u0633\u06CC\u0646\u0647\xBB \u0631\u0627 \u06A9\u0645 \u06CC\u0627 \u0632\u06CC\u0627\u062F \u06A9\u0646." },
  { id: "bp", title: "\u062C\u0627\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0648 \u067E\u0627\u06CC\u0627\u0646 \u067E\u0646\u0633", how: "\u0646\u0648\u06A9 \u067E\u0646\u0633 \u062F\u0648\u062E\u062A\u0647 \u0628\u0627\u06CC\u062F \u06F2 \u062A\u0627 \u06F2\u066B\u06F5 \u0633\u0627\u0646\u062A \u0645\u0627\u0646\u062F\u0647 \u0628\u0647 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u062A\u0645\u0627\u0645 \u0634\u0648\u062F." },
  { id: "slope", title: "\u0627\u0641\u062A \u0633\u0631\u0634\u0627\u0646\u0647: \u062D\u0644\u0642\u0647 \xF7 \u06F5", how: "\u0686\u06CC\u0646 \u0645\u0648\u0631\u0628 \u0627\u0632 \u06AF\u0631\u062F\u0646 \u0628\u0647 \u0633\u0645\u062A \u0628\u0627\u0632\u0648 \u06CC\u0639\u0646\u06CC \u0634\u06CC\u0628 \u0634\u0627\u0646\u0647\u0654 \u0628\u062F\u0646 \u0628\u0627 \u0627\u0644\u06AF\u0648 \u0641\u0631\u0642 \u062F\u0627\u0631\u062F." },
  { id: "bustease", title: "\u0622\u0632\u0627\u062F\u06CC \u0648\u0627\u0642\u0639\u06CC \u062F\u0631 \u062A\u0631\u0627\u0632 \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647", how: "\u067E\u0627\u0631\u0686\u0647 \u0631\u0648\u06CC \u0646\u0648\u06A9 \u0633\u06CC\u0646\u0647 \u0646\u0628\u0627\u06CC\u062F \u0628\u06A9\u0634\u062F\u061B \u0639\u062F\u062F \u0622\u0646 \u062F\u0631 \u06A9\u0646\u062A\u0631\u0644 \u0646\u0647\u0627\u06CC\u06CC \u0647\u0633\u062A." },
  { id: "split", title: "\u062A\u0642\u0633\u06CC\u0645 \u06A9\u0627\u0647\u0634 \u06A9\u0645\u0631: \u06F4\u06F5\u066A \u067E\u0647\u0644\u0648 \u0648 \u06F5\u06F5\u066A \u067E\u0646\u0633", how: "\u0627\u06AF\u0631 \u067E\u0634\u062A \u06A9\u0645\u0631 \u06A9\u06CC\u0633\u0647 \u062F\u0627\u0631\u062F\u060C \xAB\u0627\u062E\u062A\u0644\u0627\u0641 \u067E\u0646\u0633 \u06A9\u0645\u0631\xBB \u0631\u0627 \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0646." },
  { id: "hip", title: "\u0645\u0646\u062D\u0646\u06CC \u067E\u0647\u0644\u0648 \u0627\u0632 \u06A9\u0645\u0631 \u062A\u0627 \u0628\u0627\u0633\u0646", how: "\u0645\u0648\u062C \u06CC\u0627 \u06A9\u0634\u06CC\u062F\u06AF\u06CC \u0631\u0648\u06CC \u0628\u0627\u0633\u0646 \u06CC\u0639\u0646\u06CC \u0628\u062E\u0634\u06CC \u0627\u0632 \u06AF\u0634\u0627\u062F\u06CC \u0628\u0627\u06CC\u062F \u0628\u0647 \u0648\u0633\u0637 \u067E\u0634\u062A \u06CC\u0627 \u0628\u0631\u0634 \u0639\u0635\u0627\u06CC\u06CC \u0628\u0631\u0648\u062F." },
  { id: "balance", title: "\u062A\u0639\u0627\u062F\u0644 \u0642\u062F \u062C\u0644\u0648 \u0648 \u067E\u0634\u062A", how: "\u062E\u0637 \u06A9\u0645\u0631 \u0648 \u0644\u0628\u0647\u0654 \u067E\u0627\u06CC\u06CC\u0646 \u0628\u0627\u06CC\u062F \u0627\u0641\u0642\u06CC \u0628\u0627\u06CC\u0633\u062A\u0646\u062F. \u0628\u0631\u0627\u06CC \u0633\u06CC\u0646\u0647\u0654 \u0628\u0631\u062C\u0633\u062A\u0647 \u0634\u0627\u06CC\u062F \u06F1 \u062A\u0627 \u06F1\u066B\u06F5 \u0633\u0627\u0646\u062A \u0642\u062F \u062C\u0644\u0648 \u0644\u0627\u0632\u0645 \u0628\u0627\u0634\u062F." },
  { id: "capease", title: "\u062E\u0648\u0631\u062F \u0622\u0633\u062A\u06CC\u0646 \u0648 \u062A\u0642\u0633\u06CC\u0645 \u06F6\u06F0 \u0628\u0647 \u06F4\u06F0", how: "\u062E\u0648\u0631\u062F \u0628\u0627\u06CC\u062F \u0628\u062F\u0648\u0646 \u0686\u06CC\u0646 \u062C\u0627 \u0628\u0631\u0648\u062F. \u067E\u0627\u0631\u0686\u0647\u0654 \u062E\u0634\u06A9 \u062E\u0648\u0631\u062F \u06A9\u0645\u062A\u0631\u06CC \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u062F." }
];
export {
  MUSLIN,
  auditDraft,
  checkBody
};
