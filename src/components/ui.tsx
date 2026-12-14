import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ChevronRight, Plus, type LucideIcon } from "lucide-react";

/** White app bar: back arrow, optional avatar, title in the display face. */
export function PageHeader({
  title,
  subtitle,
  back,
  action,
  avatar,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: string;
  action?: ReactNode;
  avatar?: string;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-[60px] max-w-3xl items-center gap-2.5 px-2">
        {back ? (
          <Link href={back} aria-label="Back" className="grid size-10 place-items-center rounded-full text-ink active:bg-black/5">
            <ArrowLeft className="size-[22px]" strokeWidth={2.2} />
          </Link>
        ) : (
          <span className="w-2" />
        )}
        {avatar && <Avatar name={avatar} size={38} />}
        <div className="min-w-0 flex-1">
          <h1 className="display truncate text-[20px] font-bold leading-tight text-ink">{title}</h1>
          {subtitle && <div className="truncate text-[13px] text-muted">{subtitle}</div>}
        </div>
        {action}
      </div>
    </header>
  );
}

const AVATAR_COLORS = [
  ["#dff6e9", "#0b7a4f"],
  ["#dcefff", "#1f6fb2"],
  ["#fff1d6", "#a15c00"],
  ["#ffe5dc", "#b54a22"],
  ["#ece6ff", "#5b3fc4"],
  ["#ffe1ec", "#b62a63"],
  ["#d9f4f1", "#0b7d73"],
  ["#e9eef2", "#3d5466"],
];

/** Round initials picture with a soft tint, colour fixed per name (like a contact photo). */
export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").trim().split(/\s+/);
  const initials = ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AVATAR_COLORS[h % AVATAR_COLORS.length];
  return (
    <span
      aria-hidden
      className="display grid shrink-0 place-items-center rounded-full font-bold"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.36 }}
    >
      {initials}
    </span>
  );
}

/** Square tinted tile holding an icon — used in rows, stats and menus. */
export function IconTile({ icon: Icon, tone = "brand", size = 40 }: { icon: LucideIcon; tone?: IconTone; size?: number }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${iconTones[tone]}`} style={{ width: size, height: size }}>
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
    </span>
  );
}
const iconTones = {
  brand: "bg-brand-50 text-brand-600",
  blue: "bg-sky-50 text-sky-600",
  amber: "bg-amber-50 text-amber-600",
  red: "bg-red-50 text-red-600",
  violet: "bg-violet-50 text-violet-600",
  orange: "bg-orange-50 text-orange-600",
  gray: "bg-gray-100 text-gray-600",
} as const;
export type IconTone = keyof typeof iconTones;

/** Green unread-style counter bubble. */
export function CountBubble({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "red" }) {
  return (
    <span className={`num inline-grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-[11px] font-bold text-white ${tone === "red" ? "bg-red-500" : "bg-brand-400"}`}>
      {children}
    </span>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-4 pb-32">{children}</main>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-end justify-between gap-3 px-0.5">
        <h2 className="display text-[17px] font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Small green text link for a section's right side ("See all"). */
export function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex items-center text-[13px] font-semibold text-brand-600 active:opacity-60">
      {children}
      <ChevronRight className="size-4" />
    </Link>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card p-4 ${className}`}>{children}</div>;
}

const tones = {
  gray: "bg-gray-100 text-gray-700",
  green: "bg-brand-50 text-brand-700",
  red: "bg-red-50 text-red-700",
  amber: "bg-amber-50 text-amber-800",
  blue: "bg-sky-50 text-sky-800",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`chip num ${tones[tone]}`}>{children}</span>;
}

export function Stat({
  label,
  value,
  tone,
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  tone?: "green" | "red" | "amber";
  href?: string;
  icon?: LucideIcon;
}) {
  const color = tone === "green" ? "text-brand-700" : tone === "red" ? "text-red-600" : tone === "amber" ? "text-amber-700" : "text-ink";
  const tile: IconTone = tone === "green" ? "brand" : tone === "red" ? "red" : tone === "amber" ? "amber" : "gray";
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium leading-tight text-muted">{label}</div>
        {icon && <IconTile icon={icon} tone={tile} size={30} />}
      </div>
      <div className={`display num mt-2 text-[22px] font-bold leading-none ${color}`}>{value}</div>
    </>
  );
  return href ? (
    <Link href={href} className="card block p-3.5 transition active:scale-[0.98] active:bg-gray-50">
      {body}
    </Link>
  ) : (
    <div className="card p-3.5">{body}</div>
  );
}

export function Empty({ children, icon: Icon }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#cfd8d4] bg-white/60 px-5 py-7 text-center text-sm text-muted">
      {Icon && <Icon className="mx-auto mb-2 size-7 text-[#a9b6b1]" strokeWidth={1.75} />}
      {children}
    </div>
  );
}

export function Row({
  href,
  title,
  sub,
  right,
  rightSub,
  avatar,
  icon,
  iconTone,
}: {
  href?: string;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  rightSub?: ReactNode;
  avatar?: string;
  icon?: LucideIcon;
  iconTone?: IconTone;
}) {
  const inner = (
    <div className="flex min-h-[60px] items-center gap-3 px-4 py-3">
      {avatar && <Avatar name={avatar} size={42} />}
      {icon && <IconTile icon={icon} tone={iconTone} />}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{title}</div>
        {sub && <div className="truncate text-[13px] text-muted">{sub}</div>}
      </div>
      {(right || rightSub) && (
        <div className="shrink-0 text-right">
          {right && <div className="num text-[15px] font-semibold">{right}</div>}
          {rightSub && <div className="num text-xs text-muted">{rightSub}</div>}
        </div>
      )}
      {href && !right && !rightSub && <ChevronRight className="size-5 shrink-0 text-[#b6c2be]" />}
    </div>
  );
  return href ? (
    <Link href={href} className="block active:bg-gray-50">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className="card divide-y divide-line overflow-hidden">{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** Underlined tab strip under a white header. */
export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="no-scrollbar sticky top-[60px] z-10 -mx-4 overflow-x-auto border-b border-line bg-white px-2">
      <div className="flex">
        {items.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={`whitespace-nowrap border-b-[3px] px-3.5 py-3 text-sm font-semibold ${t.key === active ? "border-brand-500 text-brand-700" : "border-transparent text-muted"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Progress({ pct, tone = "brand" }: { pct: number; tone?: "brand" | "red" | "green" }) {
  const c = tone === "red" ? "bg-red-500" : tone === "green" ? "bg-brand-400" : "bg-brand-500";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[#e4ebe8]">
      <div className={`h-full rounded-full ${c}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Details({ summary, children, open }: { summary: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details className="card group overflow-hidden" open={open}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        {summary}
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 transition group-open:rotate-45">
          <Plus className="size-4" strokeWidth={2.5} />
        </span>
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
