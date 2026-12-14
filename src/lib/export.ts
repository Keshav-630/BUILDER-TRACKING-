// Full Excel export of all business data (including recycle-bin rows, marked "Deleted").
// Used by the Reports page download and by the weekly backup script.
import ExcelJS from "exceljs";
import { prisma } from "./prisma";
import { siteMoney } from "./finance";
import { num } from "./format";

type Col = { header: string; key: string; width?: number; money?: boolean; date?: boolean };

function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? (c.money ? 14 : c.date ? 12 : 18) }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDD28A" } };
  for (const r of rows) ws.addRow(r);
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.money) col.numFmt = "#,##,##0.00";
    if (c.date) col.numFmt = "dd-mmm-yyyy";
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

const d = (v: Date | null | undefined) => v ?? null;
const del = (v: Date | null | undefined) => (v ? "Deleted" : "");

export async function buildWorkbook(): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "BuildTrack";
  wb.created = new Date();

  const [sites, users, stages, payments, extra, expenses, teams, workers, assigns, attendance, labourPay, vendors, purchases, vendorPay, transfers, petty] =
    await Promise.all([
      prisma.site.findMany({ include: { client: true, engineers: { include: { user: true } } }, orderBy: { name: "asc" } }),
      prisma.user.findMany({ orderBy: { name: "asc" } }),
      prisma.paymentStage.findMany({ include: { site: true }, orderBy: [{ siteId: "asc" }, { sortOrder: "asc" }] }),
      prisma.clientPayment.findMany({ include: { site: true, stage: true }, orderBy: { date: "asc" } }),
      prisma.extraWork.findMany({ include: { site: true }, orderBy: { createdAt: "asc" } }),
      prisma.expense.findMany({ include: { site: true, paidBy: true }, orderBy: { date: "asc" } }),
      prisma.labourTeam.findMany({ orderBy: { name: "asc" } }),
      prisma.worker.findMany({ include: { team: true }, orderBy: { name: "asc" } }),
      prisma.teamAssignment.findMany({ include: { team: true, site: true }, orderBy: { fromDate: "asc" } }),
      prisma.attendance.findMany({ include: { worker: { include: { team: true } }, site: true }, orderBy: { date: "asc" } }),
      prisma.labourPayment.findMany({ include: { team: true, site: true }, orderBy: { date: "asc" } }),
      prisma.vendor.findMany({ orderBy: { name: "asc" } }),
      prisma.purchase.findMany({ include: { vendor: true, site: true }, orderBy: { date: "asc" } }),
      prisma.vendorPayment.findMany({ include: { vendor: true }, orderBy: { date: "asc" } }),
      prisma.materialTransfer.findMany({ include: { fromSite: true, toSite: true }, orderBy: { date: "asc" } }),
      prisma.pettyCash.findMany({ include: { engineer: true }, orderBy: { date: "asc" } }),
    ]);
  const money = await siteMoney(sites.filter((s) => !s.deletedAt).map((s) => s.id));

  sheet(
    wb,
    "Sites",
    [
      { header: "Site", key: "name", width: 28 },
      { header: "Owner", key: "owner" },
      { header: "Owner phone", key: "phone", width: 13 },
      { header: "Engineers", key: "eng" },
      { header: "Status", key: "status", width: 11 },
      { header: "Start", key: "start", date: true },
      { header: "Finish", key: "end", date: true },
      { header: "Agreement", key: "agreement", money: true },
      { header: "Extra approved", key: "extra", money: true },
      { header: "Received", key: "received", money: true },
      { header: "To collect", key: "toCollect", money: true },
      { header: "Due now", key: "due", money: true },
      { header: "Expenses", key: "expenses", money: true },
      { header: "Materials", key: "materials", money: true },
      { header: "Labour paid", key: "labour", money: true },
      { header: "Total cost", key: "cost", money: true },
      { header: "Cash profit", key: "profit", money: true },
      { header: "Budget", key: "budget", money: true },
      { header: "Deleted", key: "deleted", width: 9 },
    ],
    sites.map((s) => {
      const m = money.get(s.id);
      return {
        name: s.name,
        owner: s.client?.name,
        phone: s.client?.phone,
        eng: s.engineers.map((e) => e.user.name).join(", "),
        status: s.status,
        start: d(s.startDate),
        end: d(s.endDate),
        agreement: num(s.agreementValue),
        extra: m?.extraApproved,
        received: m?.received,
        toCollect: m?.toCollect,
        due: m?.dueNow,
        expenses: m?.expenses,
        materials: m?.materials,
        labour: m?.labourPaid,
        cost: m?.totalCost,
        profit: m?.cashProfit,
        budget: s.budget === null ? null : num(s.budget),
        deleted: del(s.deletedAt),
      };
    }),
  );

  sheet(
    wb,
    "Payment stages",
    [
      { header: "Site", key: "site", width: 28 },
      { header: "Stage", key: "name", width: 26 },
      { header: "Amount", key: "amount", money: true },
      { header: "Status", key: "status" },
      { header: "Work done on", key: "done", date: true },
      { header: "Due date", key: "due", date: true },
      { header: "Deleted", key: "deleted" },
    ],
    stages.map((s) => ({ site: s.site.name, name: s.name, amount: num(s.amount), status: s.status, done: d(s.completedAt), due: d(s.dueDate), deleted: del(s.deletedAt) })),
  );

  sheet(
    wb,
    "Owner payments",
    [
      { header: "Receipt #", key: "no", width: 10 },
      { header: "Date", key: "date", date: true },
      { header: "Site", key: "site", width: 28 },
      { header: "Stage", key: "stage", width: 24 },
      { header: "Amount", key: "amount", money: true },
      { header: "Mode", key: "mode" },
      { header: "Reference", key: "ref" },
      { header: "Note", key: "note", width: 24 },
      { header: "Deleted", key: "deleted" },
    ],
    payments.map((p) => ({ no: p.receiptNo, date: p.date, site: p.site.name, stage: p.stage?.name, amount: num(p.amount), mode: p.mode, ref: p.reference, note: p.note, deleted: del(p.deletedAt) })),
  );

  sheet(
    wb,
    "Extra work",
    [
      { header: "Date", key: "date", date: true },
      { header: "Site", key: "site", width: 28 },
      { header: "Work", key: "title", width: 30 },
      { header: "Amount", key: "amount", money: true },
      { header: "Status", key: "status" },
      { header: "Deleted", key: "deleted" },
    ],
    extra.map((w) => ({ date: w.createdAt, site: w.site.name, title: w.title, amount: num(w.amount), status: w.status, deleted: del(w.deletedAt) })),
  );

  sheet(
    wb,
    "Expenses",
    [
      { header: "Date", key: "date", date: true },
      { header: "Site", key: "site", width: 28 },
      { header: "Category", key: "cat" },
      { header: "Amount", key: "amount", money: true },
      { header: "Paid by", key: "mode" },
      { header: "Person", key: "who" },
      { header: "Note", key: "note", width: 30 },
      { header: "Bill photo", key: "bill" },
      { header: "Deleted", key: "deleted" },
    ],
    expenses.map((e) => ({
      date: e.date,
      site: e.site.name,
      cat: e.category,
      amount: num(e.amount),
      mode: e.mode,
      who: e.paidBy?.name,
      note: e.note,
      bill: e.billPhoto ? "yes" : "",
      deleted: del(e.deletedAt),
    })),
  );

  sheet(
    wb,
    "Material purchases",
    [
      { header: "Date", key: "date", date: true },
      { header: "Site", key: "site", width: 28 },
      { header: "Vendor", key: "vendor", width: 22 },
      { header: "Material", key: "material", width: 22 },
      { header: "Qty", key: "qty" },
      { header: "Unit", key: "unit" },
      { header: "Rate", key: "rate", money: true },
      { header: "Amount", key: "amount", money: true },
      { header: "Deleted", key: "deleted" },
    ],
    purchases.map((p) => ({
      date: p.date,
      site: p.site.name,
      vendor: p.vendor.name,
      material: p.material,
      qty: num(p.quantity),
      unit: p.unit,
      rate: num(p.rate),
      amount: num(p.amount),
      deleted: del(p.deletedAt),
    })),
  );

  sheet(
    wb,
    "Vendor payments",
    [
      { header: "Date", key: "date", date: true },
      { header: "Vendor", key: "vendor", width: 24 },
      { header: "Amount", key: "amount", money: true },
      { header: "Mode", key: "mode" },
      { header: "Note", key: "note", width: 24 },
      { header: "Deleted", key: "deleted" },
    ],
    vendorPay.map((p) => ({ date: p.date, vendor: p.vendor.name, amount: num(p.amount), mode: p.mode, note: p.note, deleted: del(p.deletedAt) })),
  );

  sheet(
    wb,
    "Vendors",
    [
      { header: "Vendor", key: "name", width: 24 },
      { header: "Phone", key: "phone" },
      { header: "Supplies", key: "material" },
      { header: "GSTIN", key: "gstin" },
      { header: "Deleted", key: "deleted" },
    ],
    vendors.map((v) => ({ name: v.name, phone: v.phone, material: v.material, gstin: v.gstin, deleted: del(v.deletedAt) })),
  );

  sheet(
    wb,
    "Labour payments",
    [
      { header: "Date", key: "date", date: true },
      { header: "Team", key: "team", width: 22 },
      { header: "Site", key: "site", width: 28 },
      { header: "Type", key: "type" },
      { header: "Amount", key: "amount", money: true },
      { header: "Mode", key: "mode" },
      { header: "Note", key: "note" },
      { header: "Deleted", key: "deleted" },
    ],
    labourPay.map((p) => ({ date: p.date, team: p.team.name, site: p.site.name, type: p.type, amount: num(p.amount), mode: p.mode, note: p.note, deleted: del(p.deletedAt) })),
  );

  sheet(
    wb,
    "Attendance",
    [
      { header: "Date", key: "date", date: true },
      { header: "Worker", key: "worker" },
      { header: "Team", key: "team" },
      { header: "Site", key: "site", width: 28 },
      { header: "Status", key: "status" },
      { header: "OT hours", key: "ot" },
      { header: "Wage", key: "wage", money: true },
      { header: "Deleted", key: "deleted" },
    ],
    attendance.map((a) => ({
      date: a.date,
      worker: a.worker.name,
      team: a.worker.team.name,
      site: a.site.name,
      status: a.status,
      ot: num(a.overtimeHours),
      wage: num(a.wage),
      deleted: del(a.deletedAt),
    })),
  );

  sheet(
    wb,
    "Labour teams",
    [
      { header: "Team", key: "name", width: 24 },
      { header: "Maistry", key: "m" },
      { header: "Phone", key: "phone" },
      { header: "Deleted", key: "deleted" },
    ],
    teams.map((t) => ({ name: t.name, m: t.maistryName, phone: t.phone, deleted: del(t.deletedAt) })),
  );

  sheet(
    wb,
    "Workers",
    [
      { header: "Worker", key: "name" },
      { header: "Team", key: "team" },
      { header: "Skill", key: "skill" },
      { header: "Daily wage", key: "wage", money: true },
      { header: "Active", key: "active" },
      { header: "Deleted", key: "deleted" },
    ],
    workers.map((w) => ({ name: w.name, team: w.team.name, skill: w.skill, wage: num(w.dailyWage), active: w.active ? "yes" : "no", deleted: del(w.deletedAt) })),
  );

  sheet(
    wb,
    "Team on site history",
    [
      { header: "Team", key: "team" },
      { header: "Site", key: "site", width: 28 },
      { header: "From", key: "from", date: true },
      { header: "To", key: "to", date: true },
    ],
    assigns.map((a) => ({ team: a.team.name, site: a.site.name, from: a.fromDate, to: d(a.toDate) })),
  );

  sheet(
    wb,
    "Material transfers",
    [
      { header: "Date", key: "date", date: true },
      { header: "From site", key: "from", width: 24 },
      { header: "To site", key: "to", width: 24 },
      { header: "Material", key: "material" },
      { header: "Qty", key: "qty" },
      { header: "Unit", key: "unit" },
      { header: "Value", key: "value", money: true },
    ],
    transfers.map((t) => ({ date: t.date, from: t.fromSite.name, to: t.toSite.name, material: t.material, qty: num(t.quantity), unit: t.unit, value: num(t.value) })),
  );

  sheet(
    wb,
    "Petty cash given",
    [
      { header: "Date", key: "date", date: true },
      { header: "Engineer", key: "eng" },
      { header: "Amount", key: "amount", money: true },
      { header: "Mode", key: "mode" },
      { header: "Note", key: "note" },
      { header: "Deleted", key: "deleted" },
    ],
    petty.map((p) => ({ date: p.date, eng: p.engineer.name, amount: num(p.amount), mode: p.mode, note: p.note, deleted: del(p.deletedAt) })),
  );

  sheet(
    wb,
    "People",
    [
      { header: "Name", key: "name" },
      { header: "Phone", key: "phone" },
      { header: "Role", key: "role" },
      { header: "Active", key: "active" },
      { header: "Deleted", key: "deleted" },
    ],
    users.map((x) => ({ name: x.name, phone: x.phone, role: x.role, active: x.active ? "yes" : "no", deleted: del(x.deletedAt) })),
  );

  return wb;
}
