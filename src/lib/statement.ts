import "server-only";
import { prisma } from "./prisma";
import { siteScope } from "./access";
import type { CurrentUser } from "./auth";
import { num, payModeLabel, todayISO } from "./format";

/**
 * Site money statement for a date range: every rupee spent on the site, whoever entered it —
 * engineer expenses (even ₹10 tea), material purchases, materials moved in/out from other sites,
 * and labour payments. Office users also get money received from the owner.
 * Totals use the same rules as the site's money screen.
 */

export type CostKind = "Expense" | "Material" | "Material in" | "Material out" | "Labour";

export type CostLine = {
  date: Date;
  site: string;
  kind: CostKind;
  head: string; // category / material / team
  detail: string; // note, vendor, quantity
  mode: string;
  by: string; // who paid / entered it
  amount: number; // cost to this site; material moved out is negative
};

export type ReceiptLine = { date: Date; site: string; receiptNo: number; stage: string; mode: string; reference: string; amount: number };

export type Statement = {
  title: string; // site name or "All sites"
  sites: string[];
  from: string; // YYYY-MM-DD
  to: string;
  lines: CostLine[];
  receipts: ReceiptLine[] | null; // null = user may not see owner payments
  byKind: { kind: CostKind; amount: number; count: number }[];
  byCategory: { category: string; amount: number; count: number }[];
  totalCost: number;
  totalReceived: number | null;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function parseRange(fromRaw?: string | null, toRaw?: string | null) {
  let from = fromRaw && ISO.test(fromRaw) ? fromRaw : todayISO(-30);
  let to = toRaw && ISO.test(toRaw) ? toRaw : todayISO();
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

export async function buildStatement(u: CurrentUser, siteParam: string, fromRaw?: string | null, toRaw?: string | null): Promise<Statement | null> {
  const { from, to } = parseRange(fromRaw, toRaw);
  const date = { gte: new Date(from + "T00:00:00.000Z"), lte: new Date(to + "T23:59:59.999Z") };
  const all = !siteParam || siteParam === "ALL";
  const sites = await prisma.site.findMany({
    where: { ...siteScope(u), ...(all ? {} : { id: siteParam }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  if (sites.length === 0) return null;
  const ids = sites.map((s) => s.id);
  const office = u.role === "ADMIN" || u.role === "ACCOUNTANT";
  const live = { deletedAt: null, date };

  const [expenses, purchases, tIn, tOut, labour, payments] = await Promise.all([
    prisma.expense.findMany({ where: { ...live, siteId: { in: ids } }, include: { site: { select: { name: true } }, paidBy: { select: { name: true } } } }),
    prisma.purchase.findMany({ where: { ...live, siteId: { in: ids } }, include: { site: { select: { name: true } }, vendor: { select: { name: true } } } }),
    prisma.materialTransfer.findMany({ where: { ...live, toSiteId: { in: ids } }, include: { toSite: { select: { name: true } }, fromSite: { select: { name: true } } } }),
    prisma.materialTransfer.findMany({ where: { ...live, fromSiteId: { in: ids } }, include: { toSite: { select: { name: true } }, fromSite: { select: { name: true } } } }),
    prisma.labourPayment.findMany({ where: { ...live, siteId: { in: ids } }, include: { site: { select: { name: true } }, team: { select: { name: true } } } }),
    office
      ? prisma.clientPayment.findMany({ where: { ...live, siteId: { in: ids } }, include: { site: { select: { name: true } }, stage: { select: { name: true } } } })
      : Promise.resolve(null),
  ]);

  // People who entered purchases / labour payments
  const creatorIds = [...purchases, ...labour, ...tIn, ...tOut].map((x) => x.createdById).filter(Boolean) as string[];
  const creators = new Map(
    (creatorIds.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(creatorIds)] } }, select: { id: true, name: true } }) : []).map((p) => [p.id, p.name]),
  );
  const who = (id: string | null) => (id ? (creators.get(id) ?? "") : "");
  const qty = (q: unknown, unit: string) => `${num(q as never).toLocaleString("en-IN")} ${unit}`;

  const lines: CostLine[] = [
    ...expenses.map((e) => ({
      date: e.date,
      site: e.site.name,
      kind: "Expense" as const,
      head: e.category,
      detail: e.note ?? "",
      mode: payModeLabel(e.mode),
      by: e.paidBy?.name ?? "",
      amount: num(e.amount),
    })),
    ...purchases.map((p) => ({
      date: p.date,
      site: p.site.name,
      kind: "Material" as const,
      head: p.material,
      detail: [p.vendor.name, qty(p.quantity, p.unit), p.note].filter(Boolean).join(" · "),
      mode: "Vendor bill",
      by: who(p.createdById),
      amount: num(p.amount),
    })),
    // A transfer between two sites inside the same "All sites" export cancels out, so skip both halves.
    ...tIn
      .filter((t) => all === false || !ids.includes(t.fromSiteId))
      .map((t) => ({
        date: t.date,
        site: t.toSite.name,
        kind: "Material in" as const,
        head: t.material,
        detail: `From ${t.fromSite.name} · ${qty(t.quantity, t.unit)}`,
        mode: "Transfer",
        by: who(t.createdById),
        amount: num(t.value),
      })),
    ...tOut
      .filter((t) => all === false || !ids.includes(t.toSiteId))
      .map((t) => ({
        date: t.date,
        site: t.fromSite.name,
        kind: "Material out" as const,
        head: t.material,
        detail: `To ${t.toSite.name} · ${qty(t.quantity, t.unit)}`,
        mode: "Transfer",
        by: who(t.createdById),
        amount: -num(t.value),
      })),
    ...labour.map((l) => ({
      date: l.date,
      site: l.site.name,
      kind: "Labour" as const,
      head: l.team.name,
      detail: [l.type === "ADVANCE" ? "Advance" : "Settlement", l.note].filter(Boolean).join(" · "),
      mode: payModeLabel(l.mode),
      by: who(l.createdById),
      amount: num(l.amount),
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.site.localeCompare(b.site));

  const kinds: CostKind[] = ["Expense", "Material", "Material in", "Material out", "Labour"];
  const byKind = kinds
    .map((kind) => {
      const ls = lines.filter((l) => l.kind === kind);
      return { kind, amount: ls.reduce((a, l) => a + l.amount, 0), count: ls.length };
    })
    .filter((k) => k.count > 0);

  const cat = new Map<string, { amount: number; count: number }>();
  for (const l of lines) {
    if (l.kind !== "Expense") continue;
    const c = cat.get(l.head) ?? { amount: 0, count: 0 };
    c.amount += l.amount;
    c.count += 1;
    cat.set(l.head, c);
  }
  const byCategory = [...cat.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.amount - a.amount);

  const receipts =
    payments
      ?.map((p) => ({
        date: p.date,
        site: p.site.name,
        receiptNo: p.receiptNo,
        stage: p.stage?.name ?? "General",
        mode: payModeLabel(p.mode),
        reference: p.reference ?? "",
        amount: num(p.amount),
      }))
      .sort((a, b) => a.date.getTime() - b.date.getTime()) ?? null;

  return {
    title: all ? "All sites" : sites[0].name,
    sites: sites.map((s) => s.name),
    from,
    to,
    lines,
    receipts,
    byKind,
    byCategory,
    totalCost: Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100,
    totalReceived: receipts ? Math.round(receipts.reduce((a, r) => a + r.amount, 0) * 100) / 100 : null,
  };
}

export const statementFileName = (s: Statement, ext: string) =>
  `${s.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "site"}_${s.from}_to_${s.to}.${ext}`;
