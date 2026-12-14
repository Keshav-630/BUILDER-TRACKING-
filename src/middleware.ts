import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

const PUBLIC = ["/login", "/api/health", "/manifest.webmanifest", "/sw.js", "/icon.svg", "/offline"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  // Owners (clients) only ever see their own pages.
  if (session.role === "CLIENT" && pathname.startsWith("/api/") && !pathname.startsWith("/api/files")) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  if (session.role === "CLIENT" && !(pathname.startsWith("/my") || pathname.startsWith("/api/files") || pathname.startsWith("/receipt"))) {
    const url = req.nextUrl.clone();
    url.pathname = "/my";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
