import Link from "next/link";
import { requireUser, STAFF, isOffice } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { oneSiteMoney } from "@/lib/finance";
import { rupees, rupeesShort, fmtDate, fmtDay, telLink, whatsappLink } from "@/lib/format";
import { Page, Section, SectionLink, Stat, List, Row, Card, Progress, Badge, Empty, Avatar } from "@/components/ui";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Eye,
  Flag,
  HardHat,
  Hourglass,
  Lock,
  MessageCircle,
  Phone,
  TrendingUp,
  X,
} from "lucide-react";
import { ActionForm, ActionButton } from "@/components/forms";
import { addEngineer, removeEngineer, resetOwnerLogin } from "@/app/actions/sites";
import { OwnerLoginResult } from "./owner-login";
import { fileUrl } from "@/lib/storage";

export default async function SiteOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  const site = await requireSite(u, id);
  const office = isOffice(u);
  const [m, stages, teams, lastUpdate, engineers] = await Promise.all([
    oneSiteMoney(id),
    prisma.paymentStage.findMany({ where: { siteId: id, deletedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.teamAssignment.findMany({ where: { siteId: id, deletedAt: null, toDate: null }, include: { team: true } }),
    prisma.dailyUpdate.findFirst({ where: { siteId: id, deletedAt: null }, orderBy: { date: "desc" }, include: { photos: { where: { deletedAt: null }, take: 4 } } }),
    office ? prisma.user.findMany({ where: { role: "ENGINEER", active: true, deletedAt: null }, select: { id: true, name: true } }) : [],
  ]);
  const done = stages.filter((s) => s.completedAt).length;
  const current = stages.find((s) => !s.completedAt);
  const pct = stages.length ? Math.round((done / stages.length) * 100) : 0;

  return (
    <Page>
      {/* Stage track: one segment per agreed stage, filled as work is done */}
      <section className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-muted">Construction progress</div>
            <div className="display mt-0.5 truncate text-[19px] font-bold">
              {current ? `Next: ${current.name}` : stages.length ? "All stages complete" : "No stages yet"}
            </div>
          </div>
          <div className="display num text-[30px] font-bold leading-none text-brand-600">{pct}%</div>
        </div>
        {stages.length > 0 ? (
          <div className="mt-4 flex gap-1" aria-label={`${done} of ${stages.length} stages done`}>
            {stages.map((s) => (
              <span
                key={s.id}
                title={s.name}
                className={`h-2.5 flex-1 rounded-full ${s.completedAt ? "bg-brand-500" : s.id === current?.id ? "bg-brand-200" : "bg-[#e4ebe8]"}`}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Add the agreement stages on the Money tab.</p>
        )}
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span className="flex items-center gap-1">
            <CalendarDays className="size-3.5" />
            Started {fmtDate(site.startDate)}
          </span>
          <span className="flex items-center gap-1">
            <Flag className="size-3.5" />
            Finish by {fmtDate(site.endDate)}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        {office && <Stat label="Received" value={rupeesShort(m.received)} tone="green" icon={ArrowDownLeft} href={`/sites/${id}/payments`} />}
        {office && <Stat label="Still to collect" value={rupeesShort(m.toCollect)} tone={m.dueNow > 0 ? "amber" : undefined} icon={Hourglass} href={`/sites/${id}/payments`} />}
        <Stat label="Total spent" value={rupeesShort(m.totalCost)} icon={ArrowUpRight} href={`/sites/${id}/expenses`} />
        {office ? (
          <Stat label="Profit so far" value={rupeesShort(m.cashProfit)} tone={m.cashProfit >= 0 ? "green" : "red"} icon={TrendingUp} />
        ) : (
          <Stat label="Labour paid" value={rupeesShort(m.labourPaid)} icon={HardHat} href={`/sites/${id}/labour`} />
        )}
      </div>

      {m.budget !== null && (
        <Card>
          <div className="flex justify-between text-sm">
            <span className="font-semibold">Budget used</span>
            <span className={m.budgetUsedPct! >= 100 ? "font-bold text-red-600" : m.budgetUsedPct! >= 80 ? "font-bold text-amber-700" : ""}>
              {m.budgetUsedPct}% of {rupeesShort(m.budget)}
            </span>
          </div>
          <div className="mt-2">
            <Progress pct={m.budgetUsedPct ?? 0} tone={(m.budgetUsedPct ?? 0) >= 100 ? "red" : "brand"} />
          </div>
        </Card>
      )}

      {office && (
        <Section title="Money summary">
          <List>
            <Row title="Agreement value" right={rupees(m.agreement)} />
            <Row title="Approved extra work" right={rupees(m.extraApproved)} />
            <Row title="Contract total" right={<b>{rupees(m.contractTotal)}</b>} />
            <Row title="Received" right={<span className="text-green-700">{rupees(m.received)}</span>} />
            <Row title="Due now (stages done)" right={<span className="text-amber-700">{rupees(m.dueNow)}</span>} />
            <Row title="Expenses" right={rupees(m.expenses)} />
            <Row title="Materials (purchases & transfers)" right={rupees(m.materials)} />
            <Row title="Labour paid" right={rupees(m.labourPaid)} rightSub={`earned ${rupees(m.labourEarned)}`} />
            <Row title="Expected profit at finish" right={<b className={m.expectedProfit >= 0 ? "text-green-700" : "text-red-600"}>{rupees(m.expectedProfit)}</b>} />
          </List>
        </Section>
      )}

      <Section title="Labour team on site" action={<SectionLink href={`/sites/${id}/labour`}>Manage</SectionLink>}>
        {teams.length === 0 ? (
          <Empty icon={HardHat}>No team assigned to this site.</Empty>
        ) : (
          <List>
            {teams.map((a) => (
              <Row key={a.id} icon={HardHat} iconTone="orange" href={`/labour/${a.teamId}`} title={a.team.name} sub={`${a.team.maistryName ? `${a.team.maistryName} · ` : ""}since ${fmtDay(a.fromDate)}`} />
            ))}
          </List>
        )}
      </Section>

      <Section title="Latest photo update" action={<SectionLink href={`/sites/${id}/updates`}>All</SectionLink>}>
        {lastUpdate ? (
          <Link href={`/sites/${id}/updates`} className="card block overflow-hidden">
            {lastUpdate.photos.length > 0 && (
              <div className="grid grid-cols-4 gap-0.5">
                {lastUpdate.photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.id} src={fileUrl(p.path)!} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                ))}
              </div>
            )}
            <div className="p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span>{fmtDate(lastUpdate.date)}</span>
                {lastUpdate.sharedWithOwner ? (
                  <Badge tone="green">
                    <Eye className="size-3" /> Sent to owner
                  </Badge>
                ) : (
                  <Badge>
                    <Lock className="size-3" /> Team only
                  </Badge>
                )}
              </div>
              <p className="mt-1.5 line-clamp-3 text-[15px]">{lastUpdate.note}</p>
            </div>
          </Link>
        ) : (
          <Empty icon={Camera}>
            No updates yet.{" "}
            <Link href={`/updates/new?site=${id}`} className="font-semibold text-brand-700">
              Post the first one
            </Link>
          </Empty>
        )}
      </Section>

      <Section title="People">
        <List>
          {site.client ? (
            <div className="flex items-center gap-3 px-4 py-3">
              <Avatar name={site.client.name} size={42} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{site.client.name}</div>
                <div className="num text-[13px] text-muted">Owner · {site.client.phone}</div>
              </div>
              <a href={telLink(site.client.phone)} aria-label={`Call ${site.client.name}`} className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700 active:bg-brand-100">
                <Phone className="size-[18px]" />
              </a>
              <a
                href={whatsappLink(site.client.phone, `Hello ${site.client.name}, `)}
                target="_blank"
                aria-label={`WhatsApp ${site.client.name}`}
                className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700 active:bg-brand-100"
              >
                <MessageCircle className="size-[18px]" />
              </a>
            </div>
          ) : (
            <Row title="No owner added" sub="Edit the site to add the owner" />
          )}
          {site.engineers.map((e) => (
            <div key={e.userId} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={e.user.name} size={42} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{e.user.name}</div>
                <div className="num text-[13px] text-muted">Site engineer · {e.user.phone}</div>
              </div>
              <a href={telLink(e.user.phone)} aria-label={`Call ${e.user.name}`} className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700 active:bg-brand-100">
                <Phone className="size-[18px]" />
              </a>
              {office && (
                <ActionButton
                  action={removeEngineer}
                  fields={{ siteId: id, userId: e.userId }}
                  confirm="Remove this engineer from the site?"
                  className="grid size-10 place-items-center rounded-full text-red-600 active:bg-red-50"
                >
                  <X className="size-[18px]" aria-label="Remove engineer" />
                </ActionButton>
              )}
            </div>
          ))}
        </List>
        {office && engineers.length > 0 && (
          <Card>
            <ActionForm action={addEngineer} submit="Add engineer to site" submitClass="btn-light w-full" className="space-y-2">
              <input type="hidden" name="siteId" value={id} />
              <select name="userId" className="input" required>
                <option value="">— choose engineer —</option>
                {engineers
                  .filter((e) => !site.engineers.some((x) => x.userId === e.id))
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
              </select>
            </ActionForm>
          </Card>
        )}
        {office && site.client && (
          <Card>
            <div className="mb-2 text-sm">
              <b>Owner app access</b>
              <p className="text-gray-500">Owner logs in with their phone number to see photos, stages and payments of this site only.</p>
            </div>
            <OwnerLoginResult action={resetOwnerLogin} siteId={id} phone={site.client.phone} name={site.client.name} company={process.env.COMPANY_NAME ?? ""} />
          </Card>
        )}
      </Section>

      {site.notes && (
        <Section title="Notes">
          <Card>
            <p className="whitespace-pre-wrap text-sm">{site.notes}</p>
          </Card>
        </Section>
      )}
      {site.status !== "ACTIVE" && (
        <div className="text-center">
          <Badge>{site.status}</Badge>
        </div>
      )}
    </Page>
  );
}
