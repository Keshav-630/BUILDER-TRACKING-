import { requireUser, ADMIN_ONLY } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MODEL_LABELS, type AuditedModel } from "@/lib/db";
import { fmtDateTime, rupees } from "@/lib/format";
import { PageHeader, Page, Empty, List } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { restoreItem } from "@/app/actions/admin";

type Item = { model: AuditedModel; id: string; title: string; deletedAt: Date };

export default async function BinPage() {
  await requireUser(ADMIN_ONLY);
  const d = { deletedAt: { not: null } } as const;
  const take = 50;
  const order = { deletedAt: "desc" } as const;
  const [sites, pays, exps, stages, extra, purch, vpay, lpay, petty, teams, people, updates, tasks, vendors] = await Promise.all([
    prisma.site.findMany({ where: d, take, orderBy: order }),
    prisma.clientPayment.findMany({ where: d, take, orderBy: order, include: { site: { select: { name: true } } } }),
    prisma.expense.findMany({ where: d, take, orderBy: order, include: { site: { select: { name: true } } } }),
    prisma.paymentStage.findMany({ where: d, take, orderBy: order, include: { site: { select: { name: true } } } }),
    prisma.extraWork.findMany({ where: d, take, orderBy: order }),
    prisma.purchase.findMany({ where: d, take, orderBy: order }),
    prisma.vendorPayment.findMany({ where: d, take, orderBy: order, include: { vendor: { select: { name: true } } } }),
    prisma.labourPayment.findMany({ where: d, take, orderBy: order, include: { team: { select: { name: true } } } }),
    prisma.pettyCash.findMany({ where: d, take, orderBy: order }),
    prisma.labourTeam.findMany({ where: d, take, orderBy: order }),
    prisma.user.findMany({ where: d, take, orderBy: order }),
    prisma.dailyUpdate.findMany({ where: d, take, orderBy: order, include: { site: { select: { name: true } } } }),
    prisma.task.findMany({ where: d, take, orderBy: order }),
    prisma.vendor.findMany({ where: d, take, orderBy: order }),
  ]);
  const items: Item[] = [
    ...sites.map((x) => ({ model: "site" as const, id: x.id, title: x.name, deletedAt: x.deletedAt! })),
    ...pays.map((x) => ({ model: "clientPayment" as const, id: x.id, title: `${rupees(x.amount)} from owner · ${x.site.name}`, deletedAt: x.deletedAt! })),
    ...exps.map((x) => ({ model: "expense" as const, id: x.id, title: `${rupees(x.amount)} ${x.category} · ${x.site.name}`, deletedAt: x.deletedAt! })),
    ...stages.map((x) => ({ model: "paymentStage" as const, id: x.id, title: `${x.name} · ${x.site.name}`, deletedAt: x.deletedAt! })),
    ...extra.map((x) => ({ model: "extraWork" as const, id: x.id, title: `${x.title} ${rupees(x.amount)}`, deletedAt: x.deletedAt! })),
    ...purch.map((x) => ({ model: "purchase" as const, id: x.id, title: `${x.material} ${rupees(x.amount)}`, deletedAt: x.deletedAt! })),
    ...vpay.map((x) => ({ model: "vendorPayment" as const, id: x.id, title: `${rupees(x.amount)} to ${x.vendor.name}`, deletedAt: x.deletedAt! })),
    ...lpay.map((x) => ({ model: "labourPayment" as const, id: x.id, title: `${rupees(x.amount)} to ${x.team.name}`, deletedAt: x.deletedAt! })),
    ...petty.map((x) => ({ model: "pettyCash" as const, id: x.id, title: `Petty cash ${rupees(x.amount)}`, deletedAt: x.deletedAt! })),
    ...teams.map((x) => ({ model: "labourTeam" as const, id: x.id, title: x.name, deletedAt: x.deletedAt! })),
    ...people.map((x) => ({ model: "user" as const, id: x.id, title: `${x.name} (${x.phone})`, deletedAt: x.deletedAt! })),
    ...updates.map((x) => ({ model: "dailyUpdate" as const, id: x.id, title: `Update · ${x.site.name}: ${x.note.slice(0, 40)}`, deletedAt: x.deletedAt! })),
    ...tasks.map((x) => ({ model: "task" as const, id: x.id, title: x.title, deletedAt: x.deletedAt! })),
    ...vendors.map((x) => ({ model: "vendor" as const, id: x.id, title: x.name, deletedAt: x.deletedAt! })),
  ].sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());

  return (
    <>
      <PageHeader title="Recycle bin" subtitle="Nothing is ever permanently deleted" back="/more" />
      <Page>
        {items.length === 0 ? (
          <Empty>The recycle bin is empty.</Empty>
        ) : (
          <List>
            {items.map((i) => (
              <div key={i.model + i.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{i.title}</div>
                  <div className="text-xs text-gray-500">
                    {MODEL_LABELS[i.model]} · deleted {fmtDateTime(i.deletedAt)}
                  </div>
                </div>
                <ActionButton action={restoreItem} fields={{ model: i.model, id: i.id }} className="btn-light btn-sm">
                  Restore
                </ActionButton>
              </div>
            ))}
          </List>
        )}
      </Page>
    </>
  );
}
