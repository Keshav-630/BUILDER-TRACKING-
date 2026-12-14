import { requireUser, OFFICE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createSite } from "@/app/actions/sites";
import { PageHeader, Page, Card } from "@/components/ui";
import { ActionForm } from "@/components/forms";
import { SiteFields } from "../site-form";

export default async function NewSitePage() {
  await requireUser(OFFICE);
  const engineers = await prisma.user.findMany({ where: { role: "ENGINEER", active: true, deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="New site" back="/sites" />
      <Page>
        <Card>
          <ActionForm action={createSite} submit="Create site" resetOnSuccess={false}>
            <SiteFields engineers={engineers} />
          </ActionForm>
        </Card>
      </Page>
    </>
  );
}
