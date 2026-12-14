import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { oneSiteMoney } from "@/lib/finance";
import { num, rupees, fmtDate, fmtDay, payModeLabel } from "@/lib/format";
import { Page, Section, Card, List, Badge, Empty, Details, Field, IconTile, Avatar } from "@/components/ui";
import { Camera, Check, ChevronRight, LogOut, Phone, ReceiptText } from "lucide-react";
import { ActionButton, ActionForm } from "@/components/forms";
import { UpdateFeed } from "@/components/update-feed";
import { decideExtraWork } from "@/app/actions/sites";
import { changeMyPassword } from "@/app/actions/admin";
import { logout } from "@/app/actions/auth";

export default async function OwnerHome({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const u = await requireUser(["CLIENT"]);
  const { site: pick } = await searchParams;
  const sites = await prisma.site.findMany({ where: { clientId: u.id, deletedAt: null }, select: { id: true, name: true }, orderBy: { createdAt: "asc" } });
  const company = process.env.COMPANY_NAME ?? "";

  if (sites.length === 0) {
    return (
      <Page>
        <Empty>No building is linked to your account yet. Please contact {company}.</Empty>
        <form action={logout}>
          <button className="btn-light w-full">Log out</button>
        </form>
      </Page>
    );
  }

  const siteId = pick && sites.some((s) => s.id === pick) ? pick : sites[0].id;
  const site = await prisma.site.findUniqueOrThrow({
    where: { id: siteId },
    include: { engineers: { include: { user: { select: { name: true, phone: true } } } } },
  });
  const [m, stages, payments, extra, updates] = await Promise.all([
    oneSiteMoney(siteId),
    prisma.paymentStage.findMany({ where: { siteId, deletedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.clientPayment.findMany({ where: { siteId, deletedAt: null }, include: { stage: { select: { name: true } } }, orderBy: { date: "desc" } }),
    prisma.extraWork.findMany({ where: { siteId, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    // Owner sees ONLY updates the team deliberately sent to them — never team-only messages.
    prisma.dailyUpdate.findMany({ where: { siteId, deletedAt: null, sharedWithOwner: true }, include: { photos: { where: { deletedAt: null } } }, orderBy: { date: "desc" }, take: 30 }),
  ]);
  const paidByStage = new Map<string, number>();
  for (const p of payments) if (p.stageId) paidByStage.set(p.stageId, (paidByStage.get(p.stageId) ?? 0) + num(p.amount));
  const done = stages.filter((s) => s.completedAt).length;
  const pct = stages.length ? Math.round((done / stages.length) * 100) : 0;
  const upi = process.env.COMPANY_UPI;
  const pendingExtra = extra.filter((w) => w.status === "PENDING");

  return (
    <>
      <header className="mx-auto max-w-3xl px-4 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-[13px] font-medium text-muted">{company}</p>
          <form action={logout}>
            <button aria-label="Log out" className="grid size-10 place-items-center rounded-full border border-line bg-white text-muted active:bg-gray-50">
              <LogOut className="size-[18px]" />
            </button>
          </form>
        </div>
        <p className="mt-2 text-[15px] text-muted">Namaste, {u.name}</p>
        <h1 className="display text-[26px] font-bold leading-tight">{site.name}</h1>
        {sites.length > 1 && (
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
            {sites.map((s) => (
              <Link
                key={s.id}
                href={`/my?site=${s.id}`}
                className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${s.id === siteId ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-[#54656f]"}`}
              >
                {s.name}
              </Link>
            ))}
          </div>
        )}
      </header>
      <Page>
        <section className="relative overflow-hidden rounded-3xl bg-brand-800 p-5 text-white shadow-[0_18px_40px_-18px_rgba(7,94,84,0.7)]">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-white/75">Your home is</div>
              <div className="display num text-[44px] font-bold leading-none">{pct}%</div>
              <div className="mt-1 text-[13px] text-white/75">built</div>
            </div>
            <div className="text-right text-[13px] text-white/75">
              <div className="num">
                {done} of {stages.length} stages
              </div>
              <div>Target {fmtDate(site.endDate)}</div>
            </div>
          </div>
          {stages.length > 0 && (
            <div className="mt-4 flex gap-1" aria-hidden>
              {stages.map((s) => (
                <span key={s.id} className={`h-2.5 flex-1 rounded-full ${s.completedAt ? "bg-brand-400" : "bg-white/20"}`} />
              ))}
            </div>
          )}
        </section>

        {pendingExtra.length > 0 && (
          <Section title="Please approve">
            {pendingExtra.map((w) => (
              <Card key={w.id} className="ring-2 ring-amber-300">
                <div className="flex justify-between gap-2">
                  <div>
                    <div className="font-bold">{w.title}</div>
                    {w.description && <p className="text-sm text-gray-600">{w.description}</p>}
                  </div>
                  <div className="text-lg font-bold">{rupees(w.amount)}</div>
                </div>
                <p className="mt-1 text-xs text-gray-500">Extra work requested on {fmtDate(w.createdAt)}. If approved, this amount is added to your bill.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <ActionButton action={decideExtraWork} fields={{ id: w.id, decision: "APPROVED" }} confirm={`Approve "${w.title}" for ${rupees(w.amount)}?`} className="btn-green w-full">
                    Approve
                  </ActionButton>
                  <ActionButton action={decideExtraWork} fields={{ id: w.id, decision: "REJECTED" }} confirm="Reject this extra work?" className="btn-danger w-full">
                    Reject
                  </ActionButton>
                </div>
              </Card>
            ))}
          </Section>
        )}

        <Section title="Payments">
          <div className="card grid grid-cols-3 divide-x divide-line py-3.5 text-center">
            <div className="px-1">
              <div className="text-xs text-muted">Total</div>
              <div className="display num mt-0.5 text-[15px] font-bold">{rupees(m.contractTotal)}</div>
            </div>
            <div className="px-1">
              <div className="text-xs text-muted">Paid</div>
              <div className="display num mt-0.5 text-[15px] font-bold text-brand-700">{rupees(m.received)}</div>
            </div>
            <div className="px-1">
              <div className="text-xs text-muted">Balance</div>
              <div className="display num mt-0.5 text-[15px] font-bold">{rupees(m.toCollect)}</div>
            </div>
          </div>
          {m.dueNow > 0 && (
            <Card className="!border-amber-200 bg-amber-50">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-medium text-amber-800">Payment due now</div>
                  <div className="display num text-[26px] font-bold text-amber-900">{rupees(m.dueNow)}</div>
                </div>
                {upi && (
                  <a href={`upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(company)}&am=${m.dueNow}&cu=INR&tn=${encodeURIComponent(site.name)}`} className="btn-primary">
                    Pay by UPI
                  </a>
                )}
              </div>
            </Card>
          )}
          <List>
            {stages.map((s) => {
              const paid = paidByStage.get(s.id) ?? 0;
              return (
                <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className={`grid size-7 shrink-0 place-items-center rounded-full ${s.completedAt ? "bg-brand-500 text-white" : "border-2 border-[#d5dcd9] bg-white"}`}>
                    {s.completedAt && <Check className="size-4" strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{s.name}</div>
                    <div className="text-xs text-muted">{s.completedAt ? `Completed ${fmtDay(s.completedAt)}` : "Not done yet"}</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm font-semibold">{rupees(s.amount)}</div>
                    {s.status === "PAID" ? (
                      <Badge tone="green">Paid</Badge>
                    ) : s.status === "DUE" ? (
                      <Badge tone="amber">Due {rupees(Math.max(0, num(s.amount) - paid))}</Badge>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </List>
        </Section>

        {payments.length > 0 && (
          <Section title="Your payments & receipts">
            <List>
              {payments.map((p) => (
                <Link key={p.id} href={`/receipt/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
                  <IconTile icon={ReceiptText} />
                  <div className="min-w-0 flex-1">
                    <div className="display num text-[16px] font-bold">{rupees(p.amount)}</div>
                    <div className="truncate text-xs text-muted">
                      {fmtDate(p.date)} · {payModeLabel(p.mode)} · {p.stage?.name ?? "General"}
                    </div>
                  </div>
                  <span className="flex items-center text-[13px] font-semibold text-brand-600">
                    Receipt
                    <ChevronRight className="size-4" />
                  </span>
                </Link>
              ))}
            </List>
          </Section>
        )}

        {extra.filter((w) => w.status !== "PENDING").length > 0 && (
          <Section title="Extra work">
            <List>
              {extra
                .filter((w) => w.status !== "PENDING")
                .map((w) => (
                  <div key={w.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="font-semibold">{w.title}</div>
                      <div className="text-xs text-gray-500">{fmtDate(w.decidedAt)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{rupees(w.amount)}</div>
                      <Badge tone={w.status === "APPROVED" ? "green" : "red"}>{w.status.toLowerCase()}</Badge>
                    </div>
                  </div>
                ))}
            </List>
          </Section>
        )}

        <Section title="Progress photos">
          {updates.length === 0 ? (
            <Empty icon={Camera}>Photos from your site will appear here.</Empty>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-line px-3">
              <UpdateFeed updates={updates} />
            </div>
          )}
        </Section>

        {site.engineers.length > 0 && (
          <Section title="Your site engineer">
            <List>
              {site.engineers.map((e) => (
                <a key={e.user.phone} href={`tel:${e.user.phone}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
                  <Avatar name={e.user.name} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{e.user.name}</span>
                    <span className="num block text-[13px] text-muted">{e.user.phone}</span>
                  </span>
                  <span className="btn-primary btn-sm">
                    <Phone className="size-4" />
                    Call
                  </span>
                </a>
              ))}
            </List>
          </Section>
        )}

        <Details summary="Change my password">
          <ActionForm action={changeMyPassword} submit="Change password">
            <Field label="Current password">
              <input name="current" type="password" className="input" required />
            </Field>
            <Field label="New password (min 6)">
              <input name="next" type="password" className="input" minLength={6} required />
            </Field>
          </ActionForm>
        </Details>
      </Page>
    </>
  );
}
