import Link from "next/link";
import { Pencil } from "lucide-react";
import { requireUser, STAFF, isOffice } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { PageHeader } from "@/components/ui";
import { SiteTabs } from "./site-tabs";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  const site = await requireSite(u, id);
  return (
    <>
      <PageHeader
        title={site.name}
        subtitle={site.client ? `Owner: ${site.client.name}` : site.address}
        back="/sites"
        avatar={site.client?.name ?? site.name}
        action={
          isOffice(u) && (
            <Link href={`/sites/${id}/edit`} aria-label="Edit site" className="grid size-10 place-items-center rounded-full text-brand-700 active:bg-black/5">
              <Pencil className="size-5" />
            </Link>
          )
        }
      />
      <SiteTabs id={id} />
      {children}
    </>
  );
}
