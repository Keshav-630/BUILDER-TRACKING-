import { prisma } from "./prisma";
import { num, todayDate } from "./format";

export type SiteMoney = {
  agreement: number;
  extraApproved: number;
  contractTotal: number; // agreement + approved extra work
  received: number;
  toCollect: number; // contractTotal - received
  dueNow: number; // unpaid amount on stages whose work is done
  overdueCount: number;
  expenses: number;
  materials: number; // purchases + transfers in - transfers out
  labourPaid: number;
  labourEarned: number; // from attendance
  totalCost: number;
  cashProfit: number; // received - totalCost
  expectedProfit: number; // contractTotal - totalCost
  budget: number | null;
  budgetUsedPct: number | null;
};

const sumBy = <T extends { siteId: string; _sum: Record<string, unknown> }>(rows: T[], field: string) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.siteId, num(r._sum[field] as never));
  return m;
};

/** Money summary for many sites in a fixed number of queries (fast for 100+ sites). */
export async function siteMoney(siteIds: string[]): Promise<Map<string, SiteMoney>> {
  const out = new Map<string, SiteMoney>();
  if (siteIds.length === 0) return out;
  const inSites = { siteId: { in: siteIds }, deletedAt: null };

  const [sites, extra, received, expenses, purchases, labour, earned, tIn, tOut, stages, stagePaid] = await Promise.all([
    prisma.site.findMany({ where: { id: { in: siteIds } }, select: { id: true, agreementValue: true, budget: true } }),
    prisma.extraWork.groupBy({ by: ["siteId"], where: { ...inSites, status: "APPROVED" }, _sum: { amount: true } }),
    prisma.clientPayment.groupBy({ by: ["siteId"], where: inSites, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ["siteId"], where: inSites, _sum: { amount: true } }),
    prisma.purchase.groupBy({ by: ["siteId"], where: inSites, _sum: { amount: true } }),
    prisma.labourPayment.groupBy({ by: ["siteId"], where: inSites, _sum: { amount: true } }),
    prisma.attendance.groupBy({ by: ["siteId"], where: inSites, _sum: { wage: true } }),
    prisma.materialTransfer.groupBy({ by: ["toSiteId"], where: { toSiteId: { in: siteIds }, deletedAt: null }, _sum: { value: true } }),
    prisma.materialTransfer.groupBy({ by: ["fromSiteId"], where: { fromSiteId: { in: siteIds }, deletedAt: null }, _sum: { value: true } }),
    prisma.paymentStage.findMany({ where: { ...inSites, status: "DUE" }, select: { id: true, siteId: true, amount: true, dueDate: true } }),
    prisma.clientPayment.groupBy({ by: ["stageId"], where: { ...inSites, stageId: { not: null } }, _sum: { amount: true } }),
  ]);

  const extraM = sumBy(extra, "amount");
  const recM = sumBy(received, "amount");
  const expM = sumBy(expenses, "amount");
  const purM = sumBy(purchases, "amount");
  const labM = sumBy(labour, "amount");
  const earnM = sumBy(earned, "wage");
  const inM = new Map(tIn.map((r) => [r.toSiteId, num(r._sum.value)]));
  const outM = new Map(tOut.map((r) => [r.fromSiteId, num(r._sum.value)]));
  const paidByStage = new Map(stagePaid.map((r) => [r.stageId as string, num(r._sum.amount)]));
  const today = todayDate();

  const dueM = new Map<string, { due: number; overdue: number }>();
  for (const s of stages) {
    const left = Math.max(0, num(s.amount) - (paidByStage.get(s.id) ?? 0));
    const cur = dueM.get(s.siteId) ?? { due: 0, overdue: 0 };
    cur.due += left;
    if (left > 0 && s.dueDate && s.dueDate < today) cur.overdue += 1;
    dueM.set(s.siteId, cur);
  }

  for (const s of sites) {
    const agreement = num(s.agreementValue);
    const extraApproved = extraM.get(s.id) ?? 0;
    const contractTotal = agreement + extraApproved;
    const rec = recM.get(s.id) ?? 0;
    const exp = expM.get(s.id) ?? 0;
    const mat = (purM.get(s.id) ?? 0) + (inM.get(s.id) ?? 0) - (outM.get(s.id) ?? 0);
    const lab = labM.get(s.id) ?? 0;
    const totalCost = exp + mat + lab;
    const budget = s.budget === null ? null : num(s.budget);
    out.set(s.id, {
      agreement,
      extraApproved,
      contractTotal,
      received: rec,
      toCollect: contractTotal - rec,
      dueNow: dueM.get(s.id)?.due ?? 0,
      overdueCount: dueM.get(s.id)?.overdue ?? 0,
      expenses: exp,
      materials: mat,
      labourPaid: lab,
      labourEarned: earnM.get(s.id) ?? 0,
      totalCost,
      cashProfit: rec - totalCost,
      expectedProfit: contractTotal - totalCost,
      budget,
      budgetUsedPct: budget && budget > 0 ? Math.round((totalCost / budget) * 100) : null,
    });
  }
  return out;
}

