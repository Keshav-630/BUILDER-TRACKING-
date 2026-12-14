"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QUEUE_EVENT, queueAll, syncQueue } from "@/lib/offline-queue";

export function OfflineQueueBanner() {
  const [waiting, setWaiting] = useState(0);
  const [online, setOnline] = useState(true);
  const router = useRouter();

  const refresh = useCallback(async () => {
    try {
      setWaiting((await queueAll()).length);
    } catch {
      /* IndexedDB unavailable (private mode) */
    }
  }, []);

  const sync = useCallback(async () => {
    const before = (await queueAll()).length;
    const left = await syncQueue();
    setWaiting(left);
    if (left < before) router.refresh();
  }, [router]);

  useEffect(() => {
    setOnline(navigator.onLine);
    refresh();
    sync();
    const on = () => {
      setOnline(true);
      sync();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(QUEUE_EVENT, refresh);
    const t = setInterval(sync, 60_000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener(QUEUE_EVENT, refresh);
      clearInterval(t);
    };
  }, [refresh, sync]);

  if (online && waiting === 0) return null;
  return (
    <div className={`no-print px-3 py-2 text-center text-sm font-medium ${online ? "bg-amber-100 text-amber-900" : "bg-gray-800 text-white"}`}>
      {!online && "📴 No internet. "}
      {waiting > 0 ? (
        <>
          {waiting} {waiting === 1 ? "entry" : "entries"} saved on this phone — will upload automatically.{" "}
          {online && (
            <button onClick={sync} className="underline">
              Upload now
            </button>
          )}
        </>
      ) : (
        "You can still add expenses; they will upload later."
      )}
    </div>
  );
}
