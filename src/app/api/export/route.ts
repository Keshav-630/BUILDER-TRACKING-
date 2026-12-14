import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { buildWorkbook } from "@/lib/export";
import { auditNote } from "@/lib/db";
import { todayISO } from "@/lib/format";

export async function GET() {
  const u = await getUser();
  if (!u || (u.role !== "ADMIN" && u.role !== "ACCOUNTANT")) return new NextResponse("Not allowed", { status: 403 });
  const wb = await buildWorkbook();
  const buf = await wb.xlsx.writeBuffer();
  await auditNote(u.id, "export", "site", "all");
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="buildtrack-${todayISO()}.xlsx"`,
    },
  });
}
