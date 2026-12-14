import { Field } from "@/components/ui";
import { toISODate, num } from "@/lib/format";

type SiteLike = {
  id: string;
  name: string;
  address: string | null;
  agreementValue: unknown;
  budget: unknown;
  startDate: Date | null;
  endDate: Date | null;
  status: string;
  notes: string | null;
  client: { name: string; phone: string } | null;
};

export function SiteFields({ site, engineers }: { site?: SiteLike; engineers?: { id: string; name: string }[] }) {
  return (
    <>
      {site && <input type="hidden" name="siteId" value={site.id} />}
      <Field label="Site / building name *">
        <input name="name" className="input" defaultValue={site?.name} placeholder="e.g. Ramesh house, Vijayanagar" required />
      </Field>
      <Field label="Address">
        <input name="address" className="input" defaultValue={site?.address ?? ""} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Owner name">
          <input name="clientName" className="input" defaultValue={site?.client?.name ?? ""} />
        </Field>
        <Field label="Owner phone">
          <input name="clientPhone" type="tel" inputMode="numeric" className="input" defaultValue={site?.client?.phone ?? ""} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Agreement value (₹)">
          <input name="agreementValue" inputMode="decimal" className="input" defaultValue={site ? num(site.agreementValue as never) || "" : ""} />
        </Field>
        <Field label="Your cost budget (₹)" hint="Warns at 80%">
          <input name="budget" inputMode="decimal" className="input" defaultValue={site?.budget ? num(site.budget as never) : ""} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date">
          <input name="startDate" type="date" className="input" defaultValue={toISODate(site?.startDate)} />
        </Field>
        <Field label="Expected finish">
          <input name="endDate" type="date" className="input" defaultValue={toISODate(site?.endDate)} />
        </Field>
      </div>
      {site ? (
        <Field label="Status">
          <select name="status" className="input" defaultValue={site.status}>
            <option value="PLANNING">Planning</option>
            <option value="ACTIVE">Active</option>
            <option value="ON_HOLD">On hold</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </Field>
      ) : (
        <>
          {engineers && engineers.length > 0 && (
            <Field label="Site engineer">
              <select name="engineerId" className="input">
                <option value="">— none yet —</option>
                {engineers.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <label className="flex items-start gap-3 rounded-xl bg-brand-50 p-3">
            <input type="checkbox" name="defaultStages" defaultChecked className="mt-1 size-5 accent-brand-500" />
            <span className="text-sm">
              <b>Create standard payment stages</b> from the agreement value (Advance 10%, Foundation 15%, Plinth 10%, Slabs, Brickwork, Plastering,
              Flooring, Handover). You can edit them later.
            </span>
          </label>
        </>
      )}
      <Field label="Notes">
        <textarea name="notes" rows={2} className="input" defaultValue={site?.notes ?? ""} />
      </Field>
    </>
  );
}
