import Link from "next/link";
import { requireUser, STAFF, isOffice } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { siteMoney } from "@/lib/finance";
import { rupeesShort, fmtDay, todayISO } from "@/lib/format";
import { PageHeader, Avatar, CountBubble, Progress, Empty, Badge } from "@/components/ui";
import { Building2, Camera, HardHat, Plus, ReceiptIndianRupee, Search } from "lucide-react";
import type { Prisma } from "@prisma/client";

const FILTERS = [
  { key: "ACTIVE", label: "Active" },
  { key: "DUE", label: "Money due" },
  { key: "PLANNING", label: "Planning" },
  { key: "ON_HOLD", label: "On hold" },
  { key: "COMPLETED", label: "Completed" },
  { key: "ALL", label: "All" },
] as const;

const timeLabel = (d: Date) => {
  const iso = d.toISOString().slice(0, 10);
  if (iso === todayISO()) return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);
  if (iso === todayISO(-1)) return "Yesterday";
  return fmtDay(d);
};

export default async function SitesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const u = await requireUser(STAFF);
  const { q = "", status = "ACTIVE" } = await searchParams;
  const where: Prisma.SiteWhereInput = { ...siteScope(u) };
  if (status !== "ALL" && status !== "DUE") where.status = status as never;
  if (q)
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { address: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
      { client: { phone: { contains: q } } },
    ];
  const sites = await prisma.site.findMany({
    where,
    include: {
      client: { select: { name: true } },
      stages: { where: { deletedAt: null }, select: { completedAt: true, name: true }, orderBy: { sortOrder: "asc" } },
      assignments: { where: { deletedAt: null, toDate: null }, include: { team: { select: { name: true } } } },
    },
  });
  const ids = sites.map((s) => s.id);
  const [money, lastUpdates, lastExpenses] = await Promise.all([
    siteMoney(ids),
    prisma.dailyUpdate.findMany({ where: { siteId: { in: ids }, deletedAt: null }, orderBy: { createdAt: "desc" }, distinct: ["siteId"], select: { siteId: true, note: true, workDone: true, createdAt: true } }),
    prisma.expense.findMany({ where: { siteId: { in: ids }, deletedAt: null }, orderBy: { createdAt: "desc" }, distinct: ["siteId"], select: { siteId: true, category: true, amount: true, createdAt: true } }),
  ]);
  const office = isOffice(u);
  const upM = new Map(lastUpdates.map((x) => [x.siteId, x]));
  const exM = new Map(lastExpenses.map((x) => [x.siteId, x]));

  const rows = sites
    .map((s) => {
      const up = upM.get(s.id);
      const ex = exM.get(s.id);
      const last =
        up && (!ex || up.createdAt >= ex.createdAt)
          ? { at: up.createdAt, kind: "photo" as const, text: up.workDone || up.note }
          : ex
            ? { at: ex.createdAt, kind: "expense" as const, text: `₹${Number(ex.amount).toLocaleString("en-IN")} · ${ex.category}` }
            : null;
      return { s, m: money.get(s.id)!, last };
    })
    .filter((r) => status !== "DUE" || r.m.dueNow > 0)
    .sort((a, b) => (b.last?.at.getTime() ?? 0) - (a.last?.at.getTime() ?? 0) || a.s.name.localeCompare(b.s.name));

  return (
    <>
      <PageHeader
        title="Sites"
        subtitle={`${rows.length} buildings`}
        action={
          office && (
            <Link href="/sites/new" className="btn-primary btn-sm mr-1">
              <Plus className="size-4" strokeWidth={2.5} />
              New site
            </Link>
          )
        }
      />
      <div className="mx-auto max-w-3xl px-4 pb-40 pt-3">
        <form>
          <input type="hidden" name="status" value={status} />
          <label className="flex items-center gap-2.5 rounded-2xl border border-line bg-white px-4 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15">
            <Search className="size-5 shrink-0 text-muted" />
            <input name="q" defaultValue={q} className="w-full bg-transparent py-3 outline-none placeholder:text-[#94a3a0]" placeholder="Search site, owner or phone" />
          </label>
        </form>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-3">
          {FILTERS.filter((f) => office || f.key !== "DUE").map((f) => (
            <Link
              key={f.key}
              href={`/sites?status=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={status === f.key ? "page" : undefined}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${
                status === f.key ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-[#54656f]"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>

        {rows.length === 0 ? (
          <Empty icon={Building2}>{office ? "No sites here. Tap New site to add your first building." : "No sites are assigned to you yet."}</Empty>
        ) : (
          <ul className="space-y-2.5">
            {rows.map(({ s, m, last }) => {
              const done = s.stages.filter((x) => x.completedAt).length;
              const next = s.stages.find((x) => !x.completedAt);
              const due = office && m.dueNow > 0;
              const pct = s.stages.length ? Math.round((done / s.stages.length) * 100) : 0;
              const teams = s.assignments.map((a) => a.team.name).join(", ");
              return (
                <li key={s.id}>
                  <Link href={`/sites/${s.id}`} className="card block p-3.5 transition active:scale-[0.99] active:bg-gray-50">
                    <div className="flex items-start gap-3">
                      <Avatar name={s.client?.name ?? s.name} size={46} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="display truncate text-[17px] font-semibold">{s.name}</span>
                          <span className={`num shrink-0 text-xs ${due ? "font-semibold text-brand-600" : "text-muted"}`}>{last ? timeLabel(last.at) : ""}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
                            {last?.kind === "photo" && <Camera className="size-3.5 shrink-0" />}
                            {last?.kind === "expense" && <ReceiptIndianRupee className="size-3.5 shrink-0" />}
                            <span className="truncate">{last?.text ?? s.client?.name ?? "No owner"}</span>
                          </span>
                          {due && <CountBubble tone={m.overdueCount ? "red" : "green"}>{rupeesShort(m.dueNow)}</CountBubble>}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1">
                        <Progress pct={pct} tone={pct === 100 ? "green" : "brand"} />
                      </div>
                      <span className="num text-xs font-semibold text-ink/70">
                        {done}/{s.stages.length}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-xs text-muted">
                      <span className="truncate">{next ? `Next: ${next.name}` : s.stages.length ? "All stages done" : "No stages yet"}</span>
                      <span className="flex min-w-0 shrink-0 items-center gap-1">
                        <HardHat className="size-3.5" />
                        <span className="max-w-32 truncate">{teams || "No team"}</span>
                      </span>
                      {s.status !== "ACTIVE" && <Badge>{s.status.replace("_", " ").toLowerCase()}</Badge>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
