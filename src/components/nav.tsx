"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, House, IndianRupee, LayoutGrid, Plus, UsersRound, type LucideIcon } from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

/** Bottom tabs (pill highlight on the active icon) + floating green "add expense" button. */
export function BottomNav({ role }: { role: string }) {
  const path = usePathname();
  const items: Item[] = [
    { href: "/", label: "Home", icon: House },
    { href: "/sites", label: "Sites", icon: Building2 },
    role === "ENGINEER" ? { href: "/attendance", label: "Attendance", icon: UsersRound } : { href: "/dues", label: "Collect", icon: IndianRupee },
    { href: "/more", label: "More", icon: LayoutGrid },
  ];
  const isActive = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const hideFab = path.startsWith("/expense/new") || path.startsWith("/export") || path.endsWith("/updates");

  return (
    <>
      {!hideFab && (
        <Link
          href="/expense/new"
          aria-label="Add expense"
          className="no-print fixed bottom-[92px] right-4 z-30 flex h-14 items-center gap-2 rounded-2xl bg-brand-500 pl-4 pr-5 font-semibold text-white shadow-[0_10px_24px_-8px_rgba(0,128,105,0.6)] transition active:scale-95"
        >
          <Plus className="size-6" strokeWidth={2.5} />
          Expense
        </Link>
      )}
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {items.map((it) => {
            const on = isActive(it.href);
            const Icon = it.icon;
            return (
              <Link key={it.href} href={it.href} aria-current={on ? "page" : undefined} className="flex flex-col items-center gap-1 pb-2 pt-2.5">
                <span className={`grid h-8 w-16 place-items-center rounded-full transition-colors ${on ? "bg-brand-100 text-brand-800" : "text-[#54656f]"}`}>
                  <Icon className="size-[22px]" strokeWidth={on ? 2.4 : 1.9} />
                </span>
                <span className={`text-[12px] ${on ? "font-bold text-ink" : "font-medium text-[#54656f]"}`}>{it.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
