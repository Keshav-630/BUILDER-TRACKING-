import "server-only";
import { prisma } from "./prisma";
import { num, todayDate } from "./format";

export type DueRow = {
  stageId: string;
  stageName: string;
  siteId: string;
  siteName: string;
  ownerName: string | null;
  ownerPhone: string | null;
  amount: number;
  paid: number;
  left: number;
  dueDate: Date | null;
  completedAt: Date | null;
  overdueDays: number;
  lastRemindedAt: Date | null;
};

/** All stages whose work is done but money is not fully collected. Most overdue first. */
export async function dueStages(siteIds: string[]): Promise<DueRow[]> {
  if (!siteIds.length) return [];
  const stages = await prisma.paymentStage.findMany({
    where: { siteId: { in: siteIds }, deletedAt: null, status: "DUE", site: { deletedAt: null } },
    include: { site: { select: { name: true, client: { select: { name: true, phone: true } } } } },
  });
  const paid = await prisma.clientPayment.groupBy({
    by: ["stageId"],
    where: { stageId: { in: stages.map((s) => s.id) }, deletedAt: null },
    _sum: { amount: true },
  });
  const paidM = new Map(paid.map((p) => [p.stageId as string, num(p._sum.amount)]));
  const today = todayDate().getTime();
  return stages
    .map((s) => {
      const p = paidM.get(s.id) ?? 0;
      const overdueDays = s.dueDate ? Math.floor((today - s.dueDate.getTime()) / 86400000) : 0;
      return {
        stageId: s.id,
        stageName: s.name,
        siteId: s.siteId,
        siteName: s.site.name,
        ownerName: s.site.client?.name ?? null,
        ownerPhone: s.site.client?.phone ?? null,
        amount: num(s.amount),
        paid: p,
        left: Math.max(0, num(s.amount) - p),
        dueDate: s.dueDate,
        completedAt: s.completedAt,
        overdueDays,
        lastRemindedAt: s.lastRemindedAt,
      };
    })
    .filter((r) => r.left > 0)
    .sort((a, b) => b.overdueDays - a.overdueDays);
}

export function reminderText(r: DueRow, company: string) {
  return (
    `Namaste ${r.ownerName ?? ""},\n\n` +
    `The "${r.stageName}" stage of your building at ${r.siteName} is complete. ` +
    `As per our agreement, the payment of ₹${r.left.toLocaleString("en-IN")} is now due.\n\n` +
    `Kindly arrange the payment at the earliest. Thank you!\n— ${company}`
  );
}
