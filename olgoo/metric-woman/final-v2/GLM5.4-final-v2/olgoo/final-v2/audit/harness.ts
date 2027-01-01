/**
 * پل میان آزمون‌ها و کد برنامه. این فایل با esbuild در برابر پوشهٔ src هر نسخه بسته می‌شود
 * (مسیر TARGET با افزونهٔ build به پوشهٔ هدف هدایت می‌شود). خودش هیچ چیزی را «درست» اعلام نمی‌کند؛
 * فقط هندسهٔ خام را برمی‌گرداند تا سنجش‌ها در run.mjs و geom.mjs مستقل انجام شود.
 */
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildDraft } from "TARGET/core/draft";
import { buildScene } from "TARGET/core/scene";
import { auditDraft, checkBody } from "TARGET/core/audit";
import { ExportDialog } from "TARGET/studio/ExportDialog";
import { makePdf, pageCount, planTiles, summaryPages } from "TARGET/export/pdf";
import { sceneToSvg } from "TARGET/export/svg";
import { parseNum } from "TARGET/core/format";
import { DEFAULT_E, DEFAULT_M, DEFAULT_S, E_FIELDS, M_FIELDS } from "TARGET/core/fields";
import * as gate from "TARGET/core/gate";

const PIECES = ["back", "front", "sleeve"];
const nonFinite = (segs: any[]): number => {
  let n = 0;
  for (const s of segs || []) for (const p of [s.a, s.b, s.c1, s.c2]) if (p && !(Number.isFinite(p.x) && Number.isFinite(p.y))) n++;
  return n;
};

/** اجرای همهٔ مجموعه‌اندازه‌ها: بدون جای دوخت و با جای دوخت */
export function geometry(cases: any[]): any[] {
  const out: any[] = [];
  for (const c of cases) {
    for (const variant of ["plain", "seam"]) {
      const S = { ...c.S, seam: variant === "seam" ? c.seam : { ...c.S.seam, on: false } };
      let r: any;
      try {
        const d: any = buildDraft(c.M, c.E, S);
        const scene: any = buildScene(d);
        const audit = auditDraft(d, scene);
        const body = checkBody(d);
        const cut: Record<string, any[]> = {};
        const stitch: Record<string, any[]> = {};
        for (const p of PIECES) {
          cut[p] = scene.items.filter((it: any) => it.t === "path" && it.piece === p && it.layer === "seam" && it.stroke === "cut").flatMap((it: any) => it.segs);
          stitch[p] = scene.items.filter((it: any) => it.t === "path" && it.piece === p && (it.stroke === "stitch" || it.stroke === "dart")).flatMap((it: any) => it.segs);
        }
        let nf = 0;
        for (const p of PIECES) nf += nonFinite(d.edges[p].flatMap((e: any) => e.segs)) + nonFinite(cut[p]);
        r = {
          ok: true, nonFinite: nf,
          b: {
            D: d.b.D, Qb: d.b.Qb, Qw: d.b.Qw, Qh: d.b.Qh, bl: d.b.bl, hipY: d.b.hipY, theta: d.b.theta, U: d.b.U, Wp: d.b.Wp, Hp: d.b.Hp, AH: d.b.AH,
            nw: d.b.nw, nd: d.b.nd, fnd: d.b.fnd, dyb: d.b.dyb, dyf: d.b.dyf, bw: d.b.bw, chestY: d.b.chestY, chestGap: d.b.chestGap,
            back: { arm: d.b.back.arm, armLen: d.b.back.armLen, neckLen: d.b.back.neckLen, Sb: d.b.back.Sb, C: d.b.back.C, N: d.b.back.N, H: d.b.back.N },
            front: { arm: d.b.front.arm, armLen: d.b.front.armLen, neckLen: d.b.front.neckLen, S: d.b.front.S, S0: d.b.front.S0, K: d.b.front.K, K2: d.b.front.K2, BP: d.b.front.BP, C: d.b.front.C, H: d.b.front.H },
          },
          s: { ok: d.s.ok, capB: d.s.capB, capF: d.s.capF, W: d.s.W, h: d.s.h, a: d.s.a, len: d.s.len },
          edges: d.edges, side: d.side, sideFull: d.sideFull, cutY: d.cutY, bottom: d.bottom, maxSlope: d.maxSlope,
          fit: { status: d.fit.status, ed: d.fit.ed, got: d.fit.got, target: d.fit.target },
          audit: audit.map((x: any) => ({ id: x.id, level: x.level, label: x.label, value: x.value, target: x.target, note: x.note })),
          body: body.map((x: any) => x.msg),
          seamTight: scene.seamTight,
          origin: scene.origin,
          cut, stitch,
        };
      } catch (e: any) {
        r = { ok: false, error: String(e?.message ?? e) };
      }
      out.push({ i: c.id, kind: c.kind, variant, ...r });
    }
  }
  return out;
}

