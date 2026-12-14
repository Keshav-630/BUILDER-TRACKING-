import { requireUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { PageHeader, Page, Empty } from "@/components/ui";
import { QuickExpenseForm } from "./quick-expense-form";

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const u = await requireUser(STAFF);
  const { site } = await searchParams;
  const sites = await prisma.site.findMany({
    where: { ...siteScope(u), status: { not: "COMPLETED" } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return (
    <>
      <PageHeader title="Add expense" subtitle="Every rupee goes to a site" back={site ? `/sites/${site}/expenses` : "/"} />
      <Page>
        {sites.length === 0 ? <Empty>No active sites yet.</Empty> : <QuickExpenseForm sites={sites} defaultSite={site} />}
      </Page>
    </>
  );
}
