import { type Seg, at, pathLen, xAtY } from "./bezier";
import { type Draft, type Edge, type PieceId, pieceById } from "./draft";
import { fa } from "./format";
import { type Scene, PIECE_FA } from "./scene";
import { seamActive, seamPath } from "./seam";

export type Level = "ok" | "warn" | "bad";
export interface AuditRow {
  id: string;
  group: "دورها" | "یقه و آستین" | "درزهای جفت" | "برش" | "منشأ";
  label: string;
  value: string;
  target: string;
  level: Level;
  note?: string;
  action?: string;
}

const near = (a: number, b: number, tol = 0.1) => Math.abs(a - b) <= tol;

function selfCross(segs: Seg[]): boolean {
  const p = segs.flatMap((s) => {
    const n = s.k === "L" ? 1 : 16;
    return Array.from({ length: n }, (_, i) => at(s, i / n));
  });
  const side = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < p.length - 1; i++) {
    for (let j = i + 2; j < p.length - 1; j++) {
      if (i === 0 && j >= p.length - 2) continue;
      const d = p[j + 1];
      if (side(p[i], p[i + 1], p[j]) * side(p[i], p[i + 1], d) < -1e-8 && side(p[j], d, p[i]) * side(p[j], d, p[i + 1]) < -1e-8) return true;
    }
  }
  return false;
}

const kindLen = (edges: Edge[], kind: Edge["kind"]) =>
  edges.filter((e) => e.kind === kind).reduce((n, e) => n + pathLen(e.segs), 0);

function xSide(segs: Seg[], y: number): number {
  return xAtY(segs, y) ?? NaN;
}

