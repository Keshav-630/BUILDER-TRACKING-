import { Lock, Eye } from "lucide-react";
import { requireUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { todayISO } from "@/lib/format";
import { PageHeader, Page, Card, Field, Empty } from "@/components/ui";
import { ActionForm, PhotoInput } from "@/components/forms";
import { addDailyUpdate } from "@/app/actions/sites";

export default async function NewUpdatePage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const u = await requireUser(STAFF);
  const { site } = await searchParams;
  const sites = await prisma.site.findMany({ where: { ...siteScope(u), status: { not: "COMPLETED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Photo update" subtitle="Team only, unless you send it to the owner" back={site ? `/sites/${site}/updates` : "/"} />
      <Page>
        {sites.length === 0 ? (
          <Empty>No active sites.</Empty>
        ) : (
          <Card>
            <ActionForm action={addDailyUpdate} submit="Post update">
              <Field label="Site">
                <select name="siteId" className="input" defaultValue={site ?? (sites.length === 1 ? sites[0].id : "")} required>
                  <option value="">— Select site —</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <PhotoInput name="photos" multiple label="Take / choose photos" capture={false} />
              <Field label="Work done today (short)">
                <input name="workDone" className="input" placeholder="e.g. First floor slab concrete poured" />
              </Field>
              <Field label="Message">
                <textarea name="note" rows={3} className="input" placeholder="What happened today, what's next…" required />
              </Field>
              <Field label="Date">
                <input type="date" name="date" defaultValue={todayISO()} max={todayISO()} className="input" />
              </Field>
              <fieldset>
                <legend className="label">Who can see this?</legend>
                <div className="grid grid-cols-2 gap-2">
                  <label className="cursor-pointer">
                    <input type="radio" name="audience" value="TEAM" defaultChecked className="peer sr-only" />
                    <span className="block rounded-xl p-3 border border-transparent ring-1 ring-[#d5dcd9] peer-checked:bg-gray-50 peer-checked:ring-2 peer-checked:ring-ink">
                      <span className="flex items-center gap-1.5 font-semibold"><Lock className="size-4" /> Team only</span>
                      <span className="block text-xs text-muted">Office &amp; engineers. Owner can&apos;t see.</span>
                    </span>
                  </label>
                  <label className="cursor-pointer">
                    <input type="radio" name="audience" value="OWNER" className="peer sr-only" />
                    <span className="block rounded-xl p-3 border border-transparent ring-1 ring-[#d5dcd9] peer-checked:bg-brand-50 peer-checked:ring-2 peer-checked:ring-brand-500">
                      <span className="flex items-center gap-1.5 font-semibold"><Eye className="size-4" /> Send to owner</span>
                      <span className="block text-xs text-muted">Shows on the owner&apos;s page.</span>
                    </span>
                  </label>
                </div>
              </fieldset>
            </ActionForm>
          </Card>
        )}
      </Page>
    </>
  );
}
