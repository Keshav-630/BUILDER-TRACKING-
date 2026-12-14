import { requireUser, STAFF } from "@/lib/auth";
import { createTeam } from "@/app/actions/labour";
import { PageHeader, Page, Card, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";

export default async function NewTeam() {
  await requireUser(STAFF);
  return (
    <>
      <PageHeader title="New labour team" back="/labour" />
      <Page>
        <Card>
          <ActionForm action={createTeam} submit="Create team" resetOnSuccess={false}>
            <Field label="Team name">
              <input name="name" className="input" placeholder="e.g. Raju mason team" required />
            </Field>
            <Field label="Maistry / leader name">
              <input name="maistryName" className="input" />
            </Field>
            <Field label="Maistry phone">
              <input name="phone" type="tel" inputMode="numeric" className="input" />
            </Field>
            <Field label="Notes">
              <textarea name="notes" rows={2} className="input" />
            </Field>
          </ActionForm>
        </Card>
      </Page>
    </>
  );
}
