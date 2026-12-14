import Link from "next/link";
import { Camera } from "lucide-react";
import { requireUser, STAFF } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { UpdateFeed } from "@/components/update-feed";

export default async function SiteUpdates({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  await requireSite(u, id);
  const updates = await prisma.dailyUpdate.findMany({
    where: { siteId: id, deletedAt: null },
    include: { photos: { where: { deletedAt: null } } },
    orderBy: { date: "desc" },
    take: 60,
  });
  const authors = await prisma.user.findMany({
    where: { id: { in: updates.map((x) => x.createdById).filter(Boolean) as string[] } },
    select: { id: true, name: true },
  });
  return (
    <main className="chat-bg mx-auto min-h-[calc(100dvh-104px)] max-w-3xl px-3 pb-44">
      {updates.length === 0 ? (
        <div className="flex justify-center pt-10">
          <span className="rounded-lg bg-[#ffeecd] px-4 py-2 text-center text-sm text-[#54656f] shadow-sm">No updates yet. Posts are team only unless you tap “Send to owner”.</span>
        </div>
      ) : (
        <UpdateFeed updates={updates} authors={Object.fromEntries(authors.map((a) => [a.id, a.name]))} canDelete={u.role !== "ACCOUNTANT"} teamView canShare={u.role !== "ACCOUNTANT"} />
      )}
      {/* chat-style input bar */}
      <div className="fixed inset-x-0 bottom-[68px] z-20">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-2 pb-2">
          <Link href={`/updates/new?site=${id}`} className="flex flex-1 items-center gap-3 rounded-full border border-line bg-white py-2 pl-5 pr-2 text-muted shadow-[0_4px_14px_-6px_rgba(17,27,33,0.25)]">
            <span className="flex-1">Post today&apos;s update…</span>
            <span className="grid size-10 place-items-center rounded-full bg-brand-500 text-white">
              <Camera className="size-5" />
            </span>
          </Link>
        </div>
      </div>
    </main>
  );
}
