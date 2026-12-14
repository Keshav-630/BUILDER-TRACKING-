import { HardHat } from "lucide-react";
import Link from "next/link";
import { requireUser, STAFF, isOffice, isAdmin } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { num, rupees, fmtDate, fmtDay, todayISO, PAY_MODES, payModeLabel } from "@/lib/format";
import { Page, Section, List, Row, Empty, Field, Details, Badge, Stat } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { assignTeam, endAssignment, payLabour, deleteLabourPayment } from "@/app/actions/labour";

export default async function SiteLabour({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  await requireSite(u, id);
  const office = isOffice(u);

  const [current, past, teams, payments, earned] = await Promise.all([
    prisma.teamAssignment.findMany({ where: { siteId: id, deletedAt: null, toDate: null }, include: { team: { include: { workers: { where: { deletedAt: null, active: true } } } } } }),
    prisma.teamAssignment.findMany({ where: { siteId: id, deletedAt: null, toDate: { not: null } }, include: { team: true }, orderBy: { fromDate: "desc" }, take: 20 }),
    prisma.labourTeam.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.labourPayment.findMany({ where: { siteId: id, deletedAt: null }, include: { team: { select: { name: true } } }, orderBy: { date: "desc" }, take: 100 }),
    prisma.attendance.aggregate({ where: { siteId: id, deletedAt: null }, _sum: { wage: true } }),
  ]);
  const paid = payments.reduce((a, p) => a + num(p.amount), 0);

  return (
    <Page>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Wages earned (attendance)" value={rupees(earned._sum.wage)} />
        <Stat label="Paid to labour" value={rupees(paid)} />
      </div>
      <Link href={`/attendance?site=${id}`} className="btn-primary w-full">
        <HardHat className="size-5" /> Mark today&apos;s attendance
      </Link>

      <Section title="Working here now">
        {current.length === 0 ? (
          <Empty>No team on this site.</Empty>
        ) : (
          <List>
            {current.map((a) => (
              <div key={a.id} className="flex items-center gap-2 px-4 py-3">
                <Link href={`/labour/${a.teamId}`} className="min-w-0 flex-1">
                  <div className="font-semibold">{a.team.name}</div>
                  <div className="text-sm text-gray-500">
                    {a.team.workers.length} workers · since {fmtDay(a.fromDate)}
                  </div>
                </Link>
                <ActionButton action={endAssignment} fields={{ id: a.id }} confirm="This team has left the site?" className="btn-light btn-sm">
                  Left site
                </ActionButton>
              </div>
            ))}
          </List>
        )}
        <Details summary="＋ Put a team on this site">
          {teams.length === 0 ? (
            <p className="text-sm text-gray-500">
              No labour teams yet.{" "}
              <Link href="/labour/new" className="font-semibold text-brand-700">
                Create one
              </Link>
            </p>
          ) : (
            <ActionForm action={assignTeam} submit="Assign team">
              <input type="hidden" name="siteId" value={id} />
              <Field label="Team">
                <select name="teamId" className="input" required>
                  <option value="">— choose —</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="From date">
                <input type="date" name="fromDate" className="input" defaultValue={todayISO()} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="keepOthers" className="size-5 accent-brand-500" />
                Team also continues at its other site(s)
              </label>
            </ActionForm>
          )}
        </Details>
      </Section>

      <Section title="Pay labour (advance / weekly)">
        <Details summary="＋ Record labour payment">
          <ActionForm action={payLabour} submit="Save payment">
            <input type="hidden" name="siteId" value={id} />
            <Field label="Team">
              <select name="teamId" className="input" required>
                {current.map((a) => (
                  <option key={a.teamId} value={a.teamId}>
                    {a.team.name}
                  </option>
                ))}
                {teams
                  .filter((t) => !current.some((a) => a.teamId === t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select name="type" className="input">
                  <option value="ADVANCE">Advance</option>
                  {office && <option value="SETTLEMENT">Weekly settlement</option>}
                </select>
              </Field>
              <Field label="Amount (₹)">
                <input name="amount" inputMode="decimal" className="input" required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paid by">
                <select name="mode" className="input" defaultValue={office ? "CASH" : "PETTY_CASH"}>
                  {PAY_MODES.filter((p) => p.value !== "CREDIT").map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Date">
                <input type="date" name="date" className="input" defaultValue={todayISO()} />
              </Field>
            </div>
            <Field label="Note">
              <input name="note" className="input" />
            </Field>
          </ActionForm>
        </Details>
        {payments.length > 0 && (
          <List>
            {payments.map((p) => (
              <div key={p.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{p.team.name}</div>
                  <div className="text-sm text-gray-500">
                    {fmtDate(p.date)} · {payModeLabel(p.mode)} {p.note ? `· ${p.note}` : ""}
                  </div>
                </div>
                <Badge tone={p.type === "ADVANCE" ? "amber" : "blue"}>{p.type === "ADVANCE" ? "Advance" : "Settlement"}</Badge>
                <div className="font-bold">{rupees(p.amount)}</div>
                {isAdmin(u) && (
                  <ActionButton action={deleteLabourPayment} fields={{ id: p.id }} confirm="Move to recycle bin?" className="btn-danger btn-sm">
                    ✕
                  </ActionButton>
                )}
              </div>
            ))}
          </List>
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Teams that worked here before">
          <List>
            {past.map((a) => (
              <Row key={a.id} href={`/labour/${a.teamId}`} title={a.team.name} sub={`${fmtDay(a.fromDate)} → ${fmtDay(a.toDate)}`} />
            ))}
          </List>
        </Section>
      )}
    </Page>
  );
}
