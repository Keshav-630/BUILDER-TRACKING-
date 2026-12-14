import Link from "next/link";
import { requireUser, OFFICE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteMoney } from "@/lib/finance";
import { num, rupees, rupeesShort, todayISO } from "@/lib/format";
import { PageHeader, Page, Section, Stat, Card } from "@/components/ui";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser(OFFICE);
  const sp = await searchParams;
  const from = sp.from ?? todayISO(-30);
  const to = sp.to ?? todayISO();
  const range = { gte: new Date(from + "T00:00:00Z"), lte: new Date(to + "T23:59:59Z") };

  const sites = await prisma.site.findMany({ where: { deletedAt: null }, select: { id: true, name: true, status: true }, orderBy: { name: "asc" } });
  const ids = sites.map((s) => s.id);
  const [money, catPeriod, received, labourPeriod, purchasePeriod, vendorBought, vendorPaid] = await Promise.all([
    siteMoney(ids),
    prisma.expense.groupBy({ by: ["category"], where: { deletedAt: null, date: range, site: { deletedAt: null } }, _sum: { amount: true } }),
    prisma.clientPayment.aggregate({ where: { deletedAt: null, date: range, site: { deletedAt: null } }, _sum: { amount: true } }),
    prisma.labourPayment.aggregate({ where: { deletedAt: null, date: range, site: { deletedAt: null } }, _sum: { amount: true } }),
    prisma.purchase.aggregate({ where: { deletedAt: null, date: range, site: { deletedAt: null } }, _sum: { amount: true } }),
    prisma.purchase.aggregate({ where: { deletedAt: null }, _sum: { amount: true } }),
    prisma.vendorPayment.aggregate({ where: { deletedAt: null }, _sum: { amount: true } }),
  ]);
  const expPeriod = catPeriod.reduce((a, c) => a + num(c._sum.amount), 0);
  const outPeriod = expPeriod + num(labourPeriod._sum.amount) + num(purchasePeriod._sum.amount);
  const all = [...money.values()];
  const tot = (k: keyof (typeof all)[number]) => all.reduce((a, m) => a + (Number(m[k]) || 0), 0);

  return (
    <>
      <PageHeader title="Reports" back="/more" />
      <Page>
        <Card>
          <div className="mb-2 font-semibold">⬇ Download all data (Excel)</div>
          <p className="mb-3 text-sm text-gray-600">Every site, payment, expense, labour and vendor record in one Excel file. Keep a copy every week — this is your own backup.</p>
          <a href="/api/export" className="btn-dark w-full">
            Download Excel
          </a>
          <Link href="/export" className="btn-light mt-2 w-full">
            Export one site for chosen dates (Excel or PDF)
          </Link>
        </Card>

        <Section title="Whole company (all time)">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Contract value" value={rupeesShort(tot("contractTotal"))} />
            <Stat label="Received" value={rupeesShort(tot("received"))} tone="green" />
            <Stat label="Still to collect" value={rupeesShort(tot("toCollect"))} tone="amber" />
            <Stat label="Total spent" value={rupeesShort(tot("totalCost"))} />
            <Stat label="Cash in hand profit" value={rupeesShort(tot("cashProfit"))} tone={tot("cashProfit") >= 0 ? "green" : "red"} />
            <Stat label="Owed to vendors" value={rupeesShort(num(vendorBought._sum.amount) - num(vendorPaid._sum.amount))} tone="amber" />
          </div>
        </Section>

        <Section title="Period">
          <form className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <input type="date" name="from" defaultValue={from} className="input" />
            <input type="date" name="to" defaultValue={to} className="input" />
            <button className="btn-dark">Go</button>
          </form>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Money in" value={rupeesShort(received._sum.amount)} tone="green" />
            <Stat label="Money out" value={rupeesShort(outPeriod)} tone="red" />
          </div>
          <Card className="!p-0">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-100">
                <tr>
                  <td className="px-4 py-2">Labour payments</td>
                  <td className="px-4 py-2 text-right">{rupees(labourPeriod._sum.amount)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2">Material purchases</td>
                  <td className="px-4 py-2 text-right">{rupees(purchasePeriod._sum.amount)}</td>
                </tr>
                {catPeriod
                  .sort((a, b) => num(b._sum.amount) - num(a._sum.amount))
                  .map((c) => (
                    <tr key={c.category}>
                      <td className="px-4 py-2">Expense · {c.category}</td>
                      <td className="px-4 py-2 text-right">{rupees(c._sum.amount)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Card>
        </Section>

        <Section title="Profit & loss per site">
          <Card className="overflow-x-auto !p-0">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2">Site</th>
                  <th className="px-2 py-2 text-right">Contract</th>
                  <th className="px-2 py-2 text-right">Received</th>
                  <th className="px-2 py-2 text-right">Spent</th>
                  <th className="px-2 py-2 text-right">Cash P/L</th>
                  <th className="px-3 py-2 text-right">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sites.map((s) => {
                  const m = money.get(s.id)!;
                  return (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-medium">
                        <Link href={`/sites/${s.id}`} className="text-brand-700">
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right">{rupeesShort(m.contractTotal)}</td>
                      <td className="px-2 py-2 text-right">{rupeesShort(m.received)}</td>
                      <td className="px-2 py-2 text-right">{rupeesShort(m.totalCost)}</td>
                      <td className={`px-2 py-2 text-right font-semibold ${m.cashProfit < 0 ? "text-red-600" : "text-green-700"}`}>{rupeesShort(m.cashProfit)}</td>
                      <td className={`px-3 py-2 text-right ${m.expectedProfit < 0 ? "text-red-600" : ""}`}>{rupeesShort(m.expectedProfit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </Section>
      </Page>
    </>
  );
}