/** الگوی پیش‌فرض: اعداد خود برنامه (برای جدول «تفاوت الگوی پیش‌فرض») */
export function defaults(): any {
  const d: any = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S);
  const r = (p: any) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100];
  return {
    D: d.b.D, AH: d.b.AH, armLenB: d.b.back.armLen, armLenF: d.b.front.armLen, neckLenB: d.b.back.neckLen, neckLenF: d.b.front.neckLen,
    Sb: r(d.b.back.Sb), Cb: r(d.b.back.C), S: r(d.b.front.S), S0: r(d.b.front.S0), Cf: r(d.b.front.C), BP: r(d.b.front.BP), chestGap: d.b.chestGap, theta: (d.b.theta * 180) / Math.PI,
    U: r(d.b.U), Wp: r(d.b.Wp), Hp: r(d.b.Hp), cutY: d.cutY, hemX: d.side[d.side.length - 1].b.x,
    sleeve: { ok: d.s.ok, W: d.s.W, h: d.s.h, a: d.s.a, capLenB: d.s.capLenB, capLenF: d.s.capLenF },
    fit: d.fit.status,
  };
}

export function fields(): any {
  return { M: M_FIELDS.map((f: any) => ({ key: f.key, label: f.label, hint: f.hint })), E: E_FIELDS.map((f: any) => ({ key: f.key, label: f.label, hint: f.hint })) };
}

export function parseNums(): { ok: number; bad: string[] } {
  const cases: [string, number][] = [
    ["2,5", 2.5], ["۲/۵", 2.5], ["2/5", 2.5], ["۲٫۵", 2.5], ["2٫5", 2.5], ["۲.۵", 2.5], [".5", 0.5], ["−۱٫۵", -1.5], ["2,5٠", 2.5], ["۱٠", 10], ["۲,۵", 2.5], ["۱۲/۲۵", 12.25],
  ];
  const bad: string[] = [];
  for (const [raw, want] of cases) {
    const got = parseNum(raw);
    if (got === null || Math.abs(got - want) > 1e-12) bad.push(`${raw}→${got}`);
  }
  return { ok: cases.length - bad.length, bad };
}

const ALL_LAYERS = ["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula"];

/** ساخت PDF واقعی برای هر کار؛ خطاها گزارش می‌شوند نه پنهان */
export async function makePdfs(jobs: any[], dir: string): Promise<any[]> {
  fs.mkdirSync(dir, { recursive: true });
  const out: any[] = [];
  for (const j of jobs) {
    const file = path.join(dir, `${j.name}.pdf`);
    try {
      const d: any = buildDraft(j.M, j.E, j.S);
      const scene: any = buildScene(d);
      const audit = auditDraft(d, scene);
      const layers = new Set<string>(j.layers ?? [...ALL_LAYERS, ...(j.S.seam.on ? ["seam"] : [])]);
      const paper = Array.isArray(j.paper) ? { w: j.paper[0], h: j.paper[1] } : j.paper;
      const pieces: string[] = j.pieces ?? PIECES;
      const bytes = await makePdf({ draft: d, scene, audit, title: j.title ?? "الگوی آزمون", client: j.client ?? "", date: "۱ فروردین ۱۴۰۴", paper, pieces, layers } as any);
      fs.writeFileSync(file, bytes);
      const plans = planTiles(scene, pieces as any, layers as any, paper);
      out.push({ name: j.name, file, bytes: bytes.length, summary: summaryPages(paper), pages: pageCount(plans, paper), paper: j.paper });
    } catch (e: any) {
      out.push({ name: j.name, file: null, error: String(e?.message ?? e), paper: j.paper });
    }
  }
  return out;
}

