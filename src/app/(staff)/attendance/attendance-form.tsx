"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { saveAttendance } from "@/app/actions/labour";

type W = { id: string; name: string; skill: string; dailyWage: number; status: string; ot: number; elsewhere?: string };

const OPTS = [
  { v: "PRESENT", label: "P", cls: "bg-green-600 text-white" },
  { v: "HALF_DAY", label: "½", cls: "bg-amber-500 text-white" },
  { v: "ABSENT", label: "A", cls: "bg-red-500 text-white" },
];

export function AttendanceForm({ siteId, date, teams }: { siteId: string; date: string; teams: { id: string; name: string; workers: W[] }[] }) {
  const all = teams.flatMap((t) => t.workers);
  const [status, setStatus] = useState<Record<string, string>>(() => Object.fromEntries(all.map((w) => [w.id, w.status])));
  const [ot, setOt] = useState<Record<string, string>>(() => Object.fromEntries(all.map((w) => [w.id, w.ot ? String(w.ot) : ""])));

  const total = all.reduce((a, w) => {
    const s = status[w.id];
    const base = s === "PRESENT" ? w.dailyWage : s === "HALF_DAY" ? w.dailyWage / 2 : 0;
    return a + base + ((Number(ot[w.id]) || 0) * w.dailyWage) / 8;
  }, 0);
  const present = all.filter((w) => status[w.id] === "PRESENT").length;

  return (
    <ActionForm action={saveAttendance} resetOnSuccess={false} submit={`Save attendance · ₹${Math.round(total).toLocaleString("en-IN")}`}>
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="date" value={date} />
      <div className="flex gap-2">
        <button type="button" className="btn-light btn-sm flex-1" onClick={() => setStatus(Object.fromEntries(all.map((w) => [w.id, w.elsewhere ? status[w.id] : "PRESENT"])))}>
          ✓ All present
        </button>
        <button type="button" className="btn-light btn-sm" onClick={() => setStatus(Object.fromEntries(all.map((w) => [w.id, ""])))}>
          Clear
        </button>
      </div>
      {teams.map((t) => (
        <div key={t.id} className="card overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 text-sm font-bold">{t.name}</div>
          <div className="divide-y divide-gray-100">
            {t.workers.map((w) => (
              <div key={w.id} className="px-4 py-3">
                <input type="hidden" name="workerId" value={w.id} />
                <input type="hidden" name={`status_${w.id}`} value={status[w.id] ?? ""} />
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{w.name}</div>
                    <div className="text-xs text-gray-500">
                      {w.skill} · ₹{w.dailyWage}/day
                      {w.elsewhere && <span className="text-red-600"> · already marked at {w.elsewhere}</span>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {OPTS.map((o) => (
                      <button
                        type="button"
                        key={o.v}
                        onClick={() => setStatus((s) => ({ ...s, [w.id]: s[w.id] === o.v ? "" : o.v }))}
                        className={`size-11 rounded-xl text-lg font-bold ${status[w.id] === o.v ? o.cls : "bg-gray-100 text-gray-500"}`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                {(status[w.id] === "PRESENT" || status[w.id] === "HALF_DAY") && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                    Overtime hours
                    <input
                      name={`ot_${w.id}`}
                      inputMode="decimal"
                      value={ot[w.id] ?? ""}
                      onChange={(e) => setOt((s) => ({ ...s, [w.id]: e.target.value.replace(/[^\d.]/g, "") }))}
                      className="input w-20 py-1.5"
                      placeholder="0"
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-center text-sm text-gray-500">{present} present</p>
    </ActionForm>
  );
}
