import { requireUser } from "@/lib/auth";
import { changeMyPassword } from "@/app/actions/admin";
import { PageHeader, Page, Card, Field } from "@/components/ui";
import { ActionForm } from "@/components/forms";

export default async function AccountPage() {
  const u = await requireUser();
  return (
    <>
      <PageHeader title="My password" subtitle={`${u.name} · ${u.phone}`} back={u.role === "CLIENT" ? "/my" : "/more"} />
      <Page>
        <Card>
          <ActionForm action={changeMyPassword} submit="Change password">
            <Field label="Current password">
              <input name="current" type="password" className="input" autoComplete="current-password" required />
            </Field>
            <Field label="New password (min 6)">
              <input name="next" type="password" className="input" autoComplete="new-password" minLength={6} required />
            </Field>
          </ActionForm>
        </Card>
      </Page>
    </>
  );
}
