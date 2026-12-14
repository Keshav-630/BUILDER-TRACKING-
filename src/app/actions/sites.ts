"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser, STAFF, OFFICE, ADMIN_ONLY } from "@/lib/auth";
import { action, str, reqStr, money, date, oneOf, phone, UserError } from "@/lib/form";
import { createRec, updateRec, softDelete, auditNote } from "@/lib/db";
import { assertSite, assertRole, randomPassword } from "@/lib/guard";
import { stageStatusFor } from "@/lib/finance";
import { DEFAULT_STAGES, PAY_MODES } from "@/lib/format";
import { saveUpload } from "@/lib/storage";

const MODES = PAY_MODES.map((p) => p.value);

/* ---------------- Sites ---------------- */

async function findOrCreateClient(name: string | null, ph: string | null, userId: string) {
  if (!ph) return null;
  const existing = await prisma.user.findUnique({ where: { phone: ph } });
  if (existing) {
    if (existing.role !== "CLIENT") throw new UserError("This phone number belongs to a staff member, not an owner");
    return existing.id;
  }
  if (!name) throw new UserError("Owner name is required");
  // Random password nobody knows yet; use "Send owner login" to give access.
  const passwordHash = await bcrypt.hash(randomPassword() + randomPassword(), 10);
  const c = await createRec("user", { name, phone: ph, role: "CLIENT", passwordHash }, userId);
  return c.id;
}

export const createSite = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const name = reqStr(fd, "name", "Site name");
  const clientId = await findOrCreateClient(str(fd, "clientName"), phone(fd, "clientPhone"), u.id);
  const agreementValue = money(fd, "agreementValue", false, "Agreement value") ?? 0;
  const site = await prisma.$transaction(async (tx) => {
    const s = await createRec(
      "site",
      {
        name,
        address: str(fd, "address"),
        clientId,
        agreementValue,
        budget: money(fd, "budget", false, "Budget"),
        startDate: date(fd, "startDate"),
        endDate: date(fd, "endDate"),
        status: "ACTIVE",
        notes: str(fd, "notes"),
      },
      u.id,
      tx,
    );
    const engineerId = str(fd, "engineerId");
    if (engineerId) await tx.siteEngineer.create({ data: { siteId: s.id, userId: engineerId } });
    if (fd.get("defaultStages") === "on" && agreementValue > 0) {
      let i = 0;
      for (const st of DEFAULT_STAGES) {
        await createRec(
          "paymentStage",
          { siteId: s.id, name: st.name, sortOrder: i++, amount: Math.round((agreementValue * st.percent) / 100) },
          u.id,
          tx,
        );
      }
    }
    return s;
  });
  redirect(`/sites/${site.id}`);
});

export const updateSite = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const ph = phone(fd, "clientPhone");
  const clientId = ph ? await findOrCreateClient(str(fd, "clientName"), ph, u.id) : null;
  await updateRec(
    "site",
    site.id,
    {
      name: reqStr(fd, "name", "Site name"),
      address: str(fd, "address"),
      clientId,
      agreementValue: money(fd, "agreementValue", false) ?? 0,
      budget: money(fd, "budget", false),
      startDate: date(fd, "startDate"),
      endDate: date(fd, "endDate"),
      status: oneOf(fd, "status", ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"] as const, "ACTIVE"),
      notes: str(fd, "notes"),
    },
    u.id,
  );
  redirect(`/sites/${site.id}`);
});

export const deleteSite = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  await softDelete("site", site.id, u.id);
  redirect("/sites");
});

export const addEngineer = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const userId = reqStr(fd, "userId", "Engineer");
  const eng = await prisma.user.findFirst({ where: { id: userId, role: "ENGINEER", deletedAt: null } });
  if (!eng) throw new UserError("Engineer not found");
  await prisma.siteEngineer.upsert({ where: { siteId_userId: { siteId: site.id, userId } }, create: { siteId: site.id, userId }, update: {} });
  await auditNote(u.id, "assign-engineer", "site", site.id, { engineer: eng.name });
});

export const removeEngineer = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const userId = reqStr(fd, "userId");
  await prisma.siteEngineer.deleteMany({ where: { siteId: site.id, userId } });
  await auditNote(u.id, "remove-engineer", "site", site.id, { userId });
});

