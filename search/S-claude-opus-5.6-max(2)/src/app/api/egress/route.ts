import { open } from "node:fs/promises";
import { EGRESS_FILE } from "@/lib/paths";
import type { EgressRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const TAIL = 600_000;

/** The newest part of the connection log, newest first. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const [tool, result] = [query.get("tool"), query.get("result")];
  let text = "";
  try {
    const file = await open(EGRESS_FILE);
    try {
      const { size } = await file.stat();
      const length = Math.min(size, TAIL);
      const { buffer } = await file.read(Buffer.alloc(length), 0, length, size - length);
      text = buffer.toString("utf8");
      if (size > length) text = text.slice(text.indexOf("\n") + 1);
    } finally {
      await file.close();
    }
  } catch {
    return Response.json([]);
  }
  const good = new Set(["ok", "NOERROR"]);
  const rows: EgressRow[] = [];
  for (const line of text.trimEnd().split("\n").reverse()) {
    if (rows.length >= 300) break;
    try {
      const row = JSON.parse(line) as EgressRow;
      if (tool && row.tool !== tool) continue;
      if (result === "ok" && !good.has(row.result)) continue;
      if (result === "blocked" && row.result !== "blocked") continue;
      if (result === "fail" && (good.has(row.result) || row.result === "blocked")) continue;
      rows.push(row);
    } catch {
      // a line that is still being written
    }
  }
  return Response.json(rows);
}
