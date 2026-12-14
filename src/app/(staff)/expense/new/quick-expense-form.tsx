"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EXPENSE_CATEGORIES, PAY_MODES, todayISO } from "@/lib/format";
import { queuePut, toFormData } from "@/lib/offline-queue";
import { compressImage } from "@/components/forms";
import { Camera, CircleAlert, CircleCheck, WifiOff } from "lucide-react";

const QUICK = ["Tea & food", "Labour", "Cement", "Sand", "Steel", "Transport", "Misc"];
const LAST_SITE = "bt-last-site";

export function QuickExpenseForm({ sites, defaultSite }: { sites: { id: string; name: string }[]; defaultSite?: string }) {
  const router = useRouter();
  const [siteId, setSiteId] = useState(defaultSite ?? "");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Tea & food");
  const [mode, setMode] = useState("CASH");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayISO());
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!defaultSite) {
      const last = localStorage.getItem(LAST_SITE);
      setSiteId(last && sites.some((s) => s.id === last) ? last : sites.length === 1 ? sites[0].id : "");
    }
  }, [defaultSite, sites]);

  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    const small = f.type.startsWith("image/") ? await compressImage(f) : f;
    setPhoto(small);
    setPreview(small.type.startsWith("image/") ? URL.createObjectURL(small) : null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!siteId) return setMsg({ tone: "err", text: "Pick the site" });
    if (!(Number(amount) > 0)) return setMsg({ tone: "err", text: "Enter the amount" });
    setBusy(true);
    localStorage.setItem(LAST_SITE, siteId);
    const item = {
      id: crypto.randomUUID(),
      url: "/api/expenses",
      label: `₹${amount} ${category}`,
      fields: { id: "", siteId, amount, category, mode, note, date },
      file: photo,
      fileName: photo?.name,
      createdAt: Date.now(),
    };
    item.fields.id = item.id;
    try {
      const res = await fetch(item.url, { method: "POST", body: toFormData(item) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ tone: "err", text: data.error ?? "Could not save" });
        setBusy(false);
        return;
      }
      setMsg({ tone: "ok", text: `Saved ₹${amount} — ${category}` });
      router.refresh();
    } catch {
      await queuePut(item);
      setMsg({ tone: "warn", text: `No internet — ₹${amount} saved on this phone, will upload later` });
    }
    setAmount("");
    setNote("");
    setPhoto(null);
    setPreview(null);
    setBusy(false);
    amountRef.current?.focus();
  }

  const siteName = sites.find((s) => s.id === siteId)?.name;

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="label">Site</span>
        <select className="input" value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
          <option value="">— Select site —</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block rounded-2xl border border-line bg-white px-4 pb-3 pt-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15">
        <span className="text-[13px] font-semibold text-ink/80">Amount</span>
        <span className="flex items-baseline gap-1">
          <span className="display text-[32px] font-bold text-muted">₹</span>
          <input
            ref={amountRef}
            className="display num w-full bg-transparent text-[40px] font-bold leading-tight outline-none placeholder:text-[#c5cfcb]"
            inputMode="decimal"
            placeholder="0"
            aria-label="Amount in rupees"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            autoFocus
          />
        </span>
      </label>

      <div>
        <span className="label">What for?</span>
        <div className="flex flex-wrap gap-2">
          {QUICK.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${
                category === c ? "border-brand-600 bg-brand-600 text-white" : "border-[#d5dcd9] bg-white text-ink/80"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <select className="input mt-2" value={category} onChange={(e) => setCategory(e.target.value)}>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Paid by</span>
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
            {PAY_MODES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Date</span>
          <input type="date" className="input" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      <label className="block">
        <span className="label">Note (optional)</span>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 10 bags from Ravi traders" />
      </label>

      <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#c9d6d1] bg-brand-50/50 px-4 py-4 text-[15px] font-semibold text-brand-700 active:bg-brand-50">
        <Camera className="size-5" />
        {photo ? "Change bill photo" : "Add bill photo (optional)"}
        <input type="file" accept="image/*,application/pdf" capture="environment" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
      </label>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview && <img src={preview} alt="bill" className="h-32 rounded-xl object-cover ring-1 ring-black/5" />}

      {msg && (
        <p
          role={msg.tone === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
            msg.tone === "ok" ? "bg-brand-50 text-brand-700" : msg.tone === "warn" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"
          }`}
        >
          {msg.tone === "ok" ? <CircleCheck className="mt-px size-4 shrink-0" /> : msg.tone === "warn" ? <WifiOff className="mt-px size-4 shrink-0" /> : <CircleAlert className="mt-px size-4 shrink-0" />}
          {msg.text}
        </p>
      )}

      <button type="submit" disabled={busy} className="btn-primary min-h-14! w-full text-[16px]">
        {busy ? "Saving…" : `Save expense${siteName ? ` · ${siteName}` : ""}`}
      </button>
    </form>
  );
}
