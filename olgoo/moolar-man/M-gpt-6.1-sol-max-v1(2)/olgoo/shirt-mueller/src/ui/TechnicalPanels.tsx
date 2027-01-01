import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ArrowDownToLine,
  ExternalLink,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Focus,
  Info,
} from "lucide-react";
import {
  FIELDS,
  evidenceFor,
  ORIGIN_LABEL,
  SOURCES,
  type Inputs,
} from "../core/fields";
import type { Draft } from "../core/types";
import { MUSLIN, type AuditRow } from "../core/audit";
import { STEPS } from "../core/steps";
import { downloadFile, filename } from "../export/file";
import { ShirtSketch } from "./Brand";
const n = (value?: number) =>
  value === undefined
    ? "--"
    : value.toLocaleString("fa-IR", { maximumFractionDigits: 3 });
export function AuditPanel({
  rows,
  draft,
  name,
}: {
  rows: AuditRow[];
  draft: Draft;
  name: string;
}) {
  const [filter, setFilter] = useState("all");
  const fail = rows.filter((r) => r.status === "fail"),
    pass = rows.filter((r) => r.status === "pass");
  return (
    <>
      <div className={`audit-summary ${fail.length ? "has-errors" : ""}`}>
        {fail.length ? <AlertTriangle size={26} /> : <CheckCircle2 size={26} />}
        <div>
          <h3>
            {fail.length
              ? `${n(fail.length)} کنترل نیاز به اصلاح دارد`
              : "هندسه از کنترل‌های جاری عبور کرد"}
          </h3>
          <p>
            {n(pass.length)} کنترل موفق؛ این نتیجه تأیید تن‌خور یا تطبیق با کتاب
            چاپی نیست.
          </p>
        </div>
        <button
          className="button button-outline"
          onClick={() =>
            downloadFile(
              JSON.stringify(
                {
                  app: "Olgoo Shirt Mueller",
                  generated: new Date().toISOString(),
                  input: draft.input,
                  derived: draft.derived,
                  targets: draft.targets,
                  rows,
                  notes: draft.notes,
                  values: FIELDS.map((f) => ({
                    key: f.key,
                    label: f.label,
                    value: draft.input.values[f.key],
                    ...evidenceFor(draft.input, f.key),
                  })),
                },
                null,
                2,
              ),
              `${filename(name)}-audit.json`,
              "application/json",
            )
          }
        >
          <ArrowDownToLine size={16} />
          گزارش JSON
        </button>
      </div>
      <div className="technical-warning">
        <Info size={18} />
        <p>
          مقادیر درز، محیط و دهانه از مسیرهای رسم‌شده اندازه‌گیری می‌شوند. کنترل
          تقاطع عددی است، نه اثبات تحلیلی برای تمام مقادیر ممکن. {MUSLIN}
        </p>
      </div>
      <div className="audit-filter">
        {[
          { id: "all", label: "همه کنترل‌ها" },
          { id: "fail", label: "خطاها" },
          { id: "warning", label: "محدودیت‌ها" },
        ].map((f) => (
          <button
            key={f.id}
            className={filter === f.id ? "selected" : ""}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="table-scroll">
        <table className="audit-table">
          <thead>
            <tr>
              <th>کنترل</th>
              <th>اندازه واقعی</th>
              <th>هدف</th>
              <th>اختلاف</th>
              <th>نتیجه</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => filter === "all" || r.status === filter)
              .map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.label}</strong>
                    <small>{r.detail}</small>
                  </td>
                  <td dir="ltr">{n(r.actual)}</td>
                  <td dir="ltr">{n(r.target)}</td>
                  <td dir="ltr">{n(r.delta)}</td>
                  <td>
                    <span className={`audit-badge ${r.status}`}>
                      {r.status === "pass"
                        ? "قبول"
                        : r.status === "fail"
                          ? "خطا"
                          : "تأیید نشده"}
                    </span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {filter === "fail" && !fail.length && (
          <div className="empty-state">
            <CheckCircle2 size={28} />
            <h3>خطای هندسی جاری وجود ندارد</h3>
            <p>محدودیت‌های مهندسی همچنان باید در نمونه متقال بررسی شوند.</p>
          </div>
        )}
      </div>
    </>
  );
}
export function SourcesPanel({
  input,
  focusField,
}: {
  input: Inputs;
  focusField: string | null;
}) {
  const [mode, setMode] = useState<"rules" | "values">("rules");
  const field = FIELDS.find((f) => f.key === focusField);
  const evidence = field ? evidenceFor(input, field.key) : null;
  const rules = [
    [
      "قد کمر پشت",
      "Bh / 4",
      "سند",
      "اندازه مستقیم بدن ارجح؛ آزادی قد جدا اعمال می‌شود.",
    ],
    [
      "عمق حلقه",
      "Cg / 10 + 12",
      "سند",
      "آزادی عمق و کسر نهایی در دو پارامتر مستقل.",
    ],
    [
      "عرض پشت تا ۱۱۲",
      "0.2 Cg − 1",
      "سند",
      "برای Cg = 112 همین شاخه اجرا می‌شود.",
    ],
    [
      "عرض پشت بالای ۱۱۲",
      "0.1 Cg + 10.5",
      "سند",
      "پرش ۰٫۳ سانتی‌متری حفظ و در سینه جبران می‌شود.",
    ],
    [
      "عرض حلقه",
      "0.1 Cg + 2",
      "سند",
      "فرمول خام پیراهن، نه ستون آزادی‌دار جدول A.",
    ],
    [
      "عرض سینه تا ۱۱۲",
      "0.2 Cg − 1",
      "سند",
      "پس از جایگزینی عرض پشت اندازه‌گیری‌شده، برای حفظ دور سینه تراز می‌شود.",
    ],
    [
      "عرض سینه بالای ۱۱۲",
      "Cg / 2 − Bw − Sw",
      "سند",
      "جمع خام دقیقاً نصف دور سینه می‌ماند.",
    ],
    [
      "عرض گردن",
      "neck_girth / 6",
      "سند",
      "neckline_girth در این فرمول استفاده نمی‌شود.",
    ],
    [
      "عرض شکم",
      "max(Cw, Wg / 4 − d)",
      "سند",
      "d بین ۰٫۵ تا ۱؛ شکل پهلو جدا به دور هدف کمر مقید است.",
    ],
    [
      "قد پیراهن",
      "Bh / 2 − 14",
      "منبع",
      "در متن عمومی کتاب ۱۳ تا ۱۵؛ قابل ویرایش در تعادل و سرشانه.",
    ],
    [
      "تاج تخت جذب",
      "measured Ac / 3 − 6",
      "سند",
      "این عدد برای همه فرم‌ها حکم قطعی ندارد.",
    ],
    [
      "تاج معمولی و آزاد",
      "measured Ac / 3 − k",
      "فرض",
      "k معمولی ۵ و آزاد ۶؛ برازش عرض هر نیمه از طول واقعی حلقه.",
    ],
    [
      "دهانه آستین",
      "cuff attachment + 2 × pleat",
      "فرض",
      "روی‌هم‌گرد آزاد مچ وارد طول اتصال نشده است.",
    ],
    [
      "پایه و برگردان یقه",
      "measured neckline → CB solve",
      "فرض",
      "اعداد ارتفاع از منابع؛ مختصات بزیه و تبدیل به یقه دو تکه مهندسی است.",
    ],
  ];
  return (
    <>
      {field && evidence && (
        <div className="evidence-feature">
          <span className={`origin ${evidence.kind}`}>
            {ORIGIN_LABEL[evidence.kind]}
          </span>
          <div>
            <h3>
              {field.label} <b>{n(input.values[field.key])}</b>
            </h3>
            <p>{evidence.note}</p>
            {evidence.url && (
              <a href={evidence.url} target="_blank" rel="noreferrer">
                مشاهده منبع
                <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>
      )}
      <div className="technical-warning">
        <BookOpen size={20} />
        <p>
          این نرم‌افزار محصول رسمی مولر و زون نیست. فرمول‌های مستند از بازسازی
          منحنی‌ها جدا شده‌اند. هیچ فرض تکمیلی به نام قاعده قطعی مولر ثبت نشده
          است.
        </p>
      </div>
      <div className="audit-filter">
        <button
          className={mode === "rules" ? "selected" : ""}
          onClick={() => setMode("rules")}
        >
          قواعد و راستی‌آزمایی
        </button>
        <button
          className={mode === "values" ? "selected" : ""}
          onClick={() => setMode("values")}
        >
          منشأ همه مقادیر
        </button>
      </div>
      {mode === "rules" ? (
        <>
          <div className="resolution-list">
            <section>
              <h3>آزادی باسن: تصمیم محافظه‌کارانه</h3>
              <p>
                عین ادعای انتقادی «۸ سانتی‌متر روی کل دور بیش از حد است» در منبع
                عمومیِ بازشده تأیید نشد. صفحه Basiswissen برای لباس جذب زنانه،
                آزادی ۴ تا ۶ روی کل باسن را ذکر می‌کند؛ تعمیم آن به پیراهن
                مردانه موجه نیست. سیاست عملیاتی، حفظ حد ۸ روی نصف طبق سند است؛
                عمومی بودن این حد در مولر از منبع اولیه تأیید نشده است.
              </p>
              <a href={SOURCES.sleeve} target="_blank" rel="noreferrer">
                زمینه متن آموزشی
                <ExternalLink size={12} />
              </a>
            </section>
            <section>
              <h3>مرز ۱۱۲: پرشِ بخش‌ها، نه محیط</h3>
              <p>
                فرمول رسمی قطعه‌ای دست‌کاری نشده است. در عبور از مرز، پشت حدود
                ۰٫۳ زیاد و سینه حدود ۰٫۳ کم می‌شود؛ جمع و محیط نهایی پیوسته باقی
                می‌مانند. آزمون مستقل مقادیر دو سوی مرز در پوشه audit اجرا
                می‌شود.
              </p>
            </section>
            <section>
              <h3>دو جدول، دو هویت مستقل</h3>
              <p>
                A فاقد گردن، مچ و بازو است. این مقادیر در A فرض آغازین‌اند و از
                B کپی نشده‌اند. قد و اندازه‌های کمر و باسن فقط از جدول
                انتخاب‌شده می‌آیند؛ Sd و Bw و Sw و Cw آزادی‌دارِ A نادیده گرفته
                شده‌اند.
              </p>
            </section>
            <section>
              <h3>سجاف از دید پوشنده</h3>
              <p>
                جادکمه روی چپ و دکمه روی راست قرار دارد. اعداد ۱٫۵ و ۳ از سند
                هستند؛ تبدیل سجاف یکپارچه به سجاف دوختنی جدا، انتخاب مهندسی صریح
                این برنامه است. گام ۹٫۵ از مقاله ۱۰ ژوئیه ۲۰۲۳ انتخاب شد؛ صفحه
                دیگر ۹٫۲ دارد.
              </p>
            </section>
          </div>
          <div className="table-scroll">
            <table className="formula-table">
              <thead>
                <tr>
                  <th>پارامتر</th>
                  <th>رابطه</th>
                  <th>برچسب</th>
                  <th>دامنه اعتبار</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r[0]}>
                    <td>{r[0]}</td>
                    <td dir="ltr">{r[1]}</td>
                    <td>{r[2]}</td>
                    <td>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="source-heading">منابع بررسی‌شده</h3>
          <div className="source-links">
            {[
              {
                name: "اندازه‌گیری و محاسبات مردانه",
                url: SOURCES.measurements,
              },
              {
                name: "پیراهن نوازندگان، ۱۰ ژوئیه ۲۰۲۳",
                url: SOURCES.conductor,
              },
              { name: "پیراهن ۶۰۳۷: یقه، مچ، پیلی و چاک", url: SOURCES.shirt },
              { name: "جیب پیراهن سافاری", url: SOURCES.pocket },
              {
                name: "متن ثانویه قابل جست‌وجوی Fundamentals",
                url: SOURCES.transcript,
              },
            ].map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                {s.name}
                <ExternalLink size={14} />
              </a>
            ))}
          </div>
        </>
      ) : (
        <div className="table-scroll">
          <table className="formula-table">
            <thead>
              <tr>
                <th>پارامتر</th>
                <th>مقدار</th>
                <th>منشأ</th>
                <th>توضیح و منبع</th>
              </tr>
            </thead>
            <tbody>
              {FIELDS.map((f) => {
                const e = evidenceFor(input, f.key);
                return (
                  <tr key={f.key}>
                    <td>
                      {f.label}
                      <small dir="ltr">{f.key}</small>
                    </td>
                    <td>{n(input.values[f.key])}</td>
                    <td>
                      <span className={`origin ${e.kind}`}>
                        {ORIGIN_LABEL[e.kind]}
                      </span>
                    </td>
                    <td>
                      {e.note}
                      {e.url && (
                        <a href={e.url} target="_blank" rel="noreferrer">
                          <ExternalLink size={13} />
                          منبع
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
export function GuidePanel({
  step,
  setStep,
  onShow,
}: {
  step: number;
  setStep: (i: number) => void;
  onShow: () => void;
}) {
  const s = STEPS[step];
  return (
    <div className="guide-layout">
      <aside className="guide-chapters">
        {STEPS.map((item, i) => (
          <button
            key={item.id}
            className={step === i ? "active" : ""}
            onClick={() => setStep(i)}
          >
            <span>{n(i + 1)}</span>
            {item.title}
          </button>
        ))}
      </aside>
      <div className="guide-chapter">
        <div className="guide-illustration">
          <ShirtSketch />
          <span>از اندازه، تا الگوی قابل آزمون.</span>
        </div>
        <small>
          مرحله {n(step + 1)} از {n(STEPS.length)}
        </small>
        <h3>{s.title}</h3>
        <p>{s.description}</p>
        <div className="guide-formula" dir="ltr">
          {s.formula}
        </div>
        {step === 0 && (
          <ol className="measurement-guide">
            <li>
              دور سینه را افقی و روی برجسته‌ترین قسمت، بدون سفت کردن متر بگیرید.
            </li>
            <li>
              برای عمق حلقه، نوار مقوایی زیر بغل و اندازه مهره گردن تا لبه نوار
              استفاده شود.
            </li>
            <li>
              قد بالاتنه پشت، قد جلو و عرض پشت را روی بدن با برآورد فرمول مقایسه
              کنید.
            </li>
            <li>
              در جدول A گردن، مچ و بازو را حتماً با اندازه واقعی جایگزین کنید.
            </li>
          </ol>
        )}
        <button className="text-button guide-show" onClick={onShow}>
          <Focus size={16} />
          نمایش این مرحله روی میز
        </button>
        <div className="guide-navigation">
          <button
            className="button button-outline"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            <ArrowRight size={16} />
            مرحله قبل
          </button>
          <button
            className="button button-primary"
            disabled={step === STEPS.length - 1}
            onClick={() => setStep(step + 1)}
          >
            مرحله بعد
            <ArrowLeft size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
