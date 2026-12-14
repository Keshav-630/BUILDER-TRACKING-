import Link from "next/link";
import { requireUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { num, rupees } from "@/lib/format";
import { PageHeader, Page, Empty } from "@/components/ui";

export default async function LabourPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser(STAFF);
  const { q = "" } = await searchParams;
  const teams = await prisma.labourTeam.findMany({
    where: {
      deletedAt: null,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { maistryName: { contains: q, mode: "insensitive" } }] } : {}),
    },
    include: {
      workers: { where: { deletedAt: null, active: true }, select: { id: true } },
      assignments: { where: { deletedAt: null, toDate: null }, include: { site: { select: { id: true, name: true } } } },
    },
    orderBy: { name: "asc" },
  });
  const ids = teams.map((t) => t.id);
  const [earned, paid, allWorkers] = await Promise.all([
    prisma.attendance.groupBy({ by: ["workerId"], where: { deletedAt: null, worker: { teamId: { in: ids } } }, _sum: { wage: true } }),
    prisma.labourPayment.groupBy({ by: ["teamId"], where: { deletedAt: null, teamId: { in: ids } }, _sum: { amount: true } }),
    prisma.worker.findMany({ where: { teamId: { in: ids } }, select: { id: true, teamId: true } }),
  ]);
  const teamOf = new Map(allWorkers.map((w) => [w.id, w.teamId]));
  const earnedM = new Map<string, number>();
  for (const a of earned) {
    const t = teamOf.get(a.workerId)!;
    earnedM.set(t, (earnedM.get(t) ?? 0) + num(a._sum.wage));
  }
  const paidM = new Map(paid.map((p) => [p.teamId, num(p._sum.amount)]));

  return (
    <>
      <PageHeader
        title="Labour teams"
        subtitle="Who is working where"
        action={
          <Link href="/labour/new" className="btn-primary btn-sm">
            + Team
          </Link>
        }
      />
      <Page>
        <form className="flex gap-2">
          <input name="q" defaultValue={q} className="input" placeholder="Search team or maistry…" />
          <button className="btn-dark">Go</button>
        </form>
        {teams.length === 0 ? (
          <Empty>No labour teams yet.</Empty>
        ) : (
          <div className="space-y-2">
            {teams.map((t) => {
              const bal = (earnedM.get(t.id) ?? 0) - (paidM.get(t.id) ?? 0);
              return (
                <Link key={t.id} href={`/labour/${t.id}`} className="card block p-4 active:bg-gray-50">
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold">{t.name}</div>
                      <div className="text-sm text-gray-500">
                        {t.maistryName ?? "—"} · {t.workers.length} workers
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`font-bold ${bal > 0 ? "text-amber-700" : bal < 0 ? "text-blue-700" : ""}`}>{rupees(Math.abs(bal))}</div>
                      <div className="text-xs text-gray-500">{bal > 0 ? "to pay" : bal < 0 ? "advance given" : "settled"}</div>
                    </div>
                  </div>
                  <div className="mt-2 text-sm">
                    📍{" "}
                    {t.assignments.length ? (
                      <b>{t.assignments.map((a) => a.site.name).join(", ")}</b>
                    ) : (
                      <span className="text-gray-400">Not on any site</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Page>
    </>
  );
}
