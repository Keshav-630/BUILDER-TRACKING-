/**
 * Local test data. NEVER run against production.
 *   npm run seed        -> creates demo logins + demo sites (only if the database is empty)
 *
 * Demo logins (local testing only):
 *   Admin       9000000001 / admin123
 *   Engineer    9000000002 / engineer123
 *   Accountant  9000000003 / accounts123
 *   Owner       9000000004 / owner123
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const day = (offset: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};

async function main() {
  if (process.env.DATABASE_URL && !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)) {
    throw new Error("Refusing to seed a non-local database");
  }
  if ((await prisma.user.count()) > 0) {
    console.log("Database already has users — seed skipped.");
    return;
  }
  const hash = (p: string) => bcrypt.hash(p, 10);
  const admin = await prisma.user.create({ data: { name: "Office Admin", phone: "9000000001", role: "ADMIN", passwordHash: await hash("admin123") } });
  const eng = await prisma.user.create({ data: { name: "Suresh (Engineer)", phone: "9000000002", role: "ENGINEER", passwordHash: await hash("engineer123") } });
  await prisma.user.create({ data: { name: "Lakshmi (Accounts)", phone: "9000000003", role: "ACCOUNTANT", passwordHash: await hash("accounts123") } });
  const owner = await prisma.user.create({ data: { name: "Ramesh Kumar", phone: "9000000004", role: "CLIENT", passwordHash: await hash("owner123") } });
  const owner2 = await prisma.user.create({ data: { name: "Anitha Rao", phone: "9000000005", role: "CLIENT", passwordHash: await hash("owner123") } });

  const by = { createdById: admin.id };
  const stagesFor = (value: number) =>
    [
      ["Advance (agreement signing)", 10],
      ["Foundation", 15],
      ["Plinth / basement", 10],
      ["Ground floor slab", 15],
      ["First floor slab", 15],
      ["Brickwork", 10],
      ["Plastering", 10],
      ["Flooring & finishing", 10],
      ["Handover", 5],
    ].map(([name, pct], i) => ({ name: name as string, sortOrder: i, amount: Math.round((value * (pct as number)) / 100), ...by }));

  const s1 = await prisma.site.create({
    data: {
      name: "Ramesh house, Vijayanagar",
      address: "12th cross, Vijayanagar",
      clientId: owner.id,
      agreementValue: 4500000,
      budget: 3800000,
      startDate: day(-120),
      endDate: day(200),
      ...by,
      stages: { create: stagesFor(4500000) },
      engineers: { create: [{ userId: eng.id }] },
    },
    include: { stages: { orderBy: { sortOrder: "asc" } } },
  });
  const s2 = await prisma.site.create({
    data: {
      name: "Anitha villa, JP Nagar",
      address: "JP Nagar 6th phase",
      clientId: owner2.id,
      agreementValue: 6200000,
      budget: 5200000,
      startDate: day(-40),
      endDate: day(300),
      ...by,
      stages: { create: stagesFor(6200000) },
      engineers: { create: [{ userId: eng.id }] },
    },
    include: { stages: { orderBy: { sortOrder: "asc" } } },
  });

  // Site 1: advance, foundation, plinth done & paid; GF slab done 10 days ago, not paid (overdue)
  for (const [i, st] of s1.stages.entries()) {
    if (i <= 3) {
      const completedAt = day(-110 + i * 25);
      const paid = i < 3;
      await prisma.paymentStage.update({
        where: { id: st.id },
        data: { completedAt, dueDate: new Date(completedAt.getTime() + 7 * 86400000), status: paid ? "PAID" : "DUE" },
      });
      if (paid) await prisma.clientPayment.create({ data: { siteId: s1.id, stageId: st.id, amount: st.amount, mode: "BANK", date: new Date(completedAt.getTime() + 3 * 86400000), ...by } });
    }
  }
  // Site 2: advance paid, foundation done 2 days ago (due soon)
  await prisma.paymentStage.update({ where: { id: s2.stages[0].id }, data: { completedAt: day(-40), dueDate: day(-33), status: "PAID" } });
  await prisma.clientPayment.create({ data: { siteId: s2.id, stageId: s2.stages[0].id, amount: s2.stages[0].amount, mode: "UPI", date: day(-38), ...by } });
  await prisma.paymentStage.update({ where: { id: s2.stages[1].id }, data: { completedAt: day(-2), dueDate: day(5), status: "DUE" } });

  await prisma.extraWork.create({ data: { siteId: s1.id, title: "Extra toilet on terrace", description: "Owner asked on site visit", amount: 85000, ...by } });

  const team = await prisma.labourTeam.create({
    data: {
      name: "Raju mason team",
      maistryName: "Raju",
      phone: "9000000010",
      ...by,
      workers: {
        create: [
          { name: "Raju", skill: "Mason", dailyWage: 1100, ...by },
          { name: "Manja", skill: "Mason", dailyWage: 1000, ...by },
          { name: "Kumar", skill: "Helper", dailyWage: 700, ...by },
          { name: "Savitha", skill: "Helper", dailyWage: 650, ...by },
        ],
      },
    },
    include: { workers: true },
  });
  const team2 = await prisma.labourTeam.create({
    data: {
      name: "Shankar bar bending",
      maistryName: "Shankar",
      ...by,
      workers: { create: [{ name: "Shankar", skill: "Bar bender", dailyWage: 1000, ...by }, { name: "Ravi", skill: "Helper", dailyWage: 700, ...by }] },
    },
  });
  await prisma.teamAssignment.create({ data: { teamId: team.id, siteId: s1.id, fromDate: day(-30), ...by } });
  await prisma.teamAssignment.create({ data: { teamId: team2.id, siteId: s2.id, fromDate: day(-10), ...by } });
  for (let k = -6; k <= -1; k++) {
    for (const w of team.workers) {
      await prisma.attendance.create({ data: { workerId: w.id, siteId: s1.id, date: day(k), status: "PRESENT", wage: w.dailyWage, ...by } });
    }
  }
  await prisma.labourPayment.create({ data: { teamId: team.id, siteId: s1.id, type: "ADVANCE", amount: 10000, mode: "CASH", date: day(-4), ...by } });

  const v1 = await prisma.vendor.create({ data: { name: "Sri Ganesh Cement Traders", phone: "9000000020", material: "Cement", ...by } });
  const v2 = await prisma.vendor.create({ data: { name: "Balaji Steels", phone: "9000000021", material: "Steel", ...by } });
  await prisma.purchase.create({ data: { vendorId: v1.id, siteId: s1.id, material: "Cement 53 grade", quantity: 200, unit: "Bags", rate: 390, amount: 78000, date: day(-20), ...by } });
  await prisma.purchase.create({ data: { vendorId: v2.id, siteId: s1.id, material: "Steel (TMT)", quantity: 3.5, unit: "Tonne", rate: 62000, amount: 217000, date: day(-18), ...by } });
  await prisma.purchase.create({ data: { vendorId: v1.id, siteId: s2.id, material: "Cement 53 grade", quantity: 120, unit: "Bags", rate: 390, amount: 46800, date: day(-5), ...by } });
  await prisma.vendorPayment.create({ data: { vendorId: v1.id, amount: 78000, mode: "BANK", date: day(-10), ...by } });

  await prisma.pettyCash.create({ data: { engineerId: eng.id, amount: 15000, mode: "CASH", date: day(-7), ...by } });
  const exp = [
    [s1.id, "Tea & food", 120, "PETTY_CASH", -1],
    [s1.id, "Transport", 2500, "PETTY_CASH", -2],
    [s1.id, "Sand", 18000, "UPI", -3],
    [s2.id, "Tea & food", 90, "PETTY_CASH", 0],
    [s2.id, "Water", 800, "PETTY_CASH", -1],
    [s1.id, "Machinery rent", 6500, "CASH", -5],
  ] as const;
  for (const [siteId, category, amount, mode, off] of exp) {
    await prisma.expense.create({ data: { siteId, category, amount, mode, date: day(off), paidById: eng.id, createdById: eng.id } });
  }
  await prisma.dailyUpdate.create({ data: { siteId: s1.id, date: day(-1), workDone: "Ground floor slab curing", note: "Slab curing going on. Brickwork for ground floor starts next week.", createdById: eng.id } });
  await prisma.task.create({ data: { siteId: s1.id, title: "Order steel for first floor slab", assigneeId: eng.id, dueDate: day(3), createdById: admin.id } });

  console.log("Demo data created. Logins are listed at the top of prisma/seed.ts");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
