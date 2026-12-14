import Link from "next/link";
import { requireUser, STAFF, isOffice, isAdmin } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { oneSiteMoney } from "@/lib/finance";
import { num, rupees, fmtDate, fmtDay, todayISO, PAY_MODES, payModeLabel, whatsappLink } from "@/lib/format";
import { reminderText } from "@/lib/dues";
import { Page, Section, Card, List, Badge, Empty, Field, Details, Stat } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { RemindButton } from "@/components/remind";
import {
  addStage,
  updateStage,
  deleteStage,
  markStageDone,
  undoStageDone,
  recordPayment,
  deletePayment,
  addExtraWork,
  decideExtraWork,
  deleteExtraWork,
} from "@/app/actions/sites";

export default async function PaymentsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ stage?: string }> }) {
  const { id } = await params;
  const { stage: preStage } = await searchParams;
  const u = await requireUser(STAFF);
  const site = await requireSite(u, id);
  const office = isOffice(u);
  const admin = isAdmin(u);

  const [stages, payments, extra, m] = await Promise.all([
    prisma.paymentStage.findMany({ where: { siteId: id, deletedAt: null }, orderBy: { sortOrder: "asc" } }),
    prisma.clientPayment.findMany({ where: { siteId: id, deletedAt: null }, include: { stage: { select: { name: true } } }, orderBy: { date: "desc" } }),
    prisma.extraWork.findMany({ where: { siteId: id, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    oneSiteMoney(id),
  ]);
  const paidByStage = new Map<string, number>();
  for (const p of payments) if (p.stageId) paidByStage.set(p.stageId, (paidByStage.get(p.stageId) ?? 0) + num(p.amount));
  const stageTotal = stages.reduce((a, s) => a + num(s.amount), 0);
  const company = process.env.COMPANY_NAME ?? "";

  return (
    <Page>
      {office && (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Contract" value={rupees(m.contractTotal)} />
          <Stat label="Received" value={rupees(m.received)} tone="green" />
          <Stat label="Due now" value={rupees(m.dueNow)} tone={m.dueNow ? "amber" : undefined} />
        </div>
      )}

      <Section title="Payment stages">
        {office && stageTotal !== m.agreement && stages.length > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Stages add up to {rupees(stageTotal)} but the agreement is {rupees(m.agreement)}.
          </p>
        )}
        {stages.length === 0 && <Empty>No stages yet. Add the payment stages from the agreement below.</Empty>}
        <div className="space-y-2">
          {stages.map((s, i) => {
            const paid = paidByStage.get(s.id) ?? 0;
            const left = Math.max(0, num(s.amount) - paid);
            const overdue = s.status === "DUE" && s.dueDate && s.dueDate < new Date(todayISO() + "T00:00:00Z");
            return (
              <div key={s.id} className={`card p-4 ${s.status === "DUE" ? "ring-2 ring-amber-300" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-gray-400">Stage {i + 1}</div>
                    <div className="font-bold">{s.name}</div>
                    {s.completedAt && <div className="text-xs text-gray-500">Work done {fmtDate(s.completedAt)}</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    {office && <div className="font-bold">{rupees(s.amount)}</div>}
                    {s.status === "PAID" ? (
                      <Badge tone="green">Paid ✓</Badge>
                    ) : s.status === "DUE" ? (
                      <Badge tone={overdue ? "red" : "amber"}>{overdue ? "Overdue" : `Due ${fmtDay(s.dueDate)}`}</Badge>
                    ) : (
                      <Badge>Work pending</Badge>
                    )}
                    {office && paid > 0 && s.status !== "PAID" && <div className="text-xs text-gray-500">paid {rupees(paid)}</div>}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {!s.completedAt && (
                    <ActionButton
                      action={markStageDone}
                      fields={{ stageId: s.id, dueDays: "7" }}
                      confirm={`Mark "${s.name}" as finished? The owner's payment becomes due in 7 days.`}
                      className="btn-primary btn-sm"
                    >
                      ✓ Mark work done
                    </ActionButton>
                  )}
                  {office && s.status === "DUE" && site.client && (
                    <RemindButton
                      stageId={s.id}
                      href={whatsappLink(
                        site.client.phone,
                        reminderText(
                          {
                            stageId: s.id,
                            stageName: s.name,
                            siteId: id,
                            siteName: site.name,
                            ownerName: site.client.name,
                            ownerPhone: site.client.phone,
                            amount: num(s.amount),
                            paid,
                            left,
                            dueDate: s.dueDate,
                            completedAt: s.completedAt,
                            overdueDays: 0,
                            lastRemindedAt: s.lastRemindedAt,
                          },
                          company,
                        ),
                      )}
                    />
                  )}
                  {office && s.completedAt && s.status !== "PAID" && (
                    <ActionButton action={undoStageDone} fields={{ stageId: s.id }} confirm="Undo 'work done' for this stage?">
                      Undo
                    </ActionButton>
                  )}
                </div>

                {office && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-gray-500">Edit stage</summary>
                    <ActionForm action={updateStage} submit="Save stage" submitClass="btn-light btn-sm" className="mt-2 space-y-2">
                      <input type="hidden" name="stageId" value={s.id} />
                      <input name="name" defaultValue={s.name} className="input" />
                      <input name="amount" defaultValue={num(s.amount)} inputMode="decimal" className="input" />
                    </ActionForm>
                    {admin && (
                      <div className="mt-2">
                        <ActionButton action={deleteStage} fields={{ stageId: s.id }} confirm="Move this stage to the recycle bin?" className="btn-danger btn-sm">
                          Delete stage
                        </ActionButton>
                      </div>
                    )}
                  </details>
                )}
              </div>
            );
          })}
        </div>
        {office && (
          <Details summary="Add a stage">
            <ActionForm action={addStage} submit="Add stage">
              <input type="hidden" name="siteId" value={id} />
              <Field label="Stage name">
                <input name="name" className="input" placeholder="e.g. Second floor slab" required />
              </Field>
              <Field label="Amount (₹)">
                <input name="amount" inputMode="decimal" className="input" required />
              </Field>
            </ActionForm>
          </Details>
        )}
      </Section>

      {office && (
        <Section title="Receive payment from owner">
          <div id="receive" />
          <Details summary="＋ Record money received" open={!!preStage}>
            <ActionForm action={recordPayment} submit="Save payment" successMessage="Payment saved">
              <input type="hidden" name="siteId" value={id} />
              <Field label="For">
                <select name="stageId" className="input" defaultValue={preStage ?? ""}>
                  <option value="">General / advance (no stage)</option>
                  {stages
                    .filter((s) => s.status !== "PAID")
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {rupees(Math.max(0, num(s.amount) - (paidByStage.get(s.id) ?? 0)))} left
                      </option>
                    ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount (₹)">
                  <input name="amount" inputMode="decimal" className="input" required />
                </Field>
                <Field label="Date">
                  <input name="date" type="date" className="input" defaultValue={todayISO()} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Mode">
                  <select name="mode" className="input" defaultValue="UPI">
                    {PAY_MODES.filter((p) => !["PETTY_CASH", "CREDIT"].includes(p.value)).map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="UTR / cheque no.">
                  <input name="reference" className="input" />
                </Field>
              </div>
              <Field label="Note">
                <input name="note" className="input" />
              </Field>
            </ActionForm>
          </Details>
        </Section>
      )}

      <Section title="Extra work (owner must approve)">
        {extra.length > 0 && (
          <List>
            {extra.map((w) => (
              <div key={w.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{w.title}</div>
                    {w.description && <div className="text-sm text-gray-500">{w.description}</div>}
                    <div className="text-xs text-gray-400">{fmtDate(w.createdAt)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">{rupees(w.amount)}</div>
                    <Badge tone={w.status === "APPROVED" ? "green" : w.status === "REJECTED" ? "red" : "amber"}>{w.status.toLowerCase()}</Badge>
                  </div>
                </div>
                {office && w.status === "PENDING" && (
                  <div className="mt-2 flex gap-2">
                    <ActionButton action={decideExtraWork} fields={{ id: w.id, decision: "APPROVED" }} confirm="Mark as approved by owner (e.g. approved on phone)?" className="btn-green btn-sm">
                      Owner approved
                    </ActionButton>
                    <ActionButton action={decideExtraWork} fields={{ id: w.id, decision: "REJECTED" }} className="btn-danger btn-sm">
                      Rejected
                    </ActionButton>
                  </div>
                )}
                {admin && w.status !== "PENDING" && (
                  <div className="mt-2">
                    <ActionButton action={deleteExtraWork} fields={{ id: w.id }} confirm="Move to recycle bin?" className="btn-danger btn-sm">
                      Delete
                    </ActionButton>
                  </div>
                )}
              </div>
            ))}
          </List>
        )}
        <Details summary="＋ Add extra work">
          <ActionForm action={addExtraWork} submit="Add extra work">
            <input type="hidden" name="siteId" value={id} />
            <Field label="What work?">
              <input name="title" className="input" placeholder="e.g. Extra bathroom on terrace" required />
            </Field>
            <Field label="Details">
              <textarea name="description" rows={2} className="input" />
            </Field>
            <Field label="Extra amount to charge (₹)">
              <input name="amount" inputMode="decimal" className="input" required />
            </Field>
            <p className="text-xs text-gray-500">The owner sees this on their app page and can approve it. Approved extra work is added to their bill.</p>
          </ActionForm>
        </Details>
      </Section>

      {office && (
        <Section title={`Payments received (${payments.length})`}>
          {payments.length === 0 ? (
            <Empty>No payments yet.</Empty>
          ) : (
            <List>
              {payments.map((p) => (
                <div key={p.id} className="flex items-center gap-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{rupees(p.amount)}</div>
                    <div className="truncate text-sm text-gray-500">
                      {fmtDate(p.date)} · {payModeLabel(p.mode)} · {p.stage?.name ?? "General"}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </div>
                  </div>
                  <Link href={`/receipt/${p.id}`} className="btn-light btn-sm">
                    Receipt
                  </Link>
                  {admin && (
                    <ActionButton action={deletePayment} fields={{ id: p.id }} confirm="Move this payment to the recycle bin?" className="btn-danger btn-sm">
                      ✕
                    </ActionButton>
                  )}
                </div>
              ))}
            </List>
          )}
        </Section>
      )}
      {!office && <Card className="text-sm text-gray-500">Payment amounts are visible to the office only.</Card>}
    </Page>
  );
}
