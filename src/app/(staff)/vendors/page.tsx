import Link from "next/link";
import { requireUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { num, rupees, rupeesShort } from "@/lib/format";
import { PageHeader, Page, Empty, Details, Field, Stat } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { createVendor } from "@/app/actions/materials";

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser(STAFF);
  const { q = "" } = await searchParams;
  const vendors = await prisma.vendor.findMany({
    where: { deletedAt: null, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { material: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: { name: "asc" },
  });
  const ids = vendors.map((v) => v.id);
  const [bought, paid] = await Promise.all([
    prisma.purchase.groupBy({ by: ["vendorId"], where: { deletedAt: null, vendorId: { in: ids } }, _sum: { amount: true } }),
    prisma.vendorPayment.groupBy({ by: ["vendorId"], where: { deletedAt: null, vendorId: { in: ids } }, _sum: { amount: true } }),
  ]);
  const bM = new Map(bought.map((b) => [b.vendorId, num(b._sum.amount)]));
  const pM = new Map(paid.map((p) => [p.vendorId, num(p._sum.amount)]));
  const rows = vendors.map((v) => ({ v, due: (bM.get(v.id) ?? 0) - (pM.get(v.id) ?? 0), bought: bM.get(v.id) ?? 0 })).sort((a, b) => b.due - a.due);
  const totalDue = rows.reduce((a, r) => a + Math.max(0, r.due), 0);

  return (
    <>
      <PageHeader title="Vendors & suppliers" subtitle="What you owe each shop" back="/more" />
      <Page>
        <Stat label="Total you owe vendors" value={rupees(totalDue)} tone={totalDue > 0 ? "amber" : "green"} />
        <Details summary="＋ Add vendor">
          <ActionForm action={createVendor} submit="Add vendor">
            <Field label="Shop / vendor name">
              <input name="name" className="input" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone">
                <input name="phone" type="tel" inputMode="numeric" className="input" />
              </Field>
              <Field label="Supplies">
                <input name="material" className="input" placeholder="Cement, steel…" />
              </Field>
            </div>
            <Field label="GSTIN (optional)">
              <input name="gstin" className="input" />
            </Field>
          </ActionForm>
        </Details>
        <form className="flex gap-2">
          <input name="q" defaultValue={q} className="input" placeholder="Search vendor or material…" />
          <button className="btn-dark">Go</button>
        </form>
        {rows.length === 0 ? (
          <Empty>No vendors yet.</Empty>
        ) : (
          <div className="card divide-y divide-gray-100 overflow-hidden">
            {rows.map(({ v, due, bought }) => (
              <Link key={v.id} href={`/vendors/${v.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{v.name}</div>
                  <div className="truncate text-sm text-gray-500">
                    {v.material ?? "—"} · bought {rupeesShort(bought)}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-bold ${due > 0 ? "text-amber-700" : "text-green-700"}`}>{rupees(Math.abs(due))}</div>
                  <div className="text-xs text-gray-500">{due > 0 ? "you owe" : due < 0 ? "advance paid" : "clear"}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Page>
    </>
  );
}
