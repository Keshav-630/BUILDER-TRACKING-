import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/** For uptime monitors: checks the app and the database are alive. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, at: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
