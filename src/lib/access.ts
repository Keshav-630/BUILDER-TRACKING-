import "server-only";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { CurrentUser } from "./auth";

/** Which sites a user may see. Enforced on every site query. */
export function siteScope(u: CurrentUser): Prisma.SiteWhereInput {
  const base: Prisma.SiteWhereInput = { deletedAt: null };
  switch (u.role) {
    case "ADMIN":
    case "ACCOUNTANT":
      return base;
    case "ENGINEER":
      return { ...base, engineers: { some: { userId: u.id } } };
    case "CLIENT":
      return { ...base, clientId: u.id };
  }
}

export async function requireSite(u: CurrentUser, siteId: string) {
  const site = await prisma.site.findFirst({
    where: { ...siteScope(u), id: siteId },
    include: {
      client: { select: { id: true, name: true, phone: true } },
      engineers: { include: { user: { select: { id: true, name: true, phone: true } } } },
    },
  });
  if (!site) notFound();
  return site;
}

export async function visibleSiteIds(u: CurrentUser) {
  const rows = await prisma.site.findMany({ where: siteScope(u), select: { id: true } });
  return rows.map((r) => r.id);
}
