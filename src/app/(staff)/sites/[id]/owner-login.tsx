"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/forms";
import { whatsappLink } from "@/lib/format";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

/** Creates/resets a login and shows the new password once, with a WhatsApp share button. */
export function OwnerLoginResult({
  action,
  siteId,
  userId,
  phone,
  name,
  company,
  label = "Send owner login",
}: {
  action: (p: State, fd: FormData) => Promise<State>;
  siteId?: string;
  userId?: string;
  phone: string;
  name: string;
  company: string;
  label?: string;
}) {
  const [state, run] = useActionState(action, undefined);
  const pw = state?.message?.startsWith("PASSWORD:") ? state.message.slice(9) : null;
  const appUrl = typeof window !== "undefined" ? window.location.origin : "";
  const text = `Hello ${name}, you can now follow your building's progress, photos and payments on our app.\n\nLink: ${appUrl}/login\nPhone: ${phone}\nPassword: ${pw}\n\n— ${company}`;
  return (
    <form action={run} className="space-y-2">
      {siteId && <input type="hidden" name="siteId" value={siteId} />}
      {userId && <input type="hidden" name="userId" value={userId} />}
      {pw ? (
        <div className="space-y-2 rounded-xl bg-green-50 p-3 ring-1 ring-green-200">
          <div className="text-sm">
            New password for <b>{name}</b>: <span className="select-all font-mono text-lg font-bold">{pw}</span>
          </div>
          <p className="text-xs text-gray-600">Shown only once. Share it now.</p>
          <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer" className="btn-green btn-sm w-full">
            Share on WhatsApp
          </a>
        </div>
      ) : (
        <SubmitButton className="btn-light w-full">{label}</SubmitButton>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
