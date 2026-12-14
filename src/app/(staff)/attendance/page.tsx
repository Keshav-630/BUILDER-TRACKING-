import Link from "next/link";
import { requireUser, STAFF } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteScope } from "@/lib/access";
import { num, todayISO, rupees } from "@/lib/format";
import { PageHeader, Page, Empty } from "@/components/ui";
import { AttendanceForm } from "./attendance-form";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ site?: string; date?: string }> }) {
  const u = await requireUser(STAFF);
  const sp = await searchParams;
  const sites = await prisma.site.findMany({
    where: { ...siteScope(u), status: "ACTIVE" },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const siteId = sp.site && sites.some((s) => s.id === sp.site) ? sp.site : sites.length === 1 ? sites[0].id : undefined;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayISO();

  let teams: { id: string; name: string; workers: { id: string; name: string; skill: string; dailyWage: number; status: string; ot: number; elsewhere?: string }[] }[] = [];
  if (siteId) {
    const assigns = await prisma.teamAssignment.findMany({
      where: { siteId, deletedAt: null, toDate: null },
      include: { team: { include: { workers: { where: { deletedAt: null, active: true }, orderBy: { name: "asc" } } } } },
    });
    const workerIds = assigns.flatMap((a) => a.team.workers.map((w) => w.id));
    const existing = await prisma.attendance.findMany({
      where: { workerId: { in: workerIds }, date: new Date(date + "T00:00:00.000Z"), deletedAt: null },
      include: { site: { select: { name: true } } },
    });
    const ex = new Map(existing.map((a) => [a.workerId, a]));
    teams = assigns.map((a) => ({
      id: a.team.id,
      name: a.team.name,
      workers: a.team.workers.map((w) => {
        const e = ex.get(w.id);
        return {
          id: w.id,
          name: w.name,
          skill: w.skill,
          dailyWage: num(w.dailyWage),
          status: e && e.siteId === siteId ? e.status : "",
          ot: e && e.siteId === siteId ? num(e.overtimeHours) : 0,
          elsewhere: e && e.siteId !== siteId && e.status !== "ABSENT" ? e.site.name : undefined,
        };
      }),
    }));
  }

  const siteName = sites.find((s) => s.id === siteId)?.name;
  const marked = teams.flatMap((t) => t.workers).filter((w) => w.status === "PRESENT" || w.status === "HALF_DAY");
  const dayCost = marked.reduce((a, w) => a + (w.status === "PRESENT" ? w.dailyWage : w.dailyWage / 2), 0);

  return (
    <>
      <PageHeader title="Attendance" subtitle={siteName ?? "Pick a site"} back={siteId ? `/sites/${siteId}/labour` : "/"} />
      <Page>
        <form className="grid grid-cols-[1fr_auto] gap-2">
          <select name="site" defaultValue={siteId ?? ""} className="input">
            <option value="">— Select site —</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input type="date" name="date" defaultValue={date} max={todayISO()} className="input w-40" />
          <button className="btn-dark col-span-2">Show workers</button>
        </form>

        {!siteId ? (
          <Empty>Select a site to mark attendance.</Empty>
        ) : teams.length === 0 ? (
          <Empty>
            No labour team is assigned to this site.{" "}
            <Link href={`/sites/${siteId}/labour`} className="font-semibold text-brand-700">
              Assign a team
            </Link>
          </Empty>
        ) : (
          <>
            {marked.length > 0 && (
              <p className="text-center text-sm text-gray-600">
                Already saved: {marked.length} working · wages {rupees(dayCost)}
              </p>
            )}
            <AttendanceForm siteId={siteId} date={date} teams={teams} />
          </>
        )}
      </Page>
    </>
  );
}
