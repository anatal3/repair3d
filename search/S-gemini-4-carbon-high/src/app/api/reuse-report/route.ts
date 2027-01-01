import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const mdPath = path.join(process.cwd(), "REUSE_AND_ARCHITECTURE.md");
    const content = fs.existsSync(mdPath)
      ? fs.readFileSync(mdPath, "utf8")
      : "";
    return NextResponse.json({ ok: true, content });
  } catch {
    return NextResponse.json({ ok: false, content: "" }, { status: 500 });
  }
}