/** Create or reset the owner's login and hand the password back once, to share on WhatsApp. */
export const resetOwnerLogin = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  if (!site.clientId) throw new UserError("Add the owner's phone number to this site first");
  const pw = randomPassword();
  await updateRec("user", site.clientId, { passwordHash: await bcrypt.hash(pw, 10), active: true }, u.id);
  return { ok: true, message: `PASSWORD:${pw}` };
});

/* ---------------- Payment stages ---------------- */

export const addStage = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const max = await prisma.paymentStage.aggregate({ where: { siteId: site.id }, _max: { sortOrder: true } });
  await createRec(
    "paymentStage",
    { siteId: site.id, name: reqStr(fd, "name", "Stage name"), amount: money(fd, "amount"), sortOrder: (max._max.sortOrder ?? 0) + 1 },
    u.id,
  );
});

export const updateStage = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const stage = await prisma.paymentStage.findUniqueOrThrow({ where: { id: reqStr(fd, "stageId") } });
  await assertSite(u, stage.siteId);
  await updateRec("paymentStage", stage.id, { name: reqStr(fd, "name", "Stage name"), amount: money(fd, "amount") }, u.id);
  await updateRec("paymentStage", stage.id, { status: await stageStatusFor(stage.id) }, u.id);
});

export const deleteStage = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const stage = await prisma.paymentStage.findUniqueOrThrow({ where: { id: reqStr(fd, "stageId") } });
  await assertSite(u, stage.siteId);
  await softDelete("paymentStage", stage.id, u.id);
});

/** Engineer/admin says "this stage's work is finished" -> owner's payment becomes due. */
export const markStageDone = action(async (fd) => {
  const u = await requireUser(STAFF);
  const stage = await prisma.paymentStage.findUniqueOrThrow({ where: { id: reqStr(fd, "stageId") } });
  await assertSite(u, stage.siteId);
  const days = Number(str(fd, "dueDays") ?? 7);
  const now = new Date();
  await updateRec(
    "paymentStage",
    stage.id,
    { completedAt: now, dueDate: new Date(now.getTime() + Math.max(0, days) * 86400000), status: "DUE" },
    u.id,
  );
  await updateRec("paymentStage", stage.id, { status: await stageStatusFor(stage.id) }, u.id);
  return { ok: true, message: "Stage marked done. Payment is now due." };
});

export const undoStageDone = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const stage = await prisma.paymentStage.findUniqueOrThrow({ where: { id: reqStr(fd, "stageId") } });
  await assertSite(u, stage.siteId);
  await updateRec("paymentStage", stage.id, { completedAt: null, dueDate: null }, u.id);
  await updateRec("paymentStage", stage.id, { status: await stageStatusFor(stage.id) }, u.id);
});

export const markReminded = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const stage = await prisma.paymentStage.findUniqueOrThrow({ where: { id: reqStr(fd, "stageId") } });
  await assertSite(u, stage.siteId);
  await updateRec("paymentStage", stage.id, { lastRemindedAt: new Date() }, u.id);
});

/* ---------------- Owner payments ---------------- */

export const recordPayment = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const stageId = str(fd, "stageId");
  const extraWorkId = str(fd, "extraWorkId");
  if (stageId) {
    const s = await prisma.paymentStage.findFirst({ where: { id: stageId, siteId: site.id, deletedAt: null } });
    if (!s) throw new UserError("Stage not found");
  }
  const p = await createRec(
    "clientPayment",
    {
      siteId: site.id,
      stageId,
      extraWorkId,
      amount: money(fd, "amount"),
      mode: oneOf(fd, "mode", MODES, "CASH"),
      date: date(fd, "date") ?? new Date(),
      reference: str(fd, "reference"),
      note: str(fd, "note"),
    },
    u.id,
  );
  if (stageId) await updateRec("paymentStage", stageId, { status: await stageStatusFor(stageId) }, u.id);
  return { ok: true, message: `Payment of ₹${Number(p.amount).toLocaleString("en-IN")} saved` };
});

export const deletePayment = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const p = await prisma.clientPayment.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, p.siteId);
  await softDelete("clientPayment", p.id, u.id);
  if (p.stageId) await updateRec("paymentStage", p.stageId, { status: await stageStatusFor(p.stageId) }, u.id);
});

/* ---------------- Extra work (change orders) ---------------- */

