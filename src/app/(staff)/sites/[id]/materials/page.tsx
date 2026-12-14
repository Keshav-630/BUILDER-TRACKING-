import Link from "next/link";
import { requireUser, STAFF, isAdmin } from "@/lib/auth";
import { requireSite, siteScope } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { num, rupees, fmtDate, todayISO, UNITS } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { Page, Section, List, Empty, Field, Details, Card } from "@/components/ui";
import { ActionForm, ActionButton, PhotoInput } from "@/components/forms";
import { addPurchase, deletePurchase, transferMaterial } from "@/app/actions/materials";

export default async function SiteMaterials({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  await requireSite(u, id);

  const [vendors, purchases, tIn, tOut, otherSites] = await Promise.all([
    prisma.vendor.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, material: true } }),
    prisma.purchase.findMany({ where: { siteId: id, deletedAt: null }, include: { vendor: { select: { name: true } } }, orderBy: { date: "desc" }, take: 200 }),
    prisma.materialTransfer.findMany({ where: { toSiteId: id, deletedAt: null }, include: { fromSite: { select: { name: true } } }, orderBy: { date: "desc" } }),
    prisma.materialTransfer.findMany({ where: { fromSiteId: id, deletedAt: null }, include: { toSite: { select: { name: true } } }, orderBy: { date: "desc" } }),
    prisma.site.findMany({ where: { ...siteScope(u), id: { not: id }, status: { not: "COMPLETED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  // simple stock: bought + in - out, per material+unit
  const stock = new Map<string, { material: string; unit: string; qty: number; value: number }>();
  const add = (material: string, unit: string, qty: number, value: number) => {
    const k = `${material.toLowerCase().trim()}|${unit}`;
    const cur = stock.get(k) ?? { material, unit, qty: 0, value: 0 };
    cur.qty += qty;
    cur.value += value;
    stock.set(k, cur);
  };
  purchases.forEach((p) => add(p.material, p.unit, num(p.quantity), num(p.amount)));
  tIn.forEach((t) => add(t.material, t.unit, num(t.quantity), num(t.value)));
  tOut.forEach((t) => add(t.material, t.unit, -num(t.quantity), -num(t.value)));
  const total = [...stock.values()].reduce((a, s) => a + s.value, 0);

  return (
    <Page>
      <Details summary="＋ Material received (purchase)" open={purchases.length === 0}>
        {vendors.length === 0 ? (
          <p className="text-sm text-gray-500">
            Add a vendor first.{" "}
            <Link href="/vendors" className="font-semibold text-brand-700">
              Vendors
            </Link>
          </p>
        ) : (
          <ActionForm action={addPurchase} submit="Save purchase">
            <input type="hidden" name="siteId" value={id} />
            <Field label="Vendor / shop">
              <select name="vendorId" className="input" required>
                <option value="">— choose —</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.material ? ` (${v.material})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Material">
              <input name="material" className="input" placeholder="e.g. Cement 53 grade" list="materials" required />
              <datalist id="materials">
                {["Cement", "Steel (TMT)", "M-sand", "P-sand", "20mm jelly", "40mm jelly", "Red bricks", "Solid blocks", "Hollow blocks", "Binding wire"].map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Qty">
                <input name="quantity" inputMode="decimal" className="input" required />
              </Field>
              <Field label="Unit">
                <select name="unit" className="input">
                  {UNITS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Rate ₹">
                <input name="rate" inputMode="decimal" className="input" />
              </Field>
            </div>
            <Field label="Or total amount (₹)" hint="Leave empty to use qty × rate">
              <input name="amount" inputMode="decimal" className="input" />
            </Field>
            <Field label="Date">
              <input type="date" name="date" className="input" defaultValue={todayISO()} />
            </Field>
            <PhotoInput name="photo" label="Bill / challan photo" />
            <Field label="Note">
              <input name="note" className="input" />
            </Field>
            <p className="text-xs text-gray-500">This goes on the vendor&apos;s account as credit. Pay the vendor from the Vendors page.</p>
          </ActionForm>
        )}
      </Details>

      <Section title={`Material at this site · ${rupees(total)}`}>
        {stock.size === 0 ? (
          <Empty>No material recorded.</Empty>
        ) : (
          <Card className="!p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2">Material</th>
                  <th className="px-2 py-2 text-right">Qty</th>
                  <th className="px-4 py-2 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[...stock.values()].map((s) => (
                  <tr key={s.material + s.unit}>
                    <td className="px-4 py-2 font-medium">{s.material}</td>
                    <td className="px-2 py-2 text-right">
                      {s.qty.toLocaleString("en-IN")} {s.unit}
                    </td>
                    <td className="px-4 py-2 text-right">{rupees(s.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-4 pb-3 text-xs text-gray-400">Quantity = bought + received from other sites − sent to other sites.</p>
          </Card>
        )}
      </Section>

      {otherSites.length > 0 && (
        <Details summary="⇄ Send material to another site">
          <ActionForm action={transferMaterial} submit="Move material">
            <input type="hidden" name="fromSiteId" value={id} />
            <Field label="To site">
              <select name="toSiteId" className="input" required>
                <option value="">— choose —</option>
                {otherSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Material">
              <input name="material" className="input" required />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Qty">
                <input name="quantity" inputMode="decimal" className="input" required />
              </Field>
              <Field label="Unit">
                <select name="unit" className="input">
                  {UNITS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Value (₹)" hint="This cost moves from this site to the other site">
              <input name="value" inputMode="decimal" className="input" />
            </Field>
            <input type="hidden" name="date" value={todayISO()} />
          </ActionForm>
        </Details>
      )}

      <Section title="Purchases">
        {purchases.length === 0 ? (
          <Empty>No purchases yet.</Empty>
        ) : (
          <List>
            {purchases.map((p) => (
              <div key={p.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {p.material} · {num(p.quantity).toLocaleString("en-IN")} {p.unit}
                  </div>
                  <div className="truncate text-sm text-gray-500">
                    {fmtDate(p.date)} · {p.vendor.name} · @{rupees(p.rate)}
                  </div>
                </div>
                {p.billPhoto && (
                  <a href={fileUrl(p.billPhoto)!} target="_blank" className="text-xl">
                    🧾
                  </a>
                )}
                <div className="font-bold">{rupees(p.amount)}</div>
                {isAdmin(u) && (
                  <ActionButton action={deletePurchase} fields={{ id: p.id }} confirm="Move to recycle bin?" className="btn-danger btn-sm">
                    ✕
                  </ActionButton>
                )}
              </div>
            ))}
          </List>
        )}
      </Section>

      {(tIn.length > 0 || tOut.length > 0) && (
        <Section title="Transfers">
          <List>
            {tIn.map((t) => (
              <div key={t.id} className="flex justify-between px-4 py-3 text-sm">
                <span>
                  ⬅ {t.material} {num(t.quantity)} {t.unit} from <b>{t.fromSite.name}</b>
                </span>
                <span>{rupees(t.value)}</span>
              </div>
            ))}
            {tOut.map((t) => (
              <div key={t.id} className="flex justify-between px-4 py-3 text-sm">
                <span>
                  ➡ {t.material} {num(t.quantity)} {t.unit} to <b>{t.toSite.name}</b>
                </span>
                <span>−{rupees(t.value)}</span>
              </div>
            ))}
          </List>
        </Section>
      )}
    </Page>
  );
}
