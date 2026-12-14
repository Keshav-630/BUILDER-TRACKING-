"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/session";
import type { ActionState } from "@/lib/form";

// Simple brute-force protection: 8 wrong tries per phone per 15 minutes.
const attempts = new Map<string, { n: number; until: number }>();

export async function login(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const phone = String(fd.get("phone") ?? "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const password = String(fd.get("password") ?? "");
  if (!phone || !password) return { error: "Enter phone number and password" };

  const a = attempts.get(phone);
  if (a && a.n >= 8 && a.until > Date.now()) return { error: "Too many wrong tries. Wait 15 minutes." };

  const user = await prisma.user.findFirst({ where: { phone, active: true, deletedAt: null } });
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok) {
    const cur = a && a.until > Date.now() ? a : { n: 0, until: Date.now() + 15 * 60_000 };
    cur.n += 1;
    attempts.set(phone, cur);
    return { error: "Wrong phone number or password" };
  }
  attempts.delete(phone);

  const token = await signSession({ uid: user.id, role: user.role, name: user.name });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  redirect(user.role === "CLIENT" ? "/my" : "/");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
