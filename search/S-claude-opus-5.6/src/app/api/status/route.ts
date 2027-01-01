import { sql } from "drizzle-orm";
import { db } from "@/db";
import { chromiumPath } from "@/engine/browser";
import { internationalConnected } from "@/engine/guard";
import { lastKnownNetworkUp, netState, systemResolverIsForeign, systemResolvers } from "@/engine/net";
import { ensureSeeded } from "@/engine/seed";
import { getSettings } from "@/engine/settings";
import { taggerStatus } from "@/engine/tagger";
import { toolPath } from "@/engine/tools";
import { handle } from "../respond";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handle(async () => {
    void ensureSeeded().catch((e) => console.error("seed", e.message));
    const connected = await internationalConnected();
    const counts = (await db.execute(sql`select status, count(*)::int as n from sites group by status`)).rows as { status: string; n: number }[];
    const [totals] = (await db.execute(sql`select (select count(*)::int from pages where status = 'working') as pages, (select count(*)::int from links) as links,
      (select count(*)::int from user_overrides) as overrides`)).rows;
    const base = { connected, networkUp: connected || lastKnownNetworkUp(), counts, totals };
    if (!new URL(request.url).searchParams.has("full")) return base;
    const logged = (await db.execute(sql`select at, via, host, address, url, outcome from net_log order by id desc limit 200`)).rows;
    return {
      ...base,
      settings: await getSettings(),
      systemResolvers: systemResolvers(),
      systemResolverForeign: systemResolverIsForeign(),
      tools: {
        chromium: chromiumPath(),
        httpx: toolPath("httpx"),
        dnsx: toolPath("dnsx"),
        katana: toolPath("katana"),
        tagger: await taggerStatus(),
      },
      memoryLog: netState.ring.slice(0, 200),
      log: logged,
    };
  });
}
