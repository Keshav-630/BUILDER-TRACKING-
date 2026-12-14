import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { UserError } from "./form";

/**
 * File storage for photos and bills.
 * Local disk in development (UPLOAD_DIR). In production point UPLOAD_DIR at a
 * persistent volume, or swap these two functions for S3/R2/Supabase Storage.
 * Stored path format: <siteId>/<uuid>.<ext>  (siteId is used for access checks)
 */

const ROOT = path.resolve(process.env.UPLOAD_DIR || "./uploads");
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

export async function saveUpload(file: File | null, siteId: string): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_BYTES) throw new UserError("File too large (max 8 MB)");
  const ext = ALLOWED.get(file.type);
  if (!ext) throw new UserError("Only photos (JPG/PNG/WebP) or PDF allowed");
  const rel = `${siteId}/${randomUUID()}.${ext}`;
  const abs = path.join(ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, Buffer.from(await file.arrayBuffer()));
  return rel;
}

export async function readUpload(rel: string) {
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT + path.sep)) throw new Error("bad path");
  return readFile(abs);
}

export const fileUrl = (rel: string | null | undefined) => (rel ? `/api/files/${rel}` : null);

export function filesFrom(fd: FormData, k: string): File[] {
  return fd.getAll(k).filter((f): f is File => typeof f !== "string" && f.size > 0);
}