export async function oneSiteMoney(siteId: string) {
  return (await siteMoney([siteId])).get(siteId)!;
}

/** Recompute a stage's status after payments change. */
export async function stageStatusFor(stageId: string, tx = prisma) {
  const stage = await tx.paymentStage.findUniqueOrThrow({ where: { id: stageId } });
  const paid = await tx.clientPayment.aggregate({ where: { stageId, deletedAt: null }, _sum: { amount: true } });
  const fullyPaid = num(paid._sum.amount) >= num(stage.amount) && num(stage.amount) > 0;
  if (fullyPaid) return "PAID" as const;
  return stage.completedAt ? ("DUE" as const) : ("PENDING" as const);
}

/** Labour team balance: wages earned (attendance) - all payments (advances + settlements). */
export async function teamBalance(teamId: string) {
  const [earned, paid] = await Promise.all([
    prisma.attendance.aggregate({ where: { deletedAt: null, worker: { teamId } }, _sum: { wage: true } }),
    prisma.labourPayment.aggregate({ where: { deletedAt: null, teamId }, _sum: { amount: true } }),
  ]);
  const e = num(earned._sum.wage);
  const p = num(paid._sum.amount);
  return { earned: e, paid: p, payable: e - p };
}

/** Vendor balance: purchases on credit - payments made. */
export async function vendorBalance(vendorId: string) {
  const [bought, paid] = await Promise.all([
    prisma.purchase.aggregate({ where: { deletedAt: null, vendorId }, _sum: { amount: true } }),
    prisma.vendorPayment.aggregate({ where: { deletedAt: null, vendorId }, _sum: { amount: true } }),
  ]);
  const b = num(bought._sum.amount);
  const p = num(paid._sum.amount);
  return { bought: b, paid: p, due: b - p };
}

/** Engineer petty cash: given - spent from petty cash. */
export async function pettyBalances() {
  const [given, spent, labour] = await Promise.all([
    prisma.pettyCash.groupBy({ by: ["engineerId"], where: { deletedAt: null }, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ["paidById"], where: { deletedAt: null, mode: "PETTY_CASH", paidById: { not: null } }, _sum: { amount: true } }),
    prisma.labourPayment.groupBy({ by: ["createdById"], where: { deletedAt: null, mode: "PETTY_CASH", createdById: { not: null } }, _sum: { amount: true } }),
  ]);
  const m = new Map<string, { given: number; spent: number; balance: number }>();
  const get = (id: string) => {
    let cur = m.get(id);
    if (!cur) m.set(id, (cur = { given: 0, spent: 0, balance: 0 }));
    return cur;
  };
  for (const g of given) get(g.engineerId).given += num(g._sum.amount);
  for (const s of spent) get(s.paidById as string).spent += num(s._sum.amount);
  for (const l of labour) get(l.createdById as string).spent += num(l._sum.amount);
  for (const v of m.values()) v.balance = v.given - v.spent;
  return m;
}
