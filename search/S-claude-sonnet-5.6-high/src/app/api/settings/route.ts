import { assertShutdown } from "@/engine/guard";
import { clearDnsCache } from "@/engine/net";
import { saveSettings } from "@/engine/settings";
import { body, handle } from "../respond";

export async function POST(request: Request) {
  return handle(async () => {
    const data = await body(request);
    await assertShutdown();
    await saveSettings(data);
    clearDnsCache();
    return { ok: true };
  });
}
