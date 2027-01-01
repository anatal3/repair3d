import { search } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q") ?? "";
  const result = await search(term.slice(0, 200));
  return result ? Response.json(result) : Response.json({ error: "واژه‌ای برای جستجو نیست." }, { status: 400 });
}