export const addExtraWork = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  await createRec(
    "extraWork",
    { siteId: site.id, title: reqStr(fd, "title", "What work"), description: str(fd, "description"), amount: money(fd, "amount") },
    u.id,
  );
  return { ok: true, message: "Extra work added. Waiting for owner approval." };
});

/** Owner (on their own site) or office decides. */
export const decideExtraWork = action(async (fd) => {
  const u = await requireUser(["ADMIN", "ACCOUNTANT", "CLIENT"]);
  const w = await prisma.extraWork.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, w.siteId);
  const decision = oneOf(fd, "decision", ["APPROVED", "REJECTED"] as const, "APPROVED");
  await updateRec("extraWork", w.id, { status: decision, decidedAt: new Date() }, u.id);
  return { ok: true, message: decision === "APPROVED" ? "Approved" : "Rejected" };
});

export const deleteExtraWork = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const w = await prisma.extraWork.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, w.siteId);
  await softDelete("extraWork", w.id, u.id);
});

/* ---------------- Expenses ---------------- */

export const deleteExpense = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const e = await prisma.expense.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, e.siteId);
  await softDelete("expense", e.id, u.id);
});

/* ---------------- Tasks ---------------- */

export const addTask = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  await createRec(
    "task",
    { siteId: site.id, title: reqStr(fd, "title", "Task"), notes: str(fd, "notes"), assigneeId: str(fd, "assigneeId"), dueDate: date(fd, "dueDate") },
    u.id,
  );
});

export const setTaskStatus = action(async (fd) => {
  const u = await requireUser(STAFF);
  const t = await prisma.task.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, t.siteId);
  await updateRec("task", t.id, { status: oneOf(fd, "status", ["OPEN", "IN_PROGRESS", "DONE"] as const, "DONE") }, u.id);
});

export const deleteTask = action(async (fd) => {
  const u = await requireUser(STAFF);
  const t = await prisma.task.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, t.siteId);
  assertRole(u, ["ADMIN", "ENGINEER"], "delete tasks");
  await softDelete("task", t.id, u.id);
});

/* ---------------- Daily updates (photos) ---------------- */

export const addDailyUpdate = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId"));
  const files = fd.getAll("photos").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (files.length > 12) throw new UserError("Maximum 12 photos per update");
  const paths: string[] = [];
  for (const f of files) {
    const p = await saveUpload(f, site.id);
    if (p) paths.push(p);
  }
  // Default is team only: the owner sees an update only when someone deliberately sends it.
  const toOwner = fd.get("audience") === "OWNER";
  await prisma.$transaction(async (tx) => {
    const up = await createRec(
      "dailyUpdate",
      {
        siteId: site.id,
        note: reqStr(fd, "note", "Update note"),
        workDone: str(fd, "workDone"),
        date: date(fd, "date") ?? new Date(),
        sharedWithOwner: toOwner,
        sharedAt: toOwner ? new Date() : null,
      },
      u.id,
      tx,
    );
    for (const path of paths) await createRec("photo", { updateId: up.id, path }, u.id, tx);
  });
  const what = `Update posted${paths.length ? ` with ${paths.length} photo(s)` : ""}`;
  return { ok: true, message: toOwner ? `${what} — sent to owner` : `${what} — team only, owner can't see it` };
});

/** Send a team-only update to the owner, or take it back. */
export const setUpdateShared = action(async (fd) => {
  const u = await requireUser(["ADMIN", "ENGINEER"]);
  const up = await prisma.dailyUpdate.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, up.siteId);
  const share = fd.get("share") === "1";
  await updateRec("dailyUpdate", up.id, { sharedWithOwner: share, sharedAt: share ? new Date() : null }, u.id);
  return { ok: true, message: share ? "Sent to owner" : "Hidden from owner" };
});

export const deleteDailyUpdate = action(async (fd) => {
  const u = await requireUser(["ADMIN", "ENGINEER"]);
  const up = await prisma.dailyUpdate.findUniqueOrThrow({ where: { id: reqStr(fd, "id") } });
  await assertSite(u, up.siteId);
  if (u.role === "ENGINEER" && (up.createdById !== u.id || Date.now() - up.createdAt.getTime() > 86400000))
    throw new UserError("Engineers can only remove their own update within 24 hours");
  await softDelete("dailyUpdate", up.id, u.id);
});
