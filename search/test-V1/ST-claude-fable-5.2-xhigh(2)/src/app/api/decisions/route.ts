import { addDecision, listDecisions } from "@/lib/analysis";

export const dynamic = "force-dynamic";

const TOPICS = new Set(["base", "sources", "tls-policy", "probe-policy", "drop-postgresql", "drop-node", "other"]);
const CHOICES = new Set(["approve", "reject", "question"]);

export async function GET() {
  return Response.json({ decisions: await listDecisions() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { topic?: unknown; decision?: unknown; note?: unknown } | null;
  const topic = typeof body?.topic === "string" ? body.topic : "";
  const decision = typeof body?.decision === "string" ? body.decision : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "";
  if (!TOPICS.has(topic) || !CHOICES.has(decision)) {
    return Response.json({ error: "موضوع یا تصمیم نامعتبر است." }, { status: 400 });
  }
  try {
    return Response.json({ decision: await addDecision(topic, decision, note) }, { status: 201 });
  } catch {
    return Response.json({ error: "ثبت در پایگاه داده ممکن نشد." }, { status: 500 });
  }
}
