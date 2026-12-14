"use client";

import { useTransition } from "react";
import { markReminded } from "@/app/actions/sites";

/** Opens WhatsApp with a ready-made reminder and records that a reminder was sent. */
export function RemindButton({ stageId, href, className = "btn-green btn-sm" }: { stageId: string; href: string; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => {
        const fd = new FormData();
        fd.set("stageId", stageId);
        start(async () => {
          await markReminded(undefined, fd);
        });
      }}
    >
      {pending ? "…" : "WhatsApp reminder"}
    </a>
  );
}

export function CopyBox({ label, text }: { label: string; text: string }) {
  return (
    <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
      <div className="text-xs font-semibold text-amber-800">{label}</div>
      <div className="mt-1 select-all font-mono text-lg font-bold tracking-wider">{text}</div>
      <button type="button" className="btn-light btn-sm mt-2" onClick={() => navigator.clipboard?.writeText(text)}>
        Copy
      </button>
    </div>
  );
}
