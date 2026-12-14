import Link from "next/link";
import { requireUser, STAFF, isOffice } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { siteMoney, pettyBalances } from "@/lib/finance";
import { dueStages, reminderText } from "@/lib/dues";
import { num, rupees, rupeesShort, fmtDay, todayDate, whatsappLink } from "@/lib/format";
import { Page, Section, SectionLink, Stat, List, Row, Empty, Badge, Card, Avatar, IconTile } from "@/components/ui";
import { CalendarDays, Camera, ChevronRight, Coffee, HardHat, IndianRupee, LogOut, ReceiptIndianRupee, TriangleAlert, ClipboardCheck, FilePlus2 } from "lucide-react";
import { RemindButton } from "@/components/remind";
import { logout } from "@/app/actions/auth";

export default async function Home() {
  const u = await requireUser(STAFF);
  const sites = await prisma.site.findMany({
    where: siteScope(u),
    select: { id: true, name: true, status: true, budget: true },
    orderBy: { name: "asc" },
  });
  const ids = sites.map((s) => s.id);
  const today = todayDate();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

  const [money, dues, todaySpend, monthSpend, todayExp, pendingExtra, updatedToday, myTasks] = await Promise.all([
    siteMoney(ids),
    dueStages(ids),
    prisma.expense.aggregate({ where: { siteId: { in: ids }, deletedAt: null, date: { gte: today } }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { siteId: { in: ids }, deletedAt: null, date: { gte: monthStart } }, _sum: { amount: true } }),
    prisma.expense.findMany({
      where: { siteId: { in: ids }, deletedAt: null, createdAt: { gte: new Date(Date.now() - 86400000) } },
      include: { site: { select: { name: true } }, paidBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.extraWork.findMany({
      where: { siteId: { in: ids }, deletedAt: null, status: "PENDING" },
      include: { site: { select: { name: true } } },
      take: 5,
    }),
    prisma.dailyUpdate.findMany({ where: { siteId: { in: ids }, deletedAt: null, date: { gte: today } }, select: { siteId: true }, distinct: ["siteId"] }),
    prisma.task.findMany({
      where: { siteId: { in: ids }, deletedAt: null, status: { not: "DONE" }, ...(u.role === "ENGINEER" ? { assigneeId: u.id } : {}) },
      include: { site: { select: { name: true } } },
      orderBy: [{ dueDate: "asc" }],
      take: 5,
    }),
  ]);

  const active = sites.filter((s) => s.status === "ACTIVE");
  const totalDue = dues.reduce((a, d) => a + d.left, 0);
  const overdue = dues.filter((d) => d.overdueDays > 0);
  const overBudget = sites
    .map((s) => ({ s, m: money.get(s.id)! }))
    .filter(({ m }) => m.budgetUsedPct !== null && m.budgetUsedPct >= 80)
    .sort((a, b) => (b.m.budgetUsedPct ?? 0) - (a.m.budgetUsedPct ?? 0));
  const noUpdate = active.filter((s) => !updatedToday.some((x) => x.siteId === s.id));
  const company = process.env.COMPANY_NAME ?? "";
  const office = isOffice(u);
  const petty = u.role === "ENGINEER" ? (await pettyBalances()).get(u.id) : undefined;

  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = u.name.split(" ")[0];

  return (
    <>
      <header className="mx-auto flex max-w-3xl items-center gap-3 px-4 pb-1 pt-5">
        <Avatar name={u.name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">{greet}</p>
          <h1 className="display truncate text-[22px] font-bold leading-tight">{firstName}</h1>
        </div>
        <form action={logout}>
          <button aria-label="Log out" className="grid size-10 place-items-center rounded-full border border-line bg-white text-muted active:bg-gray-50">
            <LogOut className="size-[18px]" />
          </button>
        </form>
      </header>
      <Page>
        {/* Hero: the one number that matters most to this person today */}
        <Link
          href={office ? "/dues" : "/petty-cash"}
          className="relative block overflow-hidden rounded-3xl bg-brand-800 p-5 text-white shadow-[0_18px_40px_-18px_rgba(7,94,84,0.7)] active:scale-[0.99]"
        >
          <svg aria-hidden viewBox="0 0 200 120" className="pointer-events-none absolute -right-6 -top-4 h-40 text-white/[0.07]" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10 110V60h40v50M50 110V30h50v80M100 110V50h45v60M145 110V75h45v35M0 110h200M60 45h10M80 45h10M60 65h10M80 65h10M60 85h10M80 85h10M112 65h8M128 65h8M112 85h8M128 85h8" />
          </svg>
          <div className="relative">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-white/75">
              {office ? "To collect from owners" : "Petty cash in hand"}
              <ChevronRight className="size-4" />
            </div>
            <div className="display num mt-1 text-[40px] font-bold leading-none">{office ? rupees(totalDue) : rupees(petty?.balance ?? 0)}</div>
            <div className="mt-4 flex flex-wrap gap-2 text-[13px] font-semibold">
              {office ? (
                overdue.length > 0 ? (
                  <span className="rounded-full bg-[#ffd8a8] px-3 py-1 text-[#7a3d00]">{overdue.length} overdue</span>
                ) : (
                  <span className="rounded-full bg-white/15 px-3 py-1">Nothing overdue</span>
                )
              ) : (
                <span className="rounded-full bg-white/15 px-3 py-1">{sites.length} sites</span>
              )}
              <span className="rounded-full bg-white/15 px-3 py-1">{active.length} active sites</span>
            </div>
          </div>
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Spent today" value={rupees(todaySpend._sum.amount)} icon={Coffee} />
          <Stat label="This month" value={rupeesShort(monthSpend._sum.amount)} icon={CalendarDays} />
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { href: "/expense/new", icon: ReceiptIndianRupee, label: "Expense", tone: "brand" as const },
            { href: "/attendance", icon: HardHat, label: "Attendance", tone: "blue" as const },
            { href: "/updates/new", icon: Camera, label: "Photo update", tone: "orange" as const },
          ].map((q) => (
            <Link key={q.href} href={q.href} className="card flex flex-col items-center gap-2 px-2 py-3.5 transition active:scale-[0.97]">
              <IconTile icon={q.icon} tone={q.tone} size={44} />
              <span className="text-[13px] font-semibold">{q.label}</span>
            </Link>
          ))}
        </div>

        {office && (
          <Section title="Collect money" action={<SectionLink href="/dues">See all</SectionLink>}>
            {dues.length === 0 ? (
              <Empty icon={IndianRupee}>No payments due right now. Mark a stage as done on a site to start collecting.</Empty>
            ) : (
              <List>
                {dues.slice(0, 5).map((d) => (
                  <div key={d.stageId} className="px-4 py-3.5">
                    <Link href={`/sites/${d.siteId}/payments`} className="flex items-center justify-between gap-3">
                      <Avatar name={d.ownerName ?? d.siteName} size={42} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-semibold">{d.siteName}</div>
                        <div className="truncate text-[13px] text-muted">
                          {d.stageName} · {d.ownerName ?? "No owner"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="display num text-[16px] font-bold">{rupees(d.left)}</div>
                        {d.overdueDays > 0 ? <Badge tone="red">{d.overdueDays}d late</Badge> : <Badge tone="amber">due {fmtDay(d.dueDate)}</Badge>}
                      </div>
                    </Link>
                    {d.ownerPhone && (
                      <div className="mt-2.5 pl-[54px]">
                        <RemindButton stageId={d.stageId} href={whatsappLink(d.ownerPhone, reminderText(d, company))} />
                      </div>
                    )}
                  </div>
                ))}
              </List>
            )}
          </Section>
        )}

        {pendingExtra.length > 0 && (
          <Section title="Extra work waiting for owner approval">
            <List>
              {pendingExtra.map((w) => (
                <Row key={w.id} icon={FilePlus2} iconTone="violet" href={`/sites/${w.siteId}/payments`} title={w.title} sub={w.site.name} right={rupees(w.amount)} />
              ))}
            </List>
          </Section>
        )}

        {office && overBudget.length > 0 && (
          <Section title="Budget warnings">
            <List>
              {overBudget.map(({ s, m }) => (
                <Row
                  key={s.id}
                  icon={TriangleAlert}
                  iconTone={(m.budgetUsedPct ?? 0) >= 100 ? "red" : "amber"}
                  href={`/sites/${s.id}`}
                  title={s.name}
                  sub={`Spent ${rupeesShort(m.totalCost)} of ${rupeesShort(m.budget)}`}
                  right={<Badge tone={(m.budgetUsedPct ?? 0) >= 100 ? "red" : "amber"}>{m.budgetUsedPct}%</Badge>}
                />
              ))}
            </List>
          </Section>
        )}

        {myTasks.length > 0 && (
          <Section title={u.role === "ENGINEER" ? "My tasks" : "Open tasks"}>
            <List>
              {myTasks.map((t) => (
                <Row key={t.id} icon={ClipboardCheck} iconTone="blue" href={`/sites/${t.siteId}/tasks`} title={t.title} sub={t.site.name} rightSub={t.dueDate ? `due ${fmtDay(t.dueDate)}` : undefined} />
              ))}
            </List>
          </Section>
        )}

        {noUpdate.length > 0 && (
          <Section title={`No photo update today (${noUpdate.length})`}>
            <Card className="!p-3">
              <div className="flex flex-wrap gap-2">
                {noUpdate.slice(0, 12).map((s) => (
                  <Link key={s.id} href={`/updates/new?site=${s.id}`} className="chip border border-orange-200 bg-orange-50 py-1.5 text-[13px] text-orange-800">
                    <Camera className="size-3.5" />
                    {s.name}
                  </Link>
                ))}
                {noUpdate.length > 12 && <span className="chip text-muted">+{noUpdate.length - 12} more</span>}
              </div>
            </Card>
          </Section>
        )}

        <Section title="Latest expenses">
          {todayExp.length === 0 ? (
            <Empty icon={ReceiptIndianRupee}>No expenses in the last 24 hours. Tap Expense to add one.</Empty>
          ) : (
            <List>
              {todayExp.map((e) => (
                <Row
                  key={e.id}
                  href={`/sites/${e.siteId}/expenses`}
                  icon={ReceiptIndianRupee}
                  title={`${e.category}${e.note ? ` · ${e.note}` : ""}`}
                  sub={`${e.site.name} · ${e.paidBy?.name ?? ""}`}
                  right={rupees(num(e.amount))}
                />
              ))}
            </List>
          )}
        </Section>
      </Page>
    </>
  );
}
