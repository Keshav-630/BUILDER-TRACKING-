"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { SubmitButton } from "@/components/forms";
import { whatsappLink } from "@/lib/format";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

export function CreatedPassword({ action, children, company }: { action: (p: State, fd: FormData) => Promise<State>; children: ReactNode; company: string }) {
  const [state, run] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const lastPhone = useRef("");
  const lastName = useRef("");
  const pw = state?.message?.startsWith("PASSWORD:") ? state.message.slice(9) : null;

  useEffect(() => {
    if (pw) ref.current?.reset();
  }, [pw, state]);

  const text = `Hello ${lastName.current}, your BuildTrack login:\n\nLink: ${typeof window !== "undefined" ? window.location.origin : ""}/login\nPhone: ${lastPhone.current}\nPassword: ${pw}\n\n— ${company}`;

  return (
    <form
      ref={ref}
      action={(fd) => {
        lastPhone.current = String(fd.get("phone") ?? "");
        lastName.current = String(fd.get("name") ?? "");
        return run(fd);
      }}
      className="space-y-3"
    >
      {children}
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {pw && (
        <div className="space-y-2 rounded-xl bg-green-50 p-3 ring-1 ring-green-200">
          <div className="text-sm">
            Added ✓ Password: <span className="select-all font-mono text-lg font-bold">{pw}</span>
          </div>
          <a href={whatsappLink(lastPhone.current, text)} target="_blank" rel="noopener noreferrer" className="btn-green btn-sm w-full">
            Share login on WhatsApp
          </a>
        </div>
      )}
      <SubmitButton>Add person</SubmitButton>
    </form>
  );
}
