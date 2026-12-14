import { Phone, MessageCircle } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser, STAFF, isOffice, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { vendorBalance } from "@/lib/finance";
import { num, rupees, fmtDate, todayISO, PAY_MODES, payModeLabel, telLink, whatsappLink } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { PageHeader, Page, Section, List, Empty, Field, Details, Stat } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { payVendor, deleteVendorPayment, updateVendor } from "@/app/actions/materials";

export default async function VendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  const v = await prisma.vendor.findFirst({ where: { id, deletedAt: null } });
  if (!v) notFound();
  const [bal, purchases, payments] = await Promise.all([
    vendorBalance(id),
    prisma.purchase.findMany({ where: { vendorId: id, deletedAt: null }, include: { site: { select: { name: true } } }, orderBy: { date: "desc" }, take: 200 }),
    prisma.vendorPayment.findMany({ where: { vendorId: id, deletedAt: null }, orderBy: { date: "desc" } }),
  ]);
  const office = isOffice(u);

  return (
    <>
      <PageHeader
        title={v.name}
        subtitle={v.material ?? undefined}
        back="/vendors"
        action={
          v.phone && (
            <div className="flex gap-1">
              <a href={telLink(v.phone)} className="btn-light btn-sm">
                <Phone className="size-4" aria-label="Call" />
              </a>
              <a href={whatsappLink(v.phone, `Hello ${v.name}, `)} target="_blank" className="btn-light btn-sm">
                <MessageCircle className="size-4" aria-label="WhatsApp" />
              </a>
            </div>
          )
        }
      />
      <Page>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Bought" value={rupees(bal.bought)} />
          <Stat label="Paid" value={rupees(bal.paid)} />
          <Stat label="You owe" value={rupees(bal.due)} tone={bal.due > 0 ? "amber" : "green"} />
        </div>

        {office && (
          <Details summary="＋ Pay this vendor" open={bal.due > 0}>
            <ActionForm action={payVendor} submit="Save payment">
              <input type="hidden" name="vendorId" value={id} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount (₹)">
                  <input name="amount" inputMode="decimal" className="input" defaultValue={bal.due > 0 ? bal.due : ""} required />
                </Field>
                <Field label="Date">
                  <input type="date" name="date" className="input" defaultValue={todayISO()} />
                </Field>
              </div>
              <Field label="Mode">
                <select name="mode" className="input" defaultValue="BANK">
                  {PAY_MODES.filter((p) => p.value !== "CREDIT").map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Note / UTR">
                <input name="note" className="input" />
              </Field>
            </ActionForm>
          </Details>
        )}

        <Section title="Purchases">
          {purchases.length === 0 ? (
            <Empty>No purchases from this vendor.</Empty>
          ) : (
            <List>
              {purchases.map((p) => (
                <div key={p.id} className="flex items-center gap-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {p.material} · {num(p.quantity).toLocaleString("en-IN")} {p.unit}
                    </div>
                    <div className="truncate text-sm text-gray-500">
                      {fmtDate(p.date)} · {p.site.name}
                    </div>
                  </div>
                  {p.billPhoto && (
                    <a href={fileUrl(p.billPhoto)!} target="_blank" className="text-xl">
                      🧾
                    </a>
                  )}
                  <div className="font-bold">{rupees(p.amount)}</div>
                </div>
              ))}
            </List>
          )}
        </Section>

        <Section title="Payments made">
          {payments.length === 0 ? (
            <Empty>No payments yet.</Empty>
          ) : (
            <List>
              {payments.map((p) => (
                <div key={p.id} className="flex items-center gap-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{rupees(p.amount)}</div>
                    <div className="text-sm text-gray-500">
                      {fmtDate(p.date)} · {payModeLabel(p.mode)} {p.note ? `· ${p.note}` : ""}
                    </div>
                  </div>
                  {isAdmin(u) && (
                    <ActionButton action={deleteVendorPayment} fields={{ id: p.id }} confirm="Move to recycle bin?" className="btn-danger btn-sm">
                      ✕
                    </ActionButton>
                  )}
                </div>
              ))}
            </List>
          )}
        </Section>

        {office && (
          <Details summary="Edit vendor">
            <ActionForm action={updateVendor} submit="Save" resetOnSuccess={false}>
              <input type="hidden" name="vendorId" value={id} />
              <input name="name" defaultValue={v.name} className="input" required />
              <input name="phone" defaultValue={v.phone ?? ""} className="input" placeholder="Phone" />
              <input name="material" defaultValue={v.material ?? ""} className="input" placeholder="Supplies" />
              <input name="gstin" defaultValue={v.gstin ?? ""} className="input" placeholder="GSTIN" />
            </ActionForm>
          </Details>
        )}
      </Page>
    </>
  );
}
