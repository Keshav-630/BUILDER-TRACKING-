import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { requireUser, STAFF, isAdmin } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { num, rupees, fmtDate, payModeLabel } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { Page, Section, List, Empty, Card } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { deleteExpense } from "@/app/actions/sites";

export default async function SiteExpenses({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cat?: string }> }) {
  const { id } = await params;
  const { cat } = await searchParams;
  const u = await requireUser(STAFF);
  await requireSite(u, id);
  const admin = isAdmin(u);

  const [byCat, expenses] = await Promise.all([
    prisma.expense.groupBy({ by: ["category"], where: { siteId: id, deletedAt: null }, _sum: { amount: true }, _count: true }),
    prisma.expense.findMany({
      where: { siteId: id, deletedAt: null, ...(cat ? { category: cat } : {}) },
      include: { paidBy: { select: { name: true } } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 300,
    }),
  ]);
  const total = byCat.reduce((a, c) => a + num(c._sum.amount), 0);
  const sorted = byCat.sort((a, b) => num(b._sum.amount) - num(a._sum.amount));

  // group by day
  const days = new Map<string, typeof expenses>();
  for (const e of expenses) {
    const k = fmtDate(e.date);
    days.set(k, [...(days.get(k) ?? []), e]);
  }

  return (
    <Page>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Link href={`/expense/new?site=${id}`} className="btn-primary">
          <Plus className="size-5" strokeWidth={2.5} />
          Add expense
        </Link>
        <Link href={`/export?site=${id}`} className="btn-light">
          <Download className="size-5" />
          Export
        </Link>
      </div>

      <Card>
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-gray-500">Total expenses</span>
          <span className="text-2xl font-bold">{rupees(total)}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/sites/${id}/expenses`} className={`chip px-3 py-1.5 ${!cat ? "bg-brand-100 text-brand-800" : "bg-gray-100"}`}>
            All
          </Link>
          {sorted.map((c) => (
            <Link
              key={c.category}
              href={`/sites/${id}/expenses?cat=${encodeURIComponent(c.category)}`}
              className={`chip px-3 py-1.5 ${cat === c.category ? "bg-brand-100 text-brand-800" : "bg-gray-100 text-gray-700"}`}
            >
              {c.category} · {rupees(c._sum.amount)}
            </Link>
          ))}
        </div>
        <p className="mt-3 text-xs text-gray-500">Material bought from vendors is on the Materials tab; labour payments on the Labour tab.</p>
      </Card>

      {expenses.length === 0 ? (
        <Empty>No expenses yet.</Empty>
      ) : (
        [...days.entries()].map(([day, list]) => (
          <Section key={day} title={`${day} · ${rupees(list.reduce((a, e) => a + num(e.amount), 0))}`}>
            <List>
              {list.map((e) => (
                <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {e.category}
                      {e.note ? <span className="font-normal text-gray-600"> · {e.note}</span> : null}
                    </div>
                    <div className="text-xs text-gray-500">
                      {payModeLabel(e.mode)} · {e.paidBy?.name ?? "—"}
                    </div>
                  </div>
                  {e.billPhoto && (
                    <a href={fileUrl(e.billPhoto)!} target="_blank" className="text-xl" aria-label="Bill">
                      🧾
                    </a>
                  )}
                  <div className="font-bold">{rupees(e.amount)}</div>
                  {admin && (
                    <ActionButton action={deleteExpense} fields={{ id: e.id }} confirm="Move this expense to the recycle bin?" className="btn-danger btn-sm">
                      ✕
                    </ActionButton>
                  )}
                </div>
              ))}
            </List>
          </Section>
        ))
      )}
    </Page>
  );
}
