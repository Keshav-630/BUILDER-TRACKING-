"use client";

/**
 * Entries made with no internet are stored on the phone (IndexedDB) and
 * uploaded automatically when the connection comes back. Each entry carries
 * an id generated on the phone, so retrying can never create duplicates.
 */

export type QueueItem = {
  id: string;
  url: string;
  label: string;
  fields: Record<string, string>;
  file?: Blob | null;
  fileName?: string;
  createdAt: number;
};

const DB = "buildtrack-offline";
const STORE = "queue";
export const QUEUE_EVENT = "bt-queue-changed";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const queueAll = () => tx<QueueItem[]>("readonly", (s) => s.getAll() as IDBRequest<QueueItem[]>);
export async function queuePut(item: QueueItem) {
  await tx("readwrite", (s) => s.put(item));
  window.dispatchEvent(new Event(QUEUE_EVENT));
}
export async function queueDelete(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

export function toFormData(item: Pick<QueueItem, "fields" | "file" | "fileName">) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(item.fields)) fd.append(k, v);
  if (item.file) fd.append("photo", item.file, item.fileName ?? "photo.jpg");
  return fd;
}

let syncing = false;
/** Try to upload everything waiting. Returns how many are still waiting. */
export async function syncQueue(): Promise<number> {
  if (syncing || !navigator.onLine) return (await queueAll()).length;
  syncing = true;
  try {
    for (const item of await queueAll()) {
      try {
        const res = await fetch(item.url, { method: "POST", body: toFormData(item) });
        // 2xx = saved; 4xx = server refused for good (keep visible? no - the server already has it or it is invalid)
        if (res.ok || res.status === 409) await queueDelete(item.id);
        else if (res.status === 401) break; // logged out: keep everything, try after login
      } catch {
        break; // still offline
      }
    }
  } finally {
    syncing = false;
  }
  return (await queueAll()).length;
}
