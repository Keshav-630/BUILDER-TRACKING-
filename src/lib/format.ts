// Shared formatting helpers (safe for server and client).

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrShort = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

type Num = number | string | { toString(): string } | null | undefined;

export const num = (v: Num): number => (v === null || v === undefined ? 0 : Number(v.toString()));

export const rupees = (v: Num) => inr.format(num(v));

/** ₹12.5L / ₹1.2Cr style for tight mobile cards. */
export function rupeesShort(v: Num) {
  const n = num(v);
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${inrShort.format(n / 1e7)}Cr`;
  if (a >= 1e5) return `₹${inrShort.format(n / 1e5)}L`;
  if (a >= 1e3) return `₹${inrShort.format(n / 1e3)}K`;
  return inr.format(n);
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateShortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export const fmtDate = (d: Date | string | null | undefined) => (d ? dateFmt.format(new Date(d)) : "—");
export const fmtDay = (d: Date | string | null | undefined) => (d ? dateShortFmt.format(new Date(d)) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? dateTimeFmt.format(new Date(d)) : "—");

/** Today's date in India as yyyy-mm-dd (for date inputs and attendance). */
export function todayISO(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** Start of today (India) as a Date at UTC midnight of that calendar day. */
export const todayDate = () => new Date(todayISO() + "T00:00:00.000Z");

export const toISODate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d) : "";

/** WhatsApp click-to-chat link (no API account needed). */
export function whatsappLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const full = digits.length === 10 ? "91" + digits : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export const telLink = (phone: string | null | undefined) => `tel:${(phone ?? "").replace(/[^\d+]/g, "")}`;

export const EXPENSE_CATEGORIES = [
  "Labour",
  "Cement",
  "Steel",
  "Sand",
  "Aggregate / Jelly",
  "Bricks / Blocks",
  "Electrical",
  "Plumbing",
  "Tiles / Flooring",
  "Paint",
  "Wood / Doors",
  "Transport",
  "Machinery rent",
  "Water",
  "Tea & food",
  "Misc",
] as const;

export const PAY_MODES = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "BANK", label: "Bank transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "PETTY_CASH", label: "Petty cash" },
  { value: "CREDIT", label: "Credit (pay later)" },
] as const;

export const payModeLabel = (m: string) => PAY_MODES.find((p) => p.value === m)?.label ?? m;

export const DEFAULT_STAGES: { name: string; percent: number }[] = [
  { name: "Advance (agreement signing)", percent: 10 },
  { name: "Foundation", percent: 15 },
  { name: "Plinth / basement", percent: 10 },
  { name: "Ground floor slab", percent: 15 },
  { name: "First floor slab", percent: 15 },
  { name: "Brickwork", percent: 10 },
  { name: "Plastering", percent: 10 },
  { name: "Flooring & finishing", percent: 10 },
  { name: "Handover", percent: 5 },
];

export const WORKER_SKILLS = ["Mason", "Helper", "Carpenter", "Bar bender", "Electrician", "Plumber", "Painter", "Tiler", "Other"];

export const UNITS = ["Bags", "Kg", "Tonne", "Cft", "Load", "Nos", "Sqft", "Rft", "Litre", "Trip"];
