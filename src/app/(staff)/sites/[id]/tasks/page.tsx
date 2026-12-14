import { requireUser, STAFF } from "@/lib/auth";
import { requireSite } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { fmtDay, todayISO } from "@/lib/format";
import { Page, Section, List, Empty, Field, Details, Badge } from "@/components/ui";
import { ActionForm, ActionButton } from "@/components/forms";
import { addTask, setTaskStatus, deleteTask } from "@/app/actions/sites";

export default async function SiteTasks({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser(STAFF);
  const site = await requireSite(u, id);
  const tasks = await prisma.task.findMany({
    where: { siteId: id, deletedAt: null },
    include: { assignee: { select: { name: true } } },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
  });
  const people = [...site.engineers.map((e) => e.user)];
  const open = tasks.filter((t) => t.status !== "DONE");
  const done = tasks.filter((t) => t.status === "DONE");
  const today = todayISO();

  return (
    <Page>
      <Details summary="＋ Add task / issue">
        <ActionForm action={addTask} submit="Add task">
          <input type="hidden" name="siteId" value={id} />
          <Field label="Task">
            <input name="title" className="input" placeholder="e.g. Order steel for 1st floor slab" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Who">
              <select name="assigneeId" className="input">
                <option value="">—</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="By date">
              <input type="date" name="dueDate" className="input" />
            </Field>
          </div>
          <Field label="Notes">
            <textarea name="notes" rows={2} className="input" />
          </Field>
        </ActionForm>
      </Details>

      <Section title={`Open (${open.length})`}>
        {open.length === 0 ? (
          <Empty>Nothing pending.</Empty>
        ) : (
          <List>
            {open.map((t) => {
              const late = t.dueDate && t.dueDate.toISOString().slice(0, 10) < today;
              return (
                <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <ActionButton action={setTaskStatus} fields={{ id: t.id, status: "DONE" }} className="grid size-8 shrink-0 place-items-center rounded-full ring-2 ring-gray-300">
                    {" "}
                  </ActionButton>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{t.title}</div>
                    <div className="text-sm text-gray-500">
                      {t.assignee?.name ?? "Anyone"}
                      {t.notes ? ` · ${t.notes}` : ""}
                    </div>
                  </div>
                  {t.dueDate && <Badge tone={late ? "red" : "gray"}>{fmtDay(t.dueDate)}</Badge>}
                </div>
              );
            })}
          </List>
        )}
      </Section>

      {done.length > 0 && (
        <Section title={`Done (${done.length})`}>
          <List>
            {done.slice(0, 30).map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-4 py-3 text-gray-500">
                <span className="grid size-8 place-items-center rounded-full bg-green-100 text-green-700">✓</span>
                <div className="flex-1 line-through">{t.title}</div>
                <ActionButton action={setTaskStatus} fields={{ id: t.id, status: "OPEN" }} className="btn-light btn-sm text-xs">
                  Reopen
                </ActionButton>
                {u.role !== "ACCOUNTANT" && (
                  <ActionButton action={deleteTask} fields={{ id: t.id }} className="btn-light btn-sm text-xs">
                    ✕
                  </ActionButton>
                )}
              </div>
            ))}
          </List>
        </Section>
      )}
    </Page>
  );
}
