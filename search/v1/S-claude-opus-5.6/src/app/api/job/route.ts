import { controlJob } from "@/engine/search";
import { body, handle } from "../respond";

export async function POST(request: Request) {
  return handle(async () => {
    const data = await body(request);
    await controlJob(Number(data.id), data.action === "resume" ? "resume" : "pause");
    return { ok: true };
  });
}
