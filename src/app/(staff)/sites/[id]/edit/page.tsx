import { requireUser, OFFICE, isAdmin } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { updateSite, deleteSite } from "@/app/actions/sites";
import { Page, Card } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { SiteFields } from "../../site-form";

export default async function EditSite({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(OFFICE);
  const site = await requireSite(u, id);
  return (
    <Page>
      <Card>
        <ActionForm action={updateSite} submit="Save changes" resetOnSuccess={false}>
          <SiteFields site={site} />
        </ActionForm>
      </Card>
      {isAdmin(u) && (
        <Card>
          <p className="mb-2 text-sm text-gray-600">Deleting moves the site to the recycle bin. All its money records are kept and it can be restored.</p>
          <ActionButton action={deleteSite} fields={{ siteId: id }} confirm={`Move "${site.name}" to the recycle bin?`} className="btn-danger w-full">
            Delete site
          </ActionButton>
        </Card>
      )}
    </Page>
  );
}
