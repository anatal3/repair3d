import { deleteForever, wrongTag } from "@/lib/actions";
import { recording } from "@/lib/guard";

export const POST = recording(async (request) => {
  const body = await request.json().catch(() => null);
  const scope = body?.scope === "domain" ? "domain" : "url";
  const target = String(body?.target ?? "");
  if (!target) return Response.json({ error: "نشانی مشخص نیست." }, { status: 400 });
  if (body?.action === "delete") await deleteForever(scope, target);
  else if (body?.action === "wrong-tag" && body?.tag) await wrongTag(scope, target, String(body.tag));
  else return Response.json({ error: "دستور ناشناخته است." }, { status: 400 });
  return Response.json({ ok: true });
});
