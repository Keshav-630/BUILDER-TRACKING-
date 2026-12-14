import "server-only";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";

export type ActionState = { error?: string; ok?: boolean; message?: string } | undefined;

export class UserError extends Error {}

/** Wrap a server action so validation problems show as a message instead of a crash. */
export function action(fn: (fd: FormData) => Promise<ActionState | void>) {
  return async (_prev: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      const r = await fn(fd);
      revalidatePath("/", "layout");
      return r ?? { ok: true };
    } catch (e) {
      unstable_rethrow(e);
      if (e instanceof UserError) return { error: e.message };
      console.error(e);
      return { error: "Something went wrong. Nothing was saved. Please try again." };
    }
  };
}

export function str(fd: FormData, k: string, required = false, label = k): string | null {
  const v = fd.get(k);
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) {
    if (required) throw new UserError(`${label} is required`);
    return null;
  }
  return s;
}

export const reqStr = (fd: FormData, k: string, label = k) => str(fd, k, true, label) as string;

export function money(fd: FormData, k: string, required = true, label = "Amount"): number | null {
  const s = str(fd, k, required, label);
  if (s === null) return null;
  const n = Number(s.replace(/[,₹\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new UserError(`${label} must be a valid number`);
  if (required && n === 0) throw new UserError(`${label} must be more than 0`);
  return Math.round(n * 100) / 100;
}

export function date(fd: FormData, k: string, required = false, label = "Date"): Date | null {
  const s = str(fd, k, required, label);
  if (!s) return null;
  const d = new Date(s.length === 10 ? s + "T00:00:00.000Z" : s);
  if (isNaN(d.getTime())) throw new UserError(`${label} is not a valid date`);
  return d;
}

export function oneOf<T extends string>(fd: FormData, k: string, allowed: readonly T[], fallback: T): T {
  const s = str(fd, k);
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : fallback;
}

export function phone(fd: FormData, k: string, required = false): string | null {
  const s = str(fd, k, required, "Phone");
  if (!s) return null;
  const d = s.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  if (d.length < 10) throw new UserError("Phone number must have 10 digits");
  return d;
}
