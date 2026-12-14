import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { auditNote } from "@/lib/db";
import { buildStatement, statementFileName } from "@/lib/statement";
import { statementPdf, statementXlsx } from "@/lib/statement-files";

export const runtime = "nodejs";

/** GET /api/export/statement?site=<id|ALL>&from=YYYY-MM-DD&to=YYYY-MM-DD&format=xlsx|pdf */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u || u.role === "CLIENT") return new NextResponse("Not allowed", { status: 403 });
  const q = new URL(req.url).searchParams;
  const format = q.get("format") === "pdf" ? "pdf" : "xlsx";
  const site = q.get("site") ?? "";
  if (!site) return new NextResponse("Choose a site", { status: 400 });
  // "All sites" is for the office; engineers export one of their sites at a time
  if (site === "ALL" && u.role === "ENGINEER") return new NextResponse("Not allowed", { status: 403 });

  const s = await buildStatement(u, site, q.get("from"), q.get("to"));
  if (!s) return new NextResponse("Site not found", { status: 404 });

  const body = format === "pdf" ? await statementPdf(s) : await statementXlsx(s);
  await auditNote(u.id, `export-${format}`, "site", site, { from: s.from, to: s.to });
  return new NextResponse(body as BodyInit, {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${statementFileName(s, format)}"`,
      "Cache-Control": "no-store",
    },
  });
}
