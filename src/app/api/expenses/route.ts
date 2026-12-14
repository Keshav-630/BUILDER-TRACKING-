import { NextResponse } from "next/server";
import { getUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { createRec } from "@/lib/db";
import { saveUpload } from "@/lib/storage";
import { EXPENSE_CATEGORIES, PAY_MODES } from "@/lib/format";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Add an expense. Used by the quick-expense screen and by the offline queue.
 * The id comes from the phone: sending the same entry twice is safe (idempotent).
 */
export async function POST(req: Request) {
  const u = await getUser();
  if (!u || !STAFF.includes(u.role)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });

  const fd = await req.formData();
  const id = String(fd.get("id") ?? "");
  const siteId = String(fd.get("siteId") ?? "");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[,₹\s]/g, ""));
  const category = String(fd.get("category") ?? "Misc");
  const mode = String(fd.get("mode") ?? "CASH");
  const note = String(fd.get("note") ?? "").trim() || null;
  const dateStr = String(fd.get("date") ?? "");

  if (!UUID.test(id)) return NextResponse.json({ error: "Bad entry id" }, { status: 400 });
  if (!(amount > 0)) return NextResponse.json({ error: "Enter an amount more than 0" }, { status: 400 });
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category))
    return NextResponse.json({ error: "Pick a category" }, { status: 400 });
  if (!PAY_MODES.some((p) => p.value === mode)) return NextResponse.json({ error: "Pick how it was paid" }, { status: 400 });

  // Already saved (retry from offline queue)? Then it's fine.
  const existing = await prisma.expense.findUnique({ where: { id }, select: { id: true } });
  if (existing) return NextResponse.json({ ok: true, duplicate: true });

  const site = await prisma.site.findFirst({ where: { ...siteScope(u), id: siteId }, select: { id: true } });
  if (!site) return NextResponse.json({ error: "Site not found or not yours" }, { status: 400 });

  let billPhoto: string | null = null;
  try {
    billPhoto = await saveUpload(fd.get("photo") as File | null, site.id);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(dateStr + "T00:00:00.000Z") : new Date();

  await createRec(
    "expense",
    { id, siteId: site.id, amount, category, mode, note, date, billPhoto, paidById: u.id },
    u.id,
  );
  return NextResponse.json({ ok: true });
}
