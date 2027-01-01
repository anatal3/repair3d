import { NextResponse, type NextRequest } from "next/server";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * An installed copy answers only under its own address. Without this, a web
 * page could point a name of its own at 127.0.0.1 and then read or change the
 * app from the user's browser (DNS rebinding).
 */
export function proxy(request: NextRequest) {
  if (process.env.ROOZANEH_STRICT_HOST !== "1" || LOCAL.test(request.headers.get("host") ?? "")) {
    return NextResponse.next();
  }
  return new NextResponse("روزنه فقط از نشانی localhost باز می‌شود.", {
    status: 421,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export const config = { matcher: "/((?!_next/static).*)" };