export function auditDraft(d: Draft, scene: Scene): AuditRow[] {
  const { M, E, geom: g } = d;
  const rows: AuditRow[] = [];
  const push = (r: AuditRow) => rows.push(r);

  const bw = g.bw;
  const sw = (g.sideB - bw) + (g.sideF - g.cw);
  const cw = g.cw;
  const half = xSide(g.backSide, g.chestY) + xSide(g.frontSide, g.chestY);
  const ease = half - M.cg / 2;
  push({
    id: "ease", group: "دورها", label: "آزادی نصف سینه از هندسه",
    value: fa(ease, 2), target: fa(E.halfChest, 2),
    level: near(ease, E.halfChest, 0.1) ? "ok" : "bad",
    note: near(bw + sw + cw, half, 0.15) ? undefined : "جمع Bw+Sw+Cw با پهلوها یکی نیست.",
  });
  push({
    id: "sec", group: "دورها", label: "Bw + Sw + Cw",
    value: fa(bw + sw + cw, 2), target: fa(M.cg / 2 + E.halfChest, 2),
    level: near(bw + sw + cw, M.cg / 2 + E.halfChest, 0.1) ? "ok" : "bad",
  });

  const girth = (y: number, backX: number, frontX: number, cb = 0, dart = 0) => 2 * (backX - cb - dart + frontX);
  const gChest = girth(g.chestY, xSide(g.backSide, g.chestY), xSide(g.frontSide, g.chestY));
  const gWaist = girth(g.waistY, xSide(g.backSide, g.waistY), xSide(g.frontSide, g.waistY), xSide(g.cb, g.waistY) || 0, g.dart);
  const gHip = girth(g.hipY, xSide(g.backSide, g.hipY), xSide(g.frontSide, g.hipY), xSide(g.cb, g.hipY) || 0, 0);
  push({ id: "chest", group: "دورها", label: "دور سینهٔ تمام‌شده", value: fa(gChest, 2), target: fa(g.finChest, 2), level: near(gChest, g.finChest, 0.1) ? "ok" : "bad" });
  push({ id: "waist", group: "دورها", label: "دور کمرِ تمام‌شده", value: fa(gWaist, 2), target: fa(g.finWaist, 2), level: near(gWaist, g.finWaist, 0.15) ? "ok" : "bad" });
  push({ id: "hip", group: "دورها", label: "دور باسنِ تمام‌شده", value: fa(gHip, 2), target: fa(g.finHip, 2), level: near(gHip, g.finHip, 0.15) ? "ok" : "bad" });

  const neckLen = pathLen(g.backNeck) + pathLen(g.frontNeck);
  const collarLen = pathLen(g.collarNeck);
  push({
    id: "neck", group: "یقه و آستین", label: "دوخت پایه با نصف هلال تنه",
    value: fa(collarLen, 2), target: fa(neckLen, 2),
    level: near(collarLen, neckLen, 0.2) ? "ok" : "bad",
  });
  const leaf = pathLen(g.leafInner);
  push({
    id: "leaf", group: "یقه و آستین", label: "دوخت برگردان با لبهٔ پایه",
    value: fa(leaf, 2), target: fa(g.standOuterLen, 2),
    level: near(leaf, g.standOuterLen, 0.2) ? "ok" : "bad",
  });

  const arm = pathLen(g.backArm) + pathLen(g.frontArm);
  const cap = pathLen(g.capB) + pathLen(g.capF);
  push({
    id: "cap", group: "یقه و آستین", label: "کاپ در برابر حلقه به‌اضافهٔ خورد",
    value: fa(cap, 2), target: fa(arm + E.capEase, 2),
    level: near(cap, arm + E.capEase, 0.15) ? "ok" : "bad",
  });
  push({
    id: "capH", group: "یقه و آستین", label: "ارتفاع تاج در برابر فرمول فرم",
    value: fa(g.capH, 2), target: fa(g.capHFormula, 2),
    level: near(g.capH, g.capHFormula, 0.35) ? "ok" : "warn",
    note: g.capHFormula === g.ac / 3 - 6 ? "فرمول سند فقط برای تخت جذب است." : "برای معمولی و آزاد فرمول سند عمداً استفاده نشده.",
  });

  const backSide = pathLen(g.backSide);
  const frontSide = pathLen(g.frontSide);
  push({ id: "side", group: "درزهای جفت", label: "پهلوی پشت و جلو", value: fa(frontSide, 2), target: fa(backSide, 2), level: near(frontSide, backSide, 0.15) ? "ok" : "bad" });
  const shB = pathLen(g.backShoulder);
  const shF = pathLen(g.frontShoulder);
  push({ id: "sh", group: "درزهای جفت", label: "شانهٔ پشت و جلو", value: fa(shF, 2), target: fa(shB, 2), level: near(shF, shB, 0.1) ? "ok" : "bad" });
  const yokeBottom = pathLen(g.yokeBottom);
  const backTop = pathLen(pieceById(d, "back").edges[0].segs);
  push({ id: "yoke", group: "درزهای جفت", label: "پایین یوک و بالای پشت", value: fa(backTop, 2), target: fa(yokeBottom, 2), level: near(backTop, yokeBottom, 0.15) ? "ok" : "bad" });

  const cuffPiece = pieceById(d, "cuff");
  const cuffSew = kindLen(cuffPiece.edges, "seam");
  push({
    id: "cuff", group: "درزهای جفت", label: "مچ با دهانهٔ آستین پس از پیلی",
    value: fa(cuffSew, 2), target: fa(g.cuffAttach, 2),
    level: near(cuffSew, g.cuffAttach, 0.1) ? "ok" : "bad",
    note: `دهانه ${fa(g.sleeveWrist, 2)} منهای دو پیلی ${fa(g.sleeveWrist - g.cuffAttach, 2)}.`,
  });
  const tower = pieceById(d, "sleevePlacket");
  const towerLen = Math.max(...tower.edges.map((e) => pathLen(e.segs)));
  push({ id: "slit", group: "درزهای جفت", label: "پلاکت آستین با طول چاک", value: fa(towerLen, 2), target: fa(g.slit, 2), level: near(towerLen, g.slit, 0.1) ? "ok" : "bad" });

  const left = pieceById(d, "frontLeft");
  const right = pieceById(d, "frontRight");
  const holeSide = d.S.placket === "separate" ? pieceById(d, "placketHole") : left;
  const btnSide = d.S.placket === "separate" ? pieceById(d, "placketButton") : right;
  const holes = holeSide.marks.filter((m) => m.kind === "hole").length;
  const buttons = btnSide.marks.filter((m) => m.kind === "button").length;
  push({
    id: "btn", group: "برش", label: "جادکمه چپِ پوشنده، دکمه راستِ پوشنده",
    value: `${holes} / ${buttons}`, target: "هر دو بیش از صفر و برابر",
    level: holes > 0 && holes === buttons ? "ok" : "bad",
  });

  let cross = false;
  for (const p of d.pieces) {
    const loop = p.edges.flatMap((e) => e.segs);
    if (selfCross(loop)) cross = true;
    if (seamActive(d.S.seam) && p.cutCount > 0 && selfCross(seamPath(p.edges, d.S.seam).path)) cross = true;
  }
  push({
    id: "cross", group: "برش", label: "تقاطع خط برش و دوخت",
    value: cross ? "دارد" : "ندارد", target: "ندارد", level: cross ? "bad" : "ok",
  });
  push({
    id: "seamLayer", group: "برش", label: "جای دوخت داخل فرمول تنه",
    value: "جدا", target: "فقط لایهٔ پایانی", level: "ok",
    note: "خط‌های خالص بدون جای دوخت ساخته شده‌اند.",
  });
  if (scene.seamTight) {
    push({ id: "tight", group: "برش", label: "شعاع کمتر از جای دوخت", value: "تنگ", target: "باز", level: "warn", note: "جای دوخت منحنی را می‌شکند؛ جای دوخت منحنی را کم کن." });
  }

  const names = d.pieces.map((p) => PIECE_FA[p.id]).join("، ");
  push({ id: "pieces", group: "برش", label: "فهرست قطعه‌ها", value: String(d.pieces.length), target: "۱۳", level: d.pieces.length === 13 ? "ok" : "bad", note: names });

  for (const t of d.tags.slice(0, 8)) {
    push({ id: `tag-${t.id}`, group: "منشأ", label: t.label, value: t.value, target: t.origin, level: "ok", note: t.detail });
  }
  if (d.warnings.length) {
    push({ id: "warn", group: "برش", label: "هشدار ساخت", value: String(d.warnings.length), target: "۰ بهتر است", level: "warn", note: d.warnings.join(" ") });
  }
  return rows;
}

