/** Minimal HTML → text/links extraction (trafilatura is the intended runtime tool in the bundle). */
export interface ExtractedPage {
  title: string | null;
  text: string;
  links: { url: string; anchor: string }[];
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»",
  hellip: "…", ndash: "–", mdash: "—", middot: "·", times: "×", divide: "÷",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(x?[0-9a-fA-F]+);/g, (_, h: string) => {
      const n = h.toLowerCase().startsWith("x") ? parseInt(h.slice(1), 16) : parseInt(h, 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : " ";
    })
    .replace(/&([a-zA-Z]+);/g, (_, name: string) => ENTITIES[name.toLowerCase()] ?? " ");
}

export function stripHtml(html: string): { title: string | null; text: string } {
  let s = html;
  let title: string | null = null;
  const tMatch = s.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (tMatch) title = decodeEntities(tMatch[1]).replace(/\s+/g, " ").trim() || null;
  s = s
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|header|footer|td|th)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s);
  s = s.replace(/\u00a0/g, " ").replace(/[ \t\f\v]+/g, " ").replace(/\n\s+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title, text: s };
}

export function extractLinks(html: string, baseUrl: string): { url: string; anchor: string }[] {
  const out = new Map<string, string>();
  const re = /<a\b[^>]*?href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const href = (m[2] ?? m[3] ?? m[4] ?? "").trim();
    if (!href || /^(javascript|mailto|tel|data|irc):/i.test(href) || href.startsWith("#")) continue;
    try {
      const u = new URL(href, baseUrl);
      u.hash = "";
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      const anchor = decodeEntities(m[5].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 200);
      const key = u.toString();
      if (!out.has(key)) out.set(key, anchor);
    } catch {
      /* skip bad hrefs */
    }
  }
  return [...out.entries()].map(([url, anchor]) => ({ url, anchor }));
}

const CAPTCHA_PATTERNS = [
  /g-recaptcha/i, /h-captcha/i, /recaptcha\/api/i, /لطفاً کد(\s|‌)?امنیتی/i, /کد امنیتی را وارد/i,
  /attention required/i, /cf-chl/i, /just a moment/i, /challenge-platform/i, /verifying you are human/i,
  /i am not a robot/i, /من ربات نیستم/i, /verify you are human/i,
];
const LOGIN_PATTERNS = [/type=["']password["']/i, /name=["'](password|pass|passwd)["']/i, /ورود به حساب/i, /sign[- ]?in to continue/i, /log[- ]?in required/i];
const EMPTY_MARKERS = [/<body[^>]*>\s*<\/body>/i];

export function detectBlocking(html: string, text: string): { kind: "captcha" | "login" | null; detail?: string } {
  for (const p of CAPTCHA_PATTERNS) if (p.test(html)) return { kind: "captcha", detail: String(p) };
  for (const p of LOGIN_PATTERNS) if (p.test(html)) return { kind: "login", detail: String(p) };
  if (EMPTY_MARKERS.some((p) => p.test(html))) return { kind: "captcha", detail: "empty-body" };
  if (text.trim().length < 40 && text.trim().length > 0) return { kind: "captcha", detail: "thin-content(<40 chars)" };
  return { kind: null };
}
