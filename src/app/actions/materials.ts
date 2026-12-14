"use server";

import { redirect } from "next/navigation";
import { requireUser, STAFF, OFFICE, ADMIN_ONLY } from "@/lib/auth";
import { action, str, reqStr, money, date, oneOf, phone, UserError } from "@/lib/form";
import { createRec, updateRec, softDelete } from "@/lib/db";
import { assertSite } from "@/lib/guard";
import { saveUpload } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import { PAY_MODES } from "@/lib/format";

const MODES = PAY_MODES.map((p) => p.value);

export const createVendor = action(async (fd) => {
  const u = await requireUser(STAFF);
  const v = await createRec(
    "vendor",
    { name: reqStr(fd, "name", "Vendor name"), phone: phone(fd, "phone"), gstin: str(fd, "gstin"), material: str(fd, "material") },
    u.id,
  );
  if (fd.get("stay") === "1") return { ok: true, message: `Vendor ${v.name} added` };
  redirect(`/vendors/${v.id}`);
});

export const updateVendor = action(async (fd) => {
  const u = await requireUser(OFFICE);
  await updateRec(
    "vendor",
    reqStr(fd, "vendorId"),
    { name: reqStr(fd, "name", "Vendor name"), phone: phone(fd, "phone"), gstin: str(fd, "gstin"), material: str(fd, "material") },
    u.id,
  );
});

/** Material bought for a site (on credit from vendor; pay the vendor separately). */
export const addPurchase = action(async (fd) => {
  const u = await requireUser(STAFF);
  const site = await assertSite(u, reqStr(fd, "siteId", "Site"));
  const vendorId = reqStr(fd, "vendorId", "Vendor");
  const quantity = money(fd, "quantity", true, "Quantity")!;
  const rate = money(fd, "rate", false, "Rate");
  const total = money(fd, "amount", false, "Total");
  const amount = total ?? (rate !== null ? Math.round(quantity * rate * 100) / 100 : null);
  if (!amount) throw new UserError("Enter the rate or the total amount");
  const billPhoto = await saveUpload(fd.get("photo") as File | null, site.id);
  await createRec(
    "purchase",
    {
      vendorId,
      siteId: site.id,
      material: reqStr(fd, "material", "Material"),
      quantity,
      unit: str(fd, "unit") ?? "Nos",
      rate: rate ?? Math.round((amount / quantity) * 100) / 100,
      amount,
      date: date(fd, "date") ?? new Date(),
      note: str(fd, "note"),
      billPhoto,
    },
    u.id,
  );
  return { ok: true, message: "Material purchase saved" };
});

export const deletePurchase = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  await softDelete("purchase", reqStr(fd, "id"), u.id);
});

export const payVendor = action(async (fd) => {
  const u = await requireUser(OFFICE);
  await createRec(
    "vendorPayment",
    {
      vendorId: reqStr(fd, "vendorId"),
      amount: money(fd, "amount"),
      mode: oneOf(fd, "mode", MODES, "BANK"),
      date: date(fd, "date") ?? new Date(),
      note: str(fd, "note"),
    },
    u.id,
  );
  return { ok: true, message: "Vendor payment saved" };
});

export const deleteVendorPayment = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  await softDelete("vendorPayment", reqStr(fd, "id"), u.id);
});

/** Move material (and its cost) from one site to another. */
export const transferMaterial = action(async (fd) => {
  const u = await requireUser(STAFF);
  const from = await assertSite(u, reqStr(fd, "fromSiteId", "From site"));
  const to = await assertSite(u, reqStr(fd, "toSiteId", "To site"));
  if (from.id === to.id) throw new UserError("From and To sites must be different");
  await createRec(
    "materialTransfer",
    {
      fromSiteId: from.id,
      toSiteId: to.id,
      material: reqStr(fd, "material", "Material"),
      quantity: money(fd, "quantity", true, "Quantity"),
      unit: str(fd, "unit") ?? "Nos",
      value: money(fd, "value", false, "Value") ?? 0,
      date: date(fd, "date") ?? new Date(),
      note: str(fd, "note"),
    },
    u.id,
  );
  return { ok: true, message: `Moved to ${to.name}` };
});

/* ---------------- Petty cash ---------------- */

export const givePettyCash = action(async (fd) => {
  const u = await requireUser(OFFICE);
  const engineerId = reqStr(fd, "engineerId", "Engineer");
  const eng = await prisma.user.findFirst({ where: { id: engineerId, role: "ENGINEER", deletedAt: null } });
  if (!eng) throw new UserError("Engineer not found");
  await createRec(
    "pettyCash",
    { engineerId, amount: money(fd, "amount"), mode: oneOf(fd, "mode", MODES, "CASH"), date: date(fd, "date") ?? new Date(), note: str(fd, "note") },
    u.id,
  );
  return { ok: true, message: `Petty cash given to ${eng.name}` };
});

export const deletePettyCash = action(async (fd) => {
  const u = await requireUser(ADMIN_ONLY);
  await softDelete("pettyCash", reqStr(fd, "id"), u.id);
});