export function checkBody(d: Draft): { key: string; msg: string }[] {
  const out: { key: string; msg: string }[] = [];
  const { M } = d;
  if (M.wg > M.cg + 18) out.push({ key: "wg", msg: "دور کمر خیلی بزرگ‌تر از سینه است." });
  if (M.shirt < M.bwl + 12) out.push({ key: "shirt", msg: "قد پیراهن از بالاتنه کوتاه‌تر از حد دوخت است." });
  if (M.slg < 52) out.push({ key: "slg", msg: "قد آستین برای مچ و تاج کم است." });
  if (d.S.chart === "A" && !d.S.auxFromB) out.push({ key: "neckGirth", msg: "جدول A دور گردن ندارد؛ این عدد فرضی است." });
  return out;
}

export const MUSLIN: { id: string; title: string; how: string }[] = [
  { id: "toile", title: "متقال پیش از پارچه", how: "هیچ الگوی مولر، حتی با کنترل عددی، جایگزین پرو نیست. اول متقال بدوز." },
  { id: "chest", title: "سینه و کمر", how: "پیراهن را ببند. سینه نباید بکشد و کمر نباید کیسه شود. آزادی انتخابی را روی بدن بسنج." },
  { id: "arm", title: "حلقه و تاج", how: "دست را جلو و بالا ببر. اگر تاج بکشد، برای فرم آزاد یا پرتحرک تاج را کوتاه‌تر کن." },
  { id: "collar", title: "یقه", how: "پایه باید بدون کشش روی گردن بنشیند. اختلاف را فقط از وسط پشت پایه بگیر." },
  { id: "hip", title: "باسن و نشستن", how: "بنشین. اگر لبه بالا می‌آید قد یا آزادی باسن را زیاد کن. حداقل ۸ سانت روی نصف دور قانون این برنامه نیست." },
  { id: "cuff", title: "مچ و پیلی", how: "مچ باید روی دست بسته شود و پیلی‌ها دهانه را دقیقاً جمع کنند." },
];

export const pieceIds = (): PieceId[] => [
  "back", "yoke", "frontRight", "frontLeft", "placketButton", "placketHole",
  "sleeve", "sleevePlacket", "sleeveVent", "cuff", "collarStand", "collar", "pocket",
];
