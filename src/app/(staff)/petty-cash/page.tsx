import { requireUser, STAFF, isOffice, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pettyBalances } from "@/lib/finance";
import { rupees, fmtDate, todayISO, payModeLabel } from "@/lib/format";
import { PageHeader, Page, Section, List, Empty, Field, Details, Stat } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { givePettyCash, deletePettyCash } from "@/app/actions/materials";

export default async function PettyCashPage() {
  const u = await requireUser(STAFF);
  const office = isOffice(u);
  const balances = await pettyBalances();
  const engineers = await prisma.user.findMany({
    where: { role: "ENGINEER", deletedAt: null, ...(office ? {} : { id: u.id }) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const ids = engineers.map((e) => e.id);
  const [given, spent] = await Promise.all([
    prisma.pettyCash.findMany({ where: { deletedAt: null, engineerId: { in: ids } }, include: { engineer: { select: { name: true } } }, orderBy: { date: "desc" }, take: 50 }),
    prisma.expense.findMany({
      where: { deletedAt: null, mode: "PETTY_CASH", paidById: { in: ids } },
      include: { site: { select: { name: true } }, paidBy: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: 50,
    }),
  ]);

  return (
    <>
      <PageHeader title="Petty cash" subtitle="Cash given to engineers vs spent" back="/more" />
      <Page>
        {!office && <Stat label="My balance" value={rupees(balances.get(u.id)?.balance ?? 0)} tone={(balances.get(u.id)?.balance ?? 0) < 0 ? "red" : "green"} />}
        {office && (
          <Section title="Engineers">
            {engineers.length === 0 ? (
              <Empty>No engineers yet.</Empty>
            ) : (
              <List>
                {engineers.map((e) => {
                  const b = balances.get(e.id) ?? { given: 0, spent: 0, balance: 0 };
                  return (
                    <div key={e.id} className="flex items-center px-4 py-3">
                      <div className="flex-1">
                        <div className="font-semibold">{e.name}</div>
                        <div className="text-xs text-gray-500">
                          given {rupees(b.given)} · spent {rupees(b.spent)}
                        </div>
                      </div>
                      <div className={`text-lg font-bold ${b.balance < 0 ? "text-red-600" : ""}`}>{rupees(b.balance)}</div>
                    </div>
                  );
                })}
              </List>
            )}
            <Details summary="＋ Give petty cash">
              <ActionForm action={givePettyCash} submit="Save">
                <Field label="Engineer">
                  <select name="engineerId" className="input" required>
                    <option value="">— choose —</option>
                    {engineers.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Amount (₹)">
                    <input name="amount" inputMode="decimal" className="input" required />
                  </Field>
                  <Field label="Date">
                    <input type="date" name="date" defaultValue={todayISO()} className="input" />
                  </Field>
                </div>
                <Field label="Mode">
                  <select name="mode" className="input">
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank</option>
                  </select>
                </Field>
                <Field label="Note">
                  <input name="note" className="input" />
                </Field>
              </ActionForm>
            </Details>
          </Section>
        )}

        <Section title="Cash given">
          {given.length === 0 ? (
            <Empty>Nothing yet.</Empty>
          ) : (
            <List>
              {given.map((g) => (
                <div key={g.id} className="flex items-center gap-2 px-4 py-3">
                  <div className="flex-1">
                    <div className="font-semibold">{g.engineer.name}</div>
                    <div className="text-xs text-gray-500">
                      {fmtDate(g.date)} · {payModeLabel(g.mode)} {g.note ? `· ${g.note}` : ""}
                    </div>
                  </div>
                  <div className="font-bold text-green-700">+{rupees(g.amount)}</div>
                  {isAdmin(u) && (
                    <ActionButton action={deletePettyCash} fields={{ id: g.id }} confirm="Move to recycle bin?" className="btn-danger btn-sm">
                      ✕
                    </ActionButton>
                  )}
                </div>
              ))}
            </List>
          )}
        </Section>

        <Section title="Spent from petty cash">
          {spent.length === 0 ? (
            <Empty>Nothing yet. Choose “Petty cash” as the payment mode when adding an expense.</Empty>
          ) : (
            <List>
              {spent.map((e) => (
                <div key={e.id} className="flex items-center px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {e.category}
                      {e.note ? ` · ${e.note}` : ""}
                    </div>
                    <div className="text-xs text-gray-500">
                      {fmtDate(e.date)} · {e.site.name} · {e.paidBy?.name}
                    </div>
                  </div>
                  <div className="font-bold">−{rupees(e.amount)}</div>
                </div>
              ))}
            </List>
          )}
        </Section>
      </Page>
    </>
  );
}
