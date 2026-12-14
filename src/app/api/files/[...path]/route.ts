import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { readUpload } from "@/lib/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

/** Serves photos/bills only to people who may see that site. Path: <siteId>/<file> */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const u = await getUser();
  if (!u) return new NextResponse("Not logged in", { status: 401 });
  const { path } = await params;
  if (path.length !== 2 || path.some((p) => p.includes("..") || p.includes("\\"))) return new NextResponse("Bad path", { status: 400 });
  const [siteId, file] = path;
  const site = await prisma.site.findFirst({ where: { ...siteScope(u), id: siteId }, select: { id: true } });
  if (!site) return new NextResponse("Not found", { status: 404 });
  // Owners may only open photos from updates that were sent to them (not bills, not team-only photos).
  if (u.role === "CLIENT") {
    const shared = await prisma.photo.findFirst({
      where: { path: `${siteId}/${file}`, deletedAt: null, update: { deletedAt: null, sharedWithOwner: true } },
      select: { id: true },
    });
    if (!shared) return new NextResponse("Not found", { status: 404 });
  }
  try {
    const buf = await readUpload(`${siteId}/${file}`);
    const ext = file.split(".").pop()?.toLowerCase() ?? "";
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
