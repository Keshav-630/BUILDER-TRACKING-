import "server-only";
import { prisma } from "./prisma";
import { siteScope } from "./access";
import { UserError } from "./form";
import type { CurrentUser } from "./auth";

/** Inside actions: make sure the user may touch this site. */
export async function assertSite(u: CurrentUser, siteId: string | null) {
  if (!siteId) throw new UserError("Pick a site");
  const s = await prisma.site.findFirst({ where: { ...siteScope(u), id: siteId }, select: { id: true, name: true, clientId: true } });
  if (!s) throw new UserError("Site not found or you don't have access");
  return s;
}

export function assertRole(u: CurrentUser, roles: string[], what = "do this") {
  if (!roles.includes(u.role)) throw new UserError(`Only ${roles.join(" / ").toLowerCase()} can ${what}`);
}

export function randomPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join("");
}
