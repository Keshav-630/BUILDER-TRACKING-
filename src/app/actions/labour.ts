"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser, STAFF, OFFICE, ADMIN_ONLY } from "@/lib/auth";
import { action, str, reqStr, money, date, oneOf, phone, UserError } from "@/lib/form";
import { createRec, updateRec, softDelete } from "@/lib/db";
import { assertSite } from "@/lib/guard";
import { PAY_MODES, WORKER_SKILLS, num } from "@/lib/format";

const MODES = PAY_MODES.map((p) => p.value);

export const createTeam = action(async (fd) => {
  const u = await requireUser(STAFF);
  const t = await createRec(
    "labourTeam",
    { name: reqStr(fd, "name", "Team name"), maistryName: str(fd, "maistryName"), phone: phone(fd, "phone"), notes: str(fd, "notes") },
    u.id,
  );
  redirect(`/labour/${t.id}`);
});

export const updateTeam = action(async (fd) => {
  const u = await requireUser(OFFICE);
  await updateRec(
    "labourTeam",
    reqStr(fd, "teamId"),
    { name: reqStr(fd, "name", "Team name"), maistryName: str(fd, "maistryName"), phone: phone(fd, "phone"), notes: str(fd, "notes") },
    u.id,
  );
});

export const deleteTeam = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  await softDelete("labourTeam", reqStr(fd, "teamId"), u.id);
  redirect("/labour");
});

export const addWorker = action(async (fd) => {
  const u = await requireUser(STAFF);
  const skill = str(fd, "skill") ?? "Helper";
  await createRec(
    "worker",
    {
      teamId: reqStr(fd, "teamId"),
      name: reqStr(fd, "name", "Worker name"),
      skill: WORKER_SKILLS.includes(skill) ? skill : "Other",
      dailyWage: money(fd, "dailyWage", true, "Daily wage"),
      phone: phone(fd, "phone"),
    },
    u.id,
  );
});

export const updateWorker = action(async (fd) => {
  const u = await requireUser(OFFICE);
  await updateRec(
    "worker",
    reqStr(fd, "workerId"),
    { dailyWage: money(fd, "dailyWage", true, "Daily wage"), active: fd.get("active") === "on" },
    u.id,
  );
});

/** Put a team on a site. Closes their previous open assignment (a team works one site at a time). */
export const assignTeam = action(async (fd) => {
  const u = await requireUser(STAFF);
  const teamId = reqStr(fd, "teamId", "Team");
  const site = await assertSite(u, reqStr(fd, "siteId", "Site"));
  const from = date(fd, "fromDate") ?? new Date();
  const keepOthers = fd.get("keepOthers") === "on";
  await prisma.$transaction(async (tx) => {
    if (!keepOthers) {
      const open = await tx.teamAssignment.findMany({ where: { teamId, toDate: null, deletedAt: null } });
      for (const a of open) await updateRec("teamAssignment", a.id, { toDate: from }, u.id, tx);
    }
    await createRec("teamAssignment", { teamId, siteId: site.id, fromDate: from }, u.id, tx);
  });
  return { ok: true, message: `Team moved to ${site.name}` };
});

export const endAssignment = action(async (fd) => {
  const u = await requireUser(STAFF);
  const a = await prisma.teamAssignment.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, a.siteId);
  await updateRec("teamAssignment", a.id, { toDate: new Date() }, u.id);
});

/** Save a whole day's attendance for one site in one go. */
export const saveAttendance = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId", "Site"));
  const day = date(fd, "date", true, "Date")!;
  if (day.getTime() > Date.now() + 86400000) throw new UserError("Can't mark attendance for a future date");
  const ids = fd.getAll("workerId").map(String);
  const workers = await prisma.worker.findMany({ where: { id: { in: ids }, deletedAt: null } });
  let saved = 0;
  await prisma.$transaction(async (tx) => {
    for (const w of workers) {
      const status = oneOf(fd, `status_${w.id}`, ["PRESENT", "HALF_DAY", "ABSENT", ""] as const, "");
      if (!status) continue;
      const ot = Number(str(fd, `ot_${w.id}`) ?? 0) || 0;
      const rate = num(w.dailyWage);
      const wage = status === "PRESENT" ? rate : status === "HALF_DAY" ? rate / 2 : 0;
      const wageWithOt = Math.round((wage + (ot * rate) / 8) * 100) / 100;
      const existing = await tx.attendance.findUnique({ where: { workerId_date: { workerId: w.id, date: day } } });
      const data = { siteId: site.id, status, overtimeHours: ot, wage: wageWithOt, deletedAt: null };
      if (existing) await updateRec("attendance", existing.id, data, u.id, tx);
      else await createRec("attendance", { workerId: w.id, date: day, ...data }, u.id, tx);
      saved++;
    }
  });
  return { ok: true, message: `Attendance saved for ${saved} worker(s)` };
});

export const payLabour = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId", "Site"));
  const type = oneOf(fd, "type", ["ADVANCE", "SETTLEMENT"] as const, "ADVANCE");
  if (type === "SETTLEMENT" && u.role === "ENGINEER") {
    // engineers may give advances from petty cash; settlements are office work
    throw new UserError("Only the office can record a settlement");
  }
  await createRec(
    "labourPayment",
    {
      teamId: reqStr(fd, "teamId"),
      siteId: site.id,
      type,
      amount: money(fd, "amount"),
      mode: oneOf(fd, "mode", MODES, "CASH"),
      date: date(fd, "date") ?? new Date(),
      note: str(fd, "note"),
    },
    u.id,
  );
  return { ok: true, message: type === "ADVANCE" ? "Advance recorded" : "Payment recorded" };
});

export const deleteLabourPayment = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  await softDelete("labourPayment", reqStr(fd, "id"), u.id);
});
