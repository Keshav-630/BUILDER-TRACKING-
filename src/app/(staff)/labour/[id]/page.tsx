import { Phone, MessageCircle } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, STAFF, isOffice, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { teamBalance } from "@/lib/finance";
import { num, rupees, fmtDate, fmtDay, todayISO, telLink, whatsappLink, payModeLabel, WORKER_SKILLS } from "@/lib/format";
import { PageHeader, Page, Section, List, Row, Empty, Field, Details, Stat, Badge, Card } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { addWorker, updateWorker, assignTeam, endAssignment, updateTeam, deleteTeam } from "@/app/actions/labour";

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  const team = await prisma.labourTeam.findFirst({
    where: { id, deletedAt: null },
    include: {
      workers: { where: { deletedAt: null }, orderBy: [{ active: "desc" }, { name: "asc" }] },
      assignments: { where: { deletedAt: null }, include: { site: { select: { id: true, name: true } } }, orderBy: { fromDate: "desc" } },
      payments: { where: { deletedAt: null }, include: { site: { select: { name: true } } }, orderBy: { date: "desc" }, take: 50 },
    },
  });
  if (!team) notFound();
  const office = isOffice(u);
  const since7 = new Date(todayISO(-6) + "T00:00:00.000Z");
  const [bal, week, sites] = await Promise.all([
    teamBalance(id),
    prisma.attendance.findMany({ where: { deletedAt: null, worker: { teamId: id }, date: { gte: since7 } }, select: { date: true, status: true, wage: true } }),
    prisma.site.findMany({ where: { ...siteScope(u), status: { in: ["ACTIVE", "PLANNING"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const current = team.assignments.filter((a) => !a.toDate);
  const weekWage = week.reduce((a, w) => a + num(w.wage), 0);
  const days = Array.from({ length: 7 }, (_, i) => todayISO(i - 6));
  const perDay = days.map((d) => ({ d, n: week.filter((w) => w.date.toISOString().slice(0, 10) === d && w.status !== "ABSENT").length }));

  return (
    <>
      <PageHeader
        title={team.name}
        subtitle={team.maistryName ? `Maistry: ${team.maistryName}` : undefined}
        back="/labour"
        action={
          team.phone && (
            <div className="flex gap-1">
              <a href={telLink(team.phone)} className="btn-light btn-sm">
                <Phone className="size-4" aria-label="Call" />
              </a>
              <a href={whatsappLink(team.phone, `Hello ${team.maistryName ?? ""}, `)} target="_blank" className="btn-light btn-sm">
                <MessageCircle className="size-4" aria-label="WhatsApp" />
              </a>
            </div>
          )
        }
      />
      <Page>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Earned" value={rupees(bal.earned)} />
          <Stat label="Paid" value={rupees(bal.paid)} />
          <Stat label={bal.payable >= 0 ? "To pay" : "Extra advance"} value={rupees(Math.abs(bal.payable))} tone={bal.payable > 0 ? "amber" : bal.payable < 0 ? "red" : "green"} />
        </div>

        <Card>
          <div className="mb-2 flex justify-between text-sm">
            <b>Last 7 days</b>
            <span className="text-gray-500">wages {rupees(weekWage)}</span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {perDay.map((x) => (
              <div key={x.d} className={`rounded-lg py-2 ${x.n ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-400"}`}>
                <div className="font-bold">{x.n}</div>
                <div>{fmtDay(x.d + "T00:00:00Z").split(" ")[0]}</div>
              </div>
            ))}
          </div>
        </Card>

        <Section title="Working at">
          {current.length === 0 ? (
            <Empty>Not on any site now.</Empty>
          ) : (
            <List>
              {current.map((a) => (
                <div key={a.id} className="flex items-center gap-2 px-4 py-3">
                  <Link href={`/sites/${a.site.id}`} className="min-w-0 flex-1">
                    <div className="font-semibold">📍 {a.site.name}</div>
                    <div className="text-sm text-gray-500">since {fmtDate(a.fromDate)}</div>
                  </Link>
                  <ActionButton action={endAssignment} fields={{ id: a.id }} confirm="Team left this site?" className="btn-light btn-sm">
                    Left
                  </ActionButton>
                </div>
              ))}
            </List>
          )}
          <Details summary="⇄ Move team to a site">
            <ActionForm action={assignTeam} submit="Move team">
              <input type="hidden" name="teamId" value={id} />
              <select name="siteId" className="input" required>
                <option value="">— choose site —</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input type="date" name="fromDate" className="input" defaultValue={todayISO()} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="keepOthers" className="size-5 accent-brand-500" /> Keep working at current site too
              </label>
            </ActionForm>
          </Details>
        </Section>

        <Section title={`Workers (${team.workers.filter((w) => w.active).length})`}>
          {team.workers.length > 0 && (
            <List>
              {team.workers.map((w) => (
                <div key={w.id} className={`px-4 py-3 ${w.active ? "" : "opacity-50"}`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{w.name}</div>
                      <div className="text-sm text-gray-500">
                        {w.skill}
                        {w.phone ? ` · ${w.phone}` : ""}
                        {!w.active && " · left"}
                      </div>
                    </div>
                    <div className="font-bold">₹{num(w.dailyWage)}/day</div>
                  </div>
                  {office && (
                    <details className="mt-1 text-sm">
                      <summary className="cursor-pointer text-gray-500">Change wage / status</summary>
                      <ActionForm action={updateWorker} submit="Save" submitClass="btn-light btn-sm" className="mt-2 flex items-center gap-2">
                        <input type="hidden" name="workerId" value={w.id} />
                        <input name="dailyWage" defaultValue={num(w.dailyWage)} inputMode="decimal" className="input w-28 py-2" />
                        <label className="flex items-center gap-1">
                          <input type="checkbox" name="active" defaultChecked={w.active} className="size-5 accent-brand-500" /> Active
                        </label>
                      </ActionForm>
                    </details>
                  )}
                </div>
              ))}
            </List>
          )}
          <Details summary="＋ Add worker">
            <ActionForm action={addWorker} submit="Add worker">
              <input type="hidden" name="teamId" value={id} />
              <Field label="Name">
                <input name="name" className="input" required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Skill">
                  <select name="skill" className="input">
                    {WORKER_SKILLS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Daily wage (₹)">
                  <input name="dailyWage" inputMode="decimal" className="input" required />
                </Field>
              </div>
              <Field label="Phone (optional)">
                <input name="phone" type="tel" inputMode="numeric" className="input" />
              </Field>
            </ActionForm>
          </Details>
        </Section>

        <Section title="Payments">
          {team.payments.length === 0 ? (
            <Empty>No payments yet. Record advances and settlements from the site&apos;s Labour tab.</Empty>
          ) : (
            <List>
              {team.payments.map((p) => (
                <Row
                  key={p.id}
                  title={rupees(p.amount)}
                  sub={`${fmtDate(p.date)} · ${p.site.name} · ${payModeLabel(p.mode)}`}
                  right={<Badge tone={p.type === "ADVANCE" ? "amber" : "blue"}>{p.type === "ADVANCE" ? "Advance" : "Settlement"}</Badge>}
                />
              ))}
            </List>
          )}
        </Section>

        <Section title="Site history">
          <List>
            {team.assignments.map((a) => (
              <Row key={a.id} href={`/sites/${a.site.id}`} title={a.site.name} sub={`${fmtDay(a.fromDate)} → ${a.toDate ? fmtDay(a.toDate) : "now"}`} />
            ))}
          </List>
        </Section>

        {office && (
          <Details summary="Edit team">
            <ActionForm action={updateTeam} submit="Save" resetOnSuccess={false}>
              <input type="hidden" name="teamId" value={id} />
              <input name="name" defaultValue={team.name} className="input" required />
              <input name="maistryName" defaultValue={team.maistryName ?? ""} className="input" placeholder="Maistry" />
              <input name="phone" defaultValue={team.phone ?? ""} className="input" placeholder="Phone" />
              <textarea name="notes" defaultValue={team.notes ?? ""} className="input" rows={2} />
            </ActionForm>
            {isAdmin(u) && (
              <div className="mt-3">
                <ActionButton action={deleteTeam} fields={{ teamId: id }} confirm="Move this team to the recycle bin?" className="btn-danger btn-sm">
                  Delete team
                </ActionButton>
              </div>
            )}
          </Details>
        )}
      </Page>
    </>
  );
}
