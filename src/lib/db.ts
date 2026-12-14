import "server-only";
import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";

/**
 * Every write in the app goes through these helpers so that:
 *  - every change is recorded in AuditLog (who, what, before, after, when)
 *  - nothing is ever hard-deleted: delete = set deletedAt (recycle bin)
 */

export type AuditedModel =
  | "user"
  | "site"
  | "paymentStage"
  | "clientPayment"
  | "extraWork"
  | "expense"
  | "pettyCash"
  | "labourTeam"
  | "worker"
  | "teamAssignment"
  | "attendance"
  | "labourPayment"
  | "vendor"
  | "purchase"
  | "vendorPayment"
  | "materialTransfer"
  | "dailyUpdate"
  | "photo"
  | "task";

export const MODEL_LABELS: Record<AuditedModel, string> = {
  user: "Person",
  site: "Site",
  paymentStage: "Payment stage",
  clientPayment: "Owner payment",
  extraWork: "Extra work",
  expense: "Expense",
  pettyCash: "Petty cash given",
  labourTeam: "Labour team",
  worker: "Worker",
  teamAssignment: "Team assignment",
  attendance: "Attendance",
  labourPayment: "Labour payment",
  vendor: "Vendor",
  purchase: "Material purchase",
  vendorPayment: "Vendor payment",
  materialTransfer: "Material transfer",
  dailyUpdate: "Daily update",
  photo: "Photo",
  task: "Task",
};

type Tx = Prisma.TransactionClient;
type Row = { id: string } & Record<string, unknown>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const delegate = (tx: Tx, model: AuditedModel): any => (tx as any)[model];

const snapshot = (row: unknown): Prisma.InputJsonValue => {
  const copy = JSON.parse(JSON.stringify(row ?? null));
  if (copy && typeof copy === "object" && "passwordHash" in copy) copy.passwordHash = "***";
  return copy;
};

async function log(
  tx: Tx,
  userId: string | null,
  action: string,
  entity: AuditedModel,
  entityId: string,
  before: unknown,
  after: unknown,
) {
  await tx.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId,
      before: before === undefined || before === null ? undefined : snapshot(before),
      after: after === undefined || after === null ? undefined : snapshot(after),
    },
  });
}

export async function createRec<T extends Row = Row>(
  model: AuditedModel,
  data: Record<string, unknown>,
  userId: string | null,
  tx?: Tx,
): Promise<T> {
  const run = async (t: Tx) => {
    const withCreator = "createdById" in fieldsOf(model) ? { createdById: userId, ...data } : data;
    const row = (await delegate(t, model).create({ data: withCreator })) as T;
    await log(t, userId, "create", model, row.id, null, row);
    return row;
  };
  return tx ? run(tx) : prisma.$transaction(run);
}

export async function updateRec<T extends Row = Row>(
  model: AuditedModel,
  id: string,
  data: Record<string, unknown>,
  userId: string | null,
  tx?: Tx,
): Promise<T> {
  const run = async (t: Tx) => {
    const before = await delegate(t, model).findUniqueOrThrow({ where: { id } });
    const row = (await delegate(t, model).update({ where: { id }, data })) as T;
    await log(t, userId, "update", model, id, before, row);
    return row;
  };
  return tx ? run(tx) : prisma.$transaction(run);
}

export async function softDelete(model: AuditedModel, id: string, userId: string | null, tx?: Tx) {
  const run = async (t: Tx) => {
    const before = await delegate(t, model).findUniqueOrThrow({ where: { id } });
    const row = await delegate(t, model).update({ where: { id }, data: { deletedAt: new Date() } });
    await log(t, userId, "delete", model, id, before, row);
    return row;
  };
  return tx ? run(tx) : prisma.$transaction(run);
}

export async function restoreRec(model: AuditedModel, id: string, userId: string | null) {
  return prisma.$transaction(async (t) => {
    const before = await delegate(t, model).findUniqueOrThrow({ where: { id } });
    const row = await delegate(t, model).update({ where: { id }, data: { deletedAt: null } });
    await log(t, userId, "restore", model, id, before, row);
    return row;
  });
}

/** Plain audit entry for things that are not a single-row change. */
export async function auditNote(userId: string | null, action: string, entity: AuditedModel, entityId: string, after?: unknown) {
  await prisma.auditLog.create({
    data: { userId, action, entity, entityId, after: after === undefined ? undefined : snapshot(after) },
  });
}

// Models whose table has a createdById column.
const NO_CREATOR = new Set<AuditedModel>(["user", "photo"]);
function fieldsOf(model: AuditedModel): Record<string, true> {
  return NO_CREATOR.has(model) ? {} : { createdById: true };
}

/** Use in every read: `where: { ...live, ... }` */
export const live = { deletedAt: null } as const;
