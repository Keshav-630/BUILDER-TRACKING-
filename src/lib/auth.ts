import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@prisma/client";
import { prisma } from "./prisma";
import { SESSION_COOKIE, verifySession } from "./session";

export type CurrentUser = Pick<User, "id" | "name" | "phone" | "role">;

/** The logged-in user, re-checked against the database on every request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const s = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const u = await prisma.user.findFirst({
    where: { id: s.uid, active: true, deletedAt: null },
    select: { id: true, name: true, phone: true, role: true },
  });
  return u;
});

export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  if (roles && !roles.includes(u.role)) redirect(u.role === "CLIENT" ? "/my" : "/");
  return u;
}

export const STAFF: Role[] = ["ADMIN", "ENGINEER", "ACCOUNTANT"];
export const OFFICE: Role[] = ["ADMIN", "ACCOUNTANT"];
export const ADMIN_ONLY: Role[] = ["ADMIN"];

export const isOffice = (u: CurrentUser) => u.role === "ADMIN" || u.role === "ACCOUNTANT";
export const isAdmin = (u: CurrentUser) => u.role === "ADMIN";