export function makeSvgs(jobs: any[], dir: string): any[] {
  const out: any[] = [];
  for (const j of jobs) {
    try {
      const d: any = buildDraft(j.M, j.E, j.S);
      const scene: any = buildScene(d);
      const layers = new Set<string>(j.layers ?? [...ALL_LAYERS, ...(j.S.seam.on ? ["seam"] : [])]);
      const svg = sceneToSvg(scene, { layers: layers as any, pieces: j.pieces ?? PIECES, text: "outline", title: "الگوی آزمون" });
      fs.writeFileSync(path.join(dir, `${j.name}.svg`), svg);
      const bad = /NaN|Infinity/.test(svg);
      out.push({ name: j.name, badNumber: bad, empty: /<svg[^>]*>\s*<title>/.test(svg) && !/<g /.test(svg) });
    } catch (e: any) {
      out.push({ name: j.name, error: String(e?.message ?? e) });
    }
  }
  return out;
}

const btn = (html: string, label: string): boolean | null => {
  const m = [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].find((x) => x[2].includes(label));
  return m ? /\bdisabled\b/.test(m[1]) : null;
};
const MARK = "یادداشت‌آزمون‌بدن";
/** رندر واقعی پنجرهٔ خروجی (بدون مرورگر) برای بررسی قفل بودن دکمه‌ها و دیده شدن هشدارها */
export function dialogs(): any {
  const d: any = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S);
  const scene: any = buildScene(d);
  const rows = (level: string, n = 1) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, group: "دورها", label: `ردیف آزمون ${i}`, value: "۱", target: "۲", level, note: "توضیح آزمون" }));
  const render = (audit: any[], layers: string[], body?: any) =>
    renderToStaticMarkup(createElement(ExportDialog as any, { draft: d, scene, audit, layers: new Set(layers), title: "t", client: "", onClose: () => {}, body }));
  const both = (html: string) => ({ pdf: btn(html, "گرفتن PDF"), svg: btn(html, "گرفتن SVG") });
  let res: any = {};
  try {
    const bad = both(render(rows("bad"), ALL_LAYERS));
    const warn = both(render(rows("warn"), ALL_LAYERS));
    const clean = both(render([], ALL_LAYERS));
    const bodyHtml = render([], ALL_LAYERS, [{ key: "back", msg: MARK }]);
    const none = render([], []);
    const shirt = render([], ["shirt"]);
    res = {
      badBlocksPdf: bad.pdf === true ? 1 : 0,
      badBlocksSvg: bad.svg === true ? 1 : 0,
      warnAllows: warn.pdf === false && warn.svg === false ? 1 : 0,
      cleanAllows: clean.pdf === false && clean.svg === false ? 1 : 0,
      bodyShown: bodyHtml.includes(MARK) ? 1 : 0,
      emptyLayersBlocks: none.pdf === true && none.svg === true ? 1 : 0,
      emptyLayersMsg: /برای چاپ انتخاب نشده/.test(none) ? 1 : 0,
      pieceEmptyBlocks: shirt.pdf === true && shirt.svg === true ? 1 : 0,
      pieceEmptyMsg: /برای چاپ انتخاب نشده/.test(shirt) ? 1 : 0,
    };
  } catch (e: any) {
    res = { dialogThrew: 1, dialogError: String(e?.message ?? e) };
  }
  const g: any = gate;
  if (g.__missing) res.gateMissing = 1;
  else {
    const run = (audit: any[], layers: string[]) => g.exportGate({ audit, body: [], pieces: PIECES, layers: new Set(layers), scene });
    res.gateBadBlocks = run(rows("bad"), ALL_LAYERS).blocked ? 1 : 0;
    res.gateEmptyBlocks = run([], []).blocked ? 1 : 0;
    res.gatePieceEmptyBlocks = run([], ["shirt"]).blocked ? 1 : 0;
    res.gateCleanAllows = run([], ALL_LAYERS).blocked ? 0 : 1;
  }
  return res;
}
