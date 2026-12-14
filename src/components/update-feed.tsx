import { Eye, Lock } from "lucide-react";
import { fmtDate } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { ActionButton } from "./forms";
import { deleteDailyUpdate, setUpdateShared } from "@/app/actions/sites";

type Update = {
  id: string;
  date: Date;
  createdAt: Date;
  note: string;
  workDone: string | null;
  createdById: string | null;
  sharedWithOwner?: boolean;
  photos: { id: string; path: string }[];
};

const time = (d: Date) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);

/** Daily updates shown like a chat: date pills, green bubbles with photos, time and ticks. Oldest at top. */
export function UpdateFeed({
  updates,
  authors = {},
  canDelete = false,
  teamView = false,
  canShare = false,
}: {
  updates: Update[];
  authors?: Record<string, string>;
  canDelete?: boolean;
  /** Staff view: team-only updates show as white bubbles with a lock; shared ones green. */
  teamView?: boolean;
  canShare?: boolean;
}) {
  const ordered = [...updates].sort((a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime());
  let lastDay = "";
  return (
    <div className="chat-bg -mx-3 space-y-1.5 px-3 py-3">
      {ordered.map((up) => {
        const day = fmtDate(up.date);
        const showDay = day !== lastDay;
        lastDay = day;
        const n = up.photos.length;
        const teamOnly = teamView && !up.sharedWithOwner;
        const bubble = teamOnly ? "bg-white" : "bg-bubble";
        const tail = teamOnly ? "text-white" : "text-bubble";
        return (
          <div key={up.id}>
            {showDay && (
              <div className="my-3 flex justify-center">
                <span className="rounded-lg bg-white px-3 py-1 text-xs font-medium text-muted shadow-sm">{day}</span>
              </div>
            )}
            <div className="flex justify-end">
              <div className={`relative max-w-[85%] rounded-lg rounded-tr-none p-1 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${bubble}`}>
                <svg viewBox="0 0 8 13" className={`absolute -right-2 top-0 h-[13px] w-2 ${tail}`} fill="currentColor">
                  <path d="M0 0h8L0 13z" />
                </svg>
                {up.createdById && authors[up.createdById] && <div className="px-2 pt-1 text-xs font-semibold text-brand-700">{authors[up.createdById]}</div>}
                {n > 0 && (
                  <div className={`grid gap-1 overflow-hidden rounded-md ${n === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                    {up.photos.slice(0, 4).map((p, i) => (
                      <a key={p.id} href={fileUrl(p.path)!} target="_blank" rel="noopener noreferrer" className="relative block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={fileUrl(p.path)!} alt="" loading="lazy" className={`w-full object-cover ${n === 1 ? "max-h-80" : "aspect-square"}`} />
                        {i === 3 && n > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-2xl font-semibold text-white">+{n - 4}</span>}
                      </a>
                    ))}
                  </div>
                )}
                <div className="px-2 pb-1 pt-1">
                  {up.workDone && <div className="text-[15px] font-semibold">{up.workDone}</div>}
                  <p className="whitespace-pre-wrap text-[15px] leading-snug">{up.note}</p>
                  <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-muted">
                    {canDelete && (
                      <ActionButton action={deleteDailyUpdate} fields={{ id: up.id }} confirm="Remove this update?" className="mr-auto text-[11px] text-muted underline">
                        remove
                      </ActionButton>
                    )}
                    {time(up.createdAt)}
                    <svg viewBox="0 0 18 11" className="h-2.5 w-4 text-[#53bdeb]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m1 6 3.5 3.5L11 2M7 9.5 8 10.5 16.5 2" />
                    </svg>
                  </div>
                  {teamView && (
                    <div className={`mt-1 flex items-center justify-between gap-2 border-t pt-1.5 text-xs ${teamOnly ? "border-gray-100" : "border-black/5"}`}>
                      <span className={`flex items-center gap-1 ${teamOnly ? "font-medium text-muted" : "font-semibold text-brand-700"}`}>
                        {teamOnly ? <Lock className="size-3.5" /> : <Eye className="size-3.5" />}
                        {teamOnly ? "Team only · owner can't see" : "Sent to owner"}
                      </span>
                      {canShare && (
                        <ActionButton
                          action={setUpdateShared}
                          fields={{ id: up.id, share: teamOnly ? "1" : "0" }}
                          confirm={teamOnly ? "Send this update and its photos to the owner?" : "Hide this update from the owner?"}
                          className={teamOnly ? "rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white" : "rounded-full px-2 py-1 text-xs text-muted underline"}
                        >
                          {teamOnly ? "Send to owner" : "Hide from owner"}
                        </ActionButton>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
