import Link from "next/link";
import { FileSpreadsheet, FileText } from "lucide-react";
import { requireUser, STAFF, isOffice } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { buildStatement, parseRange } from "@/lib/statement";
import { rupees, todayISO, fmtDate } from "@/lib/format";
import { PageHeader, Page, Section, Card, List, Row, Empty } from "@/components/ui";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function ExportPage({ searchParams }: { searchParams: Promise<{ site?: string; from?: string; to?: string }> }) {
  const u = await requireUser(STAFF);
  const office = isOffice(u);
  const sp = await searchParams;
  const sites = await prisma.site.findMany({ where: siteScope(u), select: { id: true, name: true, startDate: true, createdAt: true }, orderBy: { name: "asc" } });

  const site = sp.site && (sp.site === "ALL" ? office : sites.some((s) => s.id === sp.site)) ? sp.site : (sites[0]?.id ?? "");
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthStart = iso(new Date(Date.UTC(y, m - 2, 1)));
  const lastMonthEnd = iso(new Date(Date.UTC(y, m - 1, 0)));
  const fyStart = `${m >= 4 ? y : y - 1}-04-01`; // Indian financial year starts 1 April
  const chosen = site === "ALL" ? sites : sites.filter((s) => s.id === site);
  const projectStart = chosen.length ? iso(new Date(Math.min(...chosen.map((s) => (s.startDate ?? s.createdAt).getTime())))) : today;

  const { from, to } = parseRange(sp.from ?? monthStart, sp.to ?? today);
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: lastMonthStart, to: lastMonthEnd },
    { label: "This financial year", from: fyStart, to: today },
    { label: "Whole project", from: projectStart, to: today },
  ];
  const s = site ? await buildStatement(u, site, from, to) : null;
  const qs = (extra: Record<string, string>) => new URLSearchParams({ site, from, to, ...extra }).toString();

  return (
    <>
      <PageHeader title="Export expenses" subtitle="Excel or PDF, for any dates" back={site && site !== "ALL" ? `/sites/${site}/expenses` : "/more"} />
      <Page>
        {sites.length === 0 ? (
          <Empty>No sites to export yet.</Empty>
        ) : (
          <>
            <Card>
              <form className="space-y-4">
                <label className="block">
                  <span className="label">Site</span>
                  <select name="site" defaultValue={site} className="input">
                    {office && <option value="ALL">All sites</option>}
                    {sites.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="label">From</span>
                    <input type="date" name="from" defaultValue={from} max={today} className="input" />
                  </label>
                  <label className="block">
                    <span className="label">To</span>
                    <input type="date" name="to" defaultValue={to} max={today} className="input" />
                  </label>
                </div>
                <button className="btn-light w-full">Show totals</button>
              </form>
              <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
                {presets.map((p) => {
                  const on = p.from === from && p.to === to;
                  return (
                    <Link
                      key={p.label}
                      href={`/export?${new URLSearchParams({ site, from: p.from, to: p.to })}`}
                      replace
                      className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-[#54656f]"}`}
                    >
                      {p.label}
                    </Link>
                  );
                })}
              </div>
            </Card>

            {s && (
              <>
                <section className="rounded-3xl bg-brand-800 p-5 text-white">
                  <div className="text-[13px] font-medium text-white/75">
                    {s.title} · {fmtDate(s.from)} to {fmtDate(s.to)}
                  </div>
                  <div className="display num mt-1 text-[34px] font-bold leading-none">{rupees(s.totalCost)}</div>
                  <div className="mt-1 text-[13px] text-white/75">
                    spent in {s.lines.length} {s.lines.length === 1 ? "entry" : "entries"}
                    {s.totalReceived !== null && ` · ${rupees(s.totalReceived)} received from owner`}
                  </div>
                </section>

                <div className="grid grid-cols-2 gap-3">
                  <a href={`/api/export/statement?${qs({ format: "xlsx" })}`} className="card flex flex-col items-center gap-2 p-4 active:scale-[0.98]">
                    <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
                      <FileSpreadsheet className="size-6" />
                    </span>
                    <span className="font-semibold">Download Excel</span>
                    <span className="text-xs text-muted">Every entry, with filters</span>
                  </a>
                  <a href={`/api/export/statement?${qs({ format: "pdf" })}`} className="card flex flex-col items-center gap-2 p-4 active:scale-[0.98]">
                    <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-red-600">
                      <FileText className="size-6" />
                    </span>
                    <span className="font-semibold">Download PDF</span>
                    <span className="text-xs text-muted">Ready to print or send</span>
                  </a>
                </div>

                {s.byKind.length > 0 ? (
                  <Section title="What the money went on">
                    <List>
                      {s.byKind.map((k) => (
                        <Row
                          key={k.kind}
                          title={k.kind === "Material in" ? "Material moved in" : k.kind === "Material out" ? "Material moved out" : k.kind}
                          sub={`${k.count} ${k.count === 1 ? "entry" : "entries"}`}
                          right={rupees(k.amount)}
                        />
                      ))}
                      <Row title={<b>Total spent</b>} right={<b>{rupees(s.totalCost)}</b>} />
                    </List>
                  </Section>
                ) : (
                  <Empty>Nothing was spent in these dates. Pick other dates above.</Empty>
                )}

                {s.byCategory.length > 0 && (
                  <Section title="Expenses by category">
                    <List>
                      {s.byCategory.map((c) => (
                        <Row key={c.category} title={c.category} sub={`${c.count} ${c.count === 1 ? "entry" : "entries"}`} right={rupees(c.amount)} />
                      ))}
                    </List>
                  </Section>
                )}
              </>
            )}
          </>
        )}
      </Page>
    </>
  );
}
