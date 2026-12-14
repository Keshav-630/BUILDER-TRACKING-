"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireUser, ADMIN_ONLY } from "@/lib/auth";
import { action, str, reqStr, oneOf, phone, UserError } from "@/lib/form";
import { createRec, updateRec, softDelete, restoreRec, MODEL_LABELS, type AuditedModel } from "@/lib/db";
import { randomPassword } from "@/lib/guard";

export const createPerson = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const ph = phone(fd, "phone", true)!;
  if (await prisma.user.findUnique({ where: { phone: ph } })) throw new UserError("Someone already uses this phone number");
  const role = oneOf(fd, "role", ["ADMIN", "ENGINEER", "ACCOUNTANT", "CLIENT"] as const, "ENGINEER");
  const pw = str(fd, "password") ?? randomPassword();
  if (pw.length < 6) throw new UserError("Password must be at least 6 characters");
  await createRec("user", { name: reqStr(fd, "name", "Name"), phone: ph, email: str(fd, "email"), role, passwordHash: await bcrypt.hash(pw, 10) }, u.id);
  return { ok: true, message: `PASSWORD:${pw}` };
});

export const resetPassword = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const pw = randomPassword();
  await updateRec("user", reqStr(fd, "userId"), { passwordHash: await bcrypt.hash(pw, 10) }, u.id);
  return { ok: true, message: `PASSWORD:${pw}` };
});

export const setPersonActive = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const id = reqStr(fd, "userId");
  if (id === u.id) throw new UserError("You can't disable yourself");
  await updateRec("user", id, { active: fd.get("active") === "1" }, u.id);
});

export const changeMyPassword = action(async (fd) => {
  const u = await requireUser();
  const cur = reqStr(fd, "current", "Current password");
  const next = reqStr(fd, "next", "New password");
  if (next.length < 6) throw new UserError("New password must be at least 6 characters");
  const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await bcrypt.compare(cur, row.passwordHash))) throw new UserError("Current password is wrong");
  await updateRec("user", u.id, { passwordHash: await bcrypt.hash(next, 10) }, u.id);
  return { ok: true, message: "Password changed" };
});

export const removePerson = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const id = reqStr(fd, "userId");
  if (id === u.id) throw new UserError("You can't remove yourself");
  await softDelete("user", id, u.id);
});

export const restoreItem = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  const model = reqStr(fd, "model") as AuditedModel;
  if (!(model in MODEL_LABELS)) throw new UserError("Unknown item type");
  await restoreRec(model, reqStr(fd, "id"), u.id);
  return { ok: true, message: `${MODEL_LABELS[model]} restored` };
});
