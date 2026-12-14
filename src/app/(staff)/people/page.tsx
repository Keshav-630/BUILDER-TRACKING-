import { requireUser, ADMIN_ONLY } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PageHeader, Page, Section, Empty, Field, Details, Badge } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { createPerson, resetPassword, setPersonActive, removePerson } from "@/app/actions/admin";
import { OwnerLoginResult } from "../sites/[id]/owner-login";
import { CreatedPassword } from "./created-password";

const ROLE_LABEL: Record<string, string> = { ADMIN: "Admin", ENGINEER: "Site engineer", ACCOUNTANT: "Accountant", CLIENT: "Owner" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const u = await requireUser(ADMIN_ONLY);
  const { role = "STAFF" } = await searchParams;
  const people = await prisma.user.findMany({
    where: { deletedAt: null, ...(role === "CLIENT" ? { role: "CLIENT" } : { role: { not: "CLIENT" } }) },
    include: { ownedSites: { where: { deletedAt: null }, select: { name: true } }, engineerSites: { include: { site: { select: { name: true, deletedAt: true } } } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  const company = process.env.COMPANY_NAME ?? "";

  return (
    <>
      <PageHeader title="People & logins" back="/more" />
      <Page>
        <div className="grid grid-cols-2 gap-2">
          <a href="/people?role=STAFF" className={`btn btn-sm ${role !== "CLIENT" ? "bg-brand-100 text-brand-800" : "bg-white ring-1 ring-gray-300"}`}>
            Staff
          </a>
          <a href="/people?role=CLIENT" className={`btn btn-sm ${role === "CLIENT" ? "bg-brand-100 text-brand-800" : "bg-white ring-1 ring-gray-300"}`}>
            Owners
          </a>
        </div>

        <Details summary="＋ Add person">
          <CreatedPassword action={createPerson} company={company}>
            <Field label="Name">
              <input name="name" className="input" required />
            </Field>
            <Field label="Phone (used to log in)">
              <input name="phone" type="tel" inputMode="numeric" className="input" required />
            </Field>
            <Field label="Role">
              <select name="role" className="input" defaultValue={role === "CLIENT" ? "CLIENT" : "ENGINEER"}>
                <option value="ENGINEER">Site engineer</option>
                <option value="ACCOUNTANT">Accountant (money, no deleting)</option>
                <option value="ADMIN">Admin (everything)</option>
                <option value="CLIENT">Owner (sees own site only)</option>
              </select>
            </Field>
            <Field label="Password" hint="Leave empty to generate one">
              <input name="password" className="input" autoComplete="new-password" />
            </Field>
          </CreatedPassword>
        </Details>

        <Section title={`${people.length} people`}>
          {people.length === 0 ? (
            <Empty>No one here yet.</Empty>
          ) : (
            <div className="space-y-2">
              {people.map((p) => (
                <div key={p.id} className={`card p-4 ${p.active ? "" : "opacity-60"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold">{p.name}</div>
                      <div className="text-sm text-gray-500">{p.phone}</div>
                      <div className="mt-1 text-xs text-gray-500">
                        {p.role === "CLIENT"
                          ? p.ownedSites.map((s) => s.name).join(", ") || "No site"
                          : p.engineerSites
                              .filter((s) => !s.site.deletedAt)
                              .map((s) => s.site.name)
                              .join(", ")}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={p.role === "ADMIN" ? "red" : p.role === "CLIENT" ? "blue" : "gray"}>{ROLE_LABEL[p.role]}</Badge>
                      {!p.active && <Badge>Disabled</Badge>}
                    </div>
                  </div>
                  {p.id !== u.id && (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-gray-500">Manage</summary>
                      <div className="mt-2 space-y-2">
                        <OwnerLoginResult action={resetPassword} userId={p.id} phone={p.phone} name={p.name} company={company} label="Reset password" />
                        <div className="flex gap-2">
                          <ActionButton action={setPersonActive} fields={{ userId: p.id, active: p.active ? "0" : "1" }} className="btn-light btn-sm flex-1">
                            {p.active ? "Disable login" : "Enable login"}
                          </ActionButton>
                          <ActionButton action={removePerson} fields={{ userId: p.id }} confirm={`Remove ${p.name}? (can be restored from recycle bin)`} className="btn-danger btn-sm">
                            Remove
                          </ActionButton>
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>
      </Page>
    </>
  );
}
