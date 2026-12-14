import { Phone } from "lucide-react";
import Link from "next/link";
import { requireUser, OFFICE } from "@/lib/auth";
import { visibleSiteIds } from "@/lib/access";
import { dueStages, reminderText } from "@/lib/dues";
import { siteMoney } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { rupees, rupeesShort, fmtDate, fmtDay, whatsappLink, telLink } from "@/lib/format";
import { PageHeader, Page, Section, Stat, Empty, Badge, List, Row } from "@/components/ui";
import { RemindButton } from "@/components/remind";

export default async function DuesPage() {
  const u = await requireUser(OFFICE);
  const ids = await visibleSiteIds(u);
  const [dues, money, sites] = await Promise.all([
    dueStages(ids),
    siteMoney(ids),
    prisma.site.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, client: { select: { name: true } } } }),
  ]);
  const company = process.env.COMPANY_NAME ?? "";
  const total = dues.reduce((a, d) => a + d.left, 0);
  const overdue = dues.filter((d) => d.overdueDays > 0);
  const balances = sites
    .map((s) => ({ s, m: money.get(s.id)! }))
    .filter(({ m }) => m.toCollect > 0)
    .sort((a, b) => b.m.toCollect - a.m.toCollect);
  const totalBalance = balances.reduce((a, b) => a + b.m.toCollect, 0);

  return (
    <>
      <PageHeader title="Collect money" subtitle="Stage payments that are due" />
      <Page>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Due now" value={rupeesShort(total)} tone="amber" />
          <Stat label="Overdue" value={overdue.length} tone={overdue.length ? "red" : "green"} />
          <Stat label="Total balance" value={rupeesShort(totalBalance)} />
        </div>

        <Section title={`Due now (${dues.length})`}>
          {dues.length === 0 ? (
            <Empty>Nothing due. When a stage (like &quot;slab&quot;) is finished, mark it done on the site&apos;s Payments tab and it will appear here.</Empty>
          ) : (
            <div className="space-y-3">
              {dues.map((d) => (
                <div key={d.stageId} className="card p-4">
                  <Link href={`/sites/${d.siteId}/payments`} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold">{d.siteName}</div>
                      <div className="text-sm text-gray-600">{d.stageName}</div>
                      <div className="text-sm text-gray-500">Owner: {d.ownerName ?? "—"}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-lg font-bold">{rupees(d.left)}</div>
                      {d.paid > 0 && <div className="text-xs text-gray-500">of {rupees(d.amount)}</div>}
                      {d.overdueDays > 0 ? <Badge tone="red">{d.overdueDays} days late</Badge> : <Badge tone="amber">due {fmtDay(d.dueDate)}</Badge>}
                    </div>
                  </Link>
                  <div className="mt-1 text-xs text-gray-500">
                    Work done {fmtDate(d.completedAt)}
                    {d.lastRemindedAt && ` · last reminded ${fmtDay(d.lastRemindedAt)}`}
                  </div>
                  {d.ownerPhone && (
                    <div className="mt-3 flex gap-2">
                      <RemindButton stageId={d.stageId} href={whatsappLink(d.ownerPhone, reminderText(d, company))} className="btn-green btn-sm flex-1" />
                      <a href={telLink(d.ownerPhone)} className="btn-light btn-sm">
                        <Phone className="size-4" /> Call
                      </a>
                      <Link href={`/sites/${d.siteId}/payments?stage=${d.stageId}#receive`} className="btn-light btn-sm">
                        ✓ Received
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section title="Balance per site (whole contract)">
          {balances.length === 0 ? (
            <Empty>No balances.</Empty>
          ) : (
            <List>
              {balances.map(({ s, m }) => (
                <Row
                  key={s.id}
                  href={`/sites/${s.id}/payments`}
                  title={s.name}
                  sub={`${s.client?.name ?? "—"} · received ${rupeesShort(m.received)} of ${rupeesShort(m.contractTotal)}`}
                  right={rupeesShort(m.toCollect)}
                />
              ))}
            </List>
          )}
        </Section>
      </Page>
    </>
  );
}
